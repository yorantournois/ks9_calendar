import { addDays } from './dates.ts'
import { entriesBetween } from './occurrences.ts'
import { GOING, type Car, type Going, type Item } from './types.ts'

/** Whether a location is your own home, where nobody has to travel to. */
export const atHome = (place: string) => /^(home|thuis)\b/i.test(place.trim())
/** How to get there only says something for a thing that happens somewhere else. A trip has its own way of travelling. */
export const canGo = (i: Pick<Item, 'place' | 'type'>) => !!i.place.trim() && !atHome(i.place) && i.type !== 'holiday' && i.type !== 'birthday'
export const goingName = (g?: Going | null) => GOING.find(x => x.id === g)?.name

/** More than the distance itself, for a detour, a headwind or a cold day. */
const MARGIN = 1.2
/** Under this it is time to charge, whatever is planned. */
export const LOW = 20
export type Charge = { to: number; day: string | null; items: Item[] }
/**
 * Whether the car has to be charged for what is planned today or tomorrow, and up to how much. Only for what goes by car,
 * there and back. All drives of a day count together, and what is over or ticked does not count.
 */
export function charge(items: Item[], done: Set<string>, now: string, clock: string, car: Car, drives: Record<string, number>): Charge | null {
  let before = 0
  for (const day of [now, addDays(now, 1)]) {
    const going = entriesBetween(items, done, day, day).filter(e => !e.lead && !e.done && e.day === e.start && e.role !== 'start' && e.item.going === 'car' && canGo(e.item) && drives[e.item.id] && !(day === now && e.time && e.time < clock))
    if (!going.length) continue
    const need = going.reduce((km, e) => km + drives[e.item.id] * 2, 0) * MARGIN + before
    if (need > car.range) return { to: upTo(need, car), day, items: going.map(e => e.item) }
    before = need
  }
  return car.percent < LOW ? { to: 80, day: null, items: [] } : null
}
const perKm = (car: Car) => car.percent / car.range
/** Rounded up to ten percent, never more than full. A nearly empty battery gets a proper charge right away. */
const upTo = (km: number, car: Car) => Math.min(100, Math.max(car.percent < LOW ? 80 : LOW + 10, Math.ceil((km * perKm(car)) / 10) * 10))
/** What is left in the battery after going there and back. */
export const left = (km: number, car: Car) => Math.max(0, Math.round(car.percent - km * 2 * perKm(car)))
