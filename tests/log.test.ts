import assert from 'node:assert/strict'
import { test } from 'node:test'
import { changeOf, counted, newFor, otherOf, someone, summary, tidings, type Logged, type LogRow } from '../lib/log.ts'
import { BOTH, PEOPLE } from '../lib/types.ts'

const [su, yo] = PEOPLE.map(p => p.id)
const item = (p = {}) => ({ id: 'a', kind: 'todo', type: null, title: 'Call', date: null, time: null, personId: null, leads: [], ...p }) as any
const rows = (b: any, was = {}) => changeOf(b, was).add.map(r => [r.what, r.title, r.key, r.who])

test('new things, what is new in them, and what is passed on', () => {
  assert.deepEqual(rows({ action: 'save', isNew: true, item: item({ personId: yo }) }), [['added', 'Call', '', yo]])
  // The usual to-dos of a trip go without saying; one for somebody else does not.
  assert.deepEqual(rows({ action: 'save', isNew: true, item: item({ personId: su, leads: [{ id: 'l', text: 'Pack', personId: null }, { id: 'm', text: 'Book', personId: yo }] }) }), [['added', 'Call', '', su], ['added', 'Book', '|m', yo]])
  const was = { item: item({ personId: su, leads: [{ id: 'l', text: 'Pack', personId: null }] }) }
  assert.deepEqual(rows({ action: 'save', item: item({ personId: su, title: 'Call them', leads: was.item.leads }) }, was), [])
  assert.deepEqual(rows({ action: 'save', item: item({ personId: yo, date: '2027-01-02', leads: [...was.item.leads, { id: 'n', text: 'Pay', personId: null }] }) }, was), [['moved', 'Call', '', yo], ['given', 'Call', '', yo], ['added', 'Pay', '|n', yo]])
})
test('ticking, taking it back, and lists', () => {
  const was = { item: item({ leads: [{ id: 'l', text: 'Pack', personId: su }] }) }
  assert.deepEqual(rows({ action: 'tick', id: 'a', key: '', done: true }, was), [['done', 'Call', '', null]])
  assert.deepEqual(rows({ action: 'tick', id: 'a', key: '|l', done: true, skipped: true }, was), [['skipped', 'Pack', '|l', su]])
  const back = changeOf({ action: 'tick', id: 'a', key: '', done: false }, was); assert.equal(back.add.length, 0); assert.deepEqual(back.drop.map(d => d.what), ['done', 'skipped'])
  assert.deepEqual(rows({ action: 'addEntry', listId: 'x', entry: { id: 'e', text: ' Milk ' } }, { list: 'Groceries' }), [['listed', 'Milk', '', null]])
  assert.deepEqual(rows({ action: 'status', id: 'a' }, was), [])
})
test('who is told, and what', () => {
  const r = (p: Partial<LogRow>): LogRow => ({ what: 'added', itemId: 'a', key: '', kind: 'todo', title: 'Call', sub: '', who: yo, day: null, time: null, by: su, ...p })
  assert.equal(otherOf(null), null); assert.equal(someone(BOTH), null); assert.equal(someone('x'), null)
  assert.equal(newFor([r({}), r({ who: su }), r({ who: BOTH }), r({ by: yo }), r({ by: null }), r({ what: 'done' })], yo).length, 1)
  assert.deepEqual(tidings([r({ day: '2027-01-02', time: '10:00' })], '2027-01-01'), { title: 'New from Su: Call', body: 'Tomorrow at 10:00' })
  assert.deepEqual(tidings([r({}), r({ title: 'B' }), r({ title: 'C' }), r({ title: 'D' })], '2027-01-01'), { title: '4 new things from Su', body: 'Call, B, C and 1 more' })
})
test('the overview of yesterday, and only of yesterday', () => {
  const r = (n: number, by: string | null, what: string, p = {}) => ({ what, itemId: `i${n}`, key: '', kind: 'todo', title: `T${n}`, sub: '', who: null, day: null, time: null, by, at: '', ...p }) as Logged
  const log = { day: '2027-01-01', rows: [r(1, su, 'done'), r(2, yo, 'done'), r(3, yo, 'done'), ...[4, 5, 6].map(n => r(n, su, 'listed', { sub: 'Groceries' })), r(7, null, 'added'), r(8, su, 'moved')] }
  const s = summary(log, '2027-01-02')
  assert.deepEqual(s.people.map(p => [p.by, p.done, p.added, p.rows.map(x => x.title)]), [[su, 1, 1, ['T1', 'T4, T5, T6', 'T8']], [yo, 2, 0, ['T2', 'T3']], [null, 0, 1, ['T7']]])
  assert.deepEqual([s.done, s.added, s.other], [3, 2, 1]); assert.equal(counted(s), '3 done, 2 added'); assert.equal(counted({ done: 0, added: 0, other: 1 }), '1 change')
  assert.equal(summary(log, '2027-01-03').people.length, 0); assert.equal(summary(undefined, '2027-01-03').people.length, 0)
})
