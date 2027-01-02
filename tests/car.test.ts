import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canGo, charge, left } from '../lib/car.ts'
const ev = (id: string, date: string, more = {}) => ({ id, kind: 'event', title: id, place: 'Somewhere', going: 'car', date, endDate: null, time: '18:00', repeat: 'none', leads: [], skips: [], follows: [], extras: [], type: null, ...more }) as any
const car = (percent: number) => ({ percent, range: percent * 4, at: '' }), N = '2027-01-02', T = '2027-01-03'
const ask = (items: any[], p: number, km: Record<string, number>, clock = '12:00') => { const c = charge(items, new Set(), N, clock, car(p), km); return c && [c.to, c.day, c.items.map(i => i.id).join()] }

test('enough, or not enough, for tomorrow', () => {
  assert.equal(ask([ev('a', T)], 50, { a: 20 }), null)
  assert.deepEqual(ask([ev('a', T)], 50, { a: 100 }), [60, T, 'a'])
  assert.equal(left(20, car(50)), 40)
})
test('only for what goes by car, and only today and tomorrow', () => {
  for (const going of ['taxi', 'train', 'other', null]) assert.equal(ask([ev('a', T, { going })], 50, { a: 100 }), null)
  assert.equal(ask([ev('a', '2027-01-04')], 50, { a: 100 }), null)
  assert.equal(ask([ev('a', T, { place: 'Home https://maps.app.goo.gl/x' })], 50, { a: 100 }), null)
  assert.equal(ask([ev('a', T)], 50, {}), null)
})
test('all drives count together, and what is over does not', () => {
  assert.deepEqual(ask([ev('a', T, { time: '09:00' }), ev('b', T)], 50, { a: 50, b: 50 }), [60, T, 'a,b'])
  assert.deepEqual(ask([ev('a', N), ev('b', T)], 50, { a: 50, b: 50 }), [60, T, 'b'])
  assert.equal(ask([ev('a', N), ev('b', T)], 50, { a: 50, b: 50 }, '19:00'), null)
})
test('a nearly empty battery, and never more than full', () => {
  assert.deepEqual(ask([], 19, {}), [80, null, '']); assert.equal(ask([], 20, {}), null)
  assert.deepEqual(ask([ev('a', T)], 50, { a: 400 }), [100, T, 'a'])
})
test('how to get there is only asked for somewhere else', () => {
  assert.deepEqual(['', ' ', 'Thuis', 'Home, street 1', 'Homerton 4'].map(place => canGo({ place, type: null })), [false, false, false, false, true])
  assert.equal(canGo({ place: 'x', type: 'holiday' }), false)
})
test('a nearly empty battery that also does not reach gets a proper charge', () => {
  assert.deepEqual(ask([ev('a', T)], 12, { a: 30 }), [80, T, 'a'])
})
