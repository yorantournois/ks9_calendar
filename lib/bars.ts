import { addDays, weekStart } from './dates.ts'
import type { Entry } from './occurrences.ts'

/** One day of an event of several days: which line of the week it is on, and whether it begins or ends here. */
export type Bar = { e: Entry; lane: number; first: boolean; last: boolean }
const long = (e: Entry) => e.item.kind === 'event' && !e.lead && !!e.item.endDate && !!e.item.date && e.item.endDate > e.item.date
/** An event of several days keeps the same line all week, so it is one bar, also when several go on at once. Per day, in order of line. */
export function bars(entries: Entry[]): Map<string, Bar[]> {
  const weeks = new Map<string, Map<string, Entry[]>>(), out = new Map<string, Bar[]>()
  for (const e of entries) if (long(e)) {
    const w = weekStart(e.day), week = weeks.get(w) ?? weeks.set(w, new Map()).get(w)!, id = `${e.item.id}#${e.start}`
    week.set(id, [...(week.get(id) ?? []), e])
  }
  for (const week of weeks.values()) {
    const until: string[] = []
    // What began first is on top, and of those the longest.
    const list = [...week.values()].map(es => es.sort((a, b) => a.day.localeCompare(b.day))).sort((a, b) => a[0].day.localeCompare(b[0].day) || a[0].start.localeCompare(b[0].start) || b.length - a.length)
    for (const es of list) {
      let lane = until.findIndex(u => u < es[0].day)
      if (lane < 0) lane = until.length
      until[lane] = es[es.length - 1].day
      const days = Math.round((Date.parse(es[0].item.endDate!) - Date.parse(es[0].item.date!)) / 864e5), end = addDays(es[0].start, days)
      for (const e of es) out.set(e.day, [...(out.get(e.day) ?? []), { e, lane, first: e.day === e.start, last: e.day === end }].sort((a, b) => a.lane - b.lane))
    }
  }
  return out
}
