'use client'
import { Fragment, useState } from 'react'
import { ideas, inProject, progress, putIn, type Idea } from '../lib/projects.ts'
import { line, own as parent, type Entry } from '../lib/occurrences.ts'
import { reorder } from '../lib/lists.ts'
import type { Data, Item, Project } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { Switch } from './Filters.tsx'
import { blank, newId, Pick } from './ItemSheet.tsx'
import { Lock, other } from './Private.tsx'
import QuickAdd from './QuickAdd.tsx'
import Sheet from './Sheet.tsx'
import useSort from './useSort.ts'

type Props = { data: Data; done: Set<string>; now: string; send: Send; open: string | null; setOpen: (id: string | null) => void; row: (e: Entry, nested?: boolean) => React.ReactNode }
const SEEN: [string, string][] = [['', 'Both of you'], ['me', 'Only me']]
const colorOf = (data: Data, p: Project) => data.categories.find(c => c.id === p.categoryId)?.color ?? 'grey'
const NO = 'ks9-no-project'
const refused = (): string[] => { try { return JSON.parse(localStorage.getItem(NO) ?? '[]') } catch { return [] } }
const Bar = ({ done, of }: { done: number; of: number }) => <span className="progress" role="img" aria-label={`${done} of ${of} done`}><i style={{ width: `${of ? (done / of) * 100 : 0}%` }} /></span>

export default function Projects(p: Props) {
  const { data, done, now, send, open, setOpen } = p
  const all = data.projects ?? [], one = all.find(x => x.id === open)
  const [seen, setSeen] = useState('both'), [filter, setFilter] = useState(false), [only, setOnly] = useState(false)
  const [no, setNo] = useState(refused), [look, setLook] = useState<string | null>(null)
  const sort = useSort(ids => send({ action: 'sortProjects', ids: reorder(all, ids).map(x => x.id) }, d => ({ ...d, projects: reorder(d.projects ?? [], ids) })))
  if (one) return <One key={one.id} {...p} project={one} />
  const shown = all.filter(x => seen === 'all' || (seen === 'me') === !!x.only)
  const found = ideas(data.items, done).filter(i => !no.includes(i.name.toLowerCase()))
  const make = async (i: Idea) => {
    const there = all.find(x => !x.only && x.name.toLowerCase() === i.name.toLowerCase())
    const project: Project = there ?? { id: newId(), name: i.name, categoryId: i.categoryId, only: null }
    const names = new Map(i.items.map(x => [x.id, x.title]))
    if (!(await send({ action: 'makeProject', project, items: i.items }, d => ({ ...d, projects: there ? d.projects : [...(d.projects ?? []), project], items: putIn(d.items, [...names.keys()], project).map(x => (names.has(x.id) ? { ...x, title: names.get(x.id)! } : x)) })))) setOpen(project.id)
  }
  const refuse = (i: Idea) => { const n = [...no, i.name.toLowerCase()]; setNo(n); try { localStorage.setItem(NO, JSON.stringify(n)) } catch {} }
  return <main ref={sort.box} data-moving={sort.moving}>
    <header className="month"><h1>Projects</h1>
      <button className="filterbtn" aria-expanded={filter} onClick={() => setFilter(!filter)}><svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M7 12h10M10 17h4" /></svg>Filter{seen !== 'both' && <b>1</b>}</button></header>
    {filter && <div className="filters"><h3>Visible to</h3><Switch label="Visible to" value={seen} options={[['both', 'For both'], ['me', 'Only me'], ['all', 'All']]} onPick={v => { setSeen(v); setOnly(v === 'me') }} />
      <div className="filterend"><button className="link" onClick={() => setFilter(false)}>Done</button></div></div>}
    {!shown.length && <p className="empty">{seen === 'me' ? 'Nothing here that is only for you.' : 'For something with many steps, like a renovation. The to-dos in it stay in all the other tabs too.'}</p>}
    {shown.map(x => {
      const items = inProject(data.items, x.id), n = progress(items, done), next = items.find(i => line(i, done, now)), left = items.filter(i => line(i, done, now)).length
      return <section key={x.id} className={`listcard c-${colorOf(data, x)}`} {...sort.line(x.id, 'projects')}>
        <button className="listhead" onClick={() => setOpen(x.id)}>
          <span className="title">{x.only && <Lock label="Only you can see this" />}{x.name}</span><span className="count">{left ? `${left} left` : n.of ? 'All done' : 'Empty'}</span>
          <Bar {...n} />{next && <span className="sub">Next: {next.title}</span>}
        </button>
      </section>
    })}
    <section><h2>New project</h2>
      <Switch label="Who can see it" value={only ? 'me' : ''} options={SEEN} onPick={v => setOnly(!!v)} />
      {only && <p className="explain">{other(data.me)} can’t see this project or its to-dos. In this tab it stays out of sight until you choose Only me under Filter.</p>}
      <QuickAdd id="newproject" label="projects" placeholder="Name of the project" what="a project" add={async name => {
        const project: Project = { id: newId(), name, categoryId: null, only: only ? data.me : null }
        const e = await send({ action: 'saveProject', project, isNew: true }, d => ({ ...d, projects: [...(d.projects ?? []), project] }))
        if (!e) setOpen(project.id)
        return e
      }} />
    </section>
    {found.length > 0 && <section><h2>From your to-dos</h2><p className="explain">These already begin with the same name, so they could be a project.</p>
      {found.map(i => <div key={i.name} className="listcard idea">
        <button className="listhead" aria-expanded={look === i.name} onClick={() => setLook(look === i.name ? null : i.name)}><span className="title">{i.name}</span><span className="count">{i.items.length} to-dos</span></button>
        {look === i.name && <div className="ideas"><ul>{i.items.map(x => <li key={x.id}>{x.title}</li>)}</ul>
          <p className="explain">“{i.name}:” goes from their names, as the project says that.</p>
          <div className="filterend"><button className="link" onClick={() => refuse(i)}>Don’t suggest</button><button className="primary" onClick={() => make(i)}>Make project</button></div></div>}
      </div>)}</section>}
  </main>
}

