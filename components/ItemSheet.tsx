'use client'
import { useState } from 'react'
import { addDays, fmt, today, weekday } from '../lib/dates.ts'
import { nest } from '../lib/nest.ts'
import { leadMoment, starts } from '../lib/occurrences.ts'
import { place } from '../lib/place.ts'
import { MAX, parse, period, write, type Rule, type Unit } from '../lib/repeat.ts'
import { STATUSES, type Data, type Follow, type Item, type Lead, type Repeat, type Tag } from '../lib/types.ts'
import { nextColor } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import { Switch } from './Filters.tsx'
import { FollowSteps, newFollow, next } from './Follow.tsx'
import { createList, LinkedLists, NewLists, type NewLink } from './Lists.tsx'
import Picker from './Picker.tsx'
import Sheet from './Sheet.tsx'
import StatusIcon from './StatusIcon.tsx'

/** start: the turn that was tapped. priorId, followId: open that prior or posterior instead of the whole item. intro: why this form opened by itself. fixed: no choice between event and to-do. */
export type Draft = { item: Item; isNew: boolean; start?: string; priorId?: string; followId?: string; fixed?: boolean; intro?: string }

// crypto.randomUUID needs https, so this also works on a phone testing over local wifi.
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}
export const blank = (kind: Item['kind'], date: string | null): Item => ({
  id: newId(), kind, title: '', notes: '', place: '', categoryId: null, personId: null, date, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open',
})
/** Priors that events often need, one tap away. */
const SUGGESTED: Pick<Lead, 'text' | 'amount' | 'unit'>[] = [{ text: 'Plan dogsitter', amount: 14, unit: 'days' }]
const REPEATS: [Repeat, string][] = [['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Every month'], ['yearly', 'Every year']]

export type ListTools = { data: Data; done: Set<string>; now: string; send: Send; openList: (id: string) => void; tick: (i: Item, key: string, on: boolean) => Promise<string | null> }

