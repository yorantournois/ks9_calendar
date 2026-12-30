import { addDays } from './dates.ts'

/** How far the lists under the calendar look ahead. n means nothing without a limit. */
export type Span = { n: number; unit: 'days' | 'weeks' | 'all' }
export type Ahead = { events: Span; trips: Span; birthdays: Span }
export const USUAL_AHEAD: Ahead = { events: { n: 4, unit: 'weeks' }, trips: { n: 26, unit: 'weeks' }, birthdays: { n: 8, unit: 'weeks' } }
const MOST = 999

const clean = (v: any, usual: Span): Span => ({
  n: Number.isInteger(v?.n) && v.n >= 1 && v.n <= MOST ? v.n : usual.n,
  unit: ['days', 'weeks', 'all'].includes(v?.unit) ? v.unit : usual.unit,
})
export const cleanAhead = (v: any): Ahead => ({ events: clean(v?.events, USUAL_AHEAD.events), trips: clean(v?.trips, USUAL_AHEAD.trips), birthdays: clean(v?.birthdays, USUAL_AHEAD.birthdays) })
/** What is typed, as a number that makes sense. */
export const wholeSpan = (text: string) => Math.min(MOST, Math.max(1, Math.trunc(Number(text)) || 1))
/** Whether a day is within reach; what is on already always is. Four weeks from a Monday is up to and including the Monday four weeks later. */
export const within = (day: string, now: string, s: Span) => s.unit === 'all' || day <= addDays(now, s.n * (s.unit === 'weeks' ? 7 : 1))
export const spanText = (s: Span) => (s.unit === 'all' ? '' : s.n === 1 ? (s.unit === 'days' ? 'day' : 'week') : `${s.n} ${s.unit}`)
