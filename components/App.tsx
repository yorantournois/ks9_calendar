'use client'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addDays, addMonths, fmt, localDay, monthStart, relative, today, weekStart } from '../lib/dates.ts'
import { tickLists } from '../lib/lists.ts'
import { place } from '../lib/place.ts'
import { DAY, finished, KEEP_DAYS } from '../lib/wipe.ts'
import { eventColor, usualStatus } from '../lib/kinds.ts'
import { nearness } from '../lib/near.ts'
import { spanText, within, type Span } from '../lib/ahead.ts'
import { loadAhead } from './Ahead.tsx'
import { bars, blocks } from '../lib/bars.ts'
import { settled } from '../lib/pause.ts'
import { entriesBetween, leadMoment, line, overdue, own as parent, priors, runUp, turnNow, upcomingDeadlines, upcomingEvents, type Entry } from '../lib/occurrences.ts'
import { BOTH, isFor, STATUSES, type Data, type Follow, type Item, type Lead, type Project, type Status, type Tag } from '../lib/types.ts'
import { VERSION } from '../lib/version.ts'
import { picked, spawn, type Moment } from '../lib/follow.ts'
import { partyOf } from '../lib/birthdays.ts'
import { bundleOf, covered, openParts, together } from '../lib/bundle.ts'
import { guess } from '../lib/guess.ts'
import { moveTo, restarted } from '../lib/late.ts'
import { withStatus } from '../lib/nest.ts'
import { search, type Hit } from '../lib/search.ts'
import Board from './Board.tsx'
import { BundleSheet } from './Bundle.tsx'
import { DetailsButton, DetailsSheet } from './Details.tsx'
import ExternalSheet from './ExternalSheet.tsx'
import FollowSheet, { FollowRow } from './Follow.tsx'
import useFilters, { aboutEvents, chosen, EVENTS, EXTERNAL, groupOf, loadHomeFilter, noFilter, passes, passesBundle, passesPrior, REGULAR, saveHomeFilter, Switch, type Filter } from './Filters.tsx'
import ItemSheet, { blank, newId, type Draft } from './ItemSheet.tsx'
import { claimPhone } from './phone.ts'
import { prefsNow, takePrefs, usePref } from './prefs.ts'
import { clockIn, HOME_ZONE } from '../lib/zones.ts'
import { canGo, goingName, verdict } from '../lib/car.ts'
import Yesterday from './Yesterday.tsx'
import Lists, { ListLabels, ListSheet } from './Lists.tsx'
import { Pin } from './Places.tsx'
import { keepApp, keepData, SAVED_AT } from './offline.ts'
import Private from './Private.tsx'
import Preferences from './Preferences.tsx'
import { Bell } from './Remind.tsx'
import Projects from './Projects.tsx'
import PriorSheet from './PriorSheet.tsx'
import QuickAdd from './QuickAdd.tsx'
import Settings from './Settings.tsx'
import Trip from './Trip.tsx'
import Versions from './Versions.tsx'
import StatusIcon, { BundleIcon, PriorIcon, Repeats, TypeIcon } from './StatusIcon.tsx'

export type Send = (body: Record<string, unknown>, optimistic?: (d: Data) => Data) => Promise<string | null>
type Tab = 'home' | 'calendar' | 'todo' | 'board' | 'lists' | 'trip' | 'projects'

