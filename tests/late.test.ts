import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canRestart, dayOf, moveTo, restarted } from '../lib/late.ts'
import { currentTurn } from '../lib/occurrences.ts'
import { cleanItem } from '../lib/validate.ts'

const make = (p: object) => cleanItem({ id: '00000000-0000-4000-8000-000000000001', kind: 'todo', title: 't', date: '2027-01-04', repeat: 'weekly', restart: true, ...p })
test('two days late on something weekly: a full week from then', () => {
  const i = make({}), n = restarted(i, '2027-01-04', '2027-01-06')!
  assert.deepEqual(n, { date: '2027-01-13', startDate: null })
  assert.equal(currentTurn({ ...i, ...n }, new Set([`${i.id}#2027-01-04`]), '2027-01-06'), '2027-01-13')
  assert.deepEqual({ ...i, ...n, ...moveTo({ ...i, ...n }, '2027-01-04') }, i)
})
test('nothing moves when it is on time, early, or not asked for', () => {
  assert.equal(restarted(make({}), '2027-01-04', '2027-01-04'), null); assert.equal(restarted(make({}), '2027-01-11', '2027-01-09'), null)
  assert.equal(restarted(make({ restart: false }), '2027-01-04', '2027-01-06'), null)
})
test('other periods, and a deadline with a start', () => {
  assert.equal(restarted(make({ repeat: 'every:6:weeks' }), '2027-01-04', '2027-01-10')!.date, '2027-02-21')
  assert.equal(restarted(make({ repeat: 'monthly' }), '2027-01-04', '2027-01-31')!.date, '2027-02-28')
  assert.equal(restarted(make({ repeat: 'yearly' }), '2027-01-04', '2027-02-10')!.date, '2028-02-10')
  assert.deepEqual(restarted(make({ deadline: true, startDate: '2027-01-02' }), '2027-01-04', '2027-01-06'), { date: '2027-01-13', startDate: '2027-01-11' })
})
test('only where it makes sense', () => {
  assert.deepEqual(['weekly', 'monthly', 'every:3:days', 'daily', 'every:1:weeks:1,4', 'none'].map(canRestart), [true, true, true, false, false, false])
  assert.equal(make({ repeat: 'every:1:weeks:1,4' }).restart, false); assert.equal(make({ kind: 'event' }).restart, false)
  assert.deepEqual([dayOf('2027-01-05', '2027-01-06'), dayOf('2026-01-05', '2027-01-06'), dayOf(null, '2027-01-06')], ['2027-01-05', '2027-01-06', '2027-01-06'])
})
