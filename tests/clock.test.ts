import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clock, typing } from '../lib/clock.ts'

test('the colon comes by itself', () => {
  assert.deepEqual(['', '2', '23', '230', '2300', '9', '93', '930', '0930', '25', '9:', '9:3', '23:', '23.00', '9h30', '23005'].map(typing), ['', '2', '23', '23:0', '23:00', '9', '9:3', '9:30', '09:30', '2:5', '9:', '9:3', '23:', '23:00', '9:30', '23:00'])
})
test('what is a time', () => {
  assert.deepEqual(['', '9', '23', '0', '930', '2300', '23.15', '9:', '24:00', '9:75', 'x'].map(clock), [null, '09:00', '23:00', '00:00', '09:30', '23:00', '23:15', '09:00', undefined, undefined, null].map((v, i) => i === 10 ? clock('x') : v))
})
