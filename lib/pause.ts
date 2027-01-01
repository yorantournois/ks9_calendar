import { addDays } from './dates.ts'
import { doneSet, horizon, starts } from './occurrences.ts'
import { isTrip } from './trips.ts'
import { BOTH, type Done, type Item } from './types.ts'

/** Whether a trip takes along whoever has to do this. With one of you at home, only that one's to-dos go on. A trip that one of you keeps private changes nothing the other one sees. */
const away = (trip: Item, item: Item) => (!trip.only || trip.only === item.only) && (!trip.personId || trip.personId === BOTH || trip.personId === item.personId)

/**
 * The turns that are skipped because of a trip, from its first day up to its last. Worked out each time and not stored,
 * so when a trip moves or is cancelled, they are right again by themselves.
 */
export function paused(items: Item[], trips: Item[] = items): { itemId: string; key: string }[] {
  const on = trips.filter(isTrip)
  return on.length ? items.filter(i => i.kind === 'todo' && i.pause && i.repeat !== 'none').flatMap(i =>
    on.filter(t => away(t, i)).flatMap(t => starts(i, t.date!, t.endDate ?? t.date!).map(key => ({ itemId: i.id, key })))) : []
}
/** During a trip, also the turn from before it that was still open. That one is only out of sight: it can come back after the trip. */
function hidden(items: Item[], trips: Item[], now: string) {
  const on = trips.filter(t => isTrip(t) && t.date! <= now && now <= (t.endDate ?? t.date!))
  return on.length ? items.filter(i => i.kind === 'todo' && i.pause && i.repeat !== 'none').flatMap(i => {
    const t = on.find(x => away(x, i)), last = t && starts(i, addDays(t.date!, -horizon(i)), addDays(t.date!, -1)).at(-1)
    return last ? [{ itemId: i.id, key: last }] : []
  }) : []
}
/** Everything that does not have to be done now: ticked, skipped by hand, or skipped because of a trip. */
export const settled = (items: Item[], done: Done[], now: string, trips: Item[] = items) => { const s = doneSet(done); for (const p of [...paused(items, trips), ...hidden(items, trips, now)]) s.add(`${p.itemId}#${p.key}`); return s }
/** The skipped turns before a day. Those are kept for good, so that they do not come back once the trip itself is cleaned up. */
export const pausedBefore = (items: Item[], trips: Item[], day: string) => paused(items, trips).filter(p => p.key <= addDays(day, -1))
