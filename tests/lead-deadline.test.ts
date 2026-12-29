import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nest, unnest } from '../lib/nest.ts'
import { entriesBetween, overdue, upcomingDeadlines } from '../lib/occurrences.ts'
import { cleanItem } from '../lib/validate.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const lead = (p = {}) => ({ id: 'a', text: 'Passport', amount: 10, unit: 'days', personId: null, deadline: true, ...p })
const trip = (leads: unknown[], p = {}) => cleanItem({ id: id(1), kind: 'event', type: 'holiday', title: 'Trip', date: '2027-02-20', endDate: '2027-02-27', repeat: 'none', leads, ...p })

test('a prior with a deadline is listed well before its day, one without is not', () => {
  const t = trip([lead(), lead({ id: 'b', deadline: undefined })])
  assert.deepEqual(upcomingDeadlines([t], new Set(), '2027-01-02').map(e => [e.lead?.id, e.day, e.role]), [['a', '2027-02-10', 'deadline']])
  assert.equal(upcomingDeadlines([t], new Set([`${id(1)}#2027-02-20|a`]), '2027-01-02').length, 0)
  assert.equal(upcomingDeadlines([t], new Set(), '2027-02-10').length, 0)
  assert.equal(entriesBetween([t], new Set(), '2027-02-10', '2027-02-10').filter(e => e.lead).length, 2)
  assert.ok(overdue([t], new Set(), '2027-02-12').some(e => e.lead?.id === 'a'))
})
test('without a day there is no deadline', () => {
  assert.equal(trip([lead({ unit: 'none' })]).leads[0].deadline, undefined)
})
test('a yearly event does not list its deadlines a year ahead', () => {
  const b = trip([lead()], { type: null, endDate: null, repeat: 'yearly' })
  assert.equal(upcomingDeadlines([b], new Set(), '2027-01-02').length, 0)
  assert.equal(upcomingDeadlines([b], new Set(), '2027-02-01').length, 1)
})
test('a deadline survives becoming a prior and back', () => {
  const todo = cleanItem({ id: id(2), kind: 'todo', title: 'Visa', date: '2027-02-01', deadline: true, repeat: 'none' })
  const { parent, ids } = nest(todo, trip([]), '2027-02-20', new Set(), () => 'x1')
  assert.equal(parent.leads[0].deadline, true); assert.equal(parent.leads[0].amount, 19)
  const back = unnest(parent, ids[''], '2027-02-20', id(3)).todo
  assert.equal(back.deadline, true); assert.equal(back.date, '2027-02-01')
})
test('a prior keeps everything a to-do has, there and back', () => {
  const todo = cleanItem({ id: id(2), kind: 'todo', title: 'Visa', date: '2027-02-01', startDate: '2027-01-20', time: '17:00', deadline: true, repeat: 'none', status: 'blocked', categoryId: id(8), notes: 'form B', extras: [{ id: id(9), label: 'Ref', text: '12', file: null }] })
  const { parent, ids } = nest(todo, trip([]), '2027-02-20', new Set(), () => 'x1')
  const kept = cleanItem(parent)
  assert.deepEqual([kept.leads[0].run, kept.leads[0].time, kept.leads[0].status, kept.notes], [12, '17:00', 'blocked', ''])
  const back = cleanItem(unnest(kept, ids[''], '2027-02-20', id(2)).todo)
  for (const k of ['title', 'date', 'startDate', 'time', 'deadline', 'status', 'categoryId', 'notes'] as const) assert.equal(back[k], todo[k], k)
  assert.deepEqual(back.extras, todo.extras)
})
test('a prior with a start shows on that day too, even when that is long before', () => {
  const t = trip([lead({ run: 20 })])
  const [e] = entriesBetween([t], new Set(), '2027-01-21', '2027-01-21')
  assert.deepEqual([e.role, e.key], ['start', '2027-02-20|a'])
  assert.equal(overdue([t], new Set(), '2027-01-25').length, 0)
})
