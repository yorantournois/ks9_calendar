import assert from 'node:assert/strict'
import { test } from 'node:test'
import { search } from '../lib/search.ts'
import type { Data } from '../lib/types.ts'
import { cleanItem } from '../lib/validate.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const make = (n: number, p: object) => cleanItem({ id: id(n), kind: 'todo', repeat: 'none', ...p })
const now = '2027-01-10'
const data = (items: ReturnType<typeof make>[], p: Partial<Data> = {}): Data => ({ places: [], items, categories: [], people: [], done: [], lists: [], ...p })

test('finds by name without minding capitals, accents or word order', () => {
  const d = data([make(1, { title: 'Dinner at Café Olé' }), make(2, { title: 'Dinner at home' })])
  assert.deepEqual(search(d, now, 'cafe dinner').open.map(h => h.item.id), [id(1)])
  assert.equal(search(d, now, '  ').open.length, 0)
})
test('finds in notes, details and priors, and says where', () => {
  const d = data([make(1, { title: 'Trip', kind: 'event', date: '2027-02-01', notes: 'Ask for the quiet room', extras: [{ id: id(9), label: 'Booking', text: 'X7K2', file: null }],
    leads: [{ id: 'a', text: 'Buy tickets', amount: 2, unit: 'days', personId: null, notes: 'window seats' }] })])
  assert.equal(search(d, now, 'x7k2').open[0].where, 'Details: Booking: X7K2')
  assert.equal(search(d, now, 'trip quiet').open[0].where, 'Notes: Ask for the quiet room')
  const [p] = search(d, now, 'window').open
  assert.deepEqual([p.leadId, p.day, p.where], ['a', '2027-01-30', 'Notes: window seats'])
})
test('what is done comes apart, and lists show the entries that fit', () => {
  const d = data([make(1, { title: 'Boiler check' })], { done: [{ itemId: id(1), key: '', at: '2027-01-09T10:00:00Z' }],
    lists: [{ id: id(5), name: 'Groceries', kind: 'list', itemId: null, leadId: null, closedKey: null, entries: [{ id: id(6), text: 'Milk', checked: false, late: false }, { id: id(7), text: 'Eggs', checked: false, late: false }] }] })
  const r = search(d, now, 'boiler'); assert.deepEqual([r.open.length, r.done.length], [0, 1])
  assert.deepEqual(search(d, now, 'milk').lists.map(l => l.entries), [['Milk']])
})
