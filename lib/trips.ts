import { addDays, diffDays } from './dates.ts'
import { isFor, type Item, type Plan } from './types.ts'
import { HOME_ZONE, moment } from './zones.ts'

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
const order = (a: Plan, b: Plan) => (a.kind === 'other' && b.kind === 'other' ? 0 : rank(a) - rank(b)) || a.title.localeCompare(b.title)
export const sorted = (plans: Plan[]) => [...plans].sort(order)

/** The journey you are on, or else the next one. */
export const nextTravel = (plans: Plan[], now: number) => sorted(plans.filter(p => p.kind === 'travel')).find(p => endsAt(p) > now)

/** The journey a trip begins with, once it has a time. A flight home that is filled in first does not count. */
export const departure = (trip: Pick<Item, 'date' | 'plans'>) => sorted((trip.plans ?? []).filter(p => p.kind === 'travel' && p.time && trip.date && Math.abs(diffDays(trip.date, p.date)) <= 1))[0] ?? null
/** When a reminder before leaving goes off: before that journey, or at midnight on the first day as long as it is not known. */
export function beforeLeaving(trip: Pick<Item, 'date' | 'plans'>, minutes: number): { at: number; plan: Plan | null } {
  const plan = departure(trip)
  return { plan, at: plan ? startsAt(plan) - minutes * 6e4 : moment(trip.date!, '00:00', HOME_ZONE) }
}

/** When to be at check-in. A time after the departure means the evening before. */
export function checkInAt(p: Plan): number | null {
  if (!p.leg?.checkIn || !p.time) return null
  return moment(p.leg.checkIn > p.time ? addDays(p.date, -1) : p.date, p.leg.checkIn, p.zone)
}
/** The journey that connects to this one, with the time in between: from the same place, within a day. */
export function connection(p: Plan, plans: Plan[]): { to: Plan; wait: number } | null {
  if (!p.leg?.to || !p.endTime) return null
  const at = endsAt(p), to = sorted(plans).find(x => x.kind === 'travel' && x.id !== p.id && x.time && x.leg?.by !== 'car' && x.leg?.from.toLowerCase() === p.leg!.to.toLowerCase() && startsAt(x) >= at && startsAt(x) - at < 864e5)
  // Sleeping in between makes it a stop, not a layover.
  return to && !plans.some(s => s.kind === 'stay' && startsAt(s) >= at - 36e5 && startsAt(s) < startsAt(to)) ? { to, wait: startsAt(to) - at } : null
}
export const nightsOf = (p: Plan) => (p.endDate ? diffDays(p.date, p.endDate) : 0)

export type TripDay = { day: string; n: number; leaving: Plan[]; landing: Plan[]; stay: Plan[]; list: Plan[] }
/** The days of a trip, with where you sleep that night and what is planned. A plan just outside the trip gets its day too. */
export function daysOf(trip: Item, all: Plan[]): TripDay[] {
  const plans = all.filter(p => p.kind !== 'other')
  const first = [trip.date!, ...plans.map(p => p.date)].sort()[0], last = [trip.endDate ?? trip.date!, ...plans.map(lastDay)].sort().at(-1)!
  return Array.from({ length: Math.min(120, diffDays(first, last) + 1) }, (_, i) => {
    const day = addDays(first, i)
    return { day, n: diffDays(trip.date!, day) + 1, landing: sorted(plans.filter(p => p.kind === 'travel' && p.endDate === day)), leaving: sorted(plans.filter(p => p.kind === 'stay' && p.endDate === day)), stay: sorted(plans.filter(p => p.kind === 'stay' && p.date <= day && day < lastDay(p))), list: sorted(plans.filter(p => p.kind !== 'stay' && p.date === day)) }
  })
}
/** Trips to choose from, the one that matters now first: going on, then coming up, then just over. */
export function trips(items: Item[], now: string): Item[] {
  const over = (i: Item) => (i.endDate ?? i.date!) < now
  return items.filter(isTrip).sort((a, b) => Number(over(a)) - Number(over(b)) || a.date!.localeCompare(b.date!) * (over(a) ? -1 : 1))
}
