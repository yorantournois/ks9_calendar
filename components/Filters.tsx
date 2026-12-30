'use client'
import { useState } from 'react'
import { openParts } from '../lib/bundle.ts'
import StatusIcon from './StatusIcon.tsx'
import { BOTH, STATUSES, type Data, type Item, type Lead } from '../lib/types.ts'

/** cats holds category ids, EVENTS, or '' for to-dos without a category. Choosing nothing shows everything. */
export type Filter = {
  cats: string[]; who: string; when: '' | 'dated' | 'loose'
  /** Statuses of to-dos to show; none means all. Events have no status and are not affected. */
  statuses: string[]
  /** Home (and for repeats the board) only: whose items to leave out ('' for unassigned), and whether repeating to-dos show only on their day. */
  hide: string[]; repeatToday: boolean
  /** Only what repeats, or only what does not. Not on Home or in the calendar. */
  repeats: '' | 'yes' | 'no'
}
export const EVENTS = 'events'
/** In the calendar and on Home trips and birthdays (with their party) are apart, so there this is every other event. */
export const REGULAR = 'plain'
const KINDS = [EVENTS, REGULAR, 'external', 'birthday', 'holiday']
/** Whether a filter says something about events, and not only about categories. */
export const aboutEvents = (cats: string[]) => cats.some(c => KINDS.includes(c))
/** Events from a calendar outside the app. */
export const EXTERNAL = 'external'
export const noFilter: Filter = { cats: [], who: '', when: '', statuses: [], hide: [], repeatToday: false, repeats: '' }

/** The Home filter is kept on the phone itself, so Su and Yoran can each have their own. */
const KEY = 'ks9-home-filter'
export function loadHomeFilter(): Filter {
  try {
    const f = JSON.parse(localStorage.getItem(KEY)!), strings = (v: unknown) => (Array.isArray(v) ? v.filter(x => typeof x === 'string') : [])
    return { ...noFilter, // What was saved before trips, and later birthdays, were apart still shows the same.
      cats: [...new Set(strings(f.cats).flatMap(c => (c === EVENTS ? [REGULAR, 'birthday', 'holiday'] : c === 'regular' ? [REGULAR, 'birthday'] : [c])))], statuses: strings(f.statuses).filter(x => STATUSES.some(s => s.id === x)), hide: strings(f.hide), when: ['dated', 'loose'].includes(f.when) ? f.when : '', repeatToday: f.repeatToday === true }
  } catch { return noFilter }
}
export function saveHomeFilter(f: Filter) { try { localStorage.setItem(KEY, JSON.stringify(f)) } catch {} }
export const groupOf = (i: Item) => (i.synced ? EXTERNAL : i.kind === 'event' ? EVENTS : i.categoryId ?? '')
/** A category that was removed stops counting. */
export const chosen = (f: Filter, data: Data) => f.cats.filter(c => !c || KINDS.includes(c) || data.categories.some(x => x.id === c))
export function passes(f: Filter, item: Item, data: Data) {
  const on = chosen(f, data)
  return (!on.length || on.includes(groupOf(item)) || (!!item.type && on.includes(item.type)) || (!!item.partyOf && on.includes('birthday')) || (on.includes(REGULAR) && item.kind === 'event' && !item.synced && !item.type && !item.partyOf)) && (!f.when || (f.when === 'dated') === !!item.date) && (!f.repeats || (f.repeats === 'yes') === (item.repeat !== 'none')) && (!f.statuses.length || item.kind === 'event' || f.statuses.includes(item.status))
}

/** A prior goes along with its parent, but has a status of its own, and can have its own category. */
export function passesPrior(f: Filter, item: Item, lead: Lead, data: Data) {
  if (f.statuses.length && !f.statuses.includes(lead.status ?? 'open')) return false
  const rest = { ...f, statuses: [] }
  return passes(rest, item, data) || (!!lead.categoryId && passes(rest, { ...item, kind: 'todo', type: null, synced: false, partyOf: null, categoryId: lead.categoryId }, data))
}

/** A bundle fits a filter when it does itself, or when something in it does. */
export const passesBundle = (f: Filter, item: Item, data: Data, done: Set<string>) => passes(f, item, data) || openParts(data.items, done, item.id).some(i => passes(f, i, data))

type Props = { data: Data; filter: Filter; set: (f: Filter) => void; on: 'home' | 'calendar' | 'todo' | 'pick' | 'board' | 'done'; onCategories?: () => void }