function One({ project: x, data, done, now, send, setOpen, row }: Props & { project: Project }) {
  const [edit, setEdit] = useState(false), [choose, setChoose] = useState(false), [old, setOld] = useState(false)
  const items = inProject(data.items, x.id), n = progress(items, done), cat = data.categories.find(c => c.id === x.categoryId)
  const lines = items.flatMap(i => line(i, done, now) ?? []), closed = items.filter(i => i.repeat === 'none' && done.has(`${i.id}#${i.date ?? ''}`))
  const sort = useSort(ids => {
    const order = reorder(items, ids).map(i => i.id)
    send({ action: 'sortInProject', ids: order }, d => ({ ...d, items: d.items.map(i => (order.includes(i.id) ? { ...i, projectSort: order.indexOf(i.id) } : i)) }))
  })
  return <main>
    <button className="link back" onClick={() => setOpen(null)}><svg viewBox="0 0 24 24" aria-hidden><path d="m14.5 5-7 7 7 7" /></svg>Projects</button>
    <header className="month"><h1>{x.only && <Lock label="Only you can see this" />}{x.name}</h1><button className="filterbtn" onClick={() => setEdit(true)}>Edit</button></header>
    <div className={`projecthead c-${colorOf(data, x)}`}><p>{n.of ? `${n.done} of ${n.of} done` : 'No to-dos yet'}{cat && <span><i aria-hidden />{cat.name}</span>}</p><Bar {...n} /></div>
    <section className={`group c-${colorOf(data, x)}`}>
      <div className="steps" ref={sort.box} data-moving={sort.moving}>{lines.map((l, k) => <ul key={l.item.id} {...sort.line(l.item.id, 'steps')}>
        {k === 0 && lines.length > 1 && <li className="nextstep">Next</li>}
        {row(parent(l.item, l.start, false))}{l.priors.map(e => <Fragment key={e.id}>{row(e, true)}</Fragment>)}
      </ul>)}</div>
      <QuickAdd label={x.name} add={title => {
        const item: Item = { ...blank('todo', null), title, categoryId: x.categoryId, projectId: x.id, ...(x.only && { only: x.only, personId: x.only }) }
        return send({ action: 'save', item, isNew: true }, d => ({ ...d, items: [...d.items, item] }))
      }} />
      <button type="button" className="chip new choose" onClick={() => setChoose(true)}>+ Add to-dos you already have</button>
    </section>
    {lines.length > 1 && <p className="explain">Hold a to-do to move it. The top one is what comes next.</p>}
    {closed.length > 0 && <section><button className="yhead donehead" aria-expanded={old} onClick={() => setOld(!old)}><b>Done</b><span>{closed.length}</span><svg viewBox="0 0 24 24" aria-hidden><path d="m6 9.500 6 6 6-6" /></svg></button>
      {old && <ul>{closed.map(i => <Fragment key={i.id}>{row(parent(i, i.date ?? '', true))}</Fragment>)}</ul>}</section>}
    {edit && <Edit project={x} data={data} send={send} close={() => setEdit(false)} gone={() => setOpen(null)} />}
    {choose && <Choose project={x} data={data} done={done} now={now} send={send} close={() => setChoose(false)} />}
  </main>
}

