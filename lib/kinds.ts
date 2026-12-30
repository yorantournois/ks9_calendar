import { addDays } from './dates.ts'
import { horizon, starts } from './occurrences.ts'
import type { Item, Status } from './types.ts'

/**
 * The first date to save. A repeating event that becomes a to-do starts at its next turn: nobody could tick the earlier
 * ones, so they should not show up as missed. A turn on the 31st can fall on a shorter month, and then the date stays.
 */
export function firstTurn(was: Item, is: Item, now: string): string | null {
  if (was.kind !== 'event' || is.kind !== 'todo' || is.repeat === 'none' || !is.date || is.date >= now) return is.date
  const next = starts(is, now, addDays(now, horizon(is)))[0]
  if (!next) return is.date
  const after = starts({ ...is, date: next }, now, addDays(now, 2 * horizon(is)))
  return starts(is, now, addDays(now, 2 * horizon(is))).join() === after.join() ? next : is.date
}

/** The colour of an event itself: trips and birthdays (with their party) have their own, and what comes from the pick-up calendar is white. */
export const eventColor = (i: { type?: string | null; synced?: boolean; partyOf?: string | null }) => (i.synced ? 'white' : i.type === 'holiday' ? 'trip' : i.type === 'birthday' || i.partyOf ? 'bday' : 'red')

/** The status something starts with, and which goes without saying. What repeats is planned already; the rest is still open. */
export const usualStatus = (i: Pick<Item, 'kind' | 'repeat'>): Status => (i.kind === 'todo' && i.repeat !== 'none' ? 'scheduled' : 'open')
