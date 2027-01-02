'use client'
import { canGo } from '../lib/car.ts'
import { Enough } from './Car.tsx'
import { alike, Lock, ONLY, other } from './Private.tsx'
import TimeInput from './TimeInput.tsx'
import { useState } from 'react'
import { addDays, diffDays, fmt, today, weekday } from '../lib/dates.ts'
import { nextBirthday, partyOf, partyTitle, saturdayAfter } from '../lib/birthdays.ts'
import { candidates, guess, teach } from '../lib/guess.ts'
import { firstTurn, usualStatus } from '../lib/kinds.ts'
import { nest } from '../lib/nest.ts'
import { leadMoment, starts } from '../lib/occurrences.ts'
import { canRestart } from '../lib/late.ts'
import { leadOf, missing, onDays, usualFor, type Planned } from '../lib/usual.ts'
import { MAX, parse, period, write, type Rule, type Unit } from '../lib/repeat.ts'
import { GOING, BOTH, STATUSES, TYPE_NAMES, type Data, type End, type EventType, type Extra, type Follow, type Item, type Lead, type Repeat, type Spot, type Tag } from '../lib/types.ts'
import { MAX_LEADS, nextColor } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import { bundleOf, partsOf } from '../lib/bundle.ts'
import { BundleField } from './Bundle.tsx'
import { DetailsField } from './Details.tsx'
import { LeaveField, loadUsual, RemindField } from './Remind.tsx'
import { Switch } from './Filters.tsx'
import { FollowSteps, newFollow, next } from './Follow.tsx'
import { createList, LinkedLists, NewLists, type NewLink } from './Lists.tsx'
import Picker from './Picker.tsx'
import { PlaceField } from './Places.tsx'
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
  id: newId(), kind, title: '', notes: '', place: '', extras: [], categoryId: null, personId: null, date, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open',
})
/** Makes the checklists that go with the standard priors of a trip. */
export async function sendChecklists(send: Send, trip: Item, made: { u: Planned; lead: Lead }[]) {
  for (const { u, lead } of made) if (u.list) {
    const list = { id: newId(), name: `${u.list.name}: ${trip.title.trim()}`.slice(0, 60), kind: 'checklist' as const, itemId: trip.id, leadId: lead.id }, entries = u.list.entries.map(text => ({ id: newId(), text }))
    const failed = await send({ action: 'saveList', isNew: true, list, entries })
    if (failed) return failed
  }
  return null
}
/** Priors that events often need, one tap away. */
const suggested = (type?: EventType | null): Pick<Lead, 'text' | 'amount' | 'unit'>[] => [type === 'birthday' ? { text: 'Buy a present', amount: 7, unit: 'days' } : { text: 'Plan dogsitter', amount: 14, unit: 'days' }]
const REPEATS: [Repeat, string][] = [['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Every month'], ['yearly', 'Every year']]

const ENDS: [Exclude<End, ''>, string][] = [['closed', 'Closed'], ['skipped', 'Skipped']]
/** Whether a turn is closed, skipped or still open. */
export const endOf = (data: Data, done: Set<string>, id: string, key: string): End => (!done.has(`${id}#${key}`) ? '' : data.done.find(d => d.itemId === id && d.key === key)?.skipped ?? !data.done.some(d => d.itemId === id && d.key === key) ? 'skipped' : 'closed')
export type ListTools = { data: Data; done: Set<string>; now: string; send: Send; openList: (id: string) => void; tick: (i: Item, key: string, on: boolean, skipped?: boolean) => Promise<string | null> }

