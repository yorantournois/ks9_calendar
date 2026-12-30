import { AIRPORTS } from './airports.ts'
import { addDays } from './dates.ts'
import { endsAt, locked, plansFor, startsAt } from './trips.ts'
import { BOTH, PEOPLE, type Item, type Plan } from './types.ts'
import { clockIn, HOME_ZONE, moment } from './zones.ts'

/**
 * Something between two places that nobody has sorted out yet. key names both sides, so that a plan made for it is
 * recognised, also without a time. before and after say next to which plan it belongs in the timeline.
 */
export type Gap = { key: string; from: string; to: string; day: string; hint: string; before: string | null; after: string | null; zone: string; limit: string | null; big: boolean }
export type Night = { from: string; to: string; nights: number }
/** What is still open on the way. */
export type Route = { gaps: Gap[]; sleeps: Night[] }

type Stop = { id: string; kind: 'home' | 'flight' | 'stay' | 'there'; plan?: Plan; key: number }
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
  const name = (s: Stop, side: 'out' | 'in') => (s.kind === 'home' ? 'Home' : s.kind === 'there' ? trip.title : s.kind === 'stay' ? s.plan!.title : airport(side === 'out' ? out(s) : into(s)))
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

  const gaps = pairs.filter(p => p.need && !p.by.length).map(({ a, b }): Gap => {
    const f = b.kind === 'flight' ? b.plan! : null, l = a.kind === 'flight' ? a.plan! : null
    const early = !!f?.leg!.checkIn && !!f.time && f.leg!.checkIn > f.time
    return {
      key: `${a.id}>${b.id}`, from: name(a, 'out'), to: name(b, 'in'),
      day: f ? (early ? addDays(f.date, -1) : f.date) : l ? l.endDate ?? l.date : b.kind === 'stay' ? b.plan!.date : b.kind === 'there' ? first : a.kind === 'stay' ? a.plan!.endDate! : last,
      hint: f ? (f.leg!.checkIn ? `Check-in at ${f.leg!.checkIn}` : f.time ? `The flight leaves at ${f.time}` : '') : l?.endTime ? `You land at ${l.endTime}` : '',
      before: f?.id ?? null, after: f ? null : l?.id ?? null, zone: f?.zone ?? l?.endZone ?? (b.plan ?? a.plan)?.zone ?? HOME_ZONE, limit: f ? f.leg!.checkIn ?? f.time : l?.endTime ?? null, big: !f && !l,
    }
  })
  return { gaps, sleeps: nights }
}

/** One route for everyone, or one each when they do not travel the same way. */
export function routesFor(trip: Item, who: string): { person: string | null; route: Route }[] {
  const people = who && who !== BOTH ? [who] : trip.personId && trip.personId !== BOTH ? [trip.personId] : PEOPLE.filter(p => p.id !== BOTH).map(p => p.id)
  const each = people.map(person => ({ person, plans: locked(plansFor(trip, person)) })), ids = (p: Plan[]) => p.filter(x => x.kind === 'travel' || x.kind === 'stay').map(x => x.id).sort().join()
  if (each.every(e => ids(e.plans) === ids(each[0].plans))) return [{ person: null, route: routeOf(trip, each[0].plans) }]
  return each.map(e => ({ person: e.person, route: routeOf(trip, e.plans) }))
}
/** Everything that is still open, each once; person is set when it is only for that one. */
export function openIn(routes: { person: string | null; route: Route }[]) {
  const gaps = new Map<string, Gap & { person: string | null }>(), sleeps = new Map<string, Night & { person: string | null }>()
  for (const { person, route } of routes) {
    for (const g of route.gaps) gaps.set(g.key, { ...g, person: gaps.has(g.key) ? null : person })
    for (const s of route.sleeps) { const k = s.from + s.to; sleeps.set(k, { ...s, person: sleeps.has(k) ? null : person }) }
  }
  return { gaps: [...gaps.values()], sleeps: [...sleeps.values()] }
}

export const WAYS = [['Train', 'train'], ['Taxi', 'car'], ['Shuttle or pickup', 'shuttle'], ['Own car', 'car'], ['Rental car', 'car'], ['Bus or metro', 'other'], ['Someone drives us', 'car'], ['Walk', 'other']] as const
/** The plan that closes a gap. A time that does not fit the day of the flight belongs to the day before or after it. */
export function planForGap(g: Gap, id: string, way: typeof WAYS[number], time: string | null, personId: string | null): Plan {
  const shift = !time || !g.limit ? 0 : g.before && time > g.limit ? -1 : g.after && time < g.limit ? 1 : 0
  return {
    id, kind: 'travel', title: `${way[1] === 'shuttle' ? 'Shuttle' : way[0]} ${g.to === 'Home' ? 'home' : `to ${g.to}`}`.slice(0, 200), date: addDays(g.day, shift), time, zone: g.zone, endDate: null, endTime: null, endZone: g.zone, place: '', toPlace: '', notes: '', personId, extras: [], step: g.key,
    leg: { by: way[1], number: '', from: g.from.slice(0, 60), to: g.to.slice(0, 60), checkIn: null, terminal: '', spot: '', toTerminal: '', seat: '' },
  }
}
/** Puts plans without a time that were made for a gap next to the plan they belong to; without this they would come last. */
export function inOrder(list: Plan[]): Plan[] {
  const out = list.filter(p => p.time || !p.step)
  for (const p of list.filter(p => !p.time && p.step)) {
    const [x, y] = p.step!.split('>'), next = out.findIndex(o => o.id === y), prev = out.findIndex(o => o.id === x)
    out.splice(next >= 0 ? next : prev >= 0 ? prev + 1 : x === 'home' ? 0 : out.length, 0, p)
  }
  return out
}
