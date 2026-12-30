import { AIRPORTS } from './airports.ts'
import { addDays } from './dates.ts'
import { endsAt, locked, plansOf, sorted, startsAt } from './trips.ts'
import type { Item, Plan } from './types.ts'
import { clockIn, HOME_ZONE, moment } from './zones.ts'

/**
 * Something between two places that nobody has sorted out yet. key names both sides, so that a plan made for it is
 * recognised, also without a time. big: nothing is known about it but the places. fly: a flight can be the answer too, with
 * the airports known so far in codes. before and after say next to which plan it belongs in the timeline.
 */
export type Gap = { key: string; from: string; to: string; day: string; hint: string; before: string | null; after: string | null; zone: string; limit: string | null; big: boolean; fly: boolean; codes: [string, string] }
export type Night = { from: string; to: string; nights: number }
/** What is still open on the way, and between which two stops every train, taxi and so on goes (as in step). */
export type Route = { gaps: Gap[]; sleeps: Night[]; legs: Record<string, string> }

type Stop = { id: string; kind: 'home' | 'flight' | 'stay' | 'there'; plan?: Plan; key: number }
/** What a stay is called as long as nobody named it. */
export const NO_NAME = 'Somewhere to sleep'
export const isFlight = (p: Plan) => p.kind === 'travel' && p.leg?.by === 'flight'
export const airport = (code: string) => (AIRPORTS[code] ? `${AIRPORTS[code].city} airport` : code || 'the airport')
const day0 = (d: string, zone = HOME_ZONE) => moment(d, '00:00', zone), DAY = 864e5

