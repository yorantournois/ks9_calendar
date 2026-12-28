'use client'
import { useState } from 'react'
import { addDays, fmt, today, weekday } from '../lib/dates.ts'
import { listTurn } from '../lib/lists.ts'
import { nest } from '../lib/nest.ts'
import { leadMoment, starts } from '../lib/occurrences.ts'
import { MAX, parse, period, write, type Rule, type Unit } from '../lib/repeat.ts'
import type { Data, Item, Lead, Repeat, Tag } from '../lib/types.ts'
import { nextColor } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import { LinkedLists } from './Lists.tsx'
import Sheet from './Sheet.tsx'

/** start: the turn that was tapped. priorId: open that prior instead of the whole item. fixed: no choice between event and to-do. */
export type Draft = { item: Item; isNew: boolean; start?: string; priorId?: string; fixed?: boolean }

// crypto.randomUUID needs https, so this also works on a phone testing over local wifi.
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}
export const blank = (kind: Item['kind'], date: string | null): Item => ({
  id: newId(), kind, title: '', notes: '', categoryId: null, personId: null, date, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [],
})
/** Priors that events often need, one tap away. */
const SUGGESTED: Pick<Lead, 'text' | 'amount' | 'unit'>[] = [{ text: 'Plan dogsitter', amount: 14, unit: 'days' }]
const REPEATS: [Repeat, string][] = [['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Every month'], ['yearly', 'Every year']]

export type ListTools = { data: Data; done: Set<string>; now: string; send: Send; openList: (id: string) => void }

