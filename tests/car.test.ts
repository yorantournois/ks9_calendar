import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canGo, charge, chargeTodo, left, verdict } from '../lib/car.ts'
const ev = (id: string, date: string, more = {}) => ({ id, kind: 'event', title: id, place: 'Somewhere', going: 'car', date, endDate: null, time: '18:00', repeat: 'none', leads: [], skips: [], follows: [], extras: [], type: null, ...more }) as any
const car = (percent: number) => ({ percent, range: percent * 4, at: '' }), N = '2027-01-02', T = '2027-01-03'
const ask = (items: any[], p: number, km: Record<string, number>, clock = '20:00', done = new Set<string>()) => { const c = charge(items, done, N, clock, car(p), km); return c && [c.to, c.items.map(i => i.id).join()] }

test('enough, or not enough', () => {
  assert.equal(ask([ev('a', T)], 50, { a: 20 }), null)
  assert.deepEqual(ask([ev('a', T)], 50, { a: 100 }), [60, 'a'])
  assert.deepEqual(ask([ev('a', T)], 50, { a: 400 }), [100, 'a'])
  assert.equal(left(20, car(50)), 40)
})
test('from 24 hours before until it starts', () => {
  assert.deepEqual(['17:59', '18:00', '23:00'].map(c => !!ask([ev('a', T)], 50, { a: 100 }, c)), [false, true, true])
  assert.deepEqual(['00:00', '18:00', '18:01'].map(c => !!ask([ev('a', N)], 50, { a: 100 }, c)), [true, true, false])
  assert.equal(ask([ev('a', '2027-01-04')], 50, { a: 100 }), null)
  assert.ok(ask([ev('a', T, { time: null })], 50, { a: 100 }, '08:00'))
})
test('only by car, to somewhere else, with a known distance', () => {
  for (const going of ['taxi', 'train', 'other', null]) assert.equal(ask([ev('a', T, { going })], 50, { a: 100 }), null)
  assert.equal(ask([ev('a', T, { place: 'Home https://maps.app.goo.gl/x' })], 50, { a: 100 }), null)
  assert.equal(ask([ev('a', T)], 5, {}), null)
})
test('never for a low battery alone', () => { assert.equal(ask([], 3, {}), null); assert.equal(ask([ev('a', T)], 10, { a: 5 }), null) })
test('all drives in those 24 hours count together', () => {
  assert.deepEqual(ask([ev('a', T, { time: '09:00' }), ev('b', T)], 50, { a: 50, b: 50 }), [60, 'a,b'])
})
test('how to get there is only asked for somewhere else', () => {
  assert.deepEqual(['', ' ', 'Thuis', 'Home, street 1', 'Homerton 4'].map(place => canGo({ place, type: null })), [false, false, false, false, true])
  assert.equal(canGo({ place: 'x', type: 'holiday' }), false)
})
test('an empty battery', () => { assert.deepEqual(ask([ev('a', T)], 0, { a: 20 }), [20, 'a']) })
test('what to say behind by car', () => {
  const d = (p: number, km: any, items = [ev('a', T)]) => verdict(items[0], { items, car: car(p), drives: km }, new Set(), N, '20:00')
  assert.equal(d(50, { a: 20 }), true); assert.equal(d(50, { a: 100 }), false); assert.equal(d(50, {}), null)
  assert.equal(d(50, { a: 100 }, [ev('a', '2027-01-09')]), null)
  assert.equal(verdict(ev('a', T), { items: [] } as any, new Set(), N, '20:00'), null)
})
test('the to-do to charge the car', () => {
  const t = (...items: any[]) => { const r = chargeTodo({ to: 60, items }, N); return [r.title, r.notes, r.personId, r.only] }
  assert.deepEqual(t(ev('a', T, { personId: 'su' })), ['Charge the car to 60%', 'For a', 'su', null])
  assert.deepEqual(t(ev('a', T, { personId: 'su', only: 'su' })), ['Charge the car to 60%', 'For a', 'su', 'su'])
  assert.deepEqual(t(ev('a', T, { personId: 'su', only: 'su' }), ev('b', T, { personId: 'yo' })), ['Charge the car to 60%', 'For b', null, null])
})
