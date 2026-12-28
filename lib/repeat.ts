import { addDays, addMonths, diffDays, weekday, weekStart } from './dates.ts'

export type Unit = 'days' | 'weeks' | 'months' | 'years'
/** days: the weekdays (1 is Monday) for a weekly pattern; empty means the weekday of the first date. */
export type Rule = { n: number; unit: Unit; days: number[] }
export const MAX: Record<Unit, number> = { days: 365, weeks: 104, months: 60, years: 10 }

const presets: Record<string, Rule> = {
  daily: { n: 1, unit: 'days', days: [] }, weekly: { n: 1, unit: 'weeks', days: [] }, biweekly: { n: 2, unit: 'weeks', days: [] },
  monthly: { n: 1, unit: 'months', days: [] }, yearly: { n: 1, unit: 'years', days: [] },
}
export const write = (r: Rule) => `every:${r.n}:${r.unit}${r.unit === 'weeks' && r.days.length ? ':' + [...r.days].sort().join() : ''}`

/** null for 'none' and for anything that is not a valid pattern. */
export function parse(repeat: string): Rule | null {
  if (Object.hasOwn(presets, repeat)) return presets[repeat]
  const m = /^every:(\d{1,3}):(days|weeks|months|years)(?::([1-7](?:,[1-7])*))?$/.exec(repeat)
  if (!m) return null
  const unit = m[2] as Unit, n = Number(m[1])
  if (n < 1 || n > MAX[unit] || (m[3] && unit !== 'weeks')) return null
  return { n, unit, days: m[3] ? [...new Set(m[3].split(',').map(Number))].sort() : [] }
}
/** The longest a rule can take to come round again, in days. */
export const period = (r: Rule) => r.n * { days: 1, weeks: 7, months: 31, years: 366 }[r.unit]
export const isDaily = (repeat: string) => { const r = parse(repeat); return !!r && ((r.unit === 'days' && r.n === 1) || (r.unit === 'weeks' && r.n === 1 && r.days.length === 7)) }

/** The first chosen weekday on or after a date. The weeks are counted from there. */
const snap = (d: string, r: Rule) => { while (r.days.length && !r.days.includes(weekday(d))) d = addDays(d, 1); return d }

/** Every date of a rule from `from` up to and including `to`, counted from its first date. */
export function* dates(first: string, r: Rule, from: string, to: string) {
  const start = r.days.length ? weekStart(snap(first, r)) : first
  for (let i = Math.max(0, Math.floor(diffDays(start, from) / period(r)) - 1); ; i++) {
    const n = i * r.n
    const base = r.unit === 'days' ? addDays(start, n) : r.unit === 'weeks' ? addDays(start, 7 * n) : addMonths(start, r.unit === 'months' ? n : 12 * n)
    if (base > to) return
    for (const d of r.days.length ? r.days.map(x => addDays(base, x - 1)) : [base]) if (d >= first && d >= from && d <= to) yield d
  }
}
/** Writes a pattern in its shortest form and moves the first date to the first chosen weekday. */
export function tidy(first: string, repeat: string): { date: string; repeat: string } | null {
  const r = parse(repeat)
  if (!r) return null
  const at = snap(first, r)
  const rule = { ...r, days: r.days.length === 1 && r.days[0] === weekday(at) ? [] : r.days }
  return { date: at, repeat: Object.keys(presets).find(k => write(presets[k]) === write(rule)) ?? write(rule) }
}
