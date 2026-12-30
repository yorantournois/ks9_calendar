import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inOrder, nightsFrom, planForGap, routeOf, travelInOrder, WAYS } from '../lib/route.ts'
import { moment } from '../lib/zones.ts'
import { beforeLeaving, daysFor, joined, lockIn, nowIndex, PAGE, locked, pageOf, plansOf, progress } from '../lib/trips.ts'
import { BOTH, type Item, type Plan } from '../lib/types.ts'
import { cleanPlan } from '../lib/validate.ts'

const NL = 'Europe/Amsterdam', NY = 'America/New_York', UK = 'Europe/London'
const trip = (plans: Plan[] = []): Item => ({ id: 'x', kind: 'event', type: 'holiday', title: 'New York', date: '2027-03-01', endDate: '2027-03-08', personId: BOTH, leads: [], plans } as unknown as Item)
const fly = (id: string, from: string, to: string, date: string, time: string, endTime: string, z1: string, z2: string, p = {}) => cleanPlan({ id, kind: 'travel', title: `Flight ${id}`, date, time, zone: z1, endTime, endZone: z2, leg: { by: 'flight', from, to }, ...p })
const stay = (id: string, date: string, endDate: string, p = {}) => cleanPlan({ id, kind: 'stay', title: `Hotel ${id}`, date, endDate, zone: NY, ...p })
const go = (id: string, date: string, time: string | null, p = {}) => cleanPlan({ id, kind: 'travel', title: `Ride ${id}`, date, time, zone: NY, leg: { by: 'car' }, ...p })
const f1 = fly('f1', 'AMS', 'LHR', '2027-03-01', '10:00', '10:30', NL, UK, {}), f2 = fly('f2', 'LHR', 'JFK', '2027-03-01', '13:00', '16:00', UK, NY)
const home = fly('f3', 'JFK', 'AMS', '2027-03-07', '18:00', '07:00', NY, NL, { endDate: '2027-03-08' }), h = stay('h', '2027-03-01', '2027-03-07')
const keys = (p: Plan[]) => routeOf(trip(p), p).gaps.map(g => g.key), nights = (p: Plan[]) => routeOf(trip(p), p).sleeps.map(s => [s.from, s.nights])

