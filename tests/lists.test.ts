import assert from 'node:assert/strict'
import { test } from 'node:test'
import { endOfDay, listTurn, reorder, tickLists } from '../lib/lists.ts'
import type { Item, List } from '../lib/types.ts'

const item = (p: Partial<Item> = {}): Item => ({ id: 'a', kind: 'todo', title: 't', notes: '', place: '', extras: [], categoryId: null, personId: null, date: '2027-01-02', endDate: null, time: null, endTime: null, repeat: 'weekly', leads: [{ id: 'p', text: '', amount: 2, unit: 'days', personId: null }], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
const list = (p: Partial<List> = {}): List => ({ id: 'l', name: 'Groceries', kind: 'list', itemId: 'a', leadId: 'p', closedKey: null, entries: [{ id: 'e', text: 'Eggs', checked: false, late: false }], ...p })

test('ticking closes the right lists and unticking opens them', () => {
  const both = [list(), list({ id: 'm', leadId: null }), list({ id: 'n', itemId: 'b' })]
  const closed = (ls: List[]) => ls.filter(l => l.closedKey !== null).map(l => l.id).join()
  assert.equal(closed(tickLists(both, 'a', '2027-01-02|p', true)), 'l')
  const all = tickLists(both, 'a', '2027-01-02', true)
  assert.equal(closed(all), 'l,m')
  assert.equal(closed(tickLists(all, 'a', '2027-01-02', false)), '')
})
test('the end of the day empties repeating lists, removes others and keeps what was added later', () => {
  const late = { id: 'f', text: 'Milk', checked: false, late: true }
  const c = list({ closedKey: '2027-01-02|p' })
  assert.deepEqual(endOfDay([c], [item()]).map(l => [l.itemId, l.entries.length, l.closedKey]), [['a', 0, null]])
  assert.equal(endOfDay([c], [item({ repeat: 'none' })]).length, 0)
  assert.deepEqual(endOfDay([{ ...c, entries: [...c.entries, late] }], [item({ repeat: 'none' })]).map(l => [l.itemId, l.entries[0].text]), [[null, 'Milk']])
  assert.equal(endOfDay([list()], [item()])[0].entries.length, 1)
})
test('a list moves on to the next turn after a tick or a skip', () => {
  const t = (i: Item, d: string[] = []) => listTurn(i, 'p', new Set(d), '2026-12-28')
  assert.equal(t(item()), '2027-01-02')
  assert.equal(t(item(), ['a#2027-01-02|p']), '2027-01-09')
  assert.equal(t(item({ skips: ['2027-01-02', '2027-01-09'] })), '2027-01-16')
})
test('a checklist keeps its items and is only unticked', () => {
  const c = list({ kind: 'checklist', closedKey: '2027-01-02|p', entries: [{ id: 'e', text: 'Keys', checked: true, late: false }, { id: 'f', text: 'Water', checked: true, late: true }] })
  const after = (i: Item) => endOfDay([c], [i]).map(l => [l.itemId, l.closedKey, l.entries.map(e => e.checked)])
  assert.deepEqual(after(item()), [['a', null, [false, false]]])
  assert.deepEqual(after(item({ repeat: 'none' })), [[null, null, [false, false]]])
})

test('moving entries keeps the others where they are', () => {
  const e = (id: string, checked = false) => ({ id, text: id, checked, late: false })
  const all = [e('a'), e('x', true), e('b'), e('c')]
  assert.deepEqual(reorder(all, ['c', 'a', 'b']).map(x => x.id), ['c', 'x', 'a', 'b'])
  // One that was removed meanwhile, or sent twice, does no harm.
  assert.deepEqual(reorder(all, ['c', 'gone', 'c', 'a']).map(x => x.id), ['c', 'x', 'b', 'a'])
})
