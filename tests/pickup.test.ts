import assert from 'node:assert/strict'
import { test } from 'node:test'
import { flightFor, tellId, tellLeads } from '../lib/pickup.ts'
import type { Item, Plan } from '../lib/types.ts'
import { cleanPlan } from '../lib/validate.ts'

const NL = 'Europe/Amsterdam', NY = 'America/New_York', now = '2027-01-01'
const out = cleanPlan({ id: 'f1', kind: 'travel', title: 'Out', date: '2027-03-01', time: '10:00', zone: NL, endTime: '12:00', endZone: NY, leg: { by: 'flight', number: 'KS 1', from: 'AMS', to: 'JFK' } })
const back = cleanPlan({ id: 'f2', kind: 'travel', title: 'Back', date: '2027-03-07', time: '18:00', zone: NY, endDate: '2027-03-08', endTime: '07:00', endZone: NL, leg: { by: 'flight', number: 'KS 2', from: 'JFK', to: 'AMS' } })
const van = (p = {}) => cleanPlan({ id: 'van', kind: 'travel', title: 'Shuttle to the hotel', date: '2027-03-01', time: '13:00', zone: NY, leg: { by: 'shuttle' }, ...p })
const trip = (plans: Plan[], leads: unknown[] = []) => ({ id: 'x', kind: 'event', type: 'holiday', title: 'T', date: '2027-03-01', endDate: '2027-03-08', personId: null, leads, plans } as unknown as Item)

test('a pickup finds its flight, by where it was made or by time', () => {
  assert.deepEqual([flightFor(van(), [out, back])?.flight.id, flightFor(van(), [out, back])?.landing], ['f1', true])
  const b = van({ date: '2027-03-07', time: '14:00' }); assert.deepEqual([flightFor(b, [out, back])?.flight.id, flightFor(b, [out, back])?.landing], ['f2', false])
  assert.equal(flightFor(van({ time: null, step: 'h>f2' }), [out, back])?.flight.id, 'f2'); assert.equal(flightFor(van({ date: '2027-03-04' }), [out, back]), null)
})
test('a new pickup brings one to-do, which goes with it', () => {
  const [l] = tellLeads(trip([out]), 'van', van(), now)!
  assert.deepEqual([l.id, l.text, l.amount, l.deadline], [tellId('van'), 'Send our flight number to the shuttle to the hotel', 2, true])
  assert.equal(tellLeads(trip([out, van()], [l]), 'van', van({ time: '14:00' }), now), null)
  assert.equal(tellLeads(trip([out, van()]), 'van', van(), now), null, 'removed by hand stays removed')
  assert.equal(tellLeads(trip([out, van()], [l]), 'van', van({ title: 'Blue Vans' }), now)![0].text, 'Send our flight number to Blue Vans')
  assert.deepEqual(tellLeads(trip([out, van()], [l]), 'van', null, now), []); assert.deepEqual(tellLeads(trip([out, van()], [l]), 'van', van({ leg: { by: 'car' } }), now), [])
})
test('no to-do for a taxi, an idea, between hotels, or once the trip has begun', () => {
  for (const p of [van({ leg: { by: 'car' } }), van({ idea: true }), van({ date: '2027-03-04', step: 'a>b' })]) assert.equal(tellLeads(trip([out]), 'van', p, now), null)
  assert.equal(tellLeads(trip([out]), 'van', van(), '2027-03-03'), null); assert.equal(tellLeads(trip([out]), 'van', van(), '2027-02-28')![0].amount, 1)
})
test('a placeholder gets its to-do once it is sorted', () => {
  const rough = van({ rough: true })
  assert.equal(tellLeads(trip([out]), 'van', rough, now), null); assert.equal(tellLeads(trip([out, rough]), 'van', van(), now)!.length, 1)
})