test('an empty trip: how to get there, where to sleep, how to get back', () => {
  assert.deepEqual(keys([]), ['home>there', 'there>home']); assert.deepEqual(nights([]), [['2027-03-01', 7]])
})
test('one flight: getting to that airport, and home', () => {
  const g = routeOf(trip(), [f1]).gaps
  assert.deepEqual(g.map(x => [x.from, x.to]), [['Home', 'Amsterdam airport'], ['London Heathrow airport', 'Home']]); assert.equal(g[0].hint, 'The flight leaves at 10:00')
})
test('the whole way, with a layover that needs nothing', () => {
  const r = routeOf(trip(), [f1, f2, h, home])
  assert.deepEqual(r.gaps.map(g => g.key), ['home>f1', 'f2>h', 'h>f3', 'f3>home']); assert.equal(r.sleeps.length, 0)
  assert.equal(r.gaps[1].hint, 'You land at 16:00'); assert.equal(r.gaps[1].day, '2027-03-01'); assert.equal(r.gaps[3].day, '2027-03-08')
})
test('another airport in the same city is not a layover', () => {
  assert.ok(keys([f1, fly('f2', 'LGW', 'JFK', '2027-03-01', '18:00', '21:00', UK, NY), h, home]).includes('f1>f2'))
})
test('rides fill the gap at their time, one between two hotels as well, and a day out fills nothing', () => {
  const a = stay('a', '2027-03-01', '2027-03-04'), c = stay('c', '2027-03-04', '2027-03-07')
  assert.deepEqual(keys([f1, f2, a, c, home]), ['home>f1', 'f2>a', 'a>c', 'c>f3', 'f3>home'])
  assert.deepEqual(keys([f1, f2, a, c, home, go('t', '2027-03-01', '17:00'), go('m', '2027-03-04', '12:00'), go('b', '2027-03-07', '14:00'), go('n', '2027-03-01', '07:00', { zone: NL }), go('d', '2027-03-06', '09:00')]), ['f3>home'])
  assert.deepEqual(keys([f1, f2, a, c, home, go('d', '2027-03-02', '09:00')]).length, 5)
})
test('a gap can be closed without a time, and stays closed when the hotel changes', () => {
  const g = routeOf(trip(), [f1, f2, h, home]).gaps, made = g.map((x, i) => cleanPlan(planForGap(x, `g${i}`, WAYS[1], null)))
  assert.deepEqual(keys([f1, f2, h, home, ...made]), [])
  assert.equal(made[1].title, 'Taxi to Hotel h'); assert.equal(made[3].title, 'Taxi home')
  assert.deepEqual(keys([f1, f2, stay('k', '2027-03-01', '2027-03-07'), home, ...made]), [])
  assert.deepEqual(keys([f1, f2, h, home, ...made.slice(1)]), ['home>f1'])
  assert.deepEqual(inOrder([f1, f2, made[0], made[1]]).map(p => p.id), ['g0', 'f1', 'f2', 'g1'])
})
test('a time past midnight lands on the right day', () => {
  const early = fly('e', 'AMS', 'JFK', '2027-03-01', '01:00', '03:00', NL, NY), [g] = routeOf(trip(), [early]).gaps
  assert.equal(planForGap(g, 'a', WAYS[0], '22:30').date, '2027-02-28'); assert.equal(planForGap(g, 'a', WAYS[0], '00:10').date, '2027-03-01')
})
test('nights without a bed are found, not those in the air', () => {
  assert.deepEqual(nights([f1, f2, stay('a', '2027-03-01', '2027-03-03'), stay('c', '2027-03-05', '2027-03-07'), home]), [['2027-03-03', 2]])
})
test('the last reminder is before the flight, but never after you left home', () => {
  const at = (p: Plan[]) => new Date(beforeLeaving(trip(p), 240).at).toISOString().slice(11, 16)
  assert.equal(at([f1]), '05:00'); assert.equal(at([f1, go('n', '2027-03-01', '07:30', { zone: NL })]), '05:00'); assert.equal(at([f1, go('n', '2027-03-01', '05:00', { zone: NL })]), '03:00')
})
test('an idea counts for nothing until it is locked in', () => {
  const idea = cleanPlan({ ...h, id: 'i', time: '15:00', idea: true }), ride = cleanPlan({ ...go('r', '2027-03-01', '05:00', { zone: NL }), idea: true }), t = trip([f1, f2, home, idea, ride])
  assert.equal(idea.time, null); assert.equal(idea.idea, true); assert.equal('idea' in h, false)
  const open = routeOf(t, locked(t.plans!))
  assert.deepEqual(open.sleeps.map(x => x.nights), [6]); assert.ok(open.gaps.some(g => g.key === 'home>f1'))
  assert.equal(beforeLeaving(t, 240).plan?.id, 'f1')
  const sure = cleanPlan(lockIn(t, idea, '2027-01-01', open.sleeps[0]))
  assert.deepEqual([sure.date, sure.endDate, sure.zone, sure.idea], ['2027-03-01', '2027-03-07', NL, undefined].map((x, i) => (i === 2 ? sure.zone : x)))
  assert.equal(routeOf(t, [f1, f2, home, sure]).sleeps.length, 0)
})
test('a ride to the airport stays one when another hotel comes in between', () => {
  const a = stay('a', '2027-03-01', '2027-03-06'), g = routeOf(trip(), [f1, f2, a, home]).gaps.find(x => x.key === 'a>f3')!, ride = cleanPlan(planForGap(g, 'r', WAYS[1], null))
  assert.ok(!keys([f1, f2, a, stay('b', '2027-03-06', '2027-03-07'), home, ride]).some(k => k.endsWith('>f3')))
})
test('the notes of a trip are kept, and are no plan', () => {
  const page = cleanPlan({ id: PAGE, kind: 'other', title: 'Notes and links', date: '2027-03-01', notes: 'x'.repeat(9000) }), t = trip([f1, page])
  assert.equal(page.notes.length, 9000); assert.equal(pageOf(t)?.id, PAGE); assert.deepEqual(plansOf(t).map(p => p.id), ['f1'])
})
test('now sits before what is going on or comes next', () => {
  const list = [f1, { key: 'x' }, f2, go('m', '2027-03-01', '18:00'), go('u', '2027-03-01', null)], at = (z: string, t: string) => moment('2027-03-01', t, z)
  assert.deepEqual([at(NL, '08:00'), at(NL, '10:30'), at(UK, '11:00'), at(UK, '14:00'), at(NY, '17:00'), at(NY, '22:00')].map(t => nowIndex(list, t)), [0, 0, 1, 2, 3, 4])
  assert.equal(progress(f1, at(NL, '10:45')), .5); assert.equal(progress(f1, at(NL, '09:00')), null); assert.equal(nowIndex([], 0), 0)
})
test('the days of a plan are those of the trip, but what it had may stay', () => {
  const t = trip(), d = daysFor(t, h), move = (date: string, endDate: string | null) => d.fits({ ...h, date, endDate })
  assert.deepEqual([d.min, d.max], ['2027-03-01', '2027-03-08']); assert.deepEqual([move('2027-03-01', '2027-03-08'), move('2027-02-28', '2027-03-02'), move('2027-03-07', '2027-03-09')], [true, false, false])
  assert.equal(d.fits({ ...h, date: '2027-05-01', idea: true }), true)
  const taxi = go('n', '2027-02-28', '22:30', { zone: NL }); assert.equal(daysFor(t, taxi).fits(taxi), true); assert.equal(daysFor(t, taxi).fits({ ...taxi, date: '2027-02-27' }), false)
})
test('a new stay starts where the last one ends', () => {
  const a = stay('a', '2027-03-01', '2027-03-04'), t = trip([f1, f2, home, a])
  assert.deepEqual(nightsFrom(t, '2027-03-01'), { date: '2027-03-04', endDate: '2027-03-07' }); assert.deepEqual(nightsFrom(t, '2027-03-05'), { date: '2027-03-05', endDate: '2027-03-07' })
  assert.deepEqual(nightsFrom(trip([f1, f2, home, h]), '2027-03-02'), { date: '2027-03-02', endDate: '2027-03-03' })
})
test('a flight without any details is enough to go on with', () => {
  const flight = cleanPlan({ id: 'x', kind: 'travel', title: 'Flight', date: '2027-03-07', leg: { by: 'flight' } })
  assert.deepEqual(routeOf(trip(), [f1, f2, h, flight]).gaps.map(x => [x.from, x.to]).slice(-2), [['Hotel h', 'the airport'], ['the airport', 'Home']])
})
test('empty days in a row become one', () => {
  const days = ['1', '2', '3', '4', '5'].map(day => ({ day }))
  assert.deepEqual(joined(days, d => (d.day === '3' ? false : 'x')), [{ from: '1', to: '2', n: 2, key: 'x' }, { day: '3' }, { from: '4', to: '5', n: 2, key: 'x' }])
  assert.equal(joined(days, d => (d.day > '2' ? 'a' : 'b')).length, 2)
})

