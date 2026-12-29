import assert from 'node:assert/strict'
import { test } from 'node:test'
import { currentTurn, overdue, starts, upcomingEvents } from '../lib/occurrences.ts'
import { cleanItem } from '../lib/validate.ts'

const item = (p: object) => cleanItem({ id: '00000000-0000-4000-8000-000000000001', kind: 'todo', title: 'x', date: '2027-01-02', repeat: 'weekly', ...p })
const none = new Set<string>()
test('a repeat goes on forever, or up to and including its last day', () => {
  assert.equal(starts(item({}), '2036-01-01', '2036-01-31').length, 4)
  assert.deepEqual(starts(item({ until: '2027-01-16' }), '2027-01-01', '2027-12-31'), ['2027-01-02', '2027-01-09', '2027-01-16'])
  assert.equal(currentTurn(item({ until: '2027-01-16' }), new Set(['00000000-0000-4000-8000-000000000001#2027-01-16']), '2027-01-17'), null)
  assert.deepEqual(upcomingEvents([item({ kind: 'event', until: '2027-01-16' })], '2027-01-17'), [])
})
test('an end only belongs to a repeat, and comes after its start', () => {
  assert.equal(item({ repeat: 'none', until: '2027-02-01' }).until, null)
  assert.equal(item({ kind: 'event', type: 'birthday', until: '2027-02-01' }).until, null)
  assert.throws(() => item({ until: '2027-01-01' }))
})
test('skipping a missed time does not bring back the one before it', () => {
  assert.deepEqual(overdue([item({})], none, '2027-01-18').map(e => e.day), ['2027-01-16'])
  assert.deepEqual(overdue([item({ skips: ['2027-01-16'] })], none, '2027-01-18'), [])
  assert.equal(currentTurn(item({ skips: ['2027-01-23'] }), new Set(['00000000-0000-4000-8000-000000000001#2027-01-16']), '2027-01-18'), '2027-01-30')
})
