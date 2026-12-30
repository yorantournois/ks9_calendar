import { addDays, weekStart } from './dates.ts'
import type { Entry } from './occurrences.ts'

/** One day of an event of several days: which line of the week it is on, and whether it begins or ends here. */
export type Bar = { e: Entry; lane: number; first: boolean; last: boolean }
const long = (e: Entry) => e.item.kind === 'event' && !e.lead && !!e.item.endDate && !!e.item.date && e.item.endDate > e.item.date
/** An event of several days keeps the same line all week, so it is one bar, also when several go on at once. Per day, in order of line. */
export function bars(entries: Entry[], weekOf: (day: string) => string = weekStart): Map<string, Bar[]> {
  const weeks = new Map<string, Map<string, Entry[]>>(), out = new Map<string, Bar[]>()
  for (const e of entries) if (long(e)) {
    const w = weekOf(e.day), week = weeks.get(w) ?? weeks.set(w, new Map()).get(w)!, id = `${e.item.id}#${e.start}`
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

/** An event that goes on next to the days of a list: on which line, and from which of those days up to and including which. */
export type Block = Bar & { from: number; to: number }
/** For a list of days in a row. An event that is only on one of them is a line like any other, and so is one for which there is no room. */
export function blocks(entries: Entry[], days: string[], room: number): Block[] {
  const count = new Map<string, number>(), id = (e: Entry) => `${e.item.id}#${e.start}`
  const here = entries.filter(e => days.includes(e.day))
  for (const e of here) if (long(e)) count.set(id(e), (count.get(id(e)) ?? 0) + 1)
  const out = new Map<string, Block>()
  for (const [day, bs] of [...bars(here.filter(e => (count.get(id(e)) ?? 0) > 1), () => '')].sort((a, b) => a[0].localeCompare(b[0]))) for (const b of bs) if (b.lane < room) {
    const was = out.get(id(b.e)), at = days.indexOf(day)
    out.set(id(b.e), was ? { ...was, to: at, last: b.last } : { ...b, from: at, to: at })
  }
  return [...out.values()]
}
