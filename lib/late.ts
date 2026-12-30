import { addDays, diffDays } from './dates.ts'
import { runUp, starts } from './occurrences.ts'
import { dates, isDaily, parse } from './repeat.ts'
import type { Item } from './types.ts'

/** Whether a repeat can start again from the day it is done. One on several fixed weekdays cannot, and for every day it makes no difference. */
export const canRestart = (repeat: string) => { const r = parse(repeat); return !!r && !r.days.length && !isDaily(repeat) }

/** The new first date after ticking the turn `start` on `day`, or null when the schedule stays as it is. */
export function restarted(item: Item, start: string, day: string): Pick<Item, 'date' | 'startDate'> | null {
  if (!item.restart || item.kind !== 'todo' || !item.date || !start || start >= day || !canRestart(item.repeat)) return null
  const r = parse(item.repeat)!, next = dates(day, r, addDays(day, 1), addDays(day, 366 * 12)).next().value
  return next ? moveTo(item, next) : null
}
/** The same repeat from another first date; a start before the deadline moves along. */
export const moveTo = (item: Item, date: string): Pick<Item, 'date' | 'startDate'> => { const run = runUp(item); return { date, startDate: run ? addDays(date, -run) : null } }
/** The turn after `start`, on the schedule as it is now. */
export const turnAfter = (item: Item, start: string): string | null => starts(item, addDays(start, 1), addDays(start, 366 * 12))[0] ?? null
/** What the day of a tick was, on the phone that did it. One that is far off from the clock at home is not believed. */
export const dayOf = (said: unknown, home: string) => (typeof said === 'string' && /^\d{4}-\d\d-\d\d$/.test(said) && Math.abs(diffDays(said, home)) <= 1 ? said : home)
