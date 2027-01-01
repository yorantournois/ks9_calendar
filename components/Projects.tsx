'use client'
import { Fragment, useEffect, useState } from 'react'
import { bars } from '../lib/bars.ts'
import { addDays, addMonths, diffDays, fmt, monthStart, relative, weekStart } from '../lib/dates.ts'
import { canJoin, doneOn, ideas, inProject, progress, putIn, type Idea } from '../lib/projects.ts'
import { entriesBetween, line, own as parent, upcomingEvents, type Entry } from '../lib/occurrences.ts'
import { reorder } from '../lib/lists.ts'
import { STATUSES, type Data, type Item, type Project } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { EVENTS } from './Filters.tsx'
import { blank, newId, Pick } from './ItemSheet.tsx'
import QuickAdd from './QuickAdd.tsx'
import Sheet from './Sheet.tsx'
import StatusIcon from './StatusIcon.tsx'
import useSort from './useSort.ts'

type Props = { data: Data; done: Set<string>; now: string; send: Send; open: string | null; setOpen: (id: string | null) => void; row: (e: Entry, nested?: boolean) => React.ReactNode; color: (e: Entry) => string; add: (x: Project, date?: string | null) => void }
const colorOf = (data: Data, p: Project) => data.categories.find(c => c.id === p.categoryId)?.color ?? 'grey'
const NO = 'ks9-no-project'
const refused = (): string[] => { try { return JSON.parse(localStorage.getItem(NO) ?? '[]') } catch { return [] } }
const Bar = ({ done, of }: { done: number; of: number }) => <span className="progress" role="img" aria-label={`${done} of ${of} done`}><i style={{ width: `${of ? (done / of) * 100 : 0}%` }} /></span>

