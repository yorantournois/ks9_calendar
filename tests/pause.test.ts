import assert from 'node:assert/strict'
import { test } from 'node:test'
import { currentTurn, entriesBetween, overdue } from '../lib/occurrences.ts'
import { paused, pausedBefore, settled } from '../lib/pause.ts'
import { dueBetween } from '../lib/remind.ts'
import { BOTH, PEOPLE, type Item } from '../lib/types.ts'
import { cleanItem } from '../lib/validate.ts'
import { moment } from '../lib/zones.ts'

const [su, yo] = PEOPLE.map(p => p.id), uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const todo = (n: number, p = {}): Item => cleanItem({ id: uid(n), kind: 'todo', title: `T${n}`, date: '2027-04-01', time: '09:00', repeat: 'daily', pause: true, remind: 30, personId: yo, ...p }) as Item
const trip = (p = {}): Item => cleanItem({ id: uid(9), kind: 'event', type: 'holiday', title: 'Trip', date: '2027-04-03', endDate: '2027-04-06', personId: BOTH, ...p }) as Item
const days = (items: Item[]) => { const s = settled(items, [], '2027-01-01'); return entriesBetween(items, s, '2027-04-01', '2027-04-08').filter(e => e.item.kind === 'todo' && !e.done).map(e => Number(e.day.slice(8))) }

test('from the first day of a trip up to the last it does not show up, and after it goes on', () => {
  assert.deepEqual(days([todo(1), trip()]), [1, 2, 7, 8]); assert.deepEqual(days([todo(1, { pause: false }), trip()]).length, 8); assert.equal(days([todo(1)]).length, 8)
  assert.deepEqual(days([todo(1), trip({ date: '2027-04-05', endDate: null })]), [1, 2, 3, 4, 6, 7, 8])
})
test('no reminders on those days', () => {
  const items = [todo(1), trip()], due = dueBetween(items, settled(items, [], '2027-01-01'), moment('2027-04-01', '00:00', 'Europe/Amsterdam'), moment('2027-04-08', '23:00', 'Europe/Amsterdam'))
  assert.deepEqual(due.map(d => Number(d.day.slice(8))), [1, 2, 7, 8])
  assert.deepEqual(dueBetween([items[0]], settled([items[0]], [], '2027-01-01', [items[1]]), moment('2027-04-03', '00:00', 'Europe/Amsterdam'), moment('2027-04-06', '23:00', 'Europe/Amsterdam')), [])
})
test('a weekly one that fell in the trip is not still open afterwards', () => {
  const items = [todo(1, { date: '2027-03-29', repeat: 'weekly' }), trip()], done = settled(items, [{ itemId: uid(1), key: '2027-03-29', at: '' }], '2027-04-07')
  assert.deepEqual(overdue(items, done, '2027-04-07'), []); assert.equal(currentTurn(items[0], done, '2027-04-04'), '2027-04-12')
})
test('with one of you at home, only the to-dos of the other are skipped', () => {
  const items = [todo(1), todo(2, { personId: su }), todo(3, { personId: BOTH }), todo(4, { personId: null }), trip({ personId: yo })]
  assert.deepEqual([...new Set(paused(items).map(p => p.itemId))], [uid(1)])
  assert.equal(new Set(paused([...items.slice(0, 4), trip()]).map(p => p.itemId)).size, 4)
})
test('only for something that repeats, and what is over is written down', () => {
  assert.equal(todo(1, { repeat: 'none' }).pause, false); assert.equal(cleanItem({ ...trip(), pause: true }).pause, false)
  const items = [todo(1), trip()]; assert.deepEqual(pausedBefore(items, items, '2027-04-05').map(p => p.key), ['2027-04-03', '2027-04-04'])
})
test('one that was late already is out of sight during the trip, and comes back when nothing else came', () => {
  const items = [todo(1, { date: '2027-04-01', repeat: 'monthly' }), trip()], late = (now: string) => overdue(items, settled(items, [], now), now).map(e => e.day)
  assert.deepEqual(late('2027-04-02'), ['2027-04-01']); assert.deepEqual(late('2027-04-04'), []); assert.deepEqual(late('2027-04-07'), ['2027-04-01'])
})
