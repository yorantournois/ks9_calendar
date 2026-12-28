'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addDays, addMonths, fmt, monthStart, relative, today, weekStart } from '../lib/dates.ts'
import { currentTurn, doneSet, entriesBetween, overdue, type Entry } from '../lib/occurrences.ts'
import type { Data, Item, Tag } from '../lib/types.ts'
import Filters, { passes } from './Filters.tsx'
import ItemSheet, { blank, type Draft } from './ItemSheet.tsx'
import Settings from './Settings.tsx'

export type Send = (body: Record<string, unknown>, optimistic?: (d: Data) => Data) => Promise<string | null>
type Tab = 'home' | 'calendar' | 'todo'

export default function App() {
  const [data, setData] = useState<Data | null>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [settings, setSettings] = useState(false)
  const [toast, setToast] = useState('')
  const [now, setNow] = useState(today)
  const [day, setDay] = useState(now)
  const [who, setWho] = useState('')
  const [todoCats, setTodoCats] = useState<string[]>([])
  const [calCats, setCalCats] = useState<string[]>([])
  // Every change gets a number; an answer older than the newest change is ignored.
  const version = useRef(0)
  const pending = useRef(0)
  // What the server last confirmed, to go back to when a change fails.
  const saved = useRef<Data | null>(null)

  const load = useCallback(async (quiet = false) => {
    setNow(today())
    if (pending.current) return
    const v = version.current
    try {
      const r = await fetch('/api/data', { cache: 'no-store' })
      if (r.status === 401) return location.reload()
      const j = await r.json()
      if (!r.ok) { if (!quiet) setToast(j.error); return }
      if (v === version.current) { saved.current = j; setData(j) }
    } catch { if (!quiet) setToast('No connection. Showing what was loaded last.') }
  }, [])
  useEffect(() => {
    load()
    const visible = () => document.visibilityState === 'visible' && load()
    const t = setInterval(visible, 30_000)
    document.addEventListener('visibilitychange', visible)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', visible) }
  }, [load])
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(''), 5000); return () => clearTimeout(t) } }, [toast])

  /** Saves a change. Returns an error message, or null when it worked. */
  const send: Send = useCallback(async (body, optimistic) => {
    const v = ++version.current
    pending.current++
    if (optimistic) setData(d => d && optimistic(d))
    let error: string | null = null
    try {
      const r = await fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const j = await r.json()
      if (r.status === 401) location.reload()
      if (!r.ok) error = j.error
      else { saved.current = j; if (v === version.current) setData(j) }
    } catch { error = 'Not saved: no connection. Try again.' }
    pending.current--
    if (error) { setToast(error); if (!pending.current) setData(saved.current) }
    if (!pending.current && (error || v !== version.current)) load(true)
    return error
  }, [load])

  const done = useMemo(() => doneSet(data?.done ?? []), [data])
  const tick = (item: Item, key: string, on: boolean) =>
    send({ action: 'tick', id: item.id, key, done: on }, d => ({
      ...d, done: on ? [{ itemId: item.id, key, at: new Date().toISOString() }, ...d.done] : d.done.filter(x => !(x.itemId === item.id && x.key === key)),
    }))

  if (!data) return <main className="loading"><div className="plate big" aria-hidden>9</div><p role="status">{toast || 'Opening…'}</p>{toast && <button className="primary" onClick={() => { setToast(''); load() }}>Try again</button>}</main>

  const ctx: Ctx = { data, done, now, tick, open: setDraft }
  // A new item starts with what is being looked at: the day, the person, or the one chosen category.
  const add = () => {
    const cats = tab === 'todo' ? todoCats : tab === 'calendar' ? calCats : []
    const item = blank(tab === 'todo' ? 'todo' : 'event', tab === 'todo' ? null : tab === 'calendar' ? day : now)
    setDraft({ item: { ...item, categoryId: cats.length === 1 ? cats[0] || null : null, personId: (tab === 'todo' && who) || null }, isNew: true })
  }

  return (
    <div className="app">
      {tab === 'home' && <Home {...ctx} goTodo={() => setTab('todo')} onSettings={() => setSettings(true)} />}
      {tab === 'calendar' && <Calendar {...ctx} day={day} setDay={setDay} cats={calCats} setCats={setCalCats} />}
      {tab === 'todo' && <Todo {...ctx} send={send} who={who} setWho={setWho} cats={todoCats} setCats={setTodoCats} />}
      <nav aria-label="Main">
        <NavButton on={tab === 'home'} label="Home" onClick={() => setTab('home')} d="M4 11 12 4l8 7v9h-5.5v-5.5h-5V20H4z" />
        <NavButton on={tab === 'calendar'} label="Calendar" onClick={() => setTab('calendar')} d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7" />
        <NavButton on={tab === 'todo'} label="To-do" onClick={() => setTab('todo')} d="m4 7 2 2 3.5-4M13 7h7M4 16l2 2 3.5-4M13 16h7" />
        <button className="add" onClick={add}><svg viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>Add</button>
      </nav>
      {draft && <ItemSheet key={draft.item.id} draft={draft} data={data} send={send} close={() => setDraft(null)} />}
      {settings && <Settings data={data} send={send} close={() => setSettings(false)} />}
      <div className="toast" role="status" data-on={!!toast}>{toast}</div>
    </div>
  )
}
type Ctx = { data: Data; done: Set<string>; now: string; tick: (i: Item, key: string, on: boolean) => void; open: (d: Draft) => void }