/** Follows someone from home, along every flight and stay, back to home. Trains, cars and taxis fill what is in between. */
export function routeOf(trip: Item, all: Plan[]): Route {
  const first = trip.date!, last = trip.endDate ?? first, plans = all.filter(p => p.kind === 'travel' || p.kind === 'stay'), ground = plans.filter(p => p.kind === 'travel' && !isFlight(p))
  // A stay counts from the evening, so that the journey of that day comes before it.
  const fixed: Stop[] = plans.filter(p => p.kind === 'stay' || isFlight(p)).map((p): Stop => ({ id: p.id, kind: p.kind === 'stay' ? 'stay' : 'flight', plan: p, key: p.kind === 'stay' ? moment(p.date, '23:59', p.zone) : startsAt(p) })).sort((a, b) => a.key - b.key)
  // Someone who joins later finds a stay that has begun already: that comes after the flights that bring them there.
  const fl = fixed.filter(x => x.kind === 'flight'), run = fl.filter((x, i) => fl.slice(0, i).every((y, n) => startsAt(fl[n + 1].plan!) - endsAt(y.plan!) < DAY)).at(-1)?.plan
  if (run) for (const x of fixed) if (x.kind === 'stay' && x.key < fl[0].key && x.plan!.endDate! > (run.endDate ?? run.date)) x.key = Math.max(x.key, endsAt(run) + 1)
  fixed.sort((a, b) => a.key - b.key)
  if (!fixed.length) fixed.push({ id: 'there', kind: 'there', key: day0(first) + 1 })
  const stops: Stop[] = [{ id: 'home', kind: 'home', key: -Infinity }, ...fixed, { id: 'home', kind: 'home', key: Infinity }]

  const out = (s: Stop) => (s.kind === 'flight' ? s.plan!.leg!.to : ''), into = (s: Stop) => (s.kind === 'flight' ? s.plan!.leg!.from : '')
  const name = (s: Stop, side: 'out' | 'in') => (s.kind === 'home' ? 'Home' : s.kind === 'there' ? trip.title : s.kind === 'stay' ? (s.plan!.title === NO_NAME ? 'your stay' : s.plan!.title) : airport(side === 'out' ? out(s) : into(s)))
  /** From when to when someone can be on the way between two stops. */
  const window = (a: Stop, b: Stop): [number, number] => {
    const to = b.kind === 'flight' ? startsAt(b.plan!) : b.kind === 'stay' ? day0(addDays(b.plan!.date, 1), b.plan!.zone) + DAY / 4 : b.kind === 'there' ? day0(first) + 2 * DAY : day0(last) + 2 * DAY
    const from = a.kind === 'flight' ? endsAt(a.plan!) : a.kind === 'stay' ? day0(a.plan!.endDate!, a.plan!.zone) : a.kind === 'there' ? day0(last) - DAY : b.kind === 'flight' || b.kind === 'stay' ? Math.min(day0(first), to) - DAY : day0(first) - DAY
    return [Math.min(from, to - DAY / 2), to]
  }
  const pairs = stops.slice(1).map((b, i) => ({ a: stops[i], b, by: [] as Plan[], need: true }))
  for (const p of pairs) if (p.a.kind === 'flight' && p.b.kind === 'flight') {
    // The same airport is a layover. Days apart with nowhere to sleep yet: first find out where that is.
    const wait = startsAt(p.b.plan!) - endsAt(p.a.plan!)
    p.need = wait < DAY && out(p.a).toLowerCase() !== into(p.b).toLowerCase()
  } else if (p.a.kind === 'stay' && p.b.kind === 'stay') p.need = !(p.a.plan!.place && p.a.plan!.place === p.b.plan!.place)

  // What was made for a gap goes there, also when the plan on one side of it was replaced; the rest goes by its time.
  const loose = ground.filter(g => { const [x, y] = (g.step ?? '').split('>'), hit = g.step && (pairs.find(p => p.a.id === x && p.b.id === y) ?? pairs.find(p => p.b.id === y && y !== 'home') ?? pairs.find(p => p.a.id === x && x !== 'home') ?? pairs.find((p, i) => (x === 'home' && i === 0) || (y === 'home' && i === pairs.length - 1))); if (hit) hit.by.push(g); return !hit })
  for (const g of loose.sort((x, y) => startsAt(x) - startsAt(y))) {
    const fits = pairs.filter(p => { const [from, to] = window(p.a, p.b); return g.time ? startsAt(g) >= from && startsAt(g) <= to : g.date >= clockIn(g.zone, from).day && g.date <= clockIn(g.zone, to).day })
    ;(fits.find(p => p.need && !p.by.length) ?? fits[0])?.by.push(g)
  }

  const nights: Night[] = []
  for (let d = first; d < last; d = addDays(d, 1)) {
    if (plans.some(p => (p.endDate ?? p.date) > d && p.date <= d)) continue
    const n = nights.at(-1)
    if (n && n.to === d) { n.to = addDays(d, 1); n.nights++ } else nights.push({ from: d, to: addDays(d, 1), nights: 1 })
  }

  // The airport near home needs no other flight to get to or from. The way back is not there as long as nobody flew home.
  const out0 = fl[0]?.plan
  const nearHome = (l: Plan) => l !== out0 && (l.leg!.to.toLowerCase() === out0!.leg!.from.toLowerCase() || l.endZone === out0!.zone)
  const gaps = pairs.filter(p => p.need && !p.by.length).map(({ a, b }): Gap => {
    const f = b.kind === 'flight' ? b.plan! : null, l = a.kind === 'flight' ? a.plan! : null
    const far = !!l && b.kind === 'home' && !nearHome(l)
    const early = !!f?.leg!.checkIn && !!f.time && f.leg!.checkIn > f.time
    return {
      key: `${a.id}>${b.id}`, from: name(a, 'out'), to: name(b, 'in'),
      day: far ? last : f ? (early ? addDays(f.date, -1) : f.date) : l ? l.endDate ?? l.date : b.kind === 'stay' ? b.plan!.date : b.kind === 'there' ? first : a.kind === 'stay' ? a.plan!.endDate! : last,
      hint: far ? '' : f ? (f.leg!.checkIn ? `Check-in at ${f.leg!.checkIn}` : f.time ? `The flight leaves at ${f.time}` : '') : l?.endTime ? `You land at ${l.endTime}` : '',
      before: f?.id ?? null, after: f || far ? null : l?.id ?? null, zone: f?.zone ?? l?.endZone ?? (b.plan ?? a.plan)?.zone ?? HOME_ZONE, limit: far ? null : f ? f.leg!.checkIn ?? f.time : l?.endTime ?? null, big: (!f && !l) || far,
      fly: !(a.kind === 'home' && f) && !(b.kind === 'home' && l && !far), codes: [l?.leg!.to ?? '', f?.leg!.from ?? ''],
    }
  })
  return { gaps, sleeps: nights, legs: Object.fromEntries(pairs.flatMap(p => p.by.map(g => [g.id, `${p.a.id}>${p.b.id}`]))) }
}