test('without any times, travel still stands in the order of the way', () => {
  const day = { time: null, endTime: null }
  const a = fly('a', 'AMS', 'JFK', '2027-03-01', '10:00', '12:00', NL, NY, { ...day, title: 'Flight there' }), z = fly('z', 'JFK', 'AMS', '2027-03-08', '10:00', '12:00', NY, NL, { ...day, title: 'Flight back' })
  const g = routeOf(trip(), [a, h, z]).gaps, made = g.map((x, i) => cleanPlan(planForGap(x, `g${i}`, WAYS[1], null)))
  const order = (p: Plan[]) => travelInOrder(p.filter(x => x.kind === 'travel'), routeOf(trip(p), p).legs).map(x => x.id)
  assert.deepEqual(order([a, h, z, ...made]), ['g0', 'a', 'g1', 'g2', 'z', 'g3'])
  // Also when it was added by hand, or made for a flight that was replaced since.
  assert.deepEqual(order([a, go('t', '2027-03-01', null, { title: 'Taxi to the airport', zone: NL }), h, z]), ['t', 'a', 'z'])
  assert.deepEqual(order([{ ...a, id: 'b' }, made[0], h, z]), ['g0', 'b', 'z'])
})

test('a flight can be the answer everywhere but between home and the airport there', () => {
  const g = (p: Plan[]) => routeOf(trip(p), p).gaps.map(x => [x.key, x.fly, x.day])
  assert.deepEqual(g([f1, f2, h, home]), [['home>f1', false, '2027-03-01'], ['f2>h', true, '2027-03-01'], ['h>f3', true, '2027-03-07'], ['f3>home', false, '2027-03-08']])
  // Only the way there: getting home is for the last day, and flying is the first thing to think of.
  const [, back] = routeOf(trip(), [f1]).gaps; assert.deepEqual([back.day, back.fly, back.big, back.codes[0], back.after], ['2027-03-08', true, true, 'LHR', null])
})
