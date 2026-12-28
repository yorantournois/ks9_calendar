import { addDays } from './dates.ts'
import type { Data, Item } from './types.ts'

export const DAY = 864e5
/**
 * One-time things that are finished go away for good after a day: a to-do 24 hours after it was ticked, an event once
 * a full day has passed since its last day. Repeating items stay, and so does every to-do that is still open.
 * The server does the same in SQL.
 */
export function finished(item: Item, done: Data['done'], today: string, now: number) {
  if (item.repeat !== 'none') return false
  if (item.kind === 'event') return (item.endDate ?? item.date!) < addDays(today, -1)
  return done.some(d => d.itemId === item.id && d.key === (item.date ?? '') && Date.parse(d.at) < now - DAY)
}