/** The nights for a new stay from a day on: up to the next stay, or the first ones without a bed when that day has one. */
export function nightsFrom(trip: Item, day: string): { date: string; endDate: string } {
  const { sleeps } = routeOf(trip, locked(plansOf(trip))), hole = sleeps.find(x => x.from <= day && day < x.to)
  if (hole) return { date: day, endDate: hole.to }
  const next = sleeps.find(x => x.from > day) ?? sleeps[0]
  return next ? { date: next.from, endDate: next.to } : { date: day, endDate: addDays(day, 1) }
}
export const WAYS = [['Train', 'train'], ['Taxi', 'taxi'], ['Shuttle or pickup', 'shuttle'], ['Own car', 'car'], ['Rental car', 'car'], ['Bus or metro', 'bus'], ['Ferry', 'ferry'], ['Someone drives us', 'car'], ['Walk', 'walk']] as const
/** The plan that closes a gap. A time that does not fit the day of the flight belongs to the day before or after it. */
export function planForGap(g: Gap, id: string, way: typeof WAYS[number], time: string | null): Plan {
  const shift = !time || !g.limit ? 0 : g.before && time > g.limit ? -1 : g.after && time < g.limit ? 1 : 0
  return {
    id, kind: 'travel', title: `${way[1] === 'shuttle' ? 'Shuttle' : way[0]} ${g.to === 'Home' ? 'home' : `to ${g.to}`}`.slice(0, 200), date: addDays(g.day, shift), time, zone: g.zone, endDate: null, endTime: null, endZone: g.zone, place: '', toPlace: '', notes: '', personId: null, extras: [], step: g.key,
    leg: { by: way[1], number: '', from: g.from.slice(0, 60), to: g.to.slice(0, 60), checkIn: null, terminal: '', spot: '', toTerminal: '', seat: '' },
  }
}
/** Puts travel without a time next to the flight or stay it goes to or comes from; without this it would come last. */
export function inOrder(list: Plan[], legs: Record<string, string> = {}): Plan[] {
  const stepOf = (p: Plan) => legs[p.id] ?? p.step, out = list.filter(p => p.time || !stepOf(p))
  for (const p of list.filter(p => !p.time && stepOf(p))) {
    const step = stepOf(p)!, [x, y] = step.split('>'), next = out.findIndex(o => o.id === y)
    // Several in a row after the same stop keep their order.
    const prev = out.findLastIndex(o => o.id === x || (!o.time && stepOf(o) === step))
    out.splice(next >= 0 ? next : prev >= 0 ? prev + 1 : x === 'home' ? 0 : out.length, 0, p)
  }
  return out
}
/** All travel of a trip, day by day in the order it happens. */
export function travelInOrder(plans: Plan[], legs: Record<string, string>): Plan[] {
  const list = sorted(plans)
  return [...new Set(list.map(p => p.date))].sort().flatMap(d => inOrder(list.filter(p => p.date === d), legs))
}
