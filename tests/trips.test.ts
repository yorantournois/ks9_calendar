import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AIRPORTS } from '../lib/airports.ts'
import { checkInAt, connection, daysOf, endsAt, nextTravel, plansFor, startsAt, trips } from '../lib/trips.ts'
import { BOTH, PEOPLE, type Item } from '../lib/types.ts'
import { cleanItem, cleanPlan } from '../lib/validate.ts'
import { CITIES, clockIn, isZone, lasting, moment } from '../lib/zones.ts'

const NY = 'America/New_York', AMS = 'Europe/Amsterdam'
const plan = (p: object) => cleanPlan({ id: 'a', kind: 'activity', title: 'x', date: '2027-01-02', zone: NY, ...p })
const trip = (p: object = {}, plans: unknown[] = []): Item => ({ ...cleanItem({ id: '00000000-0000-4000-8000-000000000001', kind: 'event', type: 'holiday', title: 't', date: '2027-01-01', endDate: '2027-01-04', ...p }), plans: plans as Item['plans'] })
test('knows what time it is somewhere else, also around a clock change', () => {
  assert.equal(new Date(moment('2027-01-02', '13:15', AMS)).toISOString(), '2027-01-02T12:15:00.000Z')
  assert.equal(new Date(moment('2027-07-02', '13:15', AMS)).toISOString(), '2027-07-02T11:15:00.000Z')
  assert.deepEqual(clockIn('Asia/Tokyo', Date.parse('2027-01-01T20:00:00Z')), { day: '2027-01-02', time: '05:00' })
  // 28 March 2027 is when Dutch clocks go forward at 02:00.
  assert.equal(moment('2027-03-28', '04:00', AMS) - moment('2027-03-28', '01:00', AMS), 2 * 36e5)
  assert.ok(CITIES.every(c => isZone(c[1])))
  assert.equal(isZone('Mars/Base'), false)
})
test('a flight lasts as long as it lasts, whatever the clocks say', () => {
  const f = plan({ kind: 'travel', time: '13:15', zone: AMS, endTime: '15:30', endZone: NY })
  assert.equal(lasting(endsAt(f) - startsAt(f)), '8 h 15 min')
  const back = plan({ kind: 'travel', time: '18:10', endDate: '2027-01-03', endTime: '07:20', endZone: AMS })
  assert.equal(lasting(endsAt(back) - startsAt(back)), '7 h 10 min')
  // Over the date line you can land the day before.
  const early = plan({ kind: 'travel', time: '01:00', zone: 'Asia/Tokyo', endDate: '2027-01-01', endTime: '18:00', endZone: 'America/Los_Angeles' })
  assert.equal(lasting(endsAt(early) - startsAt(early)), '10 h')
  assert.throws(() => plan({ kind: 'travel', time: '13:15', zone: NY, endTime: '15:30', endZone: AMS }))
  assert.throws(() => plan({ kind: 'stay' }))
})
test('the next journey is the one under way, or else the next', () => {
  const a = plan({ id: 'a', kind: 'travel', time: '10:00', endTime: '12:00' }), b = plan({ id: 'b', kind: 'travel', date: '2027-01-03', time: '09:00' })
  assert.equal(nextTravel([b, a], moment('2027-01-02', '11:00', NY))?.id, 'a')
  assert.equal(nextTravel([b, a], moment('2027-01-02', '12:01', NY))?.id, 'b')
  assert.equal(nextTravel([b, a], moment('2027-01-04', '09:00', NY)), undefined)
})
test('every day says where you sleep', () => {
  const s = plan({ id: 's', kind: 'stay', date: '2027-01-01', endDate: '2027-01-03' }), w = plan({ id: 'w' }), after = plan({ id: 'z', date: '2027-01-05' })
  assert.deepEqual(daysOf(trip(), [s, w, after]).map(d => [d.day.slice(8), d.stay.length, d.list.length]), [['01', 1, 0], ['02', 1, 1], ['03', 0, 0], ['04', 0, 0], ['05', 0, 1]])
})
test('a plan is for everyone on the trip, unless it says otherwise', () => {
  const [su, yoran] = PEOPLE.map(p => p.id), t = trip({ personId: BOTH }, [plan({ id: 'a' }), plan({ id: 'b', personId: su })])
  assert.deepEqual([su, yoran, BOTH, ''].map(w => plansFor(t, w).map(p => p.id).join('')), ['ab', 'a', 'a', 'ab'])
  assert.equal(plansFor(trip({ personId: yoran }, [plan({})]), su).length, 0)
})
test('the trip that matters now comes first', () => {
  const t = [trip({ title: 'later', date: '2027-03-01', endDate: '2027-03-04' }), trip({ title: 'over', date: '2026-12-01', endDate: '2026-12-04' }), trip({ title: 'now' })]
  assert.deepEqual(trips(t, '2027-01-02').map(i => i.title), ['now', 'later', 'over'])
})
test('flights connect with a layover, unless you sleep in between', () => {
  const LON = 'Europe/London', leg = (from: string, to: string, checkIn?: string) => ({ by: 'flight', from, to, checkIn })
  const a = plan({ id: 'a', kind: 'travel', zone: AMS, time: '10:20', endZone: LON, endTime: '10:45', leg: leg('ams', 'LHR', '08:20') }), b = plan({ id: 'b', kind: 'travel', zone: LON, time: '12:50', endZone: NY, endTime: '15:50', leg: leg('LHR', 'JFK') })
  assert.equal(a.leg?.from, 'AMS')
  assert.equal(lasting(connection(a, [b, a])!.wait), '2 h 5 min')
  assert.equal(connection(b, [b, a]), null)
  const c = { ...b, date: '2027-01-03', time: '08:00', endTime: '11:00' }, bed = plan({ id: 's', kind: 'stay', zone: LON, time: '15:00', endDate: '2027-01-03' })
  assert.ok(connection(a, [a, c])); assert.equal(connection(a, [a, c, bed]), null)
  assert.equal(checkInAt(a), moment('2027-01-02', '08:20', AMS))
  assert.equal(checkInAt(plan({ kind: 'travel', time: '00:30', leg: leg('JFK', 'AMS', '22:00') })), moment('2027-01-01', '22:00', NY))
})
test('every airport has a city and a real time zone', () => {
  assert.ok(Object.keys(AIRPORTS).length > 130)
  for (const [code, a] of Object.entries(AIRPORTS)) assert.ok(/^[A-Z]{3}$/.test(code) && a.city && isZone(a.zone), code)
})

test('papers belong to the whole trip and stay out of the timeline', () => {
  const paper = cleanPlan({ id: 'p1', kind: 'other', title: 'Insurance', date: '2020-01-01', time: '10:00', extras: [] })
  assert.equal(paper.kind, 'other'); assert.equal(paper.time, null)
  const trip = { date: '2027-01-02', endDate: '2027-01-03', personId: null } as Item
  const days = daysOf(trip, [paper])
  assert.equal(days.length, 2); assert.ok(days.every(d => !d.list.length))
})
