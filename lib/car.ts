import { addDays } from './dates.ts'
import { entriesBetween, type Entry } from './occurrences.ts'
import { GOING, type Car, type Data, type Going, type Item, type Lead } from './types.ts'

/** Whether a location is your own home, where nobody has to travel to. */
export const atHome = (place: string) => /^(home|thuis)\b/i.test(place.trim())
/** How to get there only says something for a thing that happens somewhere else. A trip has its own way of travelling. */
export const canGo = (i: Pick<Item, 'place' | 'type'>) => !!i.place.trim() && !atHome(i.place) && i.type !== 'holiday' && i.type !== 'birthday'
export const goingName = (g?: Going | null) => GOING.find(x => x.id === g)?.name

/** More than the distance itself, for a detour, a headwind or a cold day. */
export const MARGIN = 1.2
/** What starts in the next 24 hours and goes by car. Without a time it counts from the day before. */
export const soon = (items: Item[], done: Set<string>, now: string, clock: string): Entry[] => entriesBetween(items, done, now, addDays(now, 1)).filter(e => !e.lead && !e.done && e.day === e.start && e.role !== 'start' && e.item.going === 'car' && canGo(e.item)
  && (!e.time || (e.day === now ? e.time >= clock : e.time <= clock)))
/**
 * Whether the car has to be charged for what starts in the next 24 hours. Only for what goes by car,
 * there and back, and only when the distance is known. All of those drives count together.
 */
export function charge(items: Item[], done: Set<string>, now: string, clock: string, car: Car, drives: Record<string, number>): Item[] | null {
  const going = soon(items, done, now, clock).filter(e => drives[e.item.id])
  const need = going.reduce((km, e) => km + drives[e.item.id] * 2, 0) * MARGIN
  return need > car.range ? going.map(e => e.item) : null
}
/** Percent of the battery per km. Empty says nothing about that, so then it is what a full one of 370 km needs. */
const perKm = (car: Car) => (car.percent && car.range ? car.percent / car.range : 100 / 370)
/** What is left in the battery after going there and back. */
export const left = (km: number, car: Car) => Math.max(0, Math.round(car.percent - km * 2 * perKm(car)))
/** Whether there is enough in the car to go there and back: once it starts within 24 hours, and both the car and the distance are known. */
export function enough(item: Item, data: Pick<Data, 'items' | 'car' | 'drives'>, done: Set<string>, now: string, clock: string): boolean {
  const { car, drives = {} } = data
  return !!car && !!drives[item.id] && !!soon([item], done, now, clock).length && !charge(data.items, done, now, clock, car, drives)?.some(i => i.id === item.id)
}
export const CHARGE = 'car'
/** With the prior to charge the car, the day before. Without a time, as it is only known once those 24 hours have begun and would be late right away. It is for whoever the event is for. */
export const withCharge = (i: Item): Lead[] => [...i.leads.filter(l => l.id !== CHARGE), { id: CHARGE, text: 'Charge the car', amount: 1, unit: 'days', personId: null }]
