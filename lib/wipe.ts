import { addDays } from './dates.ts'
import type { Data, Item } from './types.ts'

export const DAY = 864e5
/** How long a completed to-do can still be found, and brought back, under Completed. */
export const KEEP_DAYS = 7
/**
 * Whether a one-time thing is finished and out of sight: a to-do some time after it was ticked, an event once a full
 * day has passed since its last day. Repeating items never are, nor is a to-do that is still open.
 * After a day a to-do leaves every screen but Completed; after KEEP_DAYS the server deletes it (the same rule in SQL).
 */
export function finished(item: Item, done: Data['done'], today: string, now: number, days = 1) {
  if (item.repeat !== 'none') return false
  if (item.kind === 'event') return (item.endDate ?? item.date!) < addDays(today, -1)
  return done.some(d => d.itemId === item.id && d.key === (item.date ?? '') && Date.parse(d.at) < now - days * DAY)
}
