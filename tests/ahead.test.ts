import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanAhead, spanText, USUAL_AHEAD, wholeSpan, within } from '../lib/ahead.ts'

test('how far the lists under the calendar look ahead', () => {
  const day = '2026-12-30'
  assert.deepEqual(['2027-01-13', '2027-01-14'].map(d => within(d, day, { n: 2, unit: 'weeks' })), [true, false])
  assert.deepEqual(['2027-01-02', '2027-01-03'].map(d => within(d, day, { n: 3, unit: 'days' })), [true, false])
  assert.equal(within('2026-12-20', day, { n: 1, unit: 'days' }), true); assert.equal(within('2040-01-01', day, { n: 1, unit: 'all' }), true)
  assert.deepEqual(cleanAhead(null), USUAL_AHEAD); assert.deepEqual(cleanAhead({ events: { n: 0, unit: 'years' }, trips: { n: 10, unit: 'days' } }), { ...USUAL_AHEAD, trips: { n: 10, unit: 'days' } })
  assert.deepEqual(['', '0', '-3', '2.7', '5000'].map(wholeSpan), [1, 1, 1, 2, 999]); assert.equal(spanText({ n: 1, unit: 'weeks' }), 'week'); assert.equal(spanText({ n: 10, unit: 'days' }), '10 days')
})