function NavButton({ on, label, onClick, d }: { on: boolean; label: string; onClick: () => void; d: string }) {
  return <button aria-current={on ? 'page' : undefined} onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden><path d={d} /></svg>{label}</button>
}
const find = (tags: Tag[], id: string | null) => tags.find(t => t.id === id)

function Who({ data, item }: { data: Data; item: Item }) {
  const p = find(data.people, item.personId)
  return p ? <span className={`who c-${p.color}`}>{p.name}</span> : null
}
function Check({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={on} onChange={e => onChange(e.target.checked)} aria-label={label} /><span aria-hidden /></label>
}

function Row({ e, data, now, tick, open, showDay }: Ctx & { e: Entry; showDay?: boolean }) {
  const { item, lead } = e
  const cat = find(data.categories, item.categoryId)
  const title = lead ? lead.text || `Coming up: ${item.title}` : item.title
  const bits: string[] = []
  if (showDay) bits.push(relative(e.day, now))
  if (lead) bits.push(`For ${item.title}, ${relative(e.start, now).toLowerCase() === 'today' ? 'today' : fmt(e.start, { weekday: 'short', day: 'numeric', month: 'short' })}`)
  else if (item.endDate) bits.push(`Until ${fmt(addDays(e.start, (Date.parse(item.endDate) - Date.parse(item.date!)) / 864e5), { weekday: 'short', day: 'numeric', month: 'short' })}`)
  const time = !lead && e.day === e.start && item.time
  return (
    <li className={`row c-${cat?.color ?? 'grey'}`} data-done={e.done} data-lead={!!lead}>
      {e.tickable ? <Check on={e.done} label={`Done: ${title}`} onChange={v => tick(item, e.key, v)} /> : <span className="bar" aria-hidden />}
      <button className="body" onClick={() => open({ item, isNew: false, start: e.start })}>
        <span className="title">{title}</span>
        {bits.length > 0 && <span className="sub">{bits.join(', ')}</span>}
      </button>
      <Who data={data} item={item} />
      {time && <span className="time">{item.time}{item.endTime && <small>{item.endTime}</small>}</span>}
    </li>
  )
}

function Home(p: Ctx & { goTodo: () => void; onSettings: () => void }) {
  const { data, done, now } = p
  const late = useMemo(() => overdue(data.items, done, now), [data, done, now])
  const week = useMemo(() => entriesBetween(data.items, done, now, addDays(now, 6)), [data, done, now])
  const todays = week.filter(e => e.day === now)
  const days = Array.from({ length: 6 }, (_, i) => addDays(now, i + 1)).map(d => [d, week.filter(e => e.day === d)] as const).filter(([, l]) => l.length)
  const loose = data.items.filter(i => i.kind === 'todo' && !i.date && !done.has(i.id + '#'))
  return (
    <main>
      <header className="today">
        <div className="plate big" aria-hidden>{Number(now.slice(8))}</div>
        <div><h1>{fmt(now, { weekday: 'long' })}</h1><p>{fmt(now, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
        <button className="icon" onClick={p.onSettings} aria-label="Categories"><svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></svg></button>
      </header>
      {late.length > 0 && <section><h2 className="late">Still open</h2><ul>{late.map(e => <Row key={e.id} {...p} e={e} showDay />)}</ul></section>}
      <section><h2>Today</h2>
        {todays.length ? <ul>{todays.map(e => <Row key={e.id} {...p} e={e} />)}</ul> : <p className="empty">Nothing planned today.</p>}
      </section>
      <section><h2>Next days</h2>
        {days.length ? days.map(([d, list]) => (
          <div className="dayrow" key={d}>
            <div className="daytag"><div className="plate" aria-hidden>{Number(d.slice(8))}</div><h3><span className="vh">{fmt(d, { day: 'numeric', month: 'long' })}, </span>{fmt(d, { weekday: 'short' })}</h3></div>
            <ul>{list.map(e => <Row key={e.id} {...p} e={e} />)}</ul>
          </div>)) : <p className="empty">The coming six days are free.</p>}
      </section>
      <section><h2>To do, any time</h2>
        {loose.length ? <ul>{loose.slice(0, 5).map(i => <LooseRow key={i.id} {...p} item={i} />)}</ul> : <p className="empty">No open to-dos.</p>}
        {loose.length > 5 && <button className="link" onClick={p.goTodo}>Show all {loose.length} to-dos</button>}
      </section>
    </main>
  )
}

function LooseRow({ item, ...p }: Ctx & { item: Item }) {
  const turn = item.date ? currentTurn(item, p.done, p.now) : ''
  if (turn === null) return null
  const e: Entry = { id: item.id, item, day: turn, start: turn, lead: null, key: turn, tickable: true, done: p.done.has(`${item.id}#${turn}`) }
  return <Row {...p} e={e} showDay={!!turn} />
}

type Cats = { cats: string[]; setCats: (c: string[]) => void }

function Calendar({ day, setDay, cats, setCats, ...p }: Ctx & Cats & { day: string; setDay: (d: string) => void }) {
  const { data, done, now } = p
  const [month, setMonth] = useState(monthStart(day))
  const first = weekStart(month)
  const entries = useMemo(() => entriesBetween(data.items.filter(i => passes(cats, i, data)), done, first, addDays(first, 41)), [data, done, first, cats])
  const weeks = weekStart(addDays(addMonths(month, 1), -1)) >= addDays(first, 35) ? 6 : 5
  const byDay = new Map<string, Entry[]>()
  for (const e of entries) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e])
  const go = (n: number) => { const m = addMonths(month, n); setMonth(m); setDay(m === monthStart(now) ? now : m) }
  const list = byDay.get(day) ?? []
  return (
    <main>
      <header className="month">
        <h1>{fmt(month, { month: 'long' })} <span>{month.slice(0, 4)}</span></h1>
        {(month !== monthStart(now) || day !== now) && <button className="link" onClick={() => { setMonth(monthStart(now)); setDay(now) }}>Today</button>}
        <button className="icon" onClick={() => go(-1)} aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden><path d="m14.5 5-7 7 7 7" /></svg></button>
        <button className="icon" onClick={() => go(1)} aria-label="Next month"><svg viewBox="0 0 24 24" aria-hidden><path d="m9.5 5 7 7-7 7" /></svg></button>
      </header>
      <Filters data={data} cats={cats} setCats={setCats} />
      <div className="grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} className="wd" aria-hidden>{d}</span>)}
        {Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i)).map(d => {
          const es = byDay.get(d) ?? []
          return (
            <button key={d} className="cell" data-out={monthStart(d) !== month} data-today={d === now} aria-pressed={d === day} aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${es.length} planned`} onClick={() => setDay(d)}>
              <b>{Number(d.slice(8))}</b>
              <span className="marks">{es.slice(0, 4).map(e => <i key={e.id} data-done={e.done} data-lead={!!e.lead} className={`c-${find(data.categories, e.item.categoryId)?.color ?? 'grey'}`} />)}</span>
            </button>
          )
        })}
      </div>
      <section><h2>{fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        {list.length ? <ul>{list.map(e => <Row key={e.id} {...p} e={e} />)}</ul> : <p className="empty">{cats.length ? 'Nothing in these categories on this day.' : 'Nothing planned. Tap Add to put something on this day.'}</p>}
      </section>
    </main>
  )
}

function Todo({ send, who, setWho, cats, setCats, ...p }: Ctx & Cats & { send: Send; who: string; setWho: (w: string) => void }) {
  const { data, done, now } = p
  const mine = (i: Item) => (!who || i.personId === who) && passes(cats, i, data)
  const todos = data.items.filter(i => i.kind === 'todo' && mine(i))
  const open = todos.filter(i => (i.date ? currentTurn(i, done, now) !== null : !done.has(i.id + '#')))
    .sort((a, b) => (a.date ? currentTurn(a, done, now)! : '9').localeCompare(b.date ? currentTurn(b, done, now)! : '9'))
  const byId = new Map(data.items.map(i => [i.id, i]))
  const recent = data.done.filter(d => { const i = byId.get(d.itemId); return i && i.kind === 'todo' && mine(i) }).slice(0, 15)
  const groups = ([...data.categories, null] as (Tag | null)[]).filter(c => !cats.some(x => !x || find(data.categories, x)) || cats.includes(c?.id ?? ''))
  return (
    <main>
      <header className="month"><h1>To-do</h1></header>
      <div className="switch three" role="group" aria-label="Show to-dos of">
        <button aria-pressed={!who} onClick={() => setWho('')}>All</button>
        {data.people.map(x => <button key={x.id} aria-pressed={who === x.id} onClick={() => setWho(x.id)}>{x.name}</button>)}
      </div>
      <Filters data={data} cats={cats} setCats={setCats} />
      {groups.map(c => {
        const list = open.filter(i => i.categoryId === (c?.id ?? null))
        if (!c && !list.length && data.categories.length && !cats.includes('')) return null
        return (
          <section key={c?.id ?? 'none'} className={`group c-${c?.color ?? 'grey'}`}>
            <h2><i aria-hidden />{c?.name ?? 'Other'}</h2>
            <ul>{list.map(i => <LooseRow key={i.id} {...p} item={i} />)}</ul>
            <QuickAdd label={c?.name ?? 'Other'} add={title => {
              const item: Item = { ...blank('todo', null), title, categoryId: c?.id ?? null, personId: who || null }
              return send({ action: 'save', item, isNew: true }, d => ({ ...d, items: [...d.items, item] }))
            }} />
          </section>
        )
      })}
      {recent.length > 0 && <details><summary>Recently done</summary><ul>{recent.map(d => {
        const item = byId.get(d.itemId)!
        return <Row key={d.itemId + d.key} {...p} showDay={!!d.key} e={{ id: '', item, day: d.key, start: d.key, lead: null, key: d.key, tickable: true, done: true }} />
      })}</ul></details>}
    </main>
  )
}

function QuickAdd({ label, add }: { label: string; add: (title: string) => Promise<string | null> }) {
  const [v, setV] = useState('')
  return (
    <form className="quick" onSubmit={async e => {
      e.preventDefault()
      const t = v.trim()
      if (!t) return
      setV('')
      if (await add(t)) setV(cur => cur || t)
    }}>
      <input value={v} onChange={e => setV(e.target.value)} maxLength={200} placeholder={`Add to ${label}`} aria-label={`Add a to-do to ${label}`} enterKeyHint="done" />
      {v.trim() && <button>Add</button>}
    </form>
  )
}
