import { addDays } from './dates.ts'
import { entriesBetween, type Entry } from './occurrences.ts'
import { GOING, type Car, type Data, type Going, type Item } from './types.ts'

/** Whether a location is your own home, where nobody has to travel to. */
export const atHome = (place: string) => /^(home|thuis)\b/i.test(place.trim())
/** How to get there only says something for a thing that happens somewhere else. A trip has its own way of travelling. */
export const canGo = (i: Pick<Item, 'place' | 'type'>) => !!i.place.trim() && !atHome(i.place) && i.type !== 'holiday' && i.type !== 'birthday'
export const goingName = (g?: Going | null) => GOING.find(x => x.id === g)?.name

/** More than the distance itself, for a detour, a headwind or a cold day. */
export const MARGIN = 1.2
export type Charge = { to: number; items: Item[] }
/** What starts in the next 24 hours and goes by car. Without a time it counts from the day before. */
export const soon = (items: Item[], done: Set<string>, now: string, clock: string): Entry[] => entriesBetween(items, done, now, addDays(now, 1)).filter(e => !e.lead && !e.done && e.day === e.start && e.role !== 'start' && e.item.going === 'car' && canGo(e.item)
  && (!e.time || (e.day === now ? e.time >= clock : e.time <= clock)))
/**
 * Whether the car has to be charged for what starts in the next 24 hours, and up to how much. Only for what goes by car,
 * there and back, and only when the distance is known. All of those drives count together.
 */
export function charge(items: Item[], done: Set<string>, now: string, clock: string, car: Car, drives: Record<string, number>): Charge | null {
  const going = soon(items, done, now, clock).filter(e => drives[e.item.id])
  const need = going.reduce((km, e) => km + drives[e.item.id] * 2, 0) * MARGIN
  return need > car.range ? { to: upTo(need, car), items: going.map(e => e.item) } : null
}
/** Percent of the battery per km. Empty says nothing about that, so then it is what a full one of 370 km needs. */
const perKm = (car: Car) => (car.percent && car.range ? car.percent / car.range : 100 / 370)
/** Rounded up to ten percent, never more than full. */
const upTo = (km: number, car: Car) => Math.min(100, Math.ceil((km * perKm(car)) / 10) * 10)
/** What is left in the battery after going there and back. */
export const left = (km: number, car: Car) => Math.max(0, Math.round(car.percent - km * 2 * perKm(car)))
/** What to say behind "by car", once it starts within 24 hours and both the car and the distance are known. Null before that. */
export function verdict(item: Item, data: Pick<Data, 'items' | 'car' | 'drives'>, done: Set<string>, now: string, clock: string): boolean | null {
  const { car, drives = {} } = data
  if (!car || !drives[item.id] || !soon([item], done, now, clock).length) return null
  return !charge(data.items, done, now, clock, car, drives)?.items.some(i => i.id === item.id)
}
/** The to-do for it: today, for whoever goes, and only seen by who sees all that it is for. */
export function chargeTodo(c: Charge, now: string) {
  const people = [...new Set(c.items.map(i => i.personId))], only = [...new Set(c.items.map(i => i.only ?? null))]
  const open = c.items.filter(i => !i.only)
  return { title: `Charge the car to ${c.to}%`, notes: (only.length > 1 ? open : c.items).map(i => `For ${i.title}`).join('\n'), date: now, personId: people.length === 1 ? people[0] : null, only: only.length === 1 ? only[0] : null }
}
