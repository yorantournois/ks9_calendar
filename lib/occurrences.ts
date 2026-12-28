import { addDays, addMonths, diffDays } from './dates.ts'
import type { Done, Item, Lead } from './types.ts'

/** One line on one day: an event, a to-do, or a lead-up step for an event. */
export type Entry = {
  id: string; item: Item; day: string
  /** Start date of the occurrence this belongs to. */
  start: string
  lead: Lead | null
  key: string; tickable: boolean; done: boolean
}
const nth = (it: Item, n: number): string => {
  const d = it.date!
  switch (it.repeat) {
    case 'daily': return addDays(d, n)
    case 'weekly': return addDays(d, 7 * n)
    case 'biweekly': return addDays(d, 14 * n)
    case 'monthly': return addMonths(d, n)
    case 'yearly': return addMonths(d, 12 * n)
    default: return d
  }
}
const step = { none: 1, daily: 1, weekly: 7, biweekly: 14, monthly: 31, yearly: 366 }

/** Start dates of an item from `from` up to and including `to`. */
export function starts(it: Item, from: string, to: string): string[] {
  if (!it.date) return []
  const out: string[] = []
  let n = it.repeat === 'none' ? 0 : Math.max(0, Math.floor(diffDays(it.date, from) / step[it.repeat]) - 1)
  for (; ; n++) {
    const d = nth(it, n)
    if (d > to) break
    if (d >= from && !it.skips.includes(d)) out.push(d)
    if (it.repeat === 'none') break
  }
  return out
}
export const doneSet = (done: Done[]) => new Set(done.map(d => d.itemId + '#' + d.key))

export function entriesBetween(items: Item[], done: Set<string>, from: string, to: string): Entry[] {
  const out: Entry[] = []
  for (const item of items) {
    if (!item.date) continue
    const span = item.endDate ? Math.max(0, diffDays(item.date, item.endDate)) : 0
    const ahead = Math.max(0, ...item.leads.map(l => l.days))
    for (const start of starts(item, addDays(from, -span), addDays(to, ahead))) {
      for (let i = 0; i <= span; i++) {
        const day = addDays(start, i)
        if (day < from || day > to) continue
        out.push({ id: `${item.id}#${start}#${i}`, item, day, start, lead: null, key: start, tickable: item.kind === 'todo', done: done.has(`${item.id}#${start}`) })
      }
      for (const lead of item.leads) {
        const day = addDays(start, -lead.days), key = `${start}|${lead.days}`
        if (day < from || day > to) continue
        out.push({ id: `${item.id}#${key}`, item, day, start, lead, key, tickable: true, done: done.has(`${item.id}#${key}`) })
      }
    }
  }
  const rank = (e: Entry) => (e.lead ? '99:98' : e.item.time ?? (e.item.kind === 'event' ? '' : '99:99'))
  return out.sort((a, b) => a.day.localeCompare(b.day) || rank(a).localeCompare(rank(b)) || a.item.title.localeCompare(b.item.title))
}

/**
 * Unticked things from before today. A repeating to-do shows only its latest missed turn,
 * a daily one never piles up, and a lead-up step disappears once its event has started.
 */
export function overdue(items: Item[], done: Set<string>, now: string): Entry[] {
  const latest = new Map<string, Entry>()
  const yesterday = addDays(now, -1)
  for (const item of items) {
    if (!item.date || (item.kind === 'todo' && item.repeat === 'daily')) continue
    const from = item.repeat === 'none' ? addDays(item.date, -366) : addDays(now, -400)
    if (from > yesterday) continue
    for (const e of entriesBetween([item], done, from, yesterday)) {
      if (!e.tickable || (e.lead && e.start < now)) continue
      latest.set(item.id + (e.lead ? '|' + e.lead.days : ''), e)
    }
  }
  return [...latest.values()].filter(e => !e.done).sort((a, b) => a.day.localeCompare(b.day))
}

/** The turn of a dated to-do to show in the list: the missed one, else the next open one. */
export function currentTurn(item: Item, done: Set<string>, now: string): string | null {
  const missed = overdue([item], done, now).find(e => !e.lead)
  if (missed) return missed.start
  const to = item.repeat === 'none' ? '9999-12-31' : addDays(now, 800)
  return starts(item, now, to).find(d => !done.has(`${item.id}#${d}`)) ?? null
}
