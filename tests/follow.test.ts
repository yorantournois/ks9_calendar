import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dueFollows, picked, spawn } from '../lib/follow.ts'
import { tickLists } from '../lib/lists.ts'
import { nest, nestAfter } from '../lib/nest.ts'
import { line, priors } from '../lib/occurrences.ts'
import type { Follow, Item, List } from '../lib/types.ts'
import { cleanFollows, cleanItem } from '../lib/validate.ts'

const item = (p: Partial<Item> = {}): Item => ({ id: 'a', kind: 'todo', title: 'Plan', notes: '', place: '', extras: [], categoryId: 'house', personId: 'su', date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
const f = (p: Partial<Follow> = {}): Follow => ({ id: 'f', kind: 'event', text: 'Dentist', personId: null, when: 'ask', amount: 0, since: '2026-12-01', ...p })
const at = { day: '2026-12-29', time: '22:30' }, none = new Set<string>()

test('a posterior that asks becomes a to-do to pick a date, and then the real thing', () => {
  const s = spawn(item(), f(), at, 'x')
  assert.deepEqual([s.kind, s.title, s.date, s.awaiting, s.personId, s.categoryId], ['todo', 'Pick a date: Dentist', null, 'event', 'su', 'house'])
  const p = picked(s)
  assert.deepEqual([p.kind, p.title, p.awaiting, p.categoryId, p.id], ['event', 'Dentist', null, null, 'x'])
})
test('known timing counts from the moment it is done', () => {
  const how = (p: Partial<Follow>) => { const s = spawn(item(), f(p), at, 'x'); return [s.kind, s.title, s.date, s.time] }
  assert.deepEqual(how({ when: 'days', amount: 3 }), ['event', 'Dentist', '2027-01-01', null])
  assert.deepEqual(how({ when: 'hours', amount: 2 }), ['event', 'Dentist', '2026-12-30', '00:30'])
  assert.deepEqual(how({ kind: 'todo', when: 'none' }), ['todo', 'Dentist', null, null])
  assert.equal(spawn(item(), f({ when: 'days', amount: 1, personId: 'yoran' }), at, 'x').personId, 'yoran')
})
test('posteriors of events start when the event is over, once per turn', () => {
  const e = item({ kind: 'event', date: '2026-12-26', endDate: '2026-12-28', endTime: '18:00', time: '10:00', follows: [f(), f({ id: 'h', when: 'hours', amount: 2 })] })
  const due = (i: Item, day: string, done = none) => dueFollows(i, done, day).map(d => d.key)
  assert.deepEqual(due(e, '2026-12-27'), [])
  assert.deepEqual(due(e, '2026-12-28'), ['2026-12-26|h'])
  assert.deepEqual(due(e, '2027-02-01'), ['2026-12-26|f', '2026-12-26|h'])
  assert.deepEqual(due(e, '2026-12-29', new Set(['a#2026-12-26|f', 'a#2026-12-26|h'])), [])
  assert.deepEqual(dueFollows(e, none, '2026-12-28')[0].at, { day: '2026-12-28', time: '18:00' })
  const w = item({ kind: 'event', date: '2026-01-01', repeat: 'weekly', follows: [f({ since: '2026-12-24' })] })
  assert.deepEqual(due(w, '2026-12-29'), ['2026-12-24|f'], 'not the turns before it was added')
})
test('moving under something keeps everything but the date', () => {
  const lead = { id: 'q', text: 'x', amount: 2, unit: 'days' as const, personId: null }
  const e = item({ id: 'e', kind: 'event', title: 'Dentist', notes: 'floor 2', date: '2027-01-05', leads: [lead], follows: [f({ id: 'g' })] })
  const r = nestAfter(e, item(), '2026-12-29', none, 'n1')
  assert.deepEqual(cleanFollows(r.parent.follows).map(x => [x.id, x.kind, x.when, x.rest?.leads.length, x.rest?.follows.length]), [['n1', 'event', 'ask', 1, 1]])
  const s = spawn(r.parent, r.follow, at, 'x')
  assert.deepEqual([s.notes, s.leads.length, s.follows.length], ['floor 2', 1, 1])
  assert.deepEqual(priors(s, '', none).map(p => p.day), [''], 'priors wait for a date without breaking')
  assert.throws(() => nestAfter(item({ id: 'r', date: '2027-01-01', repeat: 'weekly' }), item(), '2026-12-29', none, 'n'), /repeats/)
  assert.throws(() => nest(item({ id: 'b', follows: [f()] }), item(), '', none, () => 'n'), /posteriors/)
})
test('lists of posteriors stay open when the parent is ticked', () => {
  const l = (id: string, leadId: string | null): List => ({ id, name: id, kind: 'list', itemId: 'a', leadId, closedKey: null, entries: [] })
  assert.deepEqual(tickLists([l('own', null), l('prior', 'p'), l('after', 'f')], 'a', '', true, ['f']).map(x => x.closedKey), ['', '', null])
})
test('input is checked, and events with a posterior show in the to-do list', () => {
  const id = '11111111-1111-4111-8111-111111111111', c = (p: object) => cleanItem({ id, title: 'x', follows: [{ ...f(), ...p }] }).follows[0]
  assert.equal(c({ when: 'none' }).when, 'ask'); assert.equal(c({ when: 'none', kind: 'todo' }).when, 'none')
  assert.throws(() => c({ when: 'days', amount: 0 }), /1 to 365/)
  assert.equal(line(item({ kind: 'event', date: '2027-03-01', follows: [f()] }), none, '2026-12-29')?.start, '2027-03-01')
})
test('a chain hands over one step at a time', () => {
  const step = (id: string, kind: 'todo' | 'event', next: Follow[] = []): Follow => f({ id, kind, text: id, when: kind === 'event' ? 'ask' : 'none', rest: { notes: '', place: '', categoryId: null, leads: [], follows: next } })
  const chain = cleanFollows([step('quote', 'todo', [step('visit', 'event', [step('pay', 'todo'), step('review', 'todo')])])])
  const one = spawn(item({ follows: chain }), chain[0], at, 'x')
  assert.deepEqual([one.title, one.personId, one.categoryId, one.follows.map(x => x.id)], ['quote', 'su', 'house', ['visit']])
  const two = picked(spawn(one, one.follows[0], at, 'y'))
  assert.deepEqual([two.kind, two.title, two.follows.map(x => x.id)], ['event', 'visit', ['pay', 'review']])
  let deep: Follow[] = []
  for (let i = 0; i < 10; i++) deep = [step('s' + i, 'todo', deep)]
  assert.equal(cleanFollows(deep).length, 1)
  assert.throws(() => cleanFollows([step('one', 'todo', deep)]), /10 steps/)
})
test('whatever moves under something asks for a date', () => {
  const when = (p: Partial<Item>) => nestAfter(item({ id: 'm', ...p }), item(), '2026-12-29', none, 'n').follow.when
  assert.deepEqual([when({}), when({ kind: 'event', date: '2027-01-01' }), when({ awaiting: 'todo' })], ['ask', 'ask', 'ask'])
})