export default function Projects(p: Props) {
  const { data, done, now, send, open, setOpen } = p
  const all = data.projects ?? [], one = all.find(x => x.id === open)
  const [gone, setGone] = useState<string | null>(null), [look, setLook] = useState<string | null>(null), [past, setPast] = useState(false)
  const sort = useSort(ids => send({ action: 'sortProjects', ids: reorder(all, ids).map(x => x.id) }, d => ({ ...d, projects: reorder(d.projects ?? [], ids) })))
  if (one) return <One key={one.id} {...p} project={one} />
  const shown = all.filter(x => !x.finished), over = all.filter(x => x.finished)
  const no = data.noIdeas ?? []
  const found = ideas(data.items, done).filter(i => !no.includes(i.name.toLowerCase()))
  const make = async (i: Idea) => {
    const there = all.find(x => !x.finished && x.name.toLowerCase() === i.name.toLowerCase())
    const project: Project = there ?? { id: newId(), name: i.name, categoryId: i.categoryId }
    const names = new Map(i.items.map(x => [x.id, x.title]))
    if (!(await send({ action: 'makeProject', project, items: i.items }, d => ({ ...d, projects: there ? d.projects : [...(d.projects ?? []), project], items: putIn(d.items, [...names.keys()], project).map(x => (names.has(x.id) ? { ...x, title: names.get(x.id)! } : x)) })))) setOpen(project.id)
  }
  const suggest = (name: string, on: boolean) => send({ action: 'idea', name: name.toLowerCase(), on }, d => ({ ...d, noIdeas: [...(d.noIdeas ?? []).filter(n => n !== name.toLowerCase()), ...(on ? [] : [name.toLowerCase()])] }))
  // In 3.6 each phone kept these for itself.
  useEffect(() => { const old = refused(); if (old.length) { try { localStorage.removeItem(NO) } catch {} for (const n of old) suggest(n, false) } }, [])
  return <main ref={sort.box} data-moving={sort.moving}>
    <header className="month"><h1>Projects</h1></header>
    {!shown.length && <p className="empty">For something with many steps, like a renovation. The to-dos in it stay in all the other tabs too.</p>}
    {shown.map(x => {
      const items = inProject(data.items, x.id), todos = items.filter(i => i.kind === 'todo' && line(i, done, now)), n = progress(items, done), next = todos[0], left = todos.length, stuck = todos.filter(i => i.status === 'blocked').length
      const soon = entriesBetween(items, done, now, addDays(now, 60)).find(e => !e.done && !e.lead && e.item.id !== next?.id)
      return <section key={x.id} className={`listcard c-${colorOf(data, x)}`} {...sort.line(x.id, 'projects')}>
        <button className="listhead" onClick={() => setOpen(x.id)}>
          <span className="title">{x.name}</span><span className="count">{left ? `${left} left` : n.of ? 'All done' : 'Empty'}</span>
          <Bar {...n} />{next && <span className="sub">Next: {next.title}</span>}{soon && <span className="sub">{relative(soon.day, now)}: {soon.item.title}</span>}{(stuck > 0 || x.until) && <span className={`sub${x.until && x.until < now ? ' late' : ''}`}>{[stuck && `${stuck} blocked`, x.until && `${stuck ? 'r' : 'R'}eady by ${when(x.until)}`].filter(Boolean).join(', ')}</span>}
        </button>
      </section>
    })}
    <section><h2>New project</h2>
      <QuickAdd id="newproject" label="projects" placeholder="Name of the project" what="a project" add={async name => {
        const project: Project = { id: newId(), name, categoryId: null }
        const e = await send({ action: 'saveProject', project, isNew: true }, d => ({ ...d, projects: [...(d.projects ?? []), project] }))
        if (!e) setOpen(project.id)
        return e
      }} />
    </section>
    {(found.length > 0 || gone) && <section><h2>From your to-dos</h2>{found.length > 0 && <p className="explain">These already begin with the same name, so they could be a project.</p>}
      {gone && <p className="undo" role="status"><span>{gone} is no longer suggested</span><button type="button" className="link" onClick={() => { suggest(gone, true); setGone(null) }}>Undo</button></p>}
      {found.map(i => <div key={i.name} className="listcard idea">
        <div className="ideahead"><button className="listhead" aria-expanded={look === i.name} onClick={() => setLook(look === i.name ? null : i.name)}><span className="title">{i.name}</span><span className="count">{i.items.length} to-dos</span></button>
          <button className="icon" aria-label={`Don’t suggest ${i.name}`} onClick={() => { suggest(i.name, false); setGone(i.name) }}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button></div>
        {look === i.name && <div className="ideas"><ul>{i.items.map(x => <li key={x.id}>{x.title}</li>)}</ul>
          <p className="explain">“{i.name}:” goes from their names, as the project says that.</p>
          <div className="filterend"><button className="primary" onClick={() => make(i)}>Make project</button></div></div>}
      </div>)}</section>}
    {over.length > 0 && <section><button className="yhead donehead" aria-expanded={past} onClick={() => setPast(!past)}><b>Finished</b><span>{over.length}</span><svg viewBox="0 0 24 24" aria-hidden><path d="m6 9.500 6 6 6-6" /></svg></button>
      {past && over.map(x => <div key={x.id} className="listcard idea"><button className="listhead" onClick={() => setOpen(x.id)}><span className="title">{x.name}</span><span className="count">{fmt(x.finished!.slice(0, 10), { month: 'short', year: 'numeric' })}</span></button></div>)}</section>}
  </main>
}