/** The Filter button with its panel. While closed, it still shows what is being filtered. */
export default function useFilters({ data, filter, set, on, onCategories }: Props) {
  const [open, setOpen] = useState(false)
  const cats = chosen(filter, data)
  const calendar = on === 'calendar', home = on === 'home', board = on === 'board'
  const withStatus = home || calendar || on === 'todo', withRepeat = home || board, withRepeats = board || on === 'todo' || on === 'done'
  const options = [
    ...(board ? [] : [{ id: calendar || home ? REGULAR : EVENTS, name: on === 'todo' || on === 'done' ? 'For events' : 'Events', color: 'red' },
      ...(calendar || home ? [{ id: 'holiday', name: 'Trips', color: 'trip' }, { id: 'birthday', name: 'Birthdays', color: 'bday' }] : []),
      ...(data.items.some(i => i.synced) ? [{ id: EXTERNAL, name: on === 'todo' || on === 'done' ? 'For external events' : 'External events', color: 'white' }] : [])]), ...data.categories,
    ...(!calendar && data.items.some(i => i.kind === 'todo' && !i.categoryId) ? [{ id: '', name: 'No category', color: 'grey' }] : []),
  ]
  const flip = (id: string) => set({ ...filter, cats: cats.includes(id) ? cats.filter(x => x !== id) : [...cats, id] })
  const flipStatus = (id: string) => set({ ...filter, statuses: filter.statuses.includes(id) ? filter.statuses.filter(x => x !== id) : [...filter.statuses, id] })
  const hide = (id: string) => set({ ...filter, hide: filter.hide.includes(id) ? filter.hide.filter(x => x !== id) : [...filter.hide, id] })
  const people = [...data.people, { id: '', name: 'Unassigned', color: 'grey' }]
  const active = [
    ...(home ? people.filter(p => filter.hide.includes(p.id)).map(p => ({ key: 'h' + p.id, label: p.id === BOTH ? 'Without shared' : `Without ${p.name}`, off: () => hide(p.id) })) : []),
    ...(withRepeat && filter.repeatToday ? [{ key: 'repeat', label: 'Repeats today only', off: () => set({ ...filter, repeatToday: false }) }] : []),
    ...(calendar && filter.who ? [{ key: 'who', label: data.people.find(p => p.id === filter.who)?.name, off: () => set({ ...filter, who: '' }) }] : []),
    ...(filter.when ? [{ key: 'when', label: filter.when === 'dated' ? 'With a date' : 'No date', off: () => set({ ...filter, when: '' }) }] : []),
    ...(withRepeats && filter.repeats ? [{ key: 'repeats', label: filter.repeats === 'yes' ? 'Repeating' : 'One-time', off: () => set({ ...filter, repeats: '' }) }] : []),
    ...(withStatus ? STATUSES.filter(s => filter.statuses.includes(s.id)).map(s => ({ key: 's' + s.id, label: s.name, off: () => flipStatus(s.id) })) : []),
    ...options.filter(o => cats.includes(o.id)).map(o => ({ key: 'c' + o.id, label: o.name, off: () => flip(o.id) })),
  ]
  const button = (
    <button className="filterbtn" aria-expanded={open} onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M7 12h10M10 17h4" /></svg>Filter{active.length > 0 && <b>{active.length}</b>}
    </button>
  )
  const panel = open ? (
    <div className="filters">
      {calendar && <Switch label="Person" value={filter.who} options={[['', 'All'], ...data.people.map(p => [p.id, p.name] as [string, string])]} onPick={who => set({ ...filter, who })} />}
      {!calendar && <Switch label="Planning" value={filter.when} options={[['', 'All'], ['dated', 'With a date'], ['loose', 'No date']]} onPick={when => set({ ...filter, when: when as Filter['when'] })} />}
      {withRepeats && <Switch label="Repeating" value={filter.repeats} options={[['', 'All'], ['yes', 'Repeating'], ['no', 'One-time']]} onPick={v => set({ ...filter, repeats: v as Filter['repeats'] })} />}
      {home && <>
        <h3>Hide</h3>
        <div className="chips" role="group" aria-label="Hide items of">
          {people.map(p => <button key={p.id} className={`chip c-${p.color}`} aria-pressed={filter.hide.includes(p.id)} onClick={() => hide(p.id)}><i aria-hidden />{p.id === BOTH ? 'For both' : p.id ? `${p.name}'s` : p.name}</button>)}
          <button className="chip" aria-pressed={filter.repeatToday} onClick={() => set({ ...filter, repeatToday: !filter.repeatToday })}>Repeating to-dos after today</button>
        </div>
      </>}
      {board && <div className="chips"><button className="chip" aria-pressed={filter.repeatToday} onClick={() => set({ ...filter, repeatToday: !filter.repeatToday })}>Hide repeating to-dos after today</button></div>}
      {withStatus && <>
        <h3>{home ? 'Show only to-dos that are' : 'Status'}</h3>
        <div className="chips" role="group" aria-label="Status">{STATUSES.map(s => <button key={s.id} className="chip" aria-pressed={filter.statuses.includes(s.id)} onClick={() => flipStatus(s.id)}><StatusIcon status={s.id} />{s.name}</button>)}</div>
      </>}
      {(withStatus || board) && <h3>{home ? 'Show only' : calendar ? 'Events and categories' : 'Categories'}</h3>}
      <div className="chips" role="group" aria-label={calendar ? 'Events and to-do categories' : 'Categories'}>
        {options.map(o => <button key={o.id} className={`chip c-${o.color}`} aria-pressed={cats.includes(o.id)} onClick={() => flip(o.id)}><i aria-hidden />{o.name}</button>)}
      </div>
      {home && <p className="empty">Saved on this phone.</p>}
      <div className="filterend">
        {onCategories && <button className="link" onClick={onCategories}>Edit categories</button>}
        {active.length > 0 && <button className="link" onClick={() => set({ ...noFilter, who: calendar ? '' : filter.who })}>Clear</button>}
        <button className="link" onClick={() => setOpen(false)}>Done</button>
      </div>
    </div>
  ) : active.length > 0 && !home ? (
    <div className="chips active" role="group" aria-label="Active filters">
      {active.map(a => <button key={a.key} className="chip" onClick={a.off} aria-label={`Stop filtering on ${a.label}`}>{a.label}<svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button>)}
    </div>
  ) : null
  return { button, panel, active: active.length > 0 }
}
export function Switch({ label, value, options, onPick }: { label: string; value: string; options: [string, string][]; onPick: (v: string) => void }) {
  return <div className={options.length > 2 ? 'switch three' : 'switch'} style={options.length > 3 ? { gridTemplateColumns: `repeat(${options.length}, 1fr)` } : undefined} role="group" aria-label={label}>{options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onPick(v)}>{l}</button>)}</div>
}
