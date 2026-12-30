'use client'
import { useState } from 'react'
import { relative } from '../lib/dates.ts'
import { counted, summary, type Logged, type Person } from '../lib/log.ts'
import { PEOPLE, type Data, type Item } from '../lib/types.ts'
import { setMe, useMe } from './me.ts'

/** How many lines of one person show at first. */
const PEEK = 8
/** What happened, as a small sign in front of it, and in words for who cannot see that. */
const SIGNS: Record<Logged['what'], [string, string]> = {
  done: ['Done', 'm6.500 12.500 3.500 3.500 7.500-8'], added: ['Added', 'M12 6.500v11M6.500 12h11'], listed: ['Added', 'M12 6.500v11M6.500 12h11'], given: ['Passed on', 'M6 12h11.500M13 7.500l4.500 4.500-4.500 4.500'],
  moved: ['Moved', 'M12 7v5.200l3.200 2'], skipped: ['Skipped', 'M7 7.500 12 12l-5 4.500zM16.500 7.500v9'], removed: ['Removed', 'M6.500 12h11'],
}

/** What the two of you got done and added yesterday: one quiet line, and everything after a tap. */
export default function Yesterday({ data, now, open }: { data: Data; now: string; open: (i: Item) => void }) {
  const all = summary(data.yesterday, now), [full, setFull] = useState(false)
  if (!all.people.length) return null
  return <section className="yesterday" data-full={full}>
    <button className="yhead" aria-expanded={full} onClick={() => setFull(!full)}><b>Yesterday</b><span>{counted(all)}</span><svg viewBox="0 0 24 24" aria-hidden><path d="m6 9.500 6 6 6-6" /></svg></button>
    {full && all.people.map(p => <Did key={p.by ?? ''} p={p} data={data} now={now} open={open} />)}
  </section>
}
function Did({ p, data, now, open }: { p: Person; data: Data; now: string; open: (i: Item) => void }) {
  const [more, setMore] = useState(false), who = PEOPLE.find(x => x.id === p.by), name = who?.name ?? 'Unknown phone'
  const seen = more || p.rows.length <= PEEK + 1 ? p.rows : p.rows.slice(0, PEEK)
  return <div className={`did c-${who?.color ?? 'grey'}`}>
    <h3><i aria-hidden>{who ? name[0] : '?'}</i>{name}<span>{counted({ ...p, other: p.rows.length - p.done - p.added })}</span></h3>
    <ul>{seen.map(r => { const item = ['plan', 'list', 'entry'].includes(r.kind) ? undefined : data.items.find(i => i.id === r.itemId), text = <Text r={r} now={now} />
      return <li key={r.what + r.itemId + r.key} data-what={r.what}><svg viewBox="0 0 24 24" role="img" aria-label={SIGNS[r.what][0]}><path d={SIGNS[r.what][1]} /></svg>{item ? <button onClick={() => open(item)}>{text}</button> : <div>{text}</div>}</li> })}</ul>
    {seen.length < p.rows.length && <button className="link" onClick={() => setMore(true)}>Show {p.rows.length - seen.length} more</button>}
  </div>
}
function Text({ r, now }: { r: Logged; now: string }) {
  const to = PEOPLE.find(p => p.id === r.who)?.name, day = r.day && relative(r.day, now)
  const sub = [r.what === 'given' && to && `Passed on to ${to}`, r.what === 'moved' && (day ? `Moved to ${/^(Today|Tomorrow|Yesterday)/.test(day) ? day.toLowerCase() : day}${r.time ? ` at ${r.time}` : ''}` : 'No date any more'), r.what === 'skipped' && 'Skipped', r.what === 'removed' && 'Removed', r.sub && (r.what === 'listed' ? `On ${r.sub}` : `For ${r.sub}`)].filter(Boolean).join(', ')
  return <><span>{r.title}</span>{sub && <small>{sub}</small>}</>
}

/** Asked once on every phone, as everyone signs in with the same password. */
export function WhoseCard() {
  const me = useMe()
  if (me) return null
  return <section className="whose"><h2>Whose phone is this?</h2><p className="explain">Then you can both see who added or did something, and get a message when the other has something for you.</p>
    <div className="chips">{PEOPLE.slice(0, 2).map(p => <button key={p.id} className={`chip c-${p.color}`} onClick={() => setMe(p.id)}><i aria-hidden />{p.name}</button>)}</div></section>
}
