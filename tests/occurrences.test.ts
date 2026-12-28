import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, weekStart } from '../lib/dates.ts'
import { currentTurn, entriesBetween, overdue, starts } from '../lib/occurrences.ts'
import type { Item } from '../lib/types.ts'
import { cleanItem } from '../lib/validate.ts'

const item = (p: Partial<Item>): Item => ({ id: 'a', kind: 'todo', title: 't', notes: '', categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], ...p })
const none = new Set<string>()

test('month ends stay inside the month', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28')
  assert.deepEqual(starts(item({ date: '2027-01-31', repeat: 'monthly' }), '2027-02-01', '2027-04-30'), ['2027-02-28', '2027-03-31', '2027-04-30'])
  assert.deepEqual(starts(item({ date: '2024-02-29', repeat: 'yearly' }), '2027-01-01', '2028-12-31'), ['2027-02-28', '2028-02-29'])
})
test('repeats match a day-by-day walk, far from the start too', () => {
  assert.deepEqual(starts(item({ date: '2020-01-06', repeat: 'biweekly' }), '2026-12-01', '2026-12-31'), ['2026-12-14', '2026-12-28'])
  assert.deepEqual(starts(item({ date: '2000-05-31', repeat: 'monthly' }), '2050-06-30', '2050-06-30'), ['2050-06-30'])
  assert.deepEqual(starts(item({ date: '1960-12-31', repeat: 'yearly' }), '2099-12-31', '2099-12-31'), ['2099-12-31'])
})
test('lead-up steps cross the year and skipped dates vanish with them', () => {
  const b = item({ kind: 'event', date: '2020-01-03', repeat: 'yearly', leads: [{ days: 7, text: 'Present' }] })
  assert.deepEqual(entriesBetween([b], none, '2026-12-27', '2026-12-27').map(e => [e.lead?.text, e.start]), [['Present', '2027-01-03']])
  assert.equal(entriesBetween([{ ...b, skips: ['2027-01-03'] }], none, '2026-12-01', '2027-01-31').length, 0)
})
test('several-day events show on each day', () => {
  const e = item({ kind: 'event', date: '2026-12-30', endDate: '2027-01-02' })
  assert.deepEqual(entriesBetween([e], none, '2027-01-01', '2027-01-31').map(x => x.day), ['2027-01-01', '2027-01-02'])
})
test('only the latest missed turn is overdue', () => {
  const w = item({ date: '2026-12-01', repeat: 'weekly' })
  assert.deepEqual(overdue([w], none, '2026-12-28').map(e => e.day), ['2026-12-22'])
  assert.equal(overdue([w], new Set(['a#2026-12-22']), '2026-12-28').length, 0)
  assert.equal(currentTurn(w, new Set(['a#2026-12-22']), '2026-12-28'), '2026-12-29')
  assert.equal(overdue([item({ date: '2026-12-27', repeat: 'daily' })], none, '2026-12-28').length, 0)
  assert.equal(overdue([item({ date: '2020-01-01' })], none, '2026-12-28').length, 1)
})
test('a missed lead-up stays until its event starts', () => {
  const e = item({ kind: 'event', date: '2026-12-30', leads: [{ days: 7, text: 'x' }] })
  assert.equal(overdue([e], none, '2026-12-30').length, 1)
  assert.equal(overdue([e], none, '2026-12-31').length, 0)
})
test('weeks start on Monday', () => assert.equal(weekStart('2027-01-03'), '2026-12-28'))
test('bad input is refused or cleaned', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  assert.throws(() => cleanItem({ id, title: ' ' }), /name/)
  assert.throws(() => cleanItem({ id, title: 'x', kind: 'event', date: '2026-02-30' }), /date/)
  assert.equal(cleanItem({ id, title: 'x', repeat: 'weekly' }).repeat, 'none')
})
