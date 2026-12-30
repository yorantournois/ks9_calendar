'use client'
import { useEffect, useState } from 'react'
import { relative } from '../lib/dates.ts'
import { counted, summary, type Logged } from '../lib/log.ts'
import { PEOPLE, type Data, type Item } from '../lib/types.ts'
import { setMe, useMe } from './me.ts'

const KEY = 'ks9-yesterday'
const seen = () => { try { return localStorage.getItem(KEY) } catch { return null } }

/** What the two of you got done and added yesterday. In full the first time, after that one line to tap. */
export default function Yesterday({ data, now, open }: { data: Data; now: string; open: (i: Item) => void }) {
  const { people, groups, done, added } = summary(data.yesterday, now)
  const [full, setFull] = useState(() => seen() !== now), [all, setAll] = useState(false)
  const any = groups.length > 0
  useEffect(() => { if (any) try { localStorage.setItem(KEY, now) } catch {} }, [any, now])
  if (!any) return null
  const line = counted(done, added) || `${groups.reduce((n, g) => n + g.rows.length, 0)} changes`
  return <section className="yesterday" data-full={full}>
    <button className="yhead" aria-expanded={full} onClick={() => { setFull(!full); setAll(false) }}><b>Yesterday</b><span>{full ? '' : line}</span><svg viewBox="0 0 24 24" aria-hidden><path d="m6 9.500 6 6 6-6" /></svg></button>
    {full && <>
      <ul className="ypeople">{people.map(p => { const who = PEOPLE.find(x => x.id === p.by)
        return <li key={p.by ?? ''}><b className={`c-${who?.color ?? 'grey'}`}>{who?.name ?? 'Unknown phone'}</b><span>{counted(p.done, p.added)}</span></li> })}</ul>
      {all && groups.map(g => <div key={g.id} className="ygroup"><h3>{g.name}</h3><ul>{g.rows.map(r => <Line key={r.what + r.itemId + r.key} r={r} now={now} item={r.kind === 'plan' || r.kind === 'list' || r.kind === 'entry' ? undefined : data.items.find(i => i.id === r.itemId)} open={open} />)}</ul></div>)}
      <button className="link" onClick={() => setAll(!all)}>{all ? 'Hide details' : 'Show details'}</button>
    </>}
  </section>
}
function Line({ r, now, item, open }: { r: Logged; now: string; item?: Item; open: (i: Item) => void }) {
  const who = PEOPLE.find(p => p.id === r.by), to = PEOPLE.find(p => p.id === r.who)
  const sub = [r.what === 'given' && to && `To ${to.name}`, r.what === 'moved' && (r.day ? `Now ${relative(r.day, now)}${r.time ? ` at ${r.time}` : ''}` : 'Now without a date'), r.sub && (r.what === 'listed' ? r.sub : `For ${r.sub}`)].filter(Boolean).join(', ')
  const text = <><span>{r.title}</span>{sub && <small>{sub}</small>}</>
  return <li>{item ? <button onClick={() => open(item)}>{text}</button> : <div>{text}</div>}{who && <b className={`c-${who.color}`}>{who.name}</b>}</li>
}

/** Asked once on every phone, as everyone signs in with the same password. */
export function WhoseCard() {
  const me = useMe()
  if (me) return null
  return <section className="whose"><h2>Whose phone is this?</h2><p className="explain">Then you can both see who added or did something, and get a message when the other has something for you.</p>
    <div className="chips">{PEOPLE.slice(0, 2).map(p => <button key={p.id} className={`chip c-${p.color}`} onClick={() => setMe(p.id)}><i aria-hidden />{p.name}</button>)}</div></section>
}