/** A month of one project: what is planned in it, and faded what was done. */
function Month({ project: x, entries, day, setDay, now, color }: { project: Project; entries: (from: string, to: string) => Entry[]; day: string; setDay: (d: string) => void; now: string; color: Props['color'] }) {
  const [month, setMonth] = useState(monthStart(day || now)), first = weekStart(month)
  const weeks = Math.round(diffDays(first, weekStart(addDays(addMonths(month, 1), -1))) / 7) + 1
  const all = entries(first, addDays(first, weeks * 7 - 1)), spans = bars(all)
  return <section className="mini">
    <header className="month"><h2>{fmt(month, { month: 'long' })} {month.slice(0, 4)}</h2>
      {month !== monthStart(now) && <button className="link" onClick={() => setMonth(monthStart(now))}>Today</button>}
      <button className="icon" onClick={() => setMonth(addMonths(month, -1))} aria-label="Previous month"><svg viewBox="0 0 24 24" aria-hidden><path d="m14.5 5-7 7 7 7" /></svg></button>
      <button className="icon" onClick={() => setMonth(addMonths(month, 1))} aria-label="Next month"><svg viewBox="0 0 24 24" aria-hidden><path d="m9.5 5 7 7-7 7" /></svg></button></header>
    <div className="grid">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} className="wd" aria-hidden>{d}</span>)}
      {Array.from({ length: weeks * 7 }, (_, i) => addDays(first, i)).map(d => {
        const es = all.filter(e => e.day === d), on = (spans.get(d) ?? []).filter(b => b.lane < 2), dots = es.filter(e => !on.some(b => b.e.id === e.id))
        return <button key={d} className="cell" data-out={monthStart(d) !== month} data-today={d === now} data-goal={d === x.until || undefined} aria-pressed={d === day}
          aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${es.length} in this project${d === x.until ? ', ready by' : ''}`} onClick={() => setDay(d === day ? '' : d)}>
          <b>{Number(d.slice(8))}</b>
          {on.length > 0 && <span className="bars">{Array.from({ length: on[on.length - 1].lane + 1 }, (_, l) => on.find(b => b.lane === l)).map((b, l) => <i key={l} data-first={b?.first} data-last={b?.last} className={b && `c-${color(b.e)}`} />)}</span>}
          <span className="marks">{dots.slice(0, 4).map(e => <i key={e.id} data-done={e.done} data-lead={!!e.lead} data-deadline={e.role === 'deadline'} className={`c-${color(e)}`} />)}</span>
        </button>
      })}</div>
  </section>
}
const when = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })
function toGo(now: string, until: string) {
  const n = diffDays(now, until)
  return n === 0 ? 'today' : n < 0 ? `${-n} day${n === -1 ? '' : 's'} ago` : n < 14 ? `${n} day${n === 1 ? '' : 's'} left` : `${Math.round(n / 7)} weeks left`
}

function One({ project: x, data, done, now, send, setOpen, row, color, add }: Props & { project: Project }) {
  const [edit, setEdit] = useState(false), [choose, setChoose] = useState(false), [old, setOld] = useState(false)
  const [day, setDay] = useState(''), [status, setStatus] = useState(''), [sure, setSure] = useState(false)
  const items = inProject(data.items, x.id), n = progress(items, done), cat = data.categories.find(c => c.id === x.categoryId)
  const lines = items.filter(i => i.kind === 'todo').flatMap(i => line(i, done, now) ?? [])
  const closed = items.filter(i => i.kind === 'todo' && i.repeat === 'none' && done.has(`${i.id}#${i.date ?? ''}`))
  // An event has no tick: once its day is over, it has happened.
  const entries = (from: string, to: string) => [...entriesBetween(items, done, from, to).map(e => (e.item.kind === 'event' && !e.lead && e.day < now ? { ...e, done: true } : e)), ...doneOn(items, data.done).filter(e => e.day >= from && e.day <= to)]
  const events = upcomingEvents(items, now), today = day ? entries(day, day) : []
  const has = STATUSES.map(s => ({ ...s, n: lines.filter(l => l.item.status === s.id).length })).filter(s => s.n)
  const chosen = has.some(s => s.id === status) ? status : '', shown = lines.filter(l => !chosen || l.item.status === chosen)
  const save = (c: Partial<Project>) => { const project = { ...x, ...c }; return send({ action: 'saveProject', project }, d => ({ ...d, projects: (d.projects ?? []).map(p => (p.id === x.id ? project : p)) })) }
  const sort = useSort(ids => {
    const order = reorder(items, ids).map(i => i.id)
    send({ action: 'sortInProject', ids: order }, d => ({ ...d, items: d.items.map(i => (order.includes(i.id) ? { ...i, projectSort: order.indexOf(i.id) } : i)) }))
  })
  const finish = <button type="button" className={lines.length ? 'link' : 'primary'} onClick={() => { if (lines.length && !sure) return setSure(true); setOpen(null); save({ finished: new Date().toISOString() }) }}>{sure ? 'Yes, finish it' : 'Finish project'}</button>
  return <main>
    <button className="link back" onClick={() => setOpen(null)}><svg viewBox="0 0 24 24" aria-hidden><path d="m14.5 5-7 7 7 7" /></svg>Projects</button>
    <header className="month"><h1>{x.name}</h1><button className="filterbtn" onClick={() => setEdit(true)}>Edit</button></header>
    <div className={`projecthead c-${colorOf(data, x)}`}><p>{n.of ? `${n.done} of ${n.of} done` : 'No to-dos yet'}{cat && <span><i aria-hidden />{cat.name}</span>}</p><Bar {...n} />
      {x.finished ? <p>Finished {fmt(x.finished.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })}</p> : x.until && <p className={x.until < now ? 'late' : undefined}>Ready by {when(x.until)}, {toGo(now, x.until)}</p>}</div>
    {!x.finished && n.of > 0 && !lines.length && <div className="alldone"><p>Everything is done.</p>{finish}</div>}
    {(items.some(i => i.date) || x.until) && <Month project={x} entries={entries} day={day} setDay={setDay} now={now} color={color} />}
    {day && <section><h2>{fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
      {day === x.until && <p className="explain">The project should be ready.</p>}
      {today.length > 0 && <ul>{today.map(e => <Fragment key={e.id}>{row(e)}</Fragment>)}</ul>}
      {day >= now && !x.finished ? <button type="button" className="chip new choose" onClick={() => add(x, day)}>+ Add on this day</button> : !today.length && <p className="empty">Nothing in this project.</p>}</section>}
    {events.length > 0 && <section><h2>Events</h2><ul>{events.map(u => <Fragment key={u.item.id}>{row(parent(u.item, u.start, false))}</Fragment>)}</ul></section>}
    <section className={`group c-${colorOf(data, x)}`}>
      {(lines.length > 0 || events.length > 0) && <h2>To-dos</h2>}
      {has.length > 1 && <div className="chips statuses" role="group" aria-label="Show only">{has.map(s => <button key={s.id} type="button" className="chip" aria-pressed={chosen === s.id} onClick={() => setStatus(chosen === s.id ? '' : s.id)}><StatusIcon status={s.id} />{s.n} {s.name.toLowerCase()}</button>)}</div>}
      <div className="steps" ref={sort.box} data-moving={sort.moving}>{shown.map((l, k) => <ul key={l.item.id} {...(chosen ? {} : sort.line(l.item.id, 'steps'))}>
        {k === 0 && !chosen && lines.length > 1 && <li className="nextstep">Next</li>}
        {row(parent(l.item, l.start, false))}{l.priors.map(e => <Fragment key={e.id}>{row(e, true)}</Fragment>)}
      </ul>)}</div>
      {!x.finished && <><QuickAdd label={x.name} add={title => {
        const item: Item = { ...blank('todo', null), title, categoryId: x.categoryId, projectId: x.id }
        return send({ action: 'save', item, isNew: true }, d => ({ ...d, items: [...d.items, item] }))
      }} />
      <button type="button" className="chip new choose" onClick={() => setChoose(true)}>+ Add what you already have</button></>}
    </section>
    {shown.length > 1 && !chosen && <p className="explain">Hold a to-do to move it. The top one is what comes next.</p>}
    {closed.length > 0 && <section><button className="yhead donehead" aria-expanded={old} onClick={() => setOld(!old)}><b>Done</b><span>{closed.length}</span><svg viewBox="0 0 24 24" aria-hidden><path d="m6 9.500 6 6 6-6" /></svg></button>
      {old && <ul>{closed.map(i => <Fragment key={i.id}>{row(parent(i, i.date ?? '', true))}</Fragment>)}</ul>}</section>}
    {x.finished ? <div className="finish"><button type="button" className="link" onClick={() => save({ finished: null })}>Reopen project</button></div>
      : items.length > 0 && (lines.length > 0 || !n.of) && <div className="finish">{sure && <p className="explain">{lines.length === 1 ? '1 to-do is still open. It stays' : `${lines.length} to-dos are still open. They stay`} in your other tabs.</p>}{finish}</div>}
    {edit && <Edit project={x} data={data} save={save} send={send} close={() => setEdit(false)} gone={() => setOpen(null)} />}
    {choose && <Choose project={x} data={data} done={done} now={now} send={send} close={() => setChoose(false)} />}
  </main>
}

function Edit({ project: x, data, save, send, close, gone }: { save: (c: Partial<Project>) => Promise<string | null>; project: Project; data: Data; send: Send; close: () => void; gone: () => void }) {
  const [sure, setSure] = useState(false)
  return <Sheet title="Edit project" close={close}><div className="listsheet">
    <label>Name<input defaultValue={x.name} maxLength={60} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = x.name; else if (n !== x.name) save({ name: n }) }} /></label>
    <Pick label="Usual category" tags={data.categories} value={x.categoryId} none="None" onPick={categoryId => save({ categoryId })} />
    <p className="explain">{x.categoryId ? `Every to-do you add here is ${data.categories.find(c => c.id === x.categoryId)?.name}. You can still change it for a single one.` : 'Every to-do you add here gets this category by itself.'}</p>
    <label>Ready by, if you like<input type="date" value={x.until ?? ''} onChange={e => save({ until: e.target.value || null })} /></label>
    <div className="danger"><button className="link red" onClick={async () => { if (!sure) return setSure(true); gone(); await send({ action: 'deleteProject', id: x.id }, d => ({ ...d, projects: (d.projects ?? []).filter(p => p.id !== x.id), items: d.items.map(i => (i.projectId === x.id ? { ...i, projectId: null } : i)) })) }}>{sure ? 'Yes, delete this project' : 'Delete project'}</button>
      {sure && <p className="explain">What is in it stays, without a project.</p>}</div>
  </div></Sheet>
}

