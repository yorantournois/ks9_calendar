import { addDays, weekday } from './dates.ts'
import { starts } from './occurrences.ts'
import type { Data, Item } from './types.ts'

/** The day of the birthday that is being looked at, or else the next one. */
export function nextBirthday(b: Item, now: string, looking?: string): string {
  if (!b.date) return ''
  if (looking && looking >= now) return looking
  return starts({ ...b, repeat: 'yearly', skips: [] }, now, addDays(now, 800))[0] ?? b.date
}
/** The first Saturday after a day; a birthday on a Saturday goes to the week after. */
export const saturdayAfter = (d: string) => addDays(d, ((6 - weekday(d) + 6) % 7) + 1)
/** The celebration that belongs to a birthday. It is an event of its own, so it can have a time, a place and priors, and is gone once it is over. */
export const partyOf = (data: Pick<Data, 'items'>, id: string) => data.items.filter(i => i.partyOf === id).sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))[0]
export const partyTitle = (birthday: string) => `Party: ${birthday.trim() || 'birthday'}`.slice(0, 200)
