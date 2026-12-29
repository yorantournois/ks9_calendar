import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canBundle, covered, openParts, together } from '../lib/bundle.ts'
import { doneSet } from '../lib/occurrences.ts'
import type { Item } from '../lib/types.ts'
import { cleanItem } from '../lib/validate.ts'

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const item = (n: number, p: Partial<Item> = {}): Item => ({ ...cleanItem({ id: id(n), kind: 'todo', title: `t${n}`, date: null, ...p }), bundleId: p.bundleId ?? null })
const items = [item(1, { date: '2027-01-02' }), item(2, { bundleId: id(1) }), item(3, { bundleId: id(1), date: '2027-01-05' }), item(4)]
const at = (s: number) => new Date(Date.parse('2027-01-02T10:00:00Z') + s * 1000).toISOString()
const run = (done: { itemId: string; key: string; at: string }[], n: number, key: string, on: boolean) =>
  together({ items, done }, doneSet(done), items[n - 1], key, on).map(t => [Number(t.item.id.at(-1)), t.key])

test('a bundle ticks what is still open in it', () => {
  assert.deepEqual(run([], 1, '2027-01-02', true), [[2, ''], [3, '2027-01-05'], [1, '2027-01-02']])
  assert.deepEqual(run([{ itemId: id(2), key: '', at: at(0) }], 1, '2027-01-02', true), [[3, '2027-01-05'], [1, '2027-01-02']])
})
test('the last part closes the bundle', () => {
  assert.deepEqual(run([], 2, '', true), [[2, '']])
  assert.deepEqual(run([{ itemId: id(2), key: '', at: at(0) }], 3, '2027-01-05', true), [[3, '2027-01-05'], [1, '2027-01-02']])
  assert.deepEqual(run([], 4, '', true), [[4, '']])
})
test('undoing a bundle leaves what was done earlier', () => {
  const done = [{ itemId: id(2), key: '', at: at(-3600) }, { itemId: id(3), key: '2027-01-05', at: at(0) }, { itemId: id(1), key: '2027-01-02', at: at(1) }]
  assert.deepEqual(run(done, 1, '2027-01-02', false), [[1, '2027-01-02'], [3, '2027-01-05']])
  assert.deepEqual(run(done, 2, '', false), [[2, ''], [1, '2027-01-02']])
})
test('what can be bundled, and what keeps its own place', () => {
  const none = new Set<string>()
  assert.deepEqual(items.map(i => canBundle(items, none, i)), [false, false, false, true])
  assert.equal(canBundle(items, none, item(5, { date: '2027-01-02', repeat: 'weekly' })), false)
  assert.deepEqual(items.map(i => covered(items, none, i)), [false, true, true, false])
  assert.equal(covered([item(1), ...items.slice(1)], none, items[2]), false)
  assert.equal(openParts(items, new Set([`${id(2)}#`]), id(1)).length, 1)
})
