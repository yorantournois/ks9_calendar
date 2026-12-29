'use client'
import { useEffect, useRef, useState } from 'react'
import { fmt } from '../lib/dates.ts'
import { goesOff, MOST, NEW_DAY, NEW_TIMED, said } from '../lib/remind.ts'
import { clockIn, HOME_ZONE } from '../lib/zones.ts'

const QUICK = [0, 10, 30, 60, 1440]
const UNITS: [number, string][] = [[1, 'minutes'], [60, 'hours'], [1440, 'days']]
const unitOf = (n: number) => (n && n % 1440 === 0 ? 1440 : n && n % 60 === 0 ? 60 : 1)
export const Bell = () => <svg className="bell" viewBox="0 0 24 24" role="img" aria-label="with a reminder"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4" /></svg>

/** At most one reminder: so long before the time, or without a time at a clock time on the day or before it. */
export function RemindField({ value, day, time, repeats, set }: { value: number | null; day: string; time: string | null; repeats?: boolean; set: (v: number | null) => void }) {
  const timed = !!time, was = useRef(timed)
  const [own, setOwn] = useState(value != null && timed && !QUICK.includes(value))
  const [unit, setUnit] = useState(unitOf(value ?? 1))
  // The same number means something else once a time is added or taken off, so it starts again from the usual one.
  useEffect(() => { if (was.current !== timed) { was.current = timed; setOwn(false); if (value != null) set(timed ? NEW_TIMED : NEW_DAY) } })
  const chip = (label: string, on: boolean, pick: () => void) => <button key={label} type="button" className="chip" aria-pressed={on} onClick={pick}>{label}</button>
  const now = clockIn(HOME_ZONE, Date.now())
  const at = value == null ? null : goesOff(day, time, value), early = !timed && value != null && value > 0
  const clock = (t: string, before: boolean) => { const [h, m] = t.split(':').map(Number), n = h * 60 + m; return before ? 1440 - n : -n }
  return <fieldset><legend>Reminder</legend>
    <div className="chips">
      {chip('None', value == null, () => { set(null); setOwn(false) })}
      {timed ? <>{QUICK.map(n => chip(n === 0 ? 'At the time' : said(n, true).replace('minutes', 'min'), !own && value === n, () => { set(n); setOwn(false) }))}{chip('Other…', own, () => { setOwn(true); const n = value || 45; setUnit(unitOf(n)); set(n) })}</>
        : <>{chip('On the day', value != null && !early, () => set(NEW_DAY))}{chip('The day before', early, () => set(240))}</>}
    </div>
    {own && timed && value != null && <div className="when remindwhen">
      <input type="number" inputMode="numeric" min={1} aria-label="How long before" value={value ? value / unit : ''} onChange={e => set(Math.min(MOST, Math.max(0, Math.trunc(Number(e.target.value)) || 0) * unit))} />
      <select aria-label="Minutes, hours or days" value={unit} onChange={e => { const u = Number(e.target.value); set(Math.min(MOST, (value / unit) * u)); setUnit(u) }}>{UNITS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select>
      <span>before</span></div>}
    {!timed && at && <label>At<input type="time" value={at.time} onChange={e => e.target.value && set(clock(e.target.value, early))} /></label>}
    {at && (`${at.day} ${at.time}` <= `${now.day} ${now.time}` ? <p className="explain">{fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })} at {at.time} has already passed, so nothing comes{repeats ? ' this time' : ''}.</p>
      : <p className="explain">Comes {fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })} at {at.time}, on phones with notifications turned on (at the bottom of Home).</p>)}
  </fieldset>
}
