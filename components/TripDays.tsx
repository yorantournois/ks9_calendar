'use client'
import { useState } from 'react'
import { addDays, diffDays, fmt, weekStart } from '../lib/dates.ts'
import type { Plan, PlanKind } from '../lib/types.ts'

const TINTS = ['teal', 'orange', 'purple', 'green', 'pink', 'sand', 'lime']
const short = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })
const LABELS: Partial<Record<PlanKind, [string, string, string]>> = { stay: ['Which nights?', 'Check-in', 'Check-out'], travel: ['Which day?', 'Leaves', 'Arrives'] }
/**
 * Picks the days of a plan, with everything else on the trip in sight: stays in colour, half a day where one ends and the
 * next begins, and a sign on days with travel. others is in the order of the trip.
 */
export default function TripDays({ kind, from, to, min, max, others, icon, set }: { kind: PlanKind; from: string; to: string; min: string; max: string; others: Plan[]; icon: (p: Plan) => React.ReactNode; set: (from: string, to: string) => void }) {
  const [side, setSide] = useState<'in' | 'out'>('in')
  const stay = kind === 'stay', both = LABELS[kind]
  const stays = others.filter(p => p.kind === 'stay').map((p, i) => ({ p, tint: TINTS[i % TINTS.length], end: p.endDate ?? addDays(p.date, 1) }))
  const travel = others.filter(p => p.kind === 'travel'), moving = (d: string) => travel.filter(p => p.date === d || p.endDate === d)
  const start = weekStart(min), weeks = Math.min(20, Math.floor(diffDays(start, max) / 7) + 1)
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i))
  const pick = (d: string) => {
    if (!both) return set(d, d)
    if (side === 'out' && (stay ? d > from : d >= from)) { set(from, d); return setSide('in') }
    // Earlier than the check-in means they want to begin there. A stay keeps its last day where it can, a journey how long it takes.
    if (stay) { set(d, to > d ? to : addDays(d, 1)); return setSide('out') }
    const end = addDays(d, diffDays(from, to)); set(d, end > max ? max : end)
  }
  const clash = stay ? stays.filter(s => s.p.date < to && from < s.end) : []
  const same = others.filter(p => p.kind !== 'stay' && p.kind !== 'other' && [from, to].some(d => p.date === d || p.endDate === d))
  const when = (p: Plan) => [p.time, p.endTime && `${p.endTime}${p.endDate && p.endDate !== p.date ? ` ${fmt(p.endDate, { weekday: 'short' })}` : ''}`].filter(Boolean).join(' to ')
  return <fieldset className="tripdays"><legend>{both?.[0] ?? 'Which day?'}</legend>
    {both && <div className="switch" role="group" aria-label="Which day do you pick?">
      <button type="button" aria-pressed={side === 'in'} onClick={() => setSide('in')}><small>{both[1]}</small>{short(from)}</button>
      <button type="button" aria-pressed={side === 'out'} onClick={() => setSide('out')}><small>{both[2]}</small>{short(to)}</button></div>}
    <div className="daygrid" aria-hidden>{days.slice(0, 7).map(d => <small key={d}>{fmt(d, { weekday: 'short' }).slice(0, 2)}</small>)}</div>
    <div className="daygrid">{days.map((d, i) => {
      // The left half is the night before, the right half the one that begins.
      const before = stays.find(s => s.p.date < d && d <= s.end), after = stays.find(s => s.p.date <= d && d < s.end), go = moving(d)
      const said = [short(d), ...stays.filter(s => s.end === d).map(s => `${s.p.title} ends`), ...stays.filter(s => s.p.date === d).map(s => `${s.p.title} begins`), ...(before && before === after ? [`in ${before.p.title}`] : []), ...go.map(p => p.title), ...(d === from || d === to ? ['picked'] : [])]
      return <button type="button" key={d} disabled={d < min || d > max || (stay && side === 'in' && d === max)} aria-label={said.join(', ')} data-edge={d === from || d === to || undefined} onClick={() => pick(d)}>
        {before && <i className={`am c-${before.tint}`} />}{after && <i className={`pm c-${after.tint}`} />}
        {from < d && d <= to && <i className="am mine" />}{from <= d && d < to && <i className="pm mine" />}
        <span>{fmt(d, { day: 'numeric' })}{go.length > 0 ? icon(go[0]) : (i === 0 || d.endsWith('-01')) && <small>{fmt(d, { month: 'short' })}</small>}</span></button> })}</div>
    {(stays.length > 0 || same.length > 0) && <ul className="daykey">{stays.map(s => <li key={s.p.id}><i className={`c-${s.tint}`} aria-hidden /><span>{s.p.title}, {short(s.p.date)} to {short(s.end)}</span></li>)}
      {same.map(p => <li key={p.id}>{icon(p)}<span>{p.title}, {short(p.date)}{when(p) && `, ${when(p)}`}</span></li>)}</ul>}
    {clash.length > 0 && <p className="explain">You already have {clash.map(s => s.p.title).join(' and ')} for some of these nights.</p>}
  </fieldset>
}
