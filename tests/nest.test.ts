import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nest, unnest } from '../lib/nest.ts'
import type { Item, Lead } from '../lib/types.ts'

const item = (id: string, p: Partial<Item> = {}): Item => ({ id, kind: 'todo', title: id, notes: '', place: '', extras: [], categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
const lead = (id: string, p: Partial<Lead> = {}): Lead => ({ id, text: id, amount: 0, unit: 'none', personId: null, ...p })
const go = (t: Item, p: Item, done: string[] = [], start = p.date ?? '') => { let n = 0; return nest(t, p, start, new Set(done), () => 'n' + n++) }
const how = (t: Partial<Item>, p: Partial<Item>) => { const l = go(item('t', t), item('p', p)).parent.leads[0]; return `${l.amount} ${l.unit}` }

test('the distance to the parent is kept where a prior can say it', () => {
  assert.equal(how({}, {}), '0 none')
  assert.equal(how({ date: '2027-01-02' }, {}), '0 none')
  assert.equal(how({}, { date: '2027-01-02' }), '0 none')
  assert.equal(how({ date: '2026-12-30' }, { date: '2027-01-02' }), '3 days')
  assert.equal(how({ date: '2026-12-31', time: '09:00' }, { date: '2027-01-02', time: '11:00' }), '50 hours')
  assert.equal(how({ date: '2026-12-31', time: '09:15' }, { date: '2027-01-02', time: '11:00' }), '2 days')
  assert.equal(how({ date: '2027-01-02' }, { date: '2027-01-02' }), '0 none')
  assert.equal(how({ date: '2027-01-05' }, { date: '2027-01-02' }), '0 none')
})
test('nothing gets lost: person, notes and open priors move along', () => {
  const t = item('t', { date: '2027-01-10', personId: 'su', notes: 'call first', leads: [lead('a', { amount: 2, unit: 'days' }), lead('b'), lead('c', { personId: 'yoran' })] })
  const { parent, ids } = go(t, item('p', { date: '2027-01-12', notes: 'x', leads: [lead('z')] }), ['t#2027-01-10|b'])
  assert.deepEqual(parent.leads.map(l => [l.text, l.amount, l.unit, l.personId]), [['z', 0, 'none', null], ['t', 2, 'days', 'su'], ['a', 4, 'days', 'su'], ['c', 0, 'none', 'yoran']])
  assert.equal(parent.notes, 'x'); assert.equal(parent.leads[1].notes, 'call first')
  assert.deepEqual(ids, { '': 'n0', a: 'n1', c: 'n2' })
})
test('impossible moves are refused', () => {
  const p = item('p')
  assert.throws(() => go(p, p), /itself/)
  assert.throws(() => go(item('t', { kind: 'event', date: '2027-01-01' }), p), /Only a to-do/)
  assert.throws(() => go(item('t', { date: '2027-01-01', repeat: 'weekly' }), p), /repeating/)
  assert.throws(() => go(item('t'), p, ['t#']), /already done/)
  assert.throws(() => go(item('t'), item('p', { leads: Array.from({ length: 20 }, (_, i) => lead('l' + i)) })), /more than 20/)
})
test('a prior becomes its own to-do on the day it was due', () => {
  const p = item('p', { date: '2027-01-02', time: '11:00', repeat: 'weekly', personId: 'su', categoryId: 'house', leads: [lead('a', { amount: 48, unit: 'hours' }), lead('b', { personId: 'yoran', text: '' })] })
  const a = unnest(p, 'a', '2027-01-09', 'x')
  assert.deepEqual([a.todo.title, a.todo.date, a.todo.time, a.todo.personId, a.todo.categoryId, a.todo.repeat, a.parent.leads.map(l => l.id).join()], ['a', '2027-01-07', '11:00', 'su', 'house', 'none', 'b'])
  const b = unnest(p, 'b', '2027-01-09', 'y').todo
  assert.deepEqual([b.title, b.date, b.time, b.personId], ['Get ready for p', null, null, 'yoran'])
  assert.throws(() => unnest(p, 'q', '', 'z'), /already gone/)
})
test('a location is not lost when a to-do moves', () => {
  const moved = go(item('t', { place: 'Dam 1' }), item('p')).parent
  assert.equal(moved.notes, '')
  assert.equal(moved.leads[0].place, 'Dam 1')
  assert.equal(unnest(moved, moved.leads[0].id, '', 'x').todo.place, 'Dam 1')
})
