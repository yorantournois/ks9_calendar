'use client'
import { useEffect, useRef, useState } from 'react'
import { fmt } from '../lib/dates.ts'
import { beforeLeaving } from '../lib/trips.ts'
import type { Item } from '../lib/types.ts'
import { cleanRemind, goesOff, MOST, NEW_DAY, NEW_TIMED, said } from '../lib/remind.ts'
import { clockIn, HOME_ZONE } from '../lib/zones.ts'

/** The reminder that the form offers, for things with a time and without. Kept on the phone itself, so Su and Yoran can each have their own. */
type Usual = { timed: number; day: number }
const KEY = 'ks9-reminder'
export function loadUsual(): Usual {
  try { const u = JSON.parse(localStorage.getItem(KEY)!), timed = cleanRemind(u.timed), day = cleanRemind(u.day); return { timed: timed !== null && timed >= 0 ? timed : NEW_TIMED, day: day !== null && day <= 1440 ? day : NEW_DAY } } catch { return { timed: NEW_TIMED, day: NEW_DAY } }
}
export function saveUsual(u: Usual) { try { localStorage.setItem(KEY, JSON.stringify(u)) } catch {} }

const UNITS: [number, string][] = [[1, 'minutes'], [60, 'hours'], [1440, 'days']]
const unitOf = (n: number) => (n && n % 1440 === 0 ? 1440 : n && n % 60 === 0 ? 60 : 1)
export const Bell = () => <svg className="bell" viewBox="0 0 24 24" role="img" aria-label="with a reminder"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15zM10 21h4" /></svg>

/** So many minutes, hours or days before; 0 is at the time itself. */
export function Before({ value, set }: { value: number; set: (v: number) => void }) {
  const [unit, setUnit] = useState(unitOf(value)), [text, setText] = useState(String(value / unitOf(value)))
  const put = (t: string, u: number) => { setText(t); setUnit(u); set(Math.min(MOST, Math.max(0, Math.trunc(Number(t)) || 0) * u)) }
  return <div className="remindwhen">
    <input type="number" inputMode="numeric" min={0} aria-label="How long before" value={text} onChange={e => put(e.target.value, unit)} />
    <select aria-label="Minutes, hours or days" value={unit} onChange={e => put(text, Number(e.target.value))}>{UNITS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select>
    <span>before</span></div>
}
/** A clock time on the day itself or the day before. */
export function OnDay({ value, set }: { value: number; set: (v: number) => void }) {
  const early = value > 0, { time } = goesOff('2027-01-10', null, value)
  const put = (t: string, before: boolean) => { const [h, m] = t.split(':').map(Number), n = h * 60 + m; set(before ? 1440 - n : -n) }
  return <div className="remindwhen onday">
    <select aria-label="Which day" value={early ? 'before' : 'day'} onChange={e => put(time, e.target.value === 'before')}><option value="day">On the day</option><option value="before">The day before</option></select>
    <input type="time" aria-label="Time of the reminder" value={time} onChange={e => e.target.value && put(e.target.value, early)} /></div>
}

/** At most one reminder: none, the usual one from Settings, or another. */
export function RemindField({ value, day, time, repeats, set }: { value: number | null; day: string; time: string | null; repeats?: boolean; set: (v: number | null) => void }) {
  const timed = !!time, was = useRef(timed), [both] = useState(loadUsual), usual = timed ? both.timed : both.day
  const [own, setOwn] = useState(value != null && value !== usual)
  // The same number means something else once a time is added or taken off, so it starts again from the usual one.
  useEffect(() => { if (was.current !== timed) { was.current = timed; setOwn(false); if (value != null) set(usual) } })
  const now = clockIn(HOME_ZONE, Date.now()), at = value == null ? null : goesOff(day, time, value)
  const chip = (label: string, on: boolean, pick: () => void) => <button type="button" className="chip" aria-pressed={on} onClick={pick}>{label}</button>
  return <fieldset><legend>Reminder</legend>
    <div className="chips">
      {chip('None', value == null, () => { set(null); setOwn(false) })}
      {chip(said(usual, timed).replace(/^a/, 'A').replace('minutes', 'min'), !own && value === usual, () => { set(usual); setOwn(false) })}
      {chip('Other…', own, () => { setOwn(true); if (value == null) set(usual) })}
    </div>
    {own && value != null && (timed ? <Before value={value} set={set} /> : <OnDay value={value} set={set} />)}
    {at && (`${at.day} ${at.time}` <= `${now.day} ${now.time}` ? <p className="explain">{fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })} at {at.time} has already passed, so nothing comes{repeats ? ' this time' : ''}.</p>
      : <p className="explain">Comes {fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' })} at {at.time}, on phones with notifications turned on (in Settings, at the top of Home).</p>)}
  </fieldset>
}

/** For the last check before a trip: so long before the first journey leaves. It follows that journey by itself. */
export function LeaveField({ trip, value, set, off, other }: { trip: Pick<Item, 'date' | 'plans'>; value: number | undefined; set: (v: number) => void; off: () => void; other: () => void }) {
  const chip = (label: string, on: boolean, pick: () => void) => <button type="button" className="chip" aria-pressed={on} onClick={pick}>{label}</button>
  const go = value == null ? null : beforeLeaving(trip, value), when = go && clockIn(go.plan?.zone ?? HOME_ZONE, go.at)
  const day = when && fmt(when.day, { weekday: 'short', day: 'numeric', month: 'short' })
  return <fieldset><legend>Reminder</legend>
    <div className="chips">{chip('None', false, off)}{chip('Before you leave', true, () => {})}{chip('Own time', false, other)}</div>
    <Before value={value ?? 0} set={v => set(Math.min(2880, v))} />
    <p className="explain">{go?.plan ? `Comes ${day} at ${when!.time}, before “${go.plan.title}” leaves at ${go.plan.time}. It moves along when that changes.` : `There is no journey with a time yet, so for now it comes at midnight, when ${day} starts. Once you add your flight, it moves by itself.`}</p>
  </fieldset>
}