export default function ItemSheet({ draft, lists, data, send, close }: { lists: ListTools; draft: Draft; data: Data; send: Send; close: () => void }) {
  const [it, setIt] = useState(draft.item)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const set = (p: Partial<Item>) => { setIt(x => ({ ...x, ...p })); setError('') }
  /** The name being typed for a new category, or null when that box is closed. */
  const [newCat, setNewCat] = useState<string | null>(null)
  /** What this moves under when saved, which turn of it, and on which side. */
  const [into, setInto] = useState<{ id: string; start: string; as: 'prior' | 'after' } | null>(null)
  /** Lists to link once a new item is saved, since it does not exist before that. */
  const [links, setLinks] = useState<NewLink[]>([])
  // Closed is the tick of this turn. It is set apart from the status, so that reopening gives the old status back.
  const turn = (i: Item) => (i.repeat === 'none' || !i.date ? i.date ?? '' : draft.start ?? i.date)
  const [closed, setClosed] = useState(!draft.isNew && lists.done.has(`${draft.item.id}#${turn(draft.item)}`))
  const mode = it.deadline ? 'range' : it.date ? 'day' : 'any'
  const [picking, setPicking] = useState<'prior' | 'after' | null>(null)
  const event = it.kind === 'event'
  const now = today()
  const repeating = !draft.isNew && draft.item.repeat !== 'none'

  const from = draft.start && draft.start < now ? draft.start : now
  const rule = parse(it.repeat)
  const upcoming = !rule || !it.date ? [] : starts({ ...it, skips: [] }, from, addDays(from, Math.max(60, period(rule) * 9))).slice(0, period(rule) > 300 ? 3 : 8)

  const canMove = it.repeat === 'none' && !lists.done.has(`${it.id}#${it.date ?? ''}`) && data.items.some(i => i.id !== it.id)
  const canNest = canMove && !event && !it.follows.length
  const under = canMove && into && (into.as === 'after' || canNest) ? data.items.find(i => i.id === into.id) : undefined
  const target = under && into ? { i: under, start: into.start, as: into.as } : null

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
    if (it.deadline && !it.date) return setError('Pick a deadline first.')
    if (it.deadline && it.startDate && it.startDate > it.date!) return setError('The start must be before the deadline.')
    // Someone who types a new category and goes straight to Save means to use it.
    const categoryId = newCat?.trim() ? await addCategory() : it.categoryId
    if (newCat?.trim() && !categoryId) return
    // Without a date there is nothing to count back from, as the form already shows.
    const leads = it.date ? it.leads : it.leads.map(l => ({ ...l, amount: 0, unit: 'none' as const }))
    const body = { action: 'save', item: { ...it, categoryId, leads }, isNew: draft.isNew }
    const key = turn(body.item), tick = !event && !draft.isNew && closed !== lists.done.has(`${it.id}#${key}`)
    setBusy(true)
    let failed = await send(body)
    if (!failed && draft.isNew) for (const l of links) {
      const loose = data.lists.find(x => x.id === l.id)
      failed ??= loose ? await send({ action: 'saveList', list: { ...loose, itemId: it.id, leadId: null } }) : await createList(send, l.name, it.id).saved
    }
    if (!failed && target) failed = await send(target.as === 'prior' ? { action: 'nest', id: it.id, parentId: target.i.id, start: target.start } : { action: 'nestAfter', id: it.id, parentId: target.i.id, since: now })
    if (failed) { setError(failed); return setBusy(false) }
    // Closing comes first: the tick may open the form of a posterior.
    close()
    if (tick) lists.tick(body.item, key, closed)
  }
  const setFollow = (id: string, to: Follow) => set({ follows: it.follows.map(f => (f.id === id ? to : f)) })
  const setLead = (id: string, p: Partial<Lead>) => set({ leads: it.leads.map(l => (l.id === id ? { ...l, ...p } : l)) })
  const addLead = () => set({ leads: [...it.leads, { id: newId().slice(0, 8), text: '', personId: null, ...(!it.date ? { amount: 0, unit: 'none' } : it.time ? { amount: 24, unit: 'hours' } : { amount: 1, unit: 'days' }) } as Lead] })

  return (
    <Sheet title={`${draft.isNew || draft.intro ? 'New' : 'Edit'} ${event ? 'event' : 'to-do'}`} close={close}>
      <form onSubmit={save} noValidate>
        {draft.intro && <p className="explain">{draft.intro}</p>}
        {draft.isNew && !draft.fixed && <div className="switch" role="group" aria-label="What do you want to add?">
          <button type="button" aria-pressed={event} onClick={() => { set({ kind: 'event', date: it.date ?? now, categoryId: null, deadline: false, startDate: null, status: 'open' }); setNewCat(null) }}>Event</button>
          <button type="button" aria-pressed={!event} onClick={() => set({ kind: 'todo', endDate: null, endTime: null })}>To-do</button>
        </div>}
        <input className="name" data-focus={draft.isNew || undefined} value={it.title} maxLength={200} onChange={e => set({ title: e.target.value })} placeholder={event ? 'What is happening?' : 'What needs doing?'} aria-label="Name" />
        {!event && <Switch label="When" value={mode} options={[['any', 'Any time'], ['day', 'One day'], ['range', 'Deadline']]} onPick={m => set(
          m === 'any' ? { date: null, time: null, repeat: 'none', deadline: false, startDate: null } : m === 'day' ? { date: it.date ?? now, deadline: false, startDate: null } : { deadline: true })} />}
        {mode === 'range' && <div className="pair">
          <label>Start, if you like<input type="date" max={it.date ?? undefined} value={it.startDate ?? ''} onChange={e => set({ startDate: e.target.value || null })} /></label>
          <label>Deadline<input type="date" min={it.startDate ?? undefined} value={it.date ?? ''} onChange={e => set({ date: e.target.value || null })} /></label>
        </div>}
        {mode === 'range' && it.date && <div className="pair"><label>Deadline time<input type="time" value={it.time ?? ''} onChange={e => set({ time: e.target.value || null })} /></label></div>}
        {(event || mode === 'day') && <><div className="chips" role="group" aria-label="Date">
          <Chip on={it.date === now} onClick={() => set({ date: now, endDate: null })}>Today</Chip>
          <Chip on={it.date === addDays(now, 1)} onClick={() => set({ date: addDays(now, 1), endDate: null })}>Tomorrow</Chip>
        </div>
        <div className="pair">
          <label>Date<input type="date" value={it.date ?? ''} onChange={e => { const d = e.target.value || null; set({ date: d, endDate: d && it.endDate && it.endDate > d ? it.endDate : null }) }} /></label>
          {it.date && <label>Time<input type="time" value={it.time ?? ''} onChange={e => set({ time: e.target.value || null, endTime: e.target.value ? it.endTime : null })} /></label>}
        </div></>}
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
        {!event && <fieldset><legend>Status</legend><div className="chips">
          {STATUSES.map(s => <Chip key={s.id} on={!closed && it.status === s.id} onClick={() => { set({ status: s.id }); setClosed(false) }}><StatusIcon status={s.id} />{s.name}</Chip>)}
          {!draft.isNew && <Chip on={closed} onClick={() => setClosed(true)}><StatusIcon status="closed" />Closed</Chip>}
        </div></fieldset>}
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
            {canNest && !target && <button type="button" className="chip new" onClick={() => setPicking('prior')}>+ Add as prior</button>}
          </div>
          {target?.as === 'prior' && <Under text="Prior to" title={target.i.title} hint={nestHint(it, target.i, target.start, lists.done)} change={() => setPicking('prior')} cancel={() => setInto(null)} />}
        </fieldset>
        <fieldset><legend>Posteriors</legend>
          {!it.follows.length && <p className="explain">{event ? 'Something that comes after this event.' : 'What this turns into when it is done, like the appointment you are planning.'}</p>}
          {it.follows.map((f, n) => <div className="prior" key={f.id} role="group" aria-label={`Posterior ${n + 1}`}>
            <FollowSteps follow={f} parentIsEvent={event} people={data.people} focus={!f.text && !draft.item.follows.some(x => x.id === f.id)} set={to => setFollow(f.id, to)}>
              <button type="button" className="link red" onClick={() => set({ follows: it.follows.flatMap(x => (x.id === f.id ? next(x) : [x])) })}>Remove</button>
            </FollowSteps>
          </div>)}
          <div className="chips">
            <button type="button" className="chip new" onClick={() => set({ follows: [...it.follows, newFollow(newId(), now)] })}>+ Add a posterior</button>
            {canMove && !target && <button type="button" className="chip new" onClick={() => setPicking('after')}>+ Add as posterior</button>}
          </div>
          {target?.as === 'after' && <Under text="Comes after" title={target.i.title} change={() => setPicking('after')} cancel={() => setInto(null)}
            hint={`It waits under ${target.i.title}${it.date ? ' and loses its date' : ''}. When that is ${target.i.kind === 'event' ? 'over' : 'done'}, you pick the date.${target.i.repeat !== 'none' ? ' That repeats, so this comes after it every time.' : ''}`} />}
        </fieldset>
        {draft.isNew ? <NewLists data={data} links={links} setLinks={setLinks} /> : <LinkedLists {...lists} item={draft.item} leadId={null} start={draft.start ?? ''} />}
        <PlaceField value={it.place} set={place => set({ place })} />
        <label>Notes<textarea rows={2} value={it.notes} maxLength={4000} onChange={e => set({ notes: e.target.value })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{target ? `Add as ${target.as === 'prior' ? 'prior' : 'posterior'}` : draft.isNew || draft.intro ? 'Add' : 'Save'}</button>
        {!draft.isNew && <div className="danger">
          <button type="button" className="link red" disabled={busy} onClick={() => sure ? run({ action: 'delete', id: it.id }) : setSure(true)}>{sure ? (repeating ? 'Yes, delete every repeat' : 'Yes, delete it') : 'Delete'}</button>
        </div>}
      </form>
      {picking && <Picker data={data} done={lists.done} now={now} title={picking === 'prior' ? 'Add as prior to' : 'Add as posterior of'} without={it.id} close={() => setPicking(null)} onPick={x => { setInto({ id: x.itemId, start: x.start, as: picking }); setError('') }} />}
    </Sheet>
  )
}
/** A location to type, or to find in Google Maps and bring back as a copied link. */
function PlaceField({ value, set }: { value: string; set: (v: string) => void }) {
  const [hint, setHint] = useState('')
  const found = place(value), linked = /https?:\/\//i.test(value)
  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) return setHint('Nothing is copied yet. In Google Maps, tap Share and then Copy link.')
      // What was typed stays as the name in front of a bare link.
      const name = value.replace(/https?:\/\/\S+/gi, '').trim()
      set((/^https?:\/\/\S+$/i.test(text) && name ? `${name} ${text}` : text).slice(0, 1000)); setHint('')
    } catch { setHint('Pasting is not allowed here. Hold the field and choose Paste instead.') }
  }
  return <div>
    <label>Location<input value={value} maxLength={1000} onChange={e => { set(e.target.value); setHint('') }} placeholder="Address, name or Google Maps link" autoComplete="off" /></label>
    <div className="placelinks">
      <a className="link maplink" href={found?.url ?? 'https://www.google.com/maps'} target="_blank" rel="noreferrer">{linked ? 'Open link' : 'Find in Google Maps'}</a>
      <button type="button" className="link" onClick={paste}>Paste link</button>
    </div>
    {hint && <p className="explain" role="status">{hint}</p>}
  </div>
}
function Under({ text, title, hint, change, cancel }: { text: string; title: string; hint: string; change: () => void; cancel: () => void }) {
  return <div className="prior">
    <div className="linkedto"><span>{text} <b>{title}</b></span>
      <button type="button" className="link" onClick={change}>Change</button>
      <button type="button" className="link red" onClick={cancel}>Cancel</button></div>
    <p className="explain">{hint}</p>
  </div>
}
/** Says beforehand what moving a to-do under another item does. */
function nestHint(todo: Item, parent: Item, start: string, done: Set<string>) {
  try {
    const { parent: p, ids } = nest({ ...todo, title: todo.title || 'This' }, parent, start, done, newId)
    const lead = p.leads.find(l => l.id === ids[''])!, at = leadMoment(start, parent.time, lead)
    const when = at.day ? `${lead.amount} ${lead.unit === 'days' ? (lead.amount === 1 ? 'day' : 'days') : lead.amount === 1 ? 'hour' : 'hours'} before, on ${fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })}${at.time ? ` at ${at.time}` : ''}` : 'any time before'
    return [`It moves under ${parent.title}: ${when}.`, Object.keys(ids).length > 1 && 'Its own priors move along.', (todo.notes || todo.place) && 'Its notes and location move to the notes there.', parent.repeat !== 'none' && `${parent.title} repeats, so this comes back every time.`].filter(Boolean).join(' ')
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