function Edit({ project: x, data, send, close, gone }: { project: Project; data: Data; send: Send; close: () => void; gone: () => void }) {
  const [sure, setSure] = useState(false)
  const save = (c: Partial<Project>) => { const project = { ...x, ...c }; return send({ action: 'saveProject', project }, d => ({ ...d, projects: (d.projects ?? []).map(p => (p.id === x.id ? project : p)) })) }
  return <Sheet title="Edit project" close={close}><div className="listsheet">
    <label>Name<input defaultValue={x.name} maxLength={60} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = x.name; else if (n !== x.name) save({ name: n }) }} /></label>
    <Pick label="Usual category" tags={data.categories} value={x.categoryId} none="None" onPick={categoryId => save({ categoryId })} />
    <p className="explain">{x.categoryId ? `Every to-do you add here is ${data.categories.find(c => c.id === x.categoryId)?.name}. You can still change it for a single one.` : 'Every to-do you add here gets this category by itself.'}</p>
    <fieldset><legend>Who can see it</legend><Switch label="Who can see it" value={x.only ? 'me' : ''} options={SEEN} onPick={v => save({ only: v ? data.me : null })} />
      <p className="explain">{x.only ? `${other(data.me)} can’t see this project or its to-dos. When you share the project, the to-dos in it stay only for you until you change them.` : `With Only me, the to-dos in it also disappear for ${other(data.me)}.`}</p></fieldset>
    <div className="danger"><button className="link red" onClick={async () => { if (!sure) return setSure(true); gone(); await send({ action: 'deleteProject', id: x.id }, d => ({ ...d, projects: (d.projects ?? []).filter(p => p.id !== x.id), items: d.items.map(i => (i.projectId === x.id ? { ...i, projectId: null } : i)) })) }}>{sure ? 'Yes, delete this project' : 'Delete project'}</button>
      {sure && <p className="explain">The to-dos in it stay, without a project.</p>}</div>
  </div></Sheet>
}

function Choose({ project: x, data, done, now, send, close }: { project: Project; data: Data; done: Set<string>; now: string; send: Send; close: () => void }) {
  const [on, setOn] = useState<string[]>([]), [search, setSearch] = useState('')
  const free = data.items.filter(i => i.kind === 'todo' && !i.projectId && !i.awaiting && (x.only || !i.only) && line(i, done, now)), words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const list = free.filter(i => on.includes(i.id) || words.every(w => i.title.toLowerCase().includes(w)))
  const groups = [...data.categories, { id: '', name: 'No category', color: 'grey' }].sort((a, b) => Number(b.id === x.categoryId) - Number(a.id === x.categoryId))
  return <Sheet title={`Add to ${x.name}`} close={close}><div className="spot">
    {free.length > 8 && <input data-own-enter value={search} placeholder="Search to-dos" aria-label="Search to-dos" onChange={e => setSearch(e.target.value)} />}
    {x.only && <p className="explain">What you add here becomes only for you, like the project.</p>}
    {!list.length && <p className="empty">{words.length ? 'Nothing fits this search.' : 'All your to-dos are in a project already.'}</p>}
    <div className="picker">{groups.map(g => { const mine = list.filter(i => (i.categoryId ?? '') === g.id); return mine.length > 0 && <section key={g.id} className={`group c-${g.color}`}><h3><i aria-hidden />{g.name}</h3>
      <ul>{mine.map(i => <li key={i.id} className="row"><label className="tickrow"><span className="check"><input type="checkbox" checked={on.includes(i.id)} onChange={e => setOn(e.target.checked ? [...on, i.id] : on.filter(y => y !== i.id))} /><span aria-hidden /></span><span className="title">{i.title}</span></label></li>)}</ul></section> })}</div>
    <button type="button" className="primary" onClick={() => { if (on.length) send({ action: 'toProject', projectId: x.id, ids: on }, d => ({ ...d, items: putIn(d.items, on, x) })); close() }}>{on.length ? `Add ${on.length === 1 ? '1 to-do' : `${on.length} to-dos`}` : 'Done'}</button>
  </div></Sheet>
}