function Choose({ project: x, data, done, now, send, close }: { project: Project; data: Data; done: Set<string>; now: string; send: Send; close: () => void }) {
  const [on, setOn] = useState<string[]>([]), [search, setSearch] = useState('')
  const free = data.items.filter(i => canJoin(i) && !i.projectId && !i.awaiting && (i.kind === 'event' ? upcomingEvents([i], now).length : line(i, done, now))), words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const list = free.filter(i => on.includes(i.id) || words.every(w => i.title.toLowerCase().includes(w)))
  const groups = [{ id: EVENTS, name: 'Events', color: 'red' }, ...data.categories, { id: '', name: 'No category', color: 'grey' }].sort((a, b) => Number(b.id === x.categoryId) - Number(a.id === x.categoryId))
  return <Sheet title={`Add to ${x.name}`} close={close}><div className="spot">
    {free.length > 8 && <input data-own-enter value={search} placeholder="Search" aria-label="Search" onChange={e => setSearch(e.target.value)} />}
    {!list.length && <p className="empty">{words.length ? 'Nothing fits this search.' : 'Everything you have is in a project already.'}</p>}
    <div className="picker">{groups.map(g => { const mine = list.filter(i => (i.kind === 'event' ? EVENTS : i.categoryId ?? '') === g.id); return mine.length > 0 && <section key={g.id} className={`group c-${g.color}`}><h3><i aria-hidden />{g.name}</h3>
      <ul>{mine.map(i => <li key={i.id} className="row"><label className="tickrow"><span className="check"><input type="checkbox" checked={on.includes(i.id)} onChange={e => setOn(e.target.checked ? [...on, i.id] : on.filter(y => y !== i.id))} /><span aria-hidden /></span><span className="title">{i.title}{i.date && <small className="sub">{when(i.date)}</small>}</span></label></li>)}</ul></section> })}</div>
    <button type="button" className="primary" onClick={() => { if (on.length) send({ action: 'toProject', projectId: x.id, ids: on }, d => ({ ...d, items: putIn(d.items, on, x) })); close() }}>{on.length ? `Add ${on.length}` : 'Done'}</button>
  </div></Sheet>
}
