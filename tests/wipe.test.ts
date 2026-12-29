import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Item } from '../lib/types.ts'
import { finished } from '../lib/wipe.ts'

const now = Date.parse('2026-12-28T18:00:00Z'), today = '2026-12-28'
const item = (p: Partial<Item> = {}): Item => ({ id: 'a', kind: 'todo', title: 't', notes: '', place: '', extras: [], categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
const tick = (key: string, hours: number) => [{ itemId: 'a', key, at: new Date(now - hours * 36e5).toISOString() }]

test('only finished one-time things are wiped, and only after a day', () => {
  assert.equal(finished(item(), tick('', 25), today, now), true)
  assert.equal(finished(item(), tick('', 23), today, now), false)
  assert.equal(finished(item(), [], today, now), false)
  assert.equal(finished(item({ date: '2026-11-01' }), [], today, now), false, 'overdue stays')
  assert.equal(finished(item({ date: '2026-12-20' }), tick('2026-12-20|p', 99), today, now), false, 'a ticked prior is not the parent')
  assert.equal(finished(item({ date: '2026-12-20', repeat: 'weekly' }), tick('2026-12-20', 99), today, now), false)
  assert.equal(finished(item(), tick('', 6 * 24), today, now, 7), false, 'still under Completed')
  assert.equal(finished(item(), tick('', 8 * 24), today, now, 7), true)
  const event = (date: string, p: Partial<Item> = {}) => finished(item({ kind: 'event', date, ...p }), [], today, now)
  assert.deepEqual([event('2026-12-26'), event('2026-12-27'), event('2026-12-20', { endDate: '2026-12-28' }), event('2026-12-01', { repeat: 'yearly' })], [true, false, false, false])
})
