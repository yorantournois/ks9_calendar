import { addDays, diffDays } from './dates.ts'
import { isFor, type Item, type Plan } from './types.ts'
import { moment } from './zones.ts'

export const isTrip = (i: Item) => i.kind === 'event' && i.type === 'holiday' && !!i.date
/** A plan without a person is for whoever the trip is for. */
export const planFor = (trip: Item, p: Plan) => p.personId ?? trip.personId
export const plansFor = (trip: Item, who: string) => (trip.plans ?? []).filter(p => { const id = planFor(trip, p); return !id || isFor(id, who) })

const lastDay = (p: Plan) => p.endDate ?? p.date
export const startsAt = (p: Plan) => moment(p.date, p.time ?? (p.kind === 'stay' ? '15:00' : '00:00'), p.zone)
/** When something is behind you. Without an end time a journey counts until three hours after it left, the rest until the day is over. */
export const endsAt = (p: Plan) => (p.endTime ? moment(lastDay(p), p.endTime, p.endZone) : p.kind === 'travel' && p.time ? startsAt(p) + 3 * 36e5 : moment(lastDay(p), p.kind === 'stay' ? '11:00' : '23:59', p.endZone))
/** Without a time something comes last on its day. */
const rank = (p: Plan) => (p.time || p.kind === 'stay' ? startsAt(p) : moment(p.date, '23:58', p.zone))
const order = (a: Plan, b: Plan) => rank(a) - rank(b) || a.title.localeCompare(b.title)
export const sorted = (plans: Plan[]) => [...plans].sort(order)

/** The journey you are on, or else the next one. */
export const nextTravel = (plans: Plan[], now: number) => sorted(plans.filter(p => p.kind === 'travel')).find(p => endsAt(p) > now)

export type TripDay = { day: string; n: number; stay: Plan[]; list: Plan[] }
/** The days of a trip, with where you sleep that night and what is planned. A plan just outside the trip gets its day too. */
export function daysOf(trip: Item, plans: Plan[]): TripDay[] {
  const first = [trip.date!, ...plans.map(p => p.date)].sort()[0], last = [trip.endDate ?? trip.date!, ...plans.map(lastDay)].sort().at(-1)!
  return Array.from({ length: Math.min(120, diffDays(first, last) + 1) }, (_, i) => {
    const day = addDays(first, i)
    return { day, n: diffDays(trip.date!, day) + 1, stay: sorted(plans.filter(p => p.kind === 'stay' && p.date <= day && day < lastDay(p))), list: sorted(plans.filter(p => p.kind !== 'stay' && p.date === day)) }
  })
}
/** Trips to choose from, the one that matters now first: going on, then coming up, then just over. */
export function trips(items: Item[], now: string): Item[] {
  const over = (i: Item) => (i.endDate ?? i.date!) < now
  return items.filter(isTrip).sort((a, b) => Number(over(a)) - Number(over(b)) || a.date!.localeCompare(b.date!))
}