export default function App() {
  const [data, setData] = useState<Data | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [settings, setSettings] = useState(false)
  const [planning, setPlanning] = useState(false)
  // Posteriors whose turn has come and that need details, one form after the other.
  const [waiting, setWaiting] = useState<Draft[]>([])
  useEffect(() => { if (!draft && waiting.length) { setDraft(waiting[0]); setWaiting(waiting.slice(1)) } }, [draft, waiting])
  const [listId, setListId] = useState<string | null>(null)
  const [showing, setShowing] = useState<{ item: Item; lead?: Lead } | null>(null)
  const [toast, setToast] = useState('')
  /** What just disappeared, by ticking or skipping it, so that a slip can be put right from the message at the bottom. */
  const [undo, setUndo] = useState<{ text: string; run: () => void } | null>(null)
  const [now, setNow] = useState(today)
  const [day, setDay] = useState(now)
  const [todoFilter, setTodoFilter] = useState(noFilter)
  const [calFilter, setCalFilter] = useState(noFilter)
  const homeFilter = usePref(loadHomeFilter, () => noFilter)
  const [boardFilter, setBoardFilter] = useState(noFilter)
  const [completed, setCompleted] = useState(false)
  const [project, setProject] = useState<string | null>(null)
  // Every change gets a number; an answer older than the newest change is ignored.
  const version = useRef(0)
  const pending = useRef(0)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  // What the server last confirmed, to go back to when a change fails.
  const saved = useRef<Data | null>(null)

  /** Set while what is on the screen comes from the phone itself: the moment it was saved. */
  const [offline, setOffline] = useState<number | null>(null)
  const [savedFiles, setSavedFiles] = useState<{ kept: number; of: number } | null>(null)
  const canKeep = useRef(false), fresh = useRef(0), keeping = useRef(false)
  useEffect(() => { keepApp().then(ok => { canKeep.current = ok; if (ok && saved.current && fresh.current) store(saved.current) }) }, [])
  const store = (d: Data) => { if (!canKeep.current || keeping.current) return; keeping.current = true; keepData(d, today()).then(setSavedFiles).catch(() => {}).finally(() => { keeping.current = false }) }
  const load = useCallback(async (quiet = false) => {
    setNow(today())
    if (pending.current) return
    const v = version.current, asked = prefsNow()
    try {
      const r = await fetch('/api/data', { cache: 'no-store' })
      if (r.status === 401) return location.reload()
      const j = await r.json()
      if (!r.ok) { if (!quiet) setToast(j.error); return }
      const at = Number(r.headers.get(SAVED_AT)) || null
      // What is on the screen can be newer than what the phone kept.
      if (at && saved.current) return setOffline(fresh.current || at)
      setOffline(at)
      if (!at) { fresh.current = Date.now(); store(j); takePrefs(j, asked) }
      if (v === version.current) { saved.current = j; setData(j) }
    } catch { if (saved.current) setOffline(fresh.current || Date.now()); else if (!quiet) setToast('No connection. Try again when you have internet.') }
  }, [])
  useEffect(() => {
    load()
    const visible = () => document.visibilityState === 'visible' && load()
    const t = setInterval(visible, 30_000)
    document.addEventListener('visibilitychange', visible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', visible) }
  }, [load])
  useEffect(() => { if (undo) { const t = setTimeout(() => setUndo(null), 6000); return () => clearTimeout(t) } }, [undo])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t) } }, [toast])

  /** Saves a change. Returns an error message, or null when it worked. */
  const send: Send = useCallback(async (body, optimistic) => {
    const v = ++version.current
    pending.current++
    if (optimistic) setData(d => d && optimistic(d))
    let error: string | null = null
    // One at a time, so things typed quickly arrive in the order they were typed.
    const before = queue.current
    let next = () => {}
    queue.current = new Promise<void>(ok => { next = ok })
    await before
    try {
      const r = await fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json()
      if (r.status === 401) location.reload()
      if (!r.ok) error = j.error
      else { saved.current = j; fresh.current = Date.now(); setOffline(null); store(j); if (v === version.current) setData(j) }
    } catch { error = 'Not saved: no connection. Try again.' }
    next()
    pending.current--
    if (error) { setToast(error); if (!pending.current) setData(saved.current) }
    if (!pending.current && (error || v !== version.current)) load(true)
    return error
  }, [load])

  const me = data?.me
  useEffect(() => { if (me) claimPhone(me).catch(() => {}) }, [me])
  const done = useMemo(() => (data ? settled(data.items, data.done, now) : new Set<string>()), [data, now])
  const clock = (): Moment => ({ day: today(), time: new Date().toTimeString().slice(0, 5) })
  /** Opens the forms of posteriors that ask for details, and names the ones that simply started. */
  const begin = (parent: Item, list: Follow[], at: Moment, ids: Record<string, string>) => {
    const made = list.map(f => spawn(parent, f, at, ids[f.id]))
    setWaiting(w => [...w, ...made.filter(i => i.awaiting).map(i => details(i, parent.title))])
    const started = made.filter(i => !i.awaiting)
    if (started.length) setToast(`Next up: ${started.map(i => i.title).join(', ')}.`)
  }
  const tickOne = async (item: Item, key: string, on: boolean, skipped = false) => {
    const next = on && !skipped && !key.includes('|') && item.kind === 'todo' ? item.follows : []
    const at = clock(), made = Object.fromEntries(next.map(f => [f.id, newId()]))
    const failed = await send({ action: 'tick', id: item.id, key, done: on, at, made, skipped }, d => ({
      ...d, done: on ? [{ itemId: item.id, key, at: new Date().toISOString(), skipped }, ...d.done] : d.done.filter(x => !(x.itemId === item.id && x.key === key)),
      lists: skipped ? d.lists : tickLists(d.lists, item.id, key, on, item.follows.map(f => f.id)),
      items: on && item.repeat !== 'none' ? d.items.map(i => (i.id !== item.id ? i : key.includes('|') ? { ...i, leads: withStatus(i.leads, key.split('|')[1], 'open') } : { ...i, status: usualStatus(i), ...(!skipped && restarted(i, key, at.day)) })) : !on && item.restart && key < (item.date ?? '') ? d.items.map(i => (i.id === item.id ? { ...i, ...moveTo(i, key) } : i)) : d.items,
    }))
    if (!failed && next.length) begin(item, next, at, made)
    return failed
  }
  /** Ticks or skips something, with everything that goes along in a bundle. */
  const tick = async (item: Item, key: string, on: boolean, skipped = false) => {
    // From closed to skipped, or the other way: first take back what the one did.
    const had = on ? data!.done.find(d => d.itemId === item.id && d.key === key) : undefined
    if (had) { if (!!had.skipped === skipped) return null; const e = await tickOne(item, key, false); if (e) return e }
    const all = together(data!, done, data!.items.find(i => i.id === item.id) ?? item, key, on)
    const live = all[0]?.item, moved = on && !skipped && live && !key.includes('|') ? restarted(live, key, now) : null
    // With posteriors something else comes up already, and those would stay after an undo.
    setUndo(on && (skipped || !all.some(t => t.item.kind === 'todo' && !t.key.includes('|') && t.item.follows.length)) ? { text: `${skipped ? 'Skipped' : 'Done'}: ${item.leads.find(l => l.id === key.split('|')[1])?.text || item.title}${moved ? `. Next: ${fmt(moved.date!, { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}`, run: () => { for (const t of all) tickOne(t.item, t.key, false) } } : null)
    if (on) setToast('')
    const failed = (await Promise.all(all.map(t => tickOne(t.item, t.key, on, skipped && t.item.id !== item.bundleId)))).find(Boolean) ?? null
    if (failed) setUndo(null)
    return failed
  }
  /** Leaves out one time of something that repeats, or brings it back. */
  const skip = async (item: Item, date: string, on = true) => {
    setToast('')
    setUndo(on ? { text: `Skipped ${fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${item.title}`, run: () => skip(item, date, false) } : null)
    const failed = await send({ action: 'skip', id: item.id, date, on }, d => ({ ...d, items: d.items.map(i => (i.id === item.id ? { ...i, skips: [...i.skips.filter(x => x !== date), ...(on ? [date] : [])] } : i)) }))
    if (failed) setUndo(null)
    return failed
  }
  const startNow = async (parent: Item, f: Follow) => {
    const at = clock(), id = newId()
    const failed = await send({ action: 'startNow', parentId: parent.id, followId: f.id, id, at })
    if (!failed) begin(parent, [f], at, { [f.id]: id })
    return failed
  }
  const openDraft = (d: Draft) => setDraft(d.item.awaiting && !d.priorId && !d.followId ? details(d.item) : d)
  const setStatus = (item: Item, status: Status, leadId?: string) =>
    send({ action: 'status', id: item.id, status, leadId }, d => ({ ...d, items: d.items.map(i => (i.id !== item.id ? i : leadId ? { ...i, leads: withStatus(i.leads, leadId, status) } : { ...i, status })) }))

  if (!data) return <main className="loading"><p role="status">{toast || 'Opening…'}</p>{toast && <button className="primary" onClick={() => { setToast(''); load() }}>Try again</button>}</main>

  // Completed to-dos are kept for a week, but after a day they only show under Completed.
  const shown = { ...data, items: data.items.filter(i => !finished(i, data.done, now, Date.now())) }
  const ctx: Ctx = { data: shown, done, now, tick, open: openDraft, openList: setListId, show: (item, lead) => setShowing({ item, lead }) }
  const lists = { data: shown, done, now, send, openList: setListId, tick }
  // A new item starts with what is being looked at: the day, the person, or the one chosen category.
  const addTo = (x: Project, date: string | null = null) => setDraft({ item: { ...blank('todo', date), categoryId: x.categoryId, projectId: x.id }, isNew: true })
  const add = () => {
    if (tab === 'trip') return setPlanning(true)
    const into = tab === 'projects' ? data.projects?.find(x => x.id === project) : undefined
    if (into) return addTo(into)
    if (tab === 'lists' || tab === 'projects') { const box = document.getElementById(tab === 'lists' ? 'newlist' : 'newproject'); box?.scrollIntoView({ block: 'center' }); return box?.focus() }
    const f = tab === 'todo' ? todoFilter : tab === 'calendar' ? calFilter : tab === 'board' ? boardFilter : noFilter
    const [only, more] = chosen(f, data)
    const categoryId = !more && only && !aboutEvents([only]) ? only : null
    const item = blank(tab === 'todo' || tab === 'board' || categoryId ? 'todo' : 'event', tab === 'todo' || tab === 'board' ? null : tab === 'calendar' && day > now ? day : now)
    setDraft({ item: { ...item, categoryId, personId: f.who || null }, isNew: true, fixed: tab === 'todo' || tab === 'board' })
    setCompleted(false)
  }

  return (
    <div className="app">
      {offline !== null && <p className="offline" role="status">No internet. This is from {localDay(new Date(offline)) === now ? '' : `${fmt(localDay(new Date(offline)), { weekday: 'short', day: 'numeric', month: 'short' })} `}{new Date(offline).toTimeString().slice(0, 5)}, and changes can’t be saved now.</p>}
      {tab === 'home' && <Home {...ctx} all={data} onCategories={() => setSettings(true)} filter={homeFilter} setFilter={saveHomeFilter} goTodo={() => { setTab('todo'); setCompleted(false) }} />}
      {tab === 'calendar' && <Calendar {...ctx} day={day} setDay={setDay} filter={calFilter} setFilter={setCalFilter} />}
      {tab === 'todo' && completed && <Completed {...ctx} data={data} filter={todoFilter} setFilter={setTodoFilter} back={() => setCompleted(false)} />}
      {tab === 'todo' && !completed && <Todo {...ctx} send={send} goCompleted={() => { setCompleted(true); window.scrollTo(0, 0) }} filter={todoFilter} setFilter={setTodoFilter} onCategories={() => setSettings(true)} />}
      {tab === 'projects' && <Projects key={project ?? ''} data={data} done={done} now={now} send={send} open={project} setOpen={id => { setProject(id); window.scrollTo(0, 0) }} row={(e, nested) => <Row {...ctx} data={data} e={e} nested={nested} showDay={!!e.day} inProject />} color={e => colorOf(e, data)} add={addTo} />}
      {tab === 'board' && <Board data={{ ...data, items: data.items.filter(i => !i.projectId || !finished(i, data.done, now, Date.now(), KEEP_DAYS)) }} done={done} now={now} filter={boardFilter} setFilter={setBoardFilter} tick={tick} setStatus={setStatus} open={openDraft} say={setToast} />}
      {tab === 'lists' && <Lists {...lists} />}
      {tab === 'trip' && <Trip data={shown} done={done} now={now} send={send} open={item => openDraft({ item, isNew: false })} openList={setListId} adding={planning} added={() => setPlanning(false)} before={(e: Entry) => <Row key={e.id} {...ctx} e={e} showDay nested />} addPrior={(item, start) => setDraft({ item, isNew: false, start, priorId: newId().slice(0, 8) })} saved={savedFiles} newTrip={() => setDraft({ item: { ...blank('event', now), type: 'holiday', personId: BOTH }, isNew: true })} />}
      <nav aria-label="Main">
        <NavButton on={tab === 'home'} label="Home" onClick={() => setTab('home')} d="M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4z" />
        <NavButton on={tab === 'calendar'} label="Calendar" onClick={() => setTab('calendar')} d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7" />
        <NavButton on={tab === 'todo'} label="To-do" onClick={() => { setTab('todo'); setCompleted(false) }} d="m4 7 2 2 3.5-4M13 7h7M4 16l2 2 3.5-4M13 16h7" />
        <NavButton on={tab === 'projects'} label="Projects" onClick={() => { setTab('projects'); setProject(null) }} d="M4 6.500h6l2 2.500h8v10.500H4zM8 15.500l2.500 2 5-5" />
        <NavButton on={tab === 'lists'} label="Lists" onClick={() => setTab('lists')} d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />
        <NavButton on={tab === 'board'} label="Board" onClick={() => setTab('board')} d="M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v12h-4z" />
        <NavButton on={tab === 'trip'} label="Trip" onClick={() => setTab('trip')} d="M4 8h16v11H4zM9 8V5h6v3M9 8v11M15 8v11" />
        <button className="add" onClick={add}><svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>Add</button>
      </nav>
      {draft?.priorId && <PriorSheet key={draft.item.id + draft.priorId} draft={draft} lists={lists} data={data} send={send} close={() => setDraft(null)} openParent={() => setDraft({ ...draft, priorId: undefined })} />}
      {draft?.followId && <FollowSheet key={draft.item.id + draft.followId} draft={draft} lists={lists} data={data} send={send} close={() => setDraft(null)} openParent={() => setDraft({ ...draft, followId: undefined })} startNow={startNow} />}
      {draft?.item.synced && !draft.priorId && <ExternalSheet key={draft.item.id} item={draft.item} data={data} send={send} close={() => setDraft(null)} openPrior={priorId => setDraft({ ...draft, start: draft.item.date!, priorId })} />}
      {draft && !draft.item.synced && !draft.priorId && !draft.followId && <ItemSheet key={draft.item.id} draft={draft} lists={lists} data={data} send={send} skip={skip} close={() => setDraft(null)} openItem={item => setDraft({ item, isNew: false })} />}
      {listId && <ListSheet key={listId} {...lists} id={listId} close={() => setListId(null)} />}
      {showing && <DetailsSheet key={showing.item.id + showing.lead?.id} item={showing.lead ? { title: showing.lead.text || `Get ready for ${showing.item.title}`, extras: showing.lead.extras ?? [] } : showing.item} close={() => setShowing(null)} edit={() => { openDraft({ item: showing.item, isNew: false, ...(showing.lead && { priorId: showing.lead.id, start: showing.item.date ? turnNow(showing.item, done, now) : '' }) }); setShowing(null) }} />}
      {settings && <Settings data={data} send={send} close={() => setSettings(false)} />}
      <div className="toast" role="status" data-on={!!(toast || undo)}>{toast || (undo && <><span>{undo.text}</span><button onClick={() => { setUndo(null); undo.run() }}>Undo</button></>)}</div>
    </div>
  )
}
/** The form of an item that waits for its details. Closing it leaves the to-do to pick a date. */
const details = (item: Item, after?: string): Draft => ({
  item: picked(item), isNew: false,
  intro: `${after ? `${after} is done, so this is next. ` : ''}${item.awaiting === 'todo' ? 'Pick a date, or leave it at Any time.' : 'Fill in when it is.'} If you close this, it stays in your to-dos as something to pick a date for.`,
})
type Ctx = { data: Data; done: Set<string>; now: string; tick: (i: Item, key: string, on: boolean) => unknown; open: (d: Draft) => void; openList: (id: string) => void; show: (i: Item, lead?: Lead) => void }

function NavButton({ on, label, onClick, d }: { on: boolean; label: string; onClick: () => void; d: string }) {
  return <button aria-current={on ? 'page' : undefined} onClick={e => { e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); onClick() }}><svg viewBox="0 0 24 24" aria-hidden><path d={d} /></svg>{label}</button>
}
const find = (tags: Tag[], id: string | null) => tags.find(t => t.id === id)

/** A prior belongs to its own person, or else to the person of its parent. */
const personOf = (e: Pick<Entry, 'item' | 'lead'>) => e.lead?.personId ?? e.item.personId

/** Red is only for events themselves. To-dos have the colour of their category, and a prior without one that of its parent. */
/** What has to happen before a trip has the colour of the trip, whatever its category. */
const colorOf = (e: Entry, data: Data) => (e.item.type === 'holiday' ? 'trip' : e.item.kind === 'event' && !e.lead ? eventColor(e.item) : (find(data.categories, e.lead?.categoryId ?? null) ?? find(data.categories, e.item.categoryId))?.color ?? 'grey')

function Who({ data, id }: { data: Data; id: string | null }) {
  const p = find(data.people, id)
  return p ? <span className={`who c-${p.color}`}>{p.name}</span> : null
}
/** Opens the location. With an address or name it shows the start of that; a bare link is only the pin, at the end of the line. */
function PlaceLink({ label, url }: { label: string; url: string }) {
  return <a className="where" data-bare={!label} href={url} target="_blank" rel="noreferrer" aria-label={label ? undefined : 'Open location'}>
    <Pin />{label && <span>{label}</span>}
  </a>
}
function Check({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} aria-label={label} /><span aria-hidden /></label>
}

/** The time of a line. Today it says when it is almost there, and of a to-do also that it has passed. */
function Time({ e, now }: { e: Entry; now: string }) {
  const watch = e.day === now && !e.done
  const [clock, setClock] = useState(() => new Date())
  useEffect(() => { if (!watch) return; const f = () => setClock(new Date()); f(); const t = setInterval(f, 20_000); return () => clearInterval(t) }, [watch])
  const near = watch ? nearness(e.time!, clock.toTimeString().slice(0, 5), e.tickable) : null
  return <span className="time" data-near={near?.kind}>{e.time}{!e.lead && e.item.endTime && <small>{e.item.endTime}</small>}{near && <small className="near">{near.text}</small>}</span>
}

function Row({ e, data, done, now, tick, open, openList, show, showDay, nested, deep, why, inProject }: Ctx & { inProject?: boolean; e: Entry; showDay?: boolean; nested?: boolean; deep?: boolean; why?: string }) {
  const { item, lead } = e, usual = lead ? 'open' : usualStatus(item), own = lead ? lead.status ?? 'open' : item.status
  // A status is about the turn that is up. The later ones of something that repeats are only planned.
  const later = () => { const up = turnNow(item, done, now); return e.start > up && !(lead && done.has(`${item.id}#${up}|${lead.id}`)) }
  const status = own !== usual && item.repeat !== 'none' && later() ? usual : own
  const extras = lead ? lead.extras ?? [] : item.extras
  // Of a prior, start is the turn of its parent, so its own day has to be worked out.
  const skipped = e.done && data.done.some(d => d.skipped && d.itemId === item.id && d.key === e.key)
  const until = lead ? leadMoment(e.start, item.time, lead).day : e.start, run = lead ? lead.run ?? 0 : runUp(item)
  const where = e.done ? null : place((lead ? lead.place : item.place) ?? '')
  const title = lead ? lead.text || `Get ready for ${item.title}` : item.title
  const bits: string[] = []
  const parts = lead ? 0 : openParts(data.items, done, item.id).length, inside = lead || nested ? undefined : bundleOf(data.items, done, item)
  const day = showDay && e.day ? relative(e.day, now) + (nested && e.time ? ` ${e.time}` : '') : ''
  if (e.role === 'start') bits.push(`Starts, deadline ${fmt(until, { weekday: 'short', day: 'numeric', month: 'short' })}`)
  else if (e.role === 'deadline') {
    const first = addDays(until, -run)
    if (first > now && first < until) bits.push(`Starts ${relative(first, now)}`)
    bits.push(day ? `${bits.length ? 'deadline' : 'Deadline'} ${day}` : bits.length ? 'deadline' : 'Deadline')
  } else if (day) bits.push(day)
  if (parts) bits.push(`${parts} to-do${parts > 1 ? 's' : ''}`)
  if (inside) bits.push(`${bits.length ? 'in' : 'In'} ${inside.title}`)
  if (lead && !nested) bits.push(`For ${item.title}${!e.start ? '' : e.start === now ? ', today' : `, ${fmt(e.start, { weekday: 'short', day: 'numeric', month: 'short' })}`}`)
  else if (!lead && item.synced) bits.push('External')
  else if (!lead && item.type === 'birthday') { const p = partyOf(data, item.id); if (p?.date) bits.push(`${bits.length ? 'party' : 'Party'} ${p.date === e.start ? 'the same day' : fmt(p.date, { weekday: 'short', day: 'numeric', month: 'short' })}`) }
  else if (!lead && item.endDate) bits.push(`${bits.length ? 'until' : 'Until'} ${fmt(addDays(e.start, (Date.parse(item.endDate) - Date.parse(item.date!)) / 864e5), { weekday: 'short', day: 'numeric', month: 'short' })}`)
  const project = !inProject && !lead && item.projectId ? data.projects?.find(p => p.id === item.projectId) : undefined
  if (project) bits.push(project.name)
  if (!lead && !e.done && item.going && canGo(item)) { const by = item.going === 'other' ? '' : `by ${goingName(item.going)!.toLowerCase()}`, ok = item.going === 'car' ? verdict(item, data, done, now, clockIn(HOME_ZONE, Date.now()).time) : null; if (by) bits.push(bits.length ? by : by[0].toUpperCase() + by.slice(1)); if (ok !== null) bits.push(`${bits.pop()} (${ok ? 'sufficient charge' : 'car needs charging'})`) }
  return (
    <li className={`row c-${colorOf(e, data)}`} data-done={e.done} data-skipped={skipped} data-lead={!!lead} data-nested={!!nested} data-deep={!!deep} data-deadline={e.role === 'deadline'} data-trip={(!!lead && item.type === 'holiday') || undefined}>
      {e.tickable ? <Check on={e.done} label={`${skipped ? 'Skipped' : 'Done'}: ${title}`} onChange={v => tick(item, e.key, v)} /> : <span className="bar" aria-hidden />}
      <div className="cellbody"><button className="body" onClick={() => open({ item, isNew: false, start: e.start, priorId: lead?.id })}>
        <span className="title">{lead && <PriorIcon />}{item.type && (!lead || (item.type === 'holiday' && !nested)) && <TypeIcon type={item.type} />}{parts > 0 && <BundleIcon />}{title}{item.repeat !== 'none' && !nested && <Repeats />}{!e.done && (lead ? lead.remind ?? lead.travel : item.remind) != null && <Bell />}</span>
        {bits.length > 0 && <span className="sub">{bits.join(', ')}</span>}
        {!e.done && (lead || item.kind === 'todo') && status !== usual && <span className="status"><StatusIcon status={status} />{STATUSES.find(s => s.id === status)?.name}</span>}
        {skipped && <span className="status"><StatusIcon status="skipped" />Skipped</span>}
        {why && <span className="sub why">{why}</span>}
      </button>
      {where?.label && <PlaceLink {...where} />}
      {!e.done && extras.length > 0 && <DetailsButton item={{ title, extras }} show={() => show(item, lead ?? undefined)} />}
      {(!item.endDate || e.lead || e.day === (e.start < now ? now : e.start)) && <ListLabels data={data} done={done} now={now} openList={openList} item={item} leadId={lead?.id ?? null} start={e.start} />}</div>
      {where && !where.label && <PlaceLink {...where} />}
      {item.only ? <Private /> : <Who data={data} id={personOf(e)} />}
      {e.time && !nested && <Time e={e} now={now} />}
    </li>
  )
}

/** A line with its open priors that have no date. Those have no day of their own, so they show wherever the parent does. */
function RowWithPriors({ e, showDay, only, ...p }: Ctx & { e: Entry; showDay?: boolean; only?: (e: Entry) => boolean }) {
  const open = e.lead || e.day !== e.start ? [] : priors(e.item, e.start, p.done).filter(x => !x.day && !x.done && (!only || only(x)))
  return <><Row {...p} e={e} showDay={showDay} />{open.map(x => <Row key={x.id} {...p} e={x} nested />)}{!e.lead && e.day === e.start && <Parts {...p} of={e.item} />}</>
}
/** What is in a bundle, under it, each with the priors that have to come first. */
function Parts({ of, all, ...p }: Ctx & { of: Item; all?: boolean }) {
  return <>{openParts(p.data.items, p.done, of.id).map(i => {
    const e = parent(i, i.date ?? '', false)
    return <Fragment key={i.id}><Row {...p} e={e} showDay={!!i.date} nested />{priors(i, e.start, p.done).filter(x => !x.done && (all || !x.day)).map(x => <Row key={x.id} {...p} e={x} showDay nested deep />)}</Fragment>
  })}</>
}

function Home({ filter, setFilter, all: everything, onCategories, ...p }: Ctx & Filtered & { all: Data; goTodo: () => void; onCategories: () => void }) {
  const { data, done, now } = p
  const filters = useFilters({ data, filter, set: setFilter, on: 'home' })
  const theirs = (e: Entry) => !filter.hide.includes(personOf(e) ?? '')
  // Under a hidden parent there can be a prior without a date for someone who is shown; the parent then stays above it.
  const show = (e: Entry, inside = false) => (e.lead ? passesPrior(filter, e.item, e.lead, data) : passesBundle(filter, e.item, data, done) && (inside || !covered(data.items, done, e.item))) && (theirs(e) || (!e.lead && e.day === e.start && priors(e.item, e.start, done).some(x => !x.day && !x.done && theirs(x) && passesPrior(filter, e.item, x.lead!, data))))
  const fits = (e: Entry) => theirs(e) && passesPrior(filter, e.item, e.lead!, data)
  const later = (e: Entry) => !filter.repeatToday || e.day === now || e.item.kind === 'event' || e.item.repeat === 'none'
  const late = useMemo(() => overdue(data.items, done, now), [data, done, now]).filter(e => show(e))
  const all = useMemo(() => entriesBetween(data.items, done, now, addDays(now, 6)), [data, done, now]).filter(e => show(e) && later(e))
  // What is done is out of sight here; it is under Completed in the To-do tab.
  const week = all.filter(e => !e.done)
  const [news, setNews] = useState(false)
  const [prefs, setPrefs] = useState(false)
  const todays = week.filter(e => e.day === now)
  // Deadlines of the coming week have a section of their own, so they are left out of the days below it.
  const deadlines = useMemo(() => upcomingDeadlines(data.items, done, now), [data, done, now]).filter(e => e.day <= addDays(now, 7) && show(e, true) && later(e))
    // One in a bundle has a deadline of its own, unless the bundle itself is in this list already, with everything in it.
    .filter((e, _, list) => e.lead || !covered(data.items, done, e.item) || !list.some(x => !x.lead && x.item.id === e.item.bundleId))
  const [more, setMore] = useState(false)
  const next = Array.from({ length: 6 }, (_, i) => addDays(now, i + 1)).filter(d => week.some(e => e.day === d && e.role !== 'deadline'))
  // An event of several days is written out once, on its first day, and goes on as a block next to the days after it.
  const long = blocks(week, next, 2), going = (e: Entry) => !e.lead && e.day !== e.start && long.some(b => b.e.item.id === e.item.id && b.e.start === e.start)
  const days = next.map(d => [d, week.filter(e => e.day === d && e.role !== 'deadline' && !going(e))] as const)
  const lines = Math.max(0, ...long.map(b => b.lane + 1))
  const loose = data.items.filter(i => i.kind === 'todo' && !i.date && !done.has(i.id + '#')).map(i => parent(i, '', false)).filter(e => show(e))
  const [query, setQuery] = useState('')
  const nothing = (text: string) => <p className="empty">{filters.active ? 'Nothing to show with your filter.' : text}</p>
  return (
    <main>
      <header className="today">
        <div><h1>{fmt(now, { weekday: 'long' })}</h1><p>{fmt(now, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        {filters.button}
        <button className="filterbtn gear" onClick={() => setPrefs(true)} aria-label="Settings"><svg viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="3.200" /><path d="M12 3.500v2.300M12 18.200v2.300M3.500 12h2.300M18.200 12h2.300M6 6l1.600 1.600M16.400 16.400 18 18M6 18l1.600-1.600M16.400 7.600 18 6" /><circle cx="12" cy="12" r="6.200" /></svg></button>
      </header>
      <input className="searchbox" type="search" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} placeholder="Search everything" aria-label="Search everything" autoComplete="off" enterKeyHint="search" />
      {query.trim() ? <Results {...p} all={everything} query={query} /> : <>
      {filters.panel}
      <Yesterday key={now} data={everything} now={now} open={item => p.open({ item, isNew: false })} />
      {late.length > 0 && <section><h2 className="late">Still open</h2><ul>{late.map(e => <RowWithPriors key={e.id} {...p} e={e} only={fits} showDay />)}</ul></section>}
      <section><h2>Today</h2>
        {todays.length ? <ul>{todays.map(e => <RowWithPriors key={e.id} {...p} e={e} only={fits} />)}</ul> : nothing(all.some(e => e.done && e.day === now) ? 'All done for today.' : 'Nothing planned today.')}
      </section>
      {deadlines.length > 0 && <section><h2>Upcoming deadlines</h2>
        <ul>{deadlines.slice(0, more ? undefined : 5).map(e => <RowWithPriors key={e.id} {...p} e={e} only={fits} showDay />)}</ul>
        {deadlines.length > 5 && !more && <button className="link" onClick={() => setMore(true)}>Show all {deadlines.length} deadlines</button>}
      </section>}
      <section><h2>Next days</h2>
        {days.length ? <div className="dayrows" data-blocks={lines || undefined}>{days.map(([d, list], n) => (
          <div className="dayrow" key={d} style={lines ? { gridRow: n + 1 } : undefined}>
            <div className="daytag"><b aria-hidden>{Number(d.slice(8))}</b><h3><span className="vh">{fmt(d, { day: 'numeric', month: 'long' })}, </span>{fmt(d, { weekday: 'short' })}</h3></div>
            {list.length > 0 && <ul>{list.map(e => <RowWithPriors key={e.id} {...p} e={e} only={fits} />)}</ul>}
          </div>))}
          {long.map(({ e, lane, from, to, first, last }) => <button key={e.id} type="button" className={`block c-${colorOf(e, data)}`} data-first={first} data-last={last} style={{ gridRow: `${from + 1} / ${to + 2}`, gridColumn: lane + 2 }}
            aria-label={`${e.item.title}, ${first ? '' : 'already on, '}${last ? `until ${fmt(next[to], { weekday: 'long', day: 'numeric', month: 'long' })}` : 'goes on after these days'}`} onClick={() => p.open({ item: e.item, isNew: false, start: e.start })}><span>{e.item.title}</span></button>)}
        </div> : nothing('The coming six days are free.')}
      </section>
      <section><h2>To do, any time</h2>
        {loose.length ? <ul>{loose.slice(0, 5).map(e => <RowWithPriors key={e.id} {...p} e={e} only={fits} />)}</ul> : nothing('No open to-dos.')}
        {loose.length > 5 && <button className="link" onClick={p.goTodo}>{filters.active ? 'Go to all to-dos' : `Show all ${loose.length} to-dos`}</button>}
      </section>
      </>}
      <button className="version" onClick={() => setNews(true)} aria-label={`Version ${VERSION}, see what is new`}>KS9 Home v{VERSION}</button>
      {prefs && <Preferences me={everything.me ?? ''} close={() => setPrefs(false)} categories={onCategories} />}
      {news && <Versions close={() => setNews(false)} />}
    </main>
  )
}

/** What the search on Home found, open things first. The Home filter does not count here. */
function Results({ query, all, ...p }: Ctx & { query: string; all: Data }) {
  const { done, now } = p
  const found = useMemo(() => search(all, now, query), [all, now, query])
  const [more, setMore] = useState(false)
  const row = (h: Hit) => {
    const e = h.leadId ? priors(h.item, h.start, new Set([...done].filter(k => k !== `${h.item.id}#${h.start}`))).find(x => x.lead!.id === h.leadId)! : parent(h.item, h.start, h.done)
    return e && <Row key={h.item.id + h.leadId} {...p} data={all} e={e} showDay why={h.where} />
  }
  const none = !found.open.length && !found.done.length && !found.lists.length
  return <div className="results" aria-live="polite">
    {none && <p className="empty">Nothing found for “{query.trim()}”. Done things and past events are only kept for about a week.</p>}
    {found.open.length > 0 && <section><h2>Events and to-dos</h2><ul>{found.open.slice(0, more ? undefined : 20).map(row)}</ul>
      {found.open.length > 20 && !more && <button className="link" onClick={() => setMore(true)}>Show all {found.open.length}</button>}</section>}
    {found.lists.length > 0 && <section><h2>In lists</h2><ul>{found.lists.map(({ list, entries }) => <li key={list.id} className="row c-grey"><button className="body" onClick={() => p.openList(list.id)}>
      <span className="title">{list.name}</span>{entries.length > 0 && <span className="sub">{entries.slice(0, 6).join(', ')}{entries.length > 6 && ` and ${entries.length - 6} more`}</span>}</button></li>)}</ul></section>}
    {found.done.length > 0 && <section><h2>Done</h2><ul>{found.done.slice(0, 20).map(row)}</ul></section>}
  </div>
}

type Filtered = { filter: Filter; setFilter: (f: Filter) => void }

/** One of the lists under the calendar, as far ahead as Settings says, with a button for what comes later. */
function Coming({ name, list, span, who, ...p }: Ctx & { name: string; list: { item: Item; start: string }[]; span: Span; who: boolean }) {
  const [all, setAll] = useState(false), near = list.filter(x => within(x.start, p.now, span)), later = list.length - near.length, seen = all ? list : near
  return <section><h2>Upcoming {name}</h2>
    {seen.length ? <ul>{seen.map(x => <Row key={x.item.id} {...p} e={parent(x.item, x.start, false)} showDay />)}</ul> : <p className="empty">No {name} {later ? `in the next ${spanText(span)}` : 'coming up'}{who ? ' for this person' : ''}.</p>}
    {later > 0 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${later} later ${later === 1 ? name.slice(0, -1) : name}`}</button>}
  </section>
}

function Calendar({ day, setDay, filter, setFilter, ...p }: Ctx & Filtered & { day: string; setDay: (d: string) => void }) {
  const { data, done, now } = p
  const [month, setMonth] = useState(monthStart(day))
  const first = weekStart(month)
  const filters = useFilters({ data, filter, set: setFilter, on: 'calendar' })
  const entries = useMemo(() => entriesBetween(data.items, done, first, addDays(first, 41)).filter(e => (e.lead ? passesPrior(filter, e.item, e.lead, data) : passesBundle(filter, e.item, data, done))).filter(e => !e.done && (e.lead || !covered(data.items, done, e.item))).filter(e => isFor(personOf(e), filter.who) || (!e.lead && openParts(data.items, done, e.item.id).some(i => isFor(i.personId, filter.who)))), [data, done, first, filter])
  const weeks = weekStart(addDays(addMonths(month, 1), -1)) >= addDays(first, 35) ? 6 : 5
  const byDay = new Map<string, Entry[]>()
  for (const e of entries) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e])
  const spans = useMemo(() => bars(entries), [entries])
  const go = (n: number) => { const m = addMonths(month, n); setMonth(m); setDay(m === monthStart(now) ? now : m) }
  const list = byDay.get(day) ?? []
  // Pick-up days are in the calendar itself; here they would push everything else away.
  const coming = upcomingEvents(data.items.filter(i => !i.synced), now).filter(x => isFor(x.item.personId, filter.who)
    // A filter on kinds of events counts here too; one on to-do categories says nothing about them.
    && (!aboutEvents(filter.cats) || passes(filter, x.item, data)))
  const isBday = (i: Item) => i.type === 'birthday' || !!i.partyOf
  const events = coming.filter(x => x.item.type !== 'holiday' && !isBday(x.item)), trips = coming.filter(x => x.item.type === 'holiday'), bdays = coming.filter(x => isBday(x.item))
  const ahead = usePref(loadAhead)
  const wants = (...ids: string[]) => !aboutEvents(filter.cats) || filter.cats.some(c => ids.includes(c))
  return (
    <main>
      <header className="month">
        <h1>{fmt(month, { month: 'long' })} <span>{month.slice(0, 4)}</span></h1>
        {(month !== monthStart(now) || day !== now) && <button className="link" onClick={() => { setMonth(monthStart(now)); setDay(now) }}>Today</button>}
        <button className="icon" onClick={() => go(-1)} aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden><path d="m14.5 5-7 7 7 7" /></svg></button>
        <button className="icon" onClick={() => go(1)} aria-label="Next month"><svg viewBox="0 0 24 24" aria-hidden><path d="m9.5 5 7 7-7 7" /></svg></button>
      </header>
      <div className="tools">{filters.button}{filters.panel}</div>
      <div className="grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} className="wd" aria-hidden>{d}</span>)}
        {Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i)).map(d => {
          const es = byDay.get(d) ?? [], on = (spans.get(d) ?? []).filter(b => b.lane < 3), dots = es.filter(e => !on.some(b => b.e.id === e.id))
          return (
            <button key={d} className="cell" data-out={monthStart(d) !== month} data-today={d === now} aria-pressed={d === day} aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${es.length} planned`} onClick={() => setDay(d)}>
              <b>{Number(d.slice(8))}</b>
              {on.length > 0 && <span className="bars">{Array.from({ length: on[on.length - 1].lane + 1 }, (_, l) => on.find(b => b.lane === l)).map((b, l) => <i key={l} data-first={b?.first} data-last={b?.last} className={b && `c-${colorOf(b.e, data)}`} />)}</span>}
              <span className="marks">{dots.slice(0, 4).map(e => <i key={e.id} data-done={e.done} data-lead={!!e.lead} data-deadline={e.role === 'deadline'} className={`c-${colorOf(e, data)}`} />)}</span>
            </button>
          )
        })}
      </div>
      <section><h2>{fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {list.length ? <ul>{list.map(e => <RowWithPriors key={e.id} {...p} e={e} />)}</ul> : day >= now && <p className="empty">{filters.active ? 'Nothing on this day with this filter.' : 'Nothing planned. Tap Add to put something on this day.'}</p>}
      </section>
      {wants(REGULAR) && <Coming {...p} name="events" list={events} span={ahead.events} who={!!filter.who} />}
      {wants('holiday') && (trips.length > 0 || filter.cats.includes('holiday')) && <Coming {...p} name="trips" list={trips} span={ahead.trips} who={!!filter.who} />}
      {wants('birthday') && (bdays.length > 0 || filter.cats.includes('birthday')) && <Coming {...p} name="birthdays" list={bdays} span={ahead.birthdays} who={!!filter.who} />}
    </main>
  )
}

function Todo({ send, filter, setFilter, onCategories, goCompleted, ...p }: Ctx & Filtered & { send: Send; onCategories: () => void; goCompleted: () => void }) {
  const { data, done, now } = p
  const { who } = filter
  const filters = useFilters({ data, filter, set: setFilter, on: 'todo', onCategories })
  const mine = (e: Pick<Entry, 'item' | 'lead'>) => isFor(personOf(e), who) || (!e.lead && openParts(data.items, done, e.item.id).some(i => isFor(i.personId, who)))
  const [bundling, setBundling] = useState(false)
  const itself = (i: Item) => passesBundle(filter, i, data, done) && !(filter.statuses.length && i.kind === 'event')
  // Someone's own item comes with all its priors. A prior for them on another's item brings only itself, under its parent.
  // Of the external events only the coming week, since there can be many.
  const lines = data.items.filter(i => (!i.synced || i.date! <= addDays(now, 7)) && !bundleOf(data.items, done, i) && (itself(i) || i.leads.some(l => passesPrior(filter, i, l, data)))).map(i => line(i, done, now)).filter(l => l !== null)
    // One that does not fit the filter is only there for the priors that do.
    .map(l => (itself(l.item) ? l : { ...l, priors: l.priors.filter(e => passesPrior(filter, l.item, e.lead!, data)) })).filter(l => l.priors.length || itself(l.item))
    .map(l => (mine({ item: l.item, lead: null }) ? { ...l, after: l.item.follows } : { ...l, priors: l.priors.filter(mine), after: l.item.follows.filter(f => isFor(f.personId ?? l.item.personId, who)) }))
    .filter(l => l.priors.length || l.after.length || (l.item.kind === 'todo' && mine({ item: l.item, lead: null })))
    // A bundle goes by the first date in it.
    .map(l => ({ ...l, sort: [l.sort, ...openParts(data.items, done, l.item.id).map(i => i.date ?? '9999')].sort()[0] }))
    .sort((a, b) => a.sort.localeCompare(b.sort))
  const on = chosen(filter, data)
  /** With a filter, a bundle that is only there for something in it goes with that. */
  const under = (i: Item) => { const own = groupOf(i); return !on.length || on.includes(own) ? own : [...openParts(data.items, done, i.id).map(groupOf), ...i.leads.map(l => l.categoryId ?? '')].find(c => on.includes(c)) ?? own }
  const groups: { id: string; name: string; color: string }[] = [
    { id: EVENTS, name: 'For upcoming events', color: 'red' }, { id: EXTERNAL, name: 'For external events', color: 'white' }, ...data.categories, { id: '', name: data.categories.length ? 'No category' : 'To-dos', color: 'grey' },
  ]
  return (
    <main>
      <header className="month tight"><h1>To-do</h1><button className="filterbtn" onClick={() => setBundling(true)}><svg viewBox="0 0 24 24" aria-hidden><path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" /></svg>Bundle</button><button className="filterbtn" onClick={goCompleted}><svg viewBox="0 0 24 24" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>Completed</button>{filters.button}</header>
      <Switch label="Show to-dos of" value={who} options={[['', 'All'], ...data.people.map(x => [x.id, x.name] as [string, string])]} onPick={w => setFilter({ ...filter, who: w })} />
      {filters.panel}
      {bundling && <BundleSheet data={data} done={done} now={now} send={send} close={() => setBundling(false)} />}
      {groups.map(c => {
        const list = lines.filter(l => under(l.item) === c.id)
        // An empty category stays visible to add to; the two other groups only show when they hold something.
        if (on.length && !on.includes(c.id)) return null
        if (!list.length && !on.includes(c.id) && (filter.repeats === 'yes' || c.id === EVENTS || c.id === EXTERNAL || (!c.id && data.categories.length > 0))) return null
        return (
          <section key={c.id} className={`group c-${c.color}`}>
            <h2><i aria-hidden />{c.name}</h2>
            <ul>{list.map(l => <Fragment key={l.item.id}>
              <Row {...p} e={parent(l.item, l.start, false)} showDay={!!l.start} />
              {l.priors.map(e => <Row key={e.id} {...p} e={e} showDay nested />)}
              <Parts {...p} of={l.item} all />
              {l.after.map(f => <FollowRow key={f.id} item={l.item} follow={f} start={l.start} data={data} open={p.open} label={<ListLabels data={data} done={done} now={now} openList={p.openList} item={l.item} leadId={f.id} start={l.start} />} />)}
            </Fragment>)}</ul>
            {c.id === EVENTS || c.id === EXTERNAL ? !list.length && <p className="empty">Nothing to do for events.</p>
              : filter.repeats === 'yes' ? !list.length && <p className="empty">Nothing that repeats here.</p>
              : filter.when !== 'dated' ? <QuickAdd label={c.id ? c.name : 'to-dos'} add={title => {
                const item: Item = { ...blank('todo', null), title, categoryId: c.id || guess(title, data.categories)?.id || null, personId: who || null, status: filter.statuses.length === 1 ? filter.statuses[0] as Status : 'open' }
                return send({ action: 'save', item, isNew: true }, d => ({ ...d, items: [...d.items, item] }))
              }} /> : !list.length && <p className="empty">Nothing scheduled here.</p>}
          </section>
        )
      })}
      {filter.repeats === 'yes' && !on.length && !lines.length && <p className="empty">Nothing that repeats fits this filter.</p>}
    </main>
  )
}

/** Everything ticked in the past week, newest first. Unticking puts it back where it was. */
function Completed({ filter, setFilter, back, ...p }: Ctx & Filtered & { back: () => void }) {
  const { data, now } = p
  const { who } = filter
  // Everything here is closed, so the status filter of the To-do tab does not count.
  const all = { ...filter, statuses: [] }
  const filters = useFilters({ data, filter: all, set: setFilter, on: 'done' })
  const list = data.done.filter(d => Date.parse(d.at) > Date.now() - KEEP_DAYS * DAY).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).flatMap(d => {
    const item = data.items.find(i => i.id === d.itemId), [start, leadId] = d.key.split('|')
    if (!item) return []
    const lead = item.leads.find(l => l.id === leadId)
    if (lead ? !passesPrior(all, item, lead, data) : !passes(all, item, data)) return []
    if (leadId ? !lead : item.kind !== 'todo') return []
    const e: Entry = lead ? { ...parent(item, start, true), ...leadMoment(start, item.time, lead), id: item.id + d.key, lead, key: d.key, tickable: true } : { ...parent(item, start, true), id: item.id + d.key }
    return isFor(personOf(e), who) ? [{ e, on: localDay(new Date(d.at)) }] : []
  })
  const days = [...new Set(list.map(x => x.on))]
  return (
    <main>
      <button className="link back" onClick={back}><svg viewBox="0 0 24 24" aria-hidden><path d="m14.5 5-7 7 7 7" /></svg>To-do</button>
      <header className="month"><h1>Completed</h1>{filters.button}</header>
      <Switch label="Show completed to-dos of" value={who} options={[['', 'All'], ...data.people.map(x => [x.id, x.name] as [string, string])]} onPick={w => setFilter({ ...filter, who: w })} />
      {filters.panel}
      <p className="empty">From the past {KEEP_DAYS} days. Done or skipped. Untick something to bring it back.</p>
      {!list.length && <p className="empty">Nothing completed{who || filters.active ? ' with this filter' : ' yet'}.</p>}
      {days.map(d => <section key={d}><h2>{relative(d, now)}</h2><ul>{list.filter(x => x.on === d).map(({ e }) => <Row key={e.id} {...p} e={e} />)}</ul></section>)}
    </main>
  )
}