export default function ItemSheet({ draft, lists, data, send, skip, close, openItem }: { skip: (i: Item, date: string, on?: boolean) => Promise<string | null>; lists: ListTools; draft: Draft; data: Data; send: Send; close: () => void; openItem: (i: Item) => void }) {
  const [it, setIt] = useState(draft.item)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const set = (p: Partial<Item>) => {
    setIt(x => {
      const y = { ...x, ...p }
      // Starting or stopping to repeat takes the usual status along, unless someone chose another one.
      return p.status === undefined && x.status === usualStatus(x) ? { ...y, status: usualStatus(y) } : y
    })
    setError('')
  }
  /** The name being typed for a new category, or null when that box is closed. */
  const [newCat, setNewCat] = useState<string | null>(null)
  /** Priors that show everything they have, instead of only the basics. */
  const [fuller, setFuller] = useState<string[]>([])
  /** What this moves under when saved, which turn of it, and on which side. */
  const [into, setInto] = useState<{ id: string; start: string; as: 'prior' | 'after' } | null>(null)
  /** Lists to link once a new item is saved, since it does not exist before that. */
  const [links, setLinks] = useState<NewLink[]>([])
  // Closed is the tick of this turn. It is set apart from the status, so that reopening gives the old status back.
  const turn = (i: Item) => (i.repeat === 'none' || !i.date ? i.date ?? '' : draft.start ?? i.date)
  const ended = (key: string): End => endOf(data, lists.done, draft.item.id, key)
  const [closed, setClosed] = useState<End>(draft.isNew ? '' : ended(turn(draft.item)))
  const mode = it.deadline ? 'range' : it.date ? 'day' : 'any'
  const [picking, setPicking] = useState<'prior' | 'after' | null>(null)
  const event = it.kind === 'event'
  const now = today()
  // The words of the categories choose one while typing, until someone picks a category by hand.
  const [byHand, setByHand] = useState(!draft.isNew || !!draft.item.categoryId)
  const hit = guess(it.title, data.categories)
  const guessed = !byHand && !event && hit && it.categoryId === hit.id ? hit : null
  const setTitle = (title: string) => set({ title, ...(!byHand && !event && { categoryId: guess(title, data.categories)?.id ?? null }) })
  const [picked, setPicked] = useState(false)
  const projects = it.only ? [] : (data.projects ?? []).filter(p => it.projectId === p.id || !p.finished)
  const learn = picked && !event && it.categoryId && hit?.id !== it.categoryId ? candidates(it.title) : []
  const birthday = event && it.type === 'birthday', holiday = event && it.type === 'holiday'
  const setType = (v: string) => set(v === 'birthday' ? { projectId: null, type: 'birthday', repeat: 'yearly', endDate: null, skips: [] } : { ...(v && { projectId: null }), type: v === 'holiday' ? v : null, ...(v === 'holiday' && !draft.item.place && { place: '' }), ...(v === 'holiday' && draft.isNew && !it.personId && { personId: BOTH }), ...((v === 'holiday' || birthday) && { repeat: 'none', skips: [] }) })
  /** What only the other kind has, kept until saving so that switching back and forth loses nothing. */
  const [kept, setKept] = useState<Partial<Item>>({})
  const turnInto = (kind: Item['kind']) => {
    if (kind === it.kind) return
    const { endDate, endTime, type, repeat, skips, categoryId, deadline, startDate, status } = it
    if (kind === 'todo') {
      set({ kind, endDate: null, endTime: null, type: null, ...(birthday && { repeat: 'none', skips: [] }), ...(!it.categoryId && { categoryId: hit?.id ?? null }), ...kept })
      setKept({ endDate, endTime, type, ...(birthday && { repeat, skips }) })
    } else {
      set({ kind, date: it.date ?? now, categoryId: null, deadline: false, startDate: null, status: 'open', ...kept })
      setKept({ categoryId, deadline, startDate, status })
      setNewCat(null); setInto(null)
    }
  }
  const was = draft.item
  const lost = draft.isNew || was.kind === it.kind ? [] : (event
    ? [was.categoryId && 'category', was.status !== usualStatus(was) && 'status', was.deadline && 'deadline']
    : [was.endDate && 'last day', was.endTime && 'end time', was.type === 'birthday' && 'birthday', was.type === 'holiday' && 'trip']).filter(x => !!x) as string[]
  /** The celebration that is there already, and the one that is being planned in this form. */
  const has = birthday ? partyOf(data, it.id) : undefined
  const [party, setParty] = useState<{ date: string; time: string } | null>(null)
  /** Nothing new goes on a day that is over. What is there already can stay; a birthday starts in the past anyway. */
  const past = !birthday && !!it.date && it.date < now && (draft.isNew || it.date !== was.date || was.type === 'birthday')
  const turnsOn = birthday ? nextBirthday(it, now, it.date === draft.item.date ? draft.start : undefined) : ''
  const celebrates = it.partyOf ? data.items.find(i => i.id === it.partyOf) : undefined
  const repeating = !draft.isNew && draft.item.repeat !== 'none'

  // One time of something that repeats can be skipped from here; the ones that are skipped can be brought back.
  const live = data.items.find(i => i.id === it.id)
  const thisTime = repeating && !was.type && draft.start && live && !live.skips.includes(draft.start) && !lists.done.has(`${it.id}#${draft.start}`) ? draft.start : null
  // A to-do keeps a skipped time as one that is over; for an event, and in earlier versions, that date is simply left out.
  const jumped = repeating && live && !event ? data.done.filter(d => d.itemId === it.id && d.skipped && d.key >= now && !d.key.includes('|')).map(d => d.key) : []
  const skipped = repeating && live ? [...live.skips.filter(d => d >= now), ...jumped].sort() : []
  const skipIt = (d: string, on: boolean) => (on ? !event : jumped.includes(d)) ? lists.tick(was, d, on, on) : skip(was, d, on)

  const holds = !draft.isNew && partsOf(data.items, it.id).length > 0
  const bundled = holds || (!draft.isNew && !!bundleOf(data.items, lists.done, data.items.find(i => i.id === it.id) ?? it))
  const canMove = !holds && !it.plans?.length && it.repeat === 'none' && !lists.done.has(`${it.id}#${it.date ?? ''}`) && data.items.some(i => i.id !== it.id)
  const canNest = canMove && !event && !it.follows.length
  const under = canMove && into && (into.as === 'after' || canNest) ? data.items.find(i => i.id === into.id) : undefined
  const target = under && into && (under.only ?? null) === (it.only ?? null) ? { i: under, start: into.start, as: into.as } : null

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
    set({ categoryId: id }); setNewCat(null); setByHand(true); setPicked(true)
    return id
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!it.title.trim()) return setError('Give it a name first.')
    if (event && !it.date) return setError('Pick a date for this event.')
    if (it.deadline && !it.date) return setError('Pick a deadline first.')
    if (it.deadline && it.startDate && it.startDate > it.date!) return setError('The start must be before the deadline.')
    if (past) return setError(`That ${it.deadline ? 'deadline' : 'day'} has already passed. Pick today or later.`)
    if (birthday && party && !has && party.date && party.date < now) return setError('The celebration is on a day that has passed. Pick today or later.')
    // Someone who types a new category and goes straight to Save means to use it.
    const categoryId = newCat?.trim() ? await addCategory() : it.categoryId
    if (newCat?.trim() && !categoryId) return
    const off = usual.find(u => wrong.has(u.id) && !without.includes(u.id))
    if (off) return setError(`Pick another day for “${off.text}”.`)
    // Without a date there is nothing to count back from, as the form already shows.
    const extra = missing(it, usual.filter(u => !without.includes(u.id))).slice(0, Math.max(0, MAX_LEADS - it.leads.length)).map(u => ({ u, lead: leadOf(u, newId().slice(0, 8), diffDays(now, it.date!)) }))
    const leads = it.date ? [...it.leads, ...extra.map(x => x.lead)] : it.leads.map(l => ({ ...l, amount: 0, unit: 'none' as const, deadline: undefined, run: undefined, time: undefined, remind: undefined, travel: undefined }))
    const body = { action: 'save', item: { ...it, skips: it.type || it.repeat === 'none' ? [] : live?.skips ?? it.skips, categoryId, leads, date: firstTurn(was, it, now) }, isNew: draft.isNew }
    const key = turn(body.item), tick = !event && !draft.isNew && closed !== ended(key)
    setBusy(true)
    let failed = await send(body)
    if (!failed && draft.isNew) for (const l of links) {
      const loose = data.lists.find(x => x.id === l.id)
      // Chosen before this became private, or the other way around.
      if (loose && !alike(loose, it)) continue
      failed ??= loose ? await send({ action: 'saveList', list: { ...loose, itemId: it.id, leadId: null } }) : await createList(send, l.name, it.id).saved
    }
    if (!failed) failed = await sendChecklists(send, it, extra)
    if (!failed && birthday && party && !has) failed = await send({ action: 'save', isNew: true, item: { ...blank('event', party.date || turnsOn), title: partyTitle(it.title), time: party.time || null, personId: it.personId, only: it.only ?? null, partyOf: it.id } })
    if (!failed && target) failed = await send(target.as === 'prior' ? { action: 'nest', id: it.id, parentId: target.i.id, start: target.start } : { action: 'nestAfter', id: it.id, parentId: target.i.id, since: now })
    if (failed) { setError(failed); return setBusy(false) }
    // Closing comes first: the tick may open the form of a posterior.
    close()
    if (tick) lists.tick(body.item, key, !!closed, closed === 'skipped')
  }
  // What every trip needs, as a list to untick from; they become priors when the trip is saved.
  const [without, setWithout] = useState<string[]>([])
  const [byDay, setByDay] = useState<Record<string, string>>({})
  const { planned: usual, wrong, first: soonest } = onDays(draft.isNew && holiday && it.date ? usualFor(it.date, now) : [], byDay, it.date ?? now, now)
  const dayName = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })
  const setFollow = (id: string, to: Follow) => set({ follows: it.follows.map(f => (f.id === id ? to : f)) })
  const setLead = (id: string, p: Partial<Lead>) => set({ leads: it.leads.map(l => (l.id === id ? { ...l, ...p } : l)) })
  const addLead = () => set({ leads: [...it.leads, { id: newId().slice(0, 8), text: '', personId: null, ...(!it.date ? { amount: 0, unit: 'none' } : it.time ? { amount: 24, unit: 'hours' } : { amount: 1, unit: 'days' }) } as Lead] })

  return (
    <Sheet title={`${draft.isNew || draft.intro ? 'New' : 'Edit'} ${event ? it.type ? TYPE_NAMES[it.type] : 'event' : 'to-do'}`} close={close}>
      <form onSubmit={save} noValidate>
        {draft.intro && <p className="explain">{draft.intro}</p>}
        {!draft.fixed && !draft.intro && !it.partyOf && !it.awaiting && !bundled && <div className="switch" role="group" aria-label={draft.isNew ? 'What do you want to add?' : 'What is this?'}>
          <button type="button" aria-pressed={event} onClick={() => turnInto('event')}>Event</button>
          <button type="button" aria-pressed={!event} onClick={() => turnInto('todo')}>To-do</button>
        </div>}
        {lost.length > 0 && <p className="explain">{event ? 'An event' : 'A to-do'} has no {new Intl.ListFormat('en', { type: 'disjunction' }).format(lost)}, so that goes when you save.</p>}
        {thisTime && <button type="button" className="chip skipone" disabled={busy} onClick={async () => { setBusy(true); const e = await skipIt(thisTime, true); if (e) { setError(e); setBusy(false) } else close() }}>Skip this time, {fmt(thisTime, { weekday: 'short', day: 'numeric', month: 'short' })}</button>}
        {celebrates && <button type="button" className="parentlink c-bday" onClick={() => openItem(celebrates)}><i aria-hidden /><span>Celebrates <b>{celebrates.title}</b><small>{fmt(nextBirthday(celebrates, addDays(now, -60)), { weekday: 'short', day: 'numeric', month: 'short' })}</small></span><em>Edit</em></button>}
        {event && !it.partyOf && <Switch label="Kind of event" value={it.type ?? ''} options={[['', 'Regular'], ['birthday', 'Birthday'], ['holiday', 'Trip']]} onPick={setType} />}
        <input className="name" data-focus={draft.isNew || undefined} value={it.title} maxLength={200} onChange={e => setTitle(e.target.value)} placeholder={birthday ? 'Whose birthday is it?' : holiday ? 'Where are you going?' : event ? 'What is happening?' : 'What needs doing?'} aria-label="Name" />
        {!event && <Switch label="When" value={mode} options={[['any', 'Any time'], ['day', 'One day'], ['range', 'Deadline']]} onPick={m => set(
          m === 'any' ? { date: null, time: null, repeat: 'none', deadline: false, startDate: null } : m === 'day' ? { date: it.date ?? now, deadline: false, startDate: null } : { deadline: true })} />}
        {mode === 'range' && <div className="pair">
          <label>Start, if you like<input type="date" max={it.date ?? undefined} value={it.startDate ?? ''} onChange={e => set({ startDate: e.target.value || null })} /></label>
          <label>Deadline<input type="date" min={it.startDate && it.startDate > now ? it.startDate : now} value={it.date ?? ''} onChange={e => set({ date: e.target.value || null })} /></label>
        </div>}
        {mode === 'range' && it.date && <div className="pair"><label>Deadline time<TimeInput value={it.time ?? ''} onChange={v => set({ time: v || null })} /></label></div>}
        {(event || mode === 'day') && <>{!it.type && <div className="chips" role="group" aria-label="Date">
          <Chip on={it.date === now} onClick={() => set({ date: now, endDate: null })}>Today</Chip>
          <Chip on={it.date === addDays(now, 1)} onClick={() => set({ date: addDays(now, 1), endDate: null })}>Tomorrow</Chip>
        </div>}
        <div className="pair">
          <label>{birthday ? 'Birthday' : holiday ? 'First day' : it.repeat !== 'none' ? 'Starts on' : 'Date'}<input type="date" min={birthday ? undefined : now} value={it.date ?? ''} onChange={e => { const d = e.target.value || null; set({ date: d, endDate: d && it.endDate && it.endDate > d ? it.endDate : null }) }} /></label>
          {it.date && (!birthday || it.time) && <label>Time<TimeInput value={it.time ?? ''} onChange={v => set({ time: v || null, endTime: v ? it.endTime : null })} /></label>}
        </div></>}
        {birthday && <p className="explain">Comes back every year.</p>}
        {birthday && it.date && <Celebration day={turnsOn} has={has} party={party} setParty={setParty} open={openItem} remove={async () => { const e = await send({ action: 'delete', id: has!.id }); if (e) setError(e) }} />}
        {event && !birthday && it.date && <div className="pair">
          <label>Last day<input type="date" min={it.date} value={it.endDate ?? it.date} onChange={e => set({ endDate: e.target.value > it.date! ? e.target.value : null })} /></label>
          {it.time && <label>Ends at<TimeInput value={it.endTime ?? ''} onChange={v => set({ endTime: v || null })} /></label>}
        </div>}
        {!event && <Pick label="Category" tags={data.categories} value={it.categoryId} none="None" onPick={categoryId => { set({ categoryId }); setNewCat(null); setByHand(true); setPicked(true) }}>
          {newCat === null ? <button type="button" className="chip new" onClick={() => setNewCat('')}>+ New category</button> : <div className="newcat">
            <input autoFocus data-own-enter value={newCat} maxLength={40} placeholder="Name of the category" aria-label="Name of the new category" onChange={e => setNewCat(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (newCat.trim() && !busy) addCategory() } }} />
            <button type="button" className="link" disabled={busy} onClick={() => newCat.trim() ? addCategory() : setNewCat(null)}>{newCat.trim() ? 'Create' : 'Cancel'}</button>
          </div>}
        </Pick>}
        {!it.type && !it.partyOf && projects.length > 0 && <Pick label="Project" tags={projects.map(p => ({ id: p.id, name: p.name, color: data.categories.find(c => c.id === p.categoryId)?.color ?? 'grey' }))} value={it.projectId ?? null} none="None" onPick={id => {
          const p = data.projects!.find(x => x.id === id)
          set({ projectId: id, ...(p?.categoryId && !event && (!byHand || !it.categoryId) && { categoryId: p.categoryId }) })
          if (p?.categoryId) setByHand(true)
        }} />}
        {guessed && <p className="explain">Picked because of {guessed.words.map(w => `“${w}”`).join(' and ')}.</p>}
        {learn.length > 0 && <div className="learn"><p className="explain">Always pick {data.categories.find(c => c.id === it.categoryId)?.name} for:</p>
          <div className="chips">{learn.map(w => <button type="button" key={w} className="chip new" onClick={async () => { for (const tag of teach(w, it.categoryId!, data.categories)) { const e = await send({ action: 'saveCategory', tag, isNew: false }); if (e) return setError(e) } }}>{w}</button>)}</div></div>}
        <Pick label="For" tags={data.people} value={it.only ? ONLY : it.personId} none="Unassigned" onPick={personId => set({ personId, only: null })}>
          <Chip on={!!it.only} onClick={() => set({ only: data.me, personId: data.me ?? null, projectId: null })}><Lock />Only me</Chip>
        </Pick>
        {it.only && <p className="explain">{other(data.me)} can’t see this anywhere in the app.{was.projectId ? ' It leaves its project, as that is for both of you.' : ''}{it.follows.length || it.leads.length || data.lists.some(l => l.itemId === it.id) ? ' That goes for everything in it too.' : ''}</p>}
        {!event && <fieldset><legend>Status</legend><div className="chips">
          {STATUSES.map(s => <Chip key={s.id} on={!closed && it.status === s.id} onClick={() => { set({ status: s.id }); setClosed('') }}><StatusIcon status={s.id} />{s.name}</Chip>)}
          {!draft.isNew && ENDS.map(([v, l]) => <Chip key={v} on={closed === v} onClick={() => setClosed(v)}><StatusIcon status={v} />{l}</Chip>)}
        </div></fieldset>}
        {it.date && !it.type && !bundled && <div className="repeat">
          <label>Repeat<select value={it.repeat.startsWith('every:') ? 'custom' : it.repeat} onChange={e => set({ repeat: e.target.value === 'custom' ? 'every:6:weeks' : e.target.value })}>
            {REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="custom">Custom…</option>
          </select></label>
          {it.repeat.startsWith('every:') && <CustomRepeat date={it.date} repeat={it.repeat} set={repeat => set({ repeat })} />}
          {it.repeat !== 'none' && <>
            <Switch label="Until when" value={it.until ? 'date' : ''} options={[['', 'Forever'], ['date', 'Until a date']]} onPick={v => set({ until: v ? it.until ?? addDays(it.date! > now ? it.date! : now, 91) : null })} />
            {it.until && <label>Last day<input type="date" min={it.date} value={it.until} onChange={e => set({ until: e.target.value || null })} /></label>}
            {!event && <label className="option c-blue"><span className="check"><input type="checkbox" checked={!!it.pause} onChange={e => set({ pause: e.target.checked })} /><span aria-hidden /></span>
              <span>Skip during a trip<small>{it.pause ? 'On the days of a trip it does not show up and gives no reminder.' : 'Now it also shows up while you are on a trip.'}</small></span></label>}
            {!event && canRestart(it.repeat) && <label className="option c-blue"><span className="check"><input type="checkbox" checked={!!it.restart} onChange={e => set({ restart: e.target.checked })} /><span aria-hidden /></span>
              <span>Update the schedule when done late<small>{it.restart ? 'The next time counts from the day you do it.' : 'Now the next time stays on its own day, also when you are late.'}</small></span></label>}
          </>}
        </div>}
        {it.date && <RemindField value={it.remind ?? null} day={birthday ? turnsOn : draft.start && repeating && it.date === was.date ? draft.start : it.date} time={it.time} repeats={it.repeat !== 'none'} set={remind => set({ remind })} />}
        {usual.length > 0 && <fieldset className="usual"><legend>Before you go</legend>
          <p className="explain">Added as priors. Untick what you don’t need, or tap a date to change it.</p>
          {usual.map(u => { const on = !without.includes(u.id), bad = wrong.has(u.id)
            return <div key={u.id}><label className="option c-blue"><span className="check"><input type="checkbox" checked={on} onChange={() => setWithout(on ? [...without, u.id] : without.filter(x => x !== u.id))} /><span aria-hidden /></span>
              <span>{u.text}{u.lead?.travel != null && <small>On the day itself{u.list && ', with a checklist'} and a reminder {u.lead.travel / 60} hours before you leave</small>}</span></label>
              {/* The date field itself lies over the text, so that one tap opens the calendar of the phone. */}
              {on && u.lead?.travel == null && <span className="datepick">By {dayName(bad ? byDay[u.id] : addDays(it.date!, -u.amount))}<svg viewBox="0 0 24 24" aria-hidden><path d="M5 6.500h14V20H5zM5 10.500h14M8.500 4v4M15.500 4v4" /></svg>
                <input type="date" aria-label={`Date for ${u.text}`} min={soonest} max={it.date!} value={byDay[u.id] || addDays(it.date!, -u.amount)} onClick={e => { try { e.currentTarget.showPicker() } catch {} }} onChange={e => { setByDay({ ...byDay, [u.id]: e.target.value }); setError('') }} /></span>}
              {on && bad && <p className="error">Pick a day from {dayName(soonest)} to {dayName(it.date!)}.</p>}</div> })}</fieldset>}
        {skipped.length > 0 && <div className="learn"><p className="explain">Skipped. Tap one to bring it back.</p>
          <div className="chips">{skipped.map(d => <button key={d} type="button" className="chip skip" aria-pressed onClick={async () => { const e = await skipIt(d, false); if (e) setError(e) }}>{fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}</button>)}</div></div>}
        {!draft.isNew && !event && it.repeat === 'none' && <BundleField item={data.items.find(i => i.id === it.id) ?? it} data={data} done={lists.done} now={now} send={send} open={openItem} />}
        <fieldset><legend>Priors</legend>
          {!it.leads.length && <p className="explain">Something that has to happen first, with or without a date.</p>}
          {it.leads.map((l, n) => <div className="prior" key={l.id} role="group" aria-label={`Prior ${n + 1}`}>
            <PriorFields lead={l} date={it.date} time={it.time} people={data.people} places={data.places} send={send} focus={!l.text && !draft.item.leads.some(x => x.id === l.id)} set={p => setLead(l.id, p)}>
              {!fuller.includes(l.id) && <button type="button" className="chip new" onClick={() => setFuller([...fuller, l.id])}>+ Reminder, category, status and more</button>}
              <button type="button" className="link red" onClick={() => set({ leads: it.leads.filter(x => x.id !== l.id) })}>Remove</button>
            </PriorFields>
            {fuller.includes(l.id) && <PriorMore lead={l} parent={it} date={it.date} time={it.time} data={data} set={p => setLead(l.id, p)} change={f => setIt(x => ({ ...x, leads: x.leads.map(y => (y.id === l.id ? { ...y, extras: f(y.extras ?? []) } : y)) }))} setBusy={setBusy} />}
          </div>)}
          <div className="chips">
            <button type="button" className="chip new" onClick={addLead}>+ Add a prior</button>
            {event && suggested(it.type).filter(s => !it.leads.some(l => l.text.trim().toLowerCase() === s.text.toLowerCase())).map(s =>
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
        {draft.isNew ? <NewLists item={it} data={data} links={links.filter(l => { const x = data.lists.find(y => y.id === l.id); return !x || alike(x, it) })} setLinks={setLinks} /> : <LinkedLists {...lists} item={draft.item} leadId={null} start={draft.start ?? ''} />}
        {/* A trip goes to several places, which its stays know. One that had a location from before can still lose it. */}
        {(!holiday || !!draft.item.place) && <PlaceField value={it.place} set={place => set({ place, ...(!place.trim() && { going: null }) })} places={data.places} send={send} />}
        {canGo(it) && <fieldset><legend>How do you get there?</legend>
          <div className="chips">{GOING.map(g => <Chip key={g.id} on={it.going === g.id} onClick={() => set({ going: it.going === g.id ? null : g.id })}>{g.name}</Chip>)}</div>
          {it.going === 'car' && <Enough data={data} item={it} km={it.place === draft.item.place ? data.drives?.[it.id] : undefined} now={now} />}</fieldset>}
        <DetailsField extras={it.extras} change={f => { setIt(x => ({ ...x, extras: f(x.extras) })); setError('') }} setBusy={setBusy} />
        <label>Notes<textarea rows={2} value={it.notes} maxLength={4000} onChange={e => set({ notes: e.target.value })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{target ? `Add as ${target.as === 'prior' ? 'prior' : 'posterior'}` : draft.isNew || draft.intro ? 'Add' : 'Save'}</button>
        {!draft.isNew && <div className="danger">
          <button type="button" className="link red" disabled={busy} onClick={() => sure ? run({ action: 'delete', id: it.id }) : setSure(true)}>{sure ? (repeating ? 'Yes, delete every repeat' : holds ? 'Yes, delete the bundle' : 'Yes, delete it') : 'Delete'}</button>
          {sure && holds && <p className="explain">What is in it stays, as separate to-dos.</p>}
        </div>}
      </form>
      {picking && <Picker data={{ ...data, items: data.items.filter(i => (i.only ?? null) === (it.only ?? null)) }} done={lists.done} now={now} title={picking === 'prior' ? 'Add as prior to' : 'Add as posterior of'} without={it.id} close={() => setPicking(null)} onPick={x => { setInto({ id: x.itemId, start: x.start, as: picking }); setError('') }} />}
    </Sheet>
  )
}
/** When a birthday is celebrated, if at all: on the day itself, or before or after it. */
function Celebration({ day, has, party, setParty, open, remove }: { day: string; has?: Item; party: { date: string; time: string } | null; setParty: (p: { date: string; time: string } | null) => void; open: (i: Item) => void; remove: () => void }) {
  const saturday = saturdayAfter(day), short = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })
  return <fieldset><legend>Celebration</legend>
    {has ? <div className="linkedto"><span><b>{has.title}</b><small>{short(has.date!)}{has.time && ` ${has.time}`}</small></span>
      <button type="button" className="link" onClick={() => open(has)}>Open</button><button type="button" className="link red" onClick={remove}>Remove</button></div>
      : party ? <div className="prior">
        <div className="chips"><Chip on={party.date === day} onClick={() => setParty({ ...party, date: day })}>On the day, {short(day)}</Chip><Chip on={party.date === saturday} onClick={() => setParty({ ...party, date: saturday })}>{short(saturday)}</Chip></div>
        <div className="pair"><label>Date<input type="date" min={today()} value={party.date} onChange={e => setParty({ ...party, date: e.target.value })} /></label><label>Time<TimeInput value={party.time} onChange={v => setParty({ ...party, time: v })} /></label></div>
        <p className="explain">Becomes an event of its own when you save. Open that to add a location, priors and so on.</p>
        <button type="button" className="link red" onClick={() => setParty(null)}>No celebration</button>
      </div>
      : <><p className="explain">None planned for {fmt(day, { day: 'numeric', month: 'long', year: 'numeric' })}.</p><button type="button" className="chip new" onClick={() => setParty({ date: day, time: '' })}>+ Plan the celebration</button></>}
  </fieldset>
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
    return [`It moves under ${parent.title}: ${when}.`, Object.keys(ids).length > 1 && 'Its own priors move along.', parent.repeat !== 'none' && `${parent.title} repeats, so this comes back every time.`].filter(Boolean).join(' ')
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
/** What a prior has besides its name, moment, person and location: the same as any to-do. */
export function PriorMore({ lead: l, parent, date, time, data, set, change, setBusy, closed, setClosed }: { lead: Lead; parent: Pick<Item, 'kind' | 'type' | 'date' | 'plans'>; date: string | null; time: string | null; data: Data; set: (p: Partial<Lead>) => void; change: (f: (x: Extra[]) => Extra[]) => void; setBusy: (b: boolean) => void; closed?: End; setClosed?: (c: End) => void }) {
  const at = date && (l.amount > 0 || l.unit === 'days') ? leadMoment(date, time, l) : null
  return <>
    {at?.day && (l.travel != null ? <LeaveField trip={parent} value={l.travel} set={travel => set({ travel })} off={() => set({ travel: undefined })} other={() => set({ travel: undefined, remind: loadUsual().day })} /> : <><RemindField value={l.remind ?? null} day={at.day} time={at.time} set={n => set({ remind: n ?? undefined })} />
      {parent.type === 'holiday' && l.amount <= 1 && l.unit === 'days' && <button type="button" className="chip new" onClick={() => set({ travel: 240, remind: undefined })}>+ Remind before you leave</button>}</>)}
    <Pick label="Category" tags={data.categories} value={l.categoryId ?? null} none={parent.kind === 'event' ? 'None' : 'Same category'} onPick={id => set({ categoryId: id ?? undefined })} />
    <fieldset><legend>Status</legend><div className="chips">
      {STATUSES.map(s => <Chip key={s.id} on={!closed && (l.status ?? 'open') === s.id} onClick={() => { set({ status: s.id }); setClosed?.('') }}><StatusIcon status={s.id} />{s.name}</Chip>)}
      {setClosed && ENDS.map(([v, l]) => <Chip key={v} on={closed === v} onClick={() => setClosed(v)}><StatusIcon status={v} />{l}</Chip>)}
    </div></fieldset>
    <DetailsField extras={l.extras ?? []} change={change} setBusy={setBusy} />
    <label>Notes<textarea rows={2} value={l.notes ?? ''} maxLength={4000} onChange={e => set({ notes: e.target.value })} /></label>
  </>
}
export function PriorFields({ lead: l, date, time, people, places, send, focus, set, children }: { places: Spot[]; send: Send; lead: Lead; date: string | null; time: string | null; people: Tag[]; focus?: boolean; set: (p: Partial<Lead>) => void; children?: React.ReactNode }) {
  const at = date && (l.amount > 0 || l.unit === 'days') ? leadMoment(date, time, l) : null
  const [located, setLocated] = useState(!!l.place)
  return <>
    <input autoFocus={focus} value={l.text} maxLength={200} placeholder="What has to happen first?" aria-label="What has to happen first?" onChange={e => set({ text: e.target.value })} />
    {date ? <div className="when" data-loose={l.unit === 'none'}>
      {l.unit !== 'none' && <input type="number" inputMode="numeric" min={l.unit === 'hours' ? 1 : 0} max={l.unit === 'hours' ? 720 : 365} value={l.unit === 'days' ? l.amount : l.amount || ''} aria-label="How long before" onChange={e => set({ amount: Math.trunc(Number(e.target.value)) || 0 })} />}
      <select value={l.unit} aria-label="Hours, days or any time" onChange={e => { const unit = e.target.value as Lead['unit']; set({ unit, amount: unit === 'none' ? 0 : l.amount || (unit === 'hours' ? 24 : 1) }) }}>
        {(time || l.unit === 'hours') && <option value="hours">{l.amount === 1 ? 'hour' : 'hours'}</option>}
        <option value="days">{l.amount === 1 ? 'day' : 'days'}</option>
        <option value="none">Any time</option>
      </select>
      <span>before{at?.day && <b>{fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })}{at.time && ` ${at.time}`}</b>}</span>
    </div> : null}
    {date && l.unit !== 'none' && <div className="chips"><Chip on={!l.deadline} onClick={() => set({ deadline: undefined, run: undefined })}>On that day</Chip><Chip on={!!l.deadline} onClick={() => set({ deadline: true })}>Deadline</Chip></div>}
    {date && l.unit === 'days' && <div className="pair">
      <label>{l.deadline ? 'Finish by' : 'Date'}<input type="date" value={at?.day ?? ''} min={addDays(date, -365)} max={date} onChange={e => { const n = e.target.value ? diffDays(e.target.value, date) : -1; if (n >= 0 && n <= 365) set({ amount: n }) }} /></label>
      <label>Time<TimeInput value={l.time ?? ''} onChange={v => set({ time: v || undefined })} /></label>
    </div>}
    {l.deadline && at?.day && <label>Start, if you like<input type="date" max={at.day} value={l.run ? addDays(at.day, -l.run) : ''} onChange={e => { const n = e.target.value ? diffDays(e.target.value, at.day) : 0; set({ run: n > 0 && n <= 365 ? n : undefined }) }} /></label>}
    <div className="chips">
      <Chip on={!l.personId} onClick={() => set({ personId: null })}>Same person</Chip>
      {people.map(p => <Chip key={p.id} on={l.personId === p.id} onClick={() => set({ personId: p.id })}><i className={`c-${p.color}`} aria-hidden />{p.name}</Chip>)}
      {!located && <button type="button" className="chip new" onClick={() => setLocated(true)}>+ Location</button>}
      {!located && children}
    </div>
    {located && <PlaceField value={l.place ?? ''} set={place => set({ place })} places={places} send={send} />}
    {located && children && <div className="chips">{children}</div>}
  </>
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>
}
export function Pick({ label, tags, value, none, onPick, children }: { children?: React.ReactNode; label: string; tags: Tag[]; value: string | null; none: string; onPick: (id: string | null) => void }) {
  return <fieldset><legend>{label}</legend><div className="chips">
    <Chip on={!value} onClick={() => onPick(null)}>{none}</Chip>
    {tags.map(t => <Chip key={t.id} on={value === t.id} onClick={() => onPick(t.id)}><i className={`c-${t.color}`} aria-hidden />{t.name}</Chip>)}
    {children}
  </div></fieldset>
}