export default function ItemSheet({ draft, lists, data, send, close }: { lists: ListTools; draft: Draft; data: Data; send: Send; close: () => void }) {
  const [it, setIt] = useState(draft.item)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const set = (p: Partial<Item>) => { setIt(x => ({ ...x, ...p })); setError('') }
  /** The name being typed for a new category, or null when that box is closed. */
  const [newCat, setNewCat] = useState<string | null>(null)
  /** The id of the item this to-do moves under when saved, '' while choosing, or null when not asked for. */
  const [into, setInto] = useState<string | null>(null)
  const event = it.kind === 'event'
  const now = today()
  const repeating = !draft.isNew && draft.item.repeat !== 'none'

  const from = draft.start && draft.start < now ? draft.start : now
  const rule = parse(it.repeat)
  const upcoming = !rule || !it.date ? [] : starts({ ...it, skips: [] }, from, addDays(from, Math.max(60, period(rule) * 9))).slice(0, period(rule) > 300 ? 3 : 8)

  // What this to-do can become a prior of: everything still to come, except itself.
  const canNest = !event && it.repeat === 'none' && !lists.done.has(`${it.id}#${it.date ?? ''}`)
  const parents = !canNest ? [] : data.items.filter(i => i.id !== it.id).map(i => ({ i, start: listTurn(i, null, lists.done, now) }))
    .filter((x): x is { i: Item; start: string } => x.start !== null).sort((a, b) => a.start.localeCompare(b.start) || a.i.title.localeCompare(b.i.title))
  const target = parents.find(x => x.i.id === into)

  async function run(body: Record<string, unknown>) {
    setBusy(true)
    const e = await send(body)
    if (e) { setError(e); setBusy(false) } else close()
  }
  /** Creates the typed category, or picks the existing one with that name. Returns its id, or null when it failed. */
  async function addCategory(): Promise<string | null> {
    const name = newCat!.trim()
    const same = data.categories.find(c => c.name.toLowerCase() === name.toLowerCase())
    const id = same?.id ?? newId()
    if (!same) {
      setBusy(true)
      const e = await send({ action: 'saveCategory', isNew: true, tag: { id, name, color: nextColor(data.categories) } })
      setBusy(false)
      if (e) { setError(e); return null }
    }
    set({ categoryId: id }); setNewCat(null)
    return id
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!it.title.trim()) return setError('Give it a name first.')
    if (event && !it.date) return setError('Pick a date for this event.')
    // Someone who types a new category and goes straight to Save means to use it.
    const categoryId = newCat?.trim() ? await addCategory() : it.categoryId
    if (newCat?.trim() && !categoryId) return
    // Without a date there is nothing to count back from, as the form already shows.
    const leads = it.date ? it.leads : it.leads.map(l => ({ ...l, amount: 0, unit: 'none' as const }))
    const body = { action: 'save', item: { ...it, categoryId, leads }, isNew: draft.isNew }
    if (!target) return run(body)
    setBusy(true)
    const failed = await send(body)
    if (failed) { setError(failed); setBusy(false) } else run({ action: 'nest', id: it.id, parentId: target.i.id, start: target.start })
  }
  const setLead = (id: string, p: Partial<Lead>) => set({ leads: it.leads.map(l => (l.id === id ? { ...l, ...p } : l)) })
  const addLead = () => set({ leads: [...it.leads, { id: newId().slice(0, 8), text: '', personId: null, ...(!it.date ? { amount: 0, unit: 'none' } : it.time ? { amount: 24, unit: 'hours' } : { amount: 1, unit: 'days' }) } as Lead] })

  return (
    <Sheet title={`${draft.isNew ? 'New' : 'Edit'} ${event ? 'event' : 'to-do'}`} close={close}>
      <form onSubmit={save} noValidate>
        {draft.isNew && !draft.fixed && <div className="switch" role="group" aria-label="What do you want to add?">
          <button type="button" aria-pressed={event} onClick={() => { set({ kind: 'event', date: it.date ?? now, categoryId: null }); setNewCat(null) }}>Event</button>
          <button type="button" aria-pressed={!event} onClick={() => set({ kind: 'todo', endDate: null, endTime: null })}>To-do</button>
        </div>}
        <input className="name" data-focus={draft.isNew || undefined} value={it.title} maxLength={200} onChange={e => set({ title: e.target.value })} placeholder={event ? 'What is happening?' : 'What needs doing?'} aria-label="Name" />
        <div className="chips" role="group" aria-label="Date">
          {!event && <Chip on={!it.date} onClick={() => set({ date: null, time: null, repeat: 'none' })}>Any time</Chip>}
          <Chip on={it.date === now} onClick={() => set({ date: now, endDate: null })}>Today</Chip>
          <Chip on={it.date === addDays(now, 1)} onClick={() => set({ date: addDays(now, 1), endDate: null })}>Tomorrow</Chip>
        </div>
        <div className="pair">
          <label>Date<input type="date" value={it.date ?? ''} onChange={e => { const d = e.target.value || null; set({ date: d, endDate: d && it.endDate && it.endDate > d ? it.endDate : null }) }} /></label>
          {it.date && <label>Time<input type="time" value={it.time ?? ''} onChange={e => set({ time: e.target.value || null, endTime: e.target.value ? it.endTime : null })} /></label>}
        </div>
        {event && it.date && <div className="pair">
          <label>Last day<input type="date" min={it.date} value={it.endDate ?? it.date} onChange={e => set({ endDate: e.target.value > it.date! ? e.target.value : null })} /></label>
          {it.time && <label>Ends at<input type="time" value={it.endTime ?? ''} onChange={e => set({ endTime: e.target.value || null })} /></label>}
        </div>}
        {!event && <Pick label="Category" tags={data.categories} value={it.categoryId} none="None" onPick={categoryId => { set({ categoryId }); setNewCat(null) }}>
          {newCat === null ? <button type="button" className="chip new" onClick={() => setNewCat('')}>+ New category</button> : <div className="newcat">
            <input autoFocus data-own-enter value={newCat} maxLength={40} placeholder="Name of the category" aria-label="Name of the new category" onChange={e => setNewCat(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (newCat.trim() && !busy) addCategory() } }} />
            <button type="button" className="link" disabled={busy} onClick={() => newCat.trim() ? addCategory() : setNewCat(null)}>{newCat.trim() ? 'Create' : 'Cancel'}</button>
          </div>}
        </Pick>}
        <Pick label="For" tags={data.people} value={it.personId} none="Unassigned" onPick={personId => set({ personId })} />
        {it.date && <div className="repeat">
          <label>Repeat<select value={it.repeat.startsWith('every:') ? 'custom' : it.repeat} onChange={e => set({ repeat: e.target.value === 'custom' ? 'every:6:weeks' : e.target.value })}>
            {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="custom">Custom…</option>
          </select></label>
          {it.repeat.startsWith('every:') && <CustomRepeat date={it.date} repeat={it.repeat} set={repeat => set({ repeat })} />}
        </div>}
        {!draft.isNew && upcoming.length > 0 && <fieldset><legend>Skip a time</legend>
          <div className="chips">{upcoming.map(d => <button key={d} type="button" className="chip skip" aria-pressed={it.skips.includes(d)} onClick={() => set({ skips: it.skips.includes(d) ? it.skips.filter(x => x !== d) : [...it.skips, d] })}>{fmt(d, { day: 'numeric', month: 'short' })}</button>)}</div>
          <p className="explain">{it.skips.some(d => upcoming.includes(d)) ? 'Crossed-out dates are skipped, with their priors. Tap again to bring one back.' : 'Away for a while? Tap the dates to skip.'}</p>
        </fieldset>}
        <fieldset><legend>Priors</legend>
          {!it.leads.length && <p className="explain">Something that has to happen first, with or without a date.</p>}
          {it.leads.map((l, n) => <div className="prior" key={l.id} role="group" aria-label={`Prior ${n + 1}`}>
            <PriorFields lead={l} date={it.date} time={it.time} people={data.people} focus={!l.text && !draft.item.leads.some(x => x.id === l.id)} set={p => setLead(l.id, p)}>
              <button type="button" className="link red" onClick={() => set({ leads: it.leads.filter(x => x.id !== l.id) })}>Remove</button>
            </PriorFields>
          </div>)}
          <div className="chips">
            <button type="button" className="chip new" onClick={addLead}>+ Add a prior</button>
            {event && SUGGESTED.filter(s => !it.leads.some(l => l.text.trim().toLowerCase() === s.text.toLowerCase())).map(s =>
              <button type="button" key={s.text} className="chip new" onClick={() => set({ leads: [...it.leads, { ...s, id: newId().slice(0, 8), personId: null }] })}>+ {s.text}</button>)}
            {parents.length > 0 && into === null && <button type="button" className="chip new" onClick={() => setInto('')}>+ Add as prior</button>}
          </div>
          {parents.length > 0 && into !== null && <div className="prior">
            <label>Add as prior to
              <select autoFocus value={target ? into : ''} onChange={e => { setInto(e.target.value); setError('') }}>
                <option value="">Choose a to-do or event</option>
                {([['Events', parents.filter(x => x.i.kind === 'event')], ['To-dos with a date', parents.filter(x => x.i.kind === 'todo' && x.start)], ['To-dos without a date', parents.filter(x => x.i.kind === 'todo' && !x.start)]] as const).map(([label, list]) =>
                  list.length > 0 && <optgroup key={label} label={label}>{list.map(({ i, start }) => <option key={i.id} value={i.id}>{i.title}{start && ` (${fmt(start, { weekday: 'short', day: 'numeric', month: 'short' })})`}</option>)}</optgroup>)}
              </select>
            </label>
            {target && <p className="explain">{nestHint(it, target.i, target.start, lists.done)}</p>}
            <button type="button" className="link" onClick={() => setInto(null)}>Cancel</button>
          </div>}
        </fieldset>
        {!draft.isNew && <LinkedLists {...lists} item={draft.item} leadId={null} start={draft.start ?? ''} />}
        <label>Notes<textarea rows={2} value={it.notes} maxLength={4000} onChange={e => set({ notes: e.target.value })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{target ? 'Add as prior' : draft.isNew ? 'Add' : 'Save'}</button>
        {!draft.isNew && <div className="danger">
          <button type="button" className="link red" disabled={busy} onClick={() => sure ? run({ action: 'delete', id: it.id }) : setSure(true)}>{sure ? (repeating ? 'Yes, delete every repeat' : 'Yes, delete it') : 'Delete'}</button>
        </div>}
      </form>
    </Sheet>
  )
}
/** Says beforehand what moving a to-do under another item does. */
function nestHint(todo: Item, parent: Item, start: string, done: Set<string>) {
  try {
    const { parent: p, ids } = nest({ ...todo, title: todo.title || 'This' }, parent, start, done, newId)
    const lead = p.leads.find(l => l.id === ids[''])!, at = leadMoment(start, parent.time, lead)
    const when = at.day ? `${lead.amount} ${lead.unit === 'days' ? (lead.amount === 1 ? 'day' : 'days') : lead.amount === 1 ? 'hour' : 'hours'} before, on ${fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })}${at.time ? ` at ${at.time}` : ''}` : 'any time before'
    return [`It moves under ${parent.title}: ${when}.`, Object.keys(ids).length > 1 && 'Its own priors move along.', todo.notes && 'Its notes move to the notes there.', parent.repeat !== 'none' && `${parent.title} repeats, so this comes back every time.`].filter(Boolean).join(' ')
  } catch (e) { return (e as Error).message }
}
/** "Every 6 weeks", with a choice of weekdays when it counts in weeks. */
function CustomRepeat({ date, repeat, set }: { date: string; repeat: string; set: (r: string) => void }) {
  // Kept apart from the pattern itself, so the number can be empty for a moment while typing.
  const [, n, unit, days] = repeat.split(':') as [string, string, Unit, string?]
  const rule: Rule = { n: Number(n), unit, days: days ? days.split(',').map(Number) : [] }
  const chosen = rule.days.length ? rule.days : [weekday(date)]
  const valid = parse(repeat)
  const next = valid ? starts({ ...blank('todo', date), repeat }, date, addDays(date, period(valid) * 4 + 7)).slice(0, 3) : []
  const flip = (d: number) => { const to = chosen.includes(d) ? chosen.filter(x => x !== d) : [...chosen, d]; if (to.length) set(write({ ...rule, days: to })) }
  return (
    <div className="custom" role="group" aria-label="Custom repeat">
      <div className="every"><span>Every</span>
        <input type="number" inputMode="numeric" min={1} max={MAX[unit]} value={rule.n || ''} aria-label="How many" onChange={e => set(write({ ...rule, n: Math.trunc(Math.abs(Number(e.target.value))) || 0 }))} />
        <select value={unit} aria-label="Days, weeks, months or years" onChange={e => set(write({ ...rule, unit: e.target.value as Unit, days: [] }))}>
          {(['days', 'weeks', 'months', 'years'] as const).map(u => <option key={u} value={u}>{rule.n === 1 ? u.slice(0, -1) : u}</option>)}
        </select>
      </div>
      {unit === 'weeks' && <div className="weekdays" role="group" aria-label="On these days">
        {[1, 2, 3, 4, 5, 6, 7].map(d => <button key={d} type="button" aria-pressed={chosen.includes(d)} aria-label={fmt(addDays('2026-12-27', d), { weekday: 'long' })} onClick={() => flip(d)}>{fmt(addDays('2026-12-27', d), { weekday: 'short' })}</button>)}
      </div>}
      <p className="explain">{next.length ? `Next: ${next.map(d => fmt(d, { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== date.slice(0, 4) && { year: 'numeric' }) })).join(' / ')}` : `Fill in a number from 1 to ${MAX[unit]}.`}</p>
    </div>
  )
}
export function PriorFields({ lead: l, date, time, people, focus, set, children }: { lead: Lead; date: string | null; time: string | null; people: Tag[]; focus?: boolean; set: (p: Partial<Lead>) => void; children?: React.ReactNode }) {
  const at = date && l.amount > 0 ? leadMoment(date, time, l) : null
  return <>
    <input autoFocus={focus} value={l.text} maxLength={200} placeholder="What has to happen first?" aria-label="What has to happen first?" onChange={e => set({ text: e.target.value })} />
    {date ? <div className="when" data-loose={l.unit === 'none'}>
      {l.unit !== 'none' && <input type="number" inputMode="numeric" min={1} max={l.unit === 'hours' ? 720 : 365} value={l.amount || ''} aria-label="How long before" onChange={e => set({ amount: Math.trunc(Number(e.target.value)) || 0 })} />}
      <select value={l.unit} aria-label="Hours, days or any time" onChange={e => { const unit = e.target.value as Lead['unit']; set({ unit, amount: unit === 'none' ? 0 : l.amount || (unit === 'hours' ? 24 : 1) }) }}>
        {(time || l.unit === 'hours') && <option value="hours">{l.amount === 1 ? 'hour' : 'hours'}</option>}
        <option value="days">{l.amount === 1 ? 'day' : 'days'}</option>
        <option value="none">Any time</option>
      </select>
      <span>before{at?.day && <b>{fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })}{at.time && ` ${at.time}`}</b>}</span>
    </div> : null}
    <div className="chips">
      <Chip on={!l.personId} onClick={() => set({ personId: null })}>Same person</Chip>
      {people.map(p => <Chip key={p.id} on={l.personId === p.id} onClick={() => set({ personId: p.id })}><i className={`c-${p.color}`} aria-hidden />{p.name}</Chip>)}
      {children}
    </div>
  </>
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>
}
function Pick({ label, tags, value, none, onPick, children }: { children?: React.ReactNode; label: string; tags: Tag[]; value: string | null; none: string; onPick: (id: string | null) => void }) {
  return <fieldset><legend>{label}</legend><div className="chips">
    <Chip on={!value} onClick={() => onPick(null)}>{none}</Chip>
    {tags.map(t => <Chip key={t.id} on={value === t.id} onClick={() => onPick(t.id)}><i className={`c-${t.color}`} aria-hidden />{t.name}</Chip>)}
    {children}
  </div></fieldset>
}
