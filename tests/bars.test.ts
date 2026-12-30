import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bars, blocks } from '../lib/bars.ts'
import { entriesBetween } from '../lib/occurrences.ts'

const ev = (id: string, date: string, endDate: string | null, more = {}) => ({ id, kind: 'event', title: id, date, endDate, time: null, repeat: 'none', leads: [], skips: [], follows: [], extras: [], ...more }) as any
const show = (items: any[], day: string) => (bars(entriesBetween(items, new Set(), '2027-02-01', '2027-03-14')).get(day) ?? []).map(b => `${b.e.item.id}${b.lane}${b.first ? 'F' : ''}${b.last ? 'L' : ''}`).join(' ')

test('an event of several days is one bar, on over the weekend', () => {
  const x = [ev('a', '2027-02-05', '2027-02-09'), ev('one', '2027-02-06', null)]
  assert.deepEqual(['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-08', '2027-02-09', '2027-02-10'].map(d => show(x, d)), ['', 'a0F', 'a0', 'a0', 'a0L', ''])
})
test('several at once each keep their own line, and a free line is used again', () => {
  const x = [ev('a', '2027-02-01', '2027-02-03'), ev('b', '2027-02-02', '2027-02-05'), ev('c', '2027-02-04', '2027-02-07'), ev('d', '2027-02-03', '2027-02-04')]
  assert.equal(show(x, '2027-02-03'), 'a0L b1 d2F')
  assert.equal(show(x, '2027-02-04'), 'c0F b1 d2L')
  assert.equal(show(x, '2027-02-07'), 'c0L')
})
test('every turn of a repeating event is a bar of its own', () => {
  const x = [ev('a', '2027-02-06', '2027-02-07', { repeat: 'weekly' })]
  assert.equal(show(x, '2027-02-13'), 'a0F'); assert.equal(show(x, '2027-02-14'), 'a0L')
})
test('blocks next to a list of days', () => {
  const days = ['2027-02-02', '2027-02-03', '2027-02-04', '2027-02-05'], x = [ev('on', '2027-01-30', '2027-02-03'), ev('late', '2027-02-05', '2027-02-09'), ev('b', '2027-02-03', '2027-02-08'), ev('c', '2027-02-03', '2027-02-04')]
  assert.deepEqual(blocks(entriesBetween(x, new Set(), '2027-02-01', '2027-02-05'), days, 2).map(b => [b.e.item.id, b.lane, b.from, b.to, b.first, b.last]), [['on', 0, 0, 1, false, true], ['b', 1, 1, 3, true, false]])
})
