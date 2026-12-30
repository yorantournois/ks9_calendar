import { addDays, diffDays } from './dates.ts'
import { isRide, type Item, type Plan } from './types.ts'
import { HOME_ZONE, moment } from './zones.ts'

export const isTrip = (i: Item) => i.kind === 'event' && i.type === 'holiday' && !!i.date
/** Every plan is for whoever the trip is for. */
export const plansOf = (trip: Item) => (trip.plans ?? []).filter(p => p.id !== PAGE)

const lastDay = (p: Plan) => p.endDate ?? p.date
export const startsAt = (p: Plan) => moment(p.date, p.time ?? (p.kind === 'stay' ? '15:00' : '00:00'), p.zone)
/** When something is behind you. Without an end time a journey counts until three hours after it left, the rest until the day is over. */
export const endsAt = (p: Plan) => (p.endTime ? moment(lastDay(p), p.endTime, p.endZone) : p.kind === 'travel' && p.time ? startsAt(p) + 3 * 36e5 : moment(lastDay(p), p.kind === 'stay' ? '11:00' : '23:59', p.endZone))
/** Without a time something comes last on its day. */
const rank = (p: Plan) => (p.time || p.kind === 'stay' ? startsAt(p) : moment(p.date, '23:58', p.zone))
const order = (a: Plan, b: Plan) => (a.kind === 'other' && b.kind === 'other' ? 0 : rank(a) - rank(b)) || a.title.localeCompare(b.title)
export const sorted = (plans: Plan[]) => [...plans].sort(order)

/** The one page of loose notes, links and files of a trip is kept as a plan of its own, so two phones do not overwrite the trip with it. */
export const PAGE = 'page'
export const pageOf = (trip: Item) => (trip.plans ?? []).find(p => p.id === PAGE)

/** What is decided, and what is still only an idea. */
export const locked = (plans: Plan[]) => plans.filter(p => !p.idea)
export const ideasOf = (plans: Plan[]) => plans.filter(p => p.idea)

/** The journey you are on, or else the next one. */
export const nextTravel = (plans: Plan[], now: number) => sorted(plans.filter(p => p.kind === 'travel')).find(p => endsAt(p) > now)

/**
 * When a reminder before leaving goes off: so long before the first flight, or without one before the first journey. When
 * you leave home earlier than that, it is an hour before that. As long as nothing is known, midnight on the first day.
 * A flight home that is filled in first does not count.
 */
export function beforeLeaving(trip: Pick<Item, 'date' | 'plans'>, minutes: number): { at: number; plan: Plan | null } {
  const go = sorted(locked(trip.plans ?? []).filter(p => p.kind === 'travel' && p.time && trip.date && Math.abs(diffDays(trip.date, p.date)) <= 1))
  const main = go.find(p => p.leg?.by === 'flight') ?? go[0]
  if (!main) return { plan: null, at: moment(trip.date!, '00:00', HOME_ZONE) }
  const at = startsAt(main) - minutes * 6e4, home = startsAt(go[0]) - 36e5
  return home < at ? { plan: go[0], at: home } : { plan: main, at }
}

/** When to be at check-in. A time after the departure means the evening before. */
export function checkInAt(p: Plan): number | null {
  if (!p.leg?.checkIn || !p.time) return null
  return moment(p.leg.checkIn > p.time ? addDays(p.date, -1) : p.date, p.leg.checkIn, p.zone)
}
/** The journey that connects to this one, with the time in between: from the same place, within a day. */
export function connection(p: Plan, plans: Plan[]): { to: Plan; wait: number } | null {
  if (!p.leg?.to || !p.endTime) return null
  const at = endsAt(p), to = sorted(plans).find(x => x.kind === 'travel' && x.id !== p.id && x.time && !isRide(x.leg?.by) && x.leg?.from.toLowerCase() === p.leg!.to.toLowerCase() && startsAt(x) >= at && startsAt(x) - at < 864e5)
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
/** An idea with a moment to start from: a stay takes the first nights without a bed, the rest the first day still ahead. */
export function lockIn(trip: Item, p: Plan, now: string, free?: { from: string; to: string }): Plan {
  const { idea: _, ...rest } = p, first = trip.date!, last = trip.endDate ?? first, date = p.kind === 'stay' && free ? free.from : now > first && now <= last ? now : first
  const zone = p.kind === 'travel' ? {} : (() => { const z = sorted(locked(trip.plans ?? [])).filter(x => x.kind !== 'other' && x.date <= date).at(-1)?.endZone; return z ? { zone: z, endZone: z } : {} })()
  return { ...rest, ...zone, date, endDate: p.kind === 'stay' ? free?.to ?? addDays(date, 1) : null }
}

/** Going on right now: begun, and with an end that is still to come. Without an end time nobody knows, so then it counts as begun and done. */
export const underway = (p: Plan, at: number) => !!p.time && !!p.endTime && startsAt(p) <= at && endsAt(p) > at
/** How far a journey is, from 0 to 1, or null when it is not on its way. */
export const progress = (p: Plan, at: number) => (underway(p, at) && p.endTime ? (at - startsAt(p)) / (endsAt(p) - startsAt(p)) : null)
/** Where "now" goes between the things of today: before what is going on or comes next. Things without a time stay below it. */
export function nowIndex(list: (Plan | { key: string })[], at: number): number {
  const timed = (x: Plan | { key: string }): x is Plan => 'kind' in x && !!x.time
  let i = list.findIndex(x => timed(x) && (startsAt(x) > at || underway(x, at)))
  if (i < 0) return list.findLastIndex(timed) + 1
  // What is still open before the next flight is still ahead as well.
  if (!underway(list[i] as Plan, at)) while (i > 0 && !timed(list[i - 1])) i--
  return i
}

/** The days a plan can have: those of the trip. One it already had may stay, like a taxi late on the evening before. */
export function daysFor(trip: Item, was: Plan) {
  const end = trip.endDate ?? trip.date!, wasEnd = was.endDate ?? was.date, min = was.date < trip.date! ? was.date : trip.date!, max = wasEnd > end ? wasEnd : end
  return { min, max, fits: (p: Plan) => p.kind === 'other' || !!p.idea || (p.date >= min && (p.endDate ?? p.date) <= max) }
}

/** Joins days in a row that have nothing to show, so that a long stay is not a long list of empty days. */
export function joined<T extends { day: string }>(days: T[], empty: (d: T) => string | false): (T | { from: string; to: string; n: number; key: string })[] {
  const out: (T | { from: string; to: string; n: number; key: string })[] = []
  for (const d of days) {
    const key = empty(d), last = out.at(-1)
    if (key === false) out.push(d)
    else if (last && 'key' in last && last.key === key) { last.to = d.day; last.n++ } else out.push({ from: d.day, to: d.day, n: 1, key })
  }
  return out
}
