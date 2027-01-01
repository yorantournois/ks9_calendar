import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ideas, inProject, progress, putIn } from '../lib/projects.ts'
const t = (id: string, title: string, more = {}) => ({ id, kind: 'todo', title, date: null, repeat: 'none', categoryId: null, ...more }) as any

test('order and progress of a project', () => {
  const x = [t('a', 'A', { projectId: 'p', projectSort: 1 }), t('b', 'B', { projectId: 'p' }), t('c', 'C', { projectId: 'p', projectSort: 0 }), t('d', 'D'), t('r', 'R', { projectId: 'p', repeat: 'daily', date: '2027-01-01' })]
  assert.deepEqual(inProject(x, 'p').map(i => i.id), ['c', 'a', 'b', 'r'])
  assert.deepEqual(progress(inProject(x, 'p'), new Set(['a#'])), { done: 1, of: 3 })
})
test('names that begin the same are an idea for a project', () => {
  const x = [t('a', 'House: paint', { categoryId: 'h' }), t('b', 'house: Call', { categoryId: 'h' }), t('c', 'House: old'), t('d', 'Gym: lamp'), t('e', 'At 10:30 call'), t('f', 'House: in one', { projectId: 'p' }), t('g', 'House: secret', { only: 'me' })]
  assert.deepEqual(ideas(x, new Set(['c#'])), [{ name: 'House', categoryId: 'h', items: [{ id: 'a', title: 'Paint' }, { id: 'b', title: 'Call' }] }])
})
test('a project gives its category, but does not take one away, and private things stay out', () => {
  const r = putIn([t('a', 'A'), t('b', 'B', { categoryId: 'x' }), t('c', 'C', { only: 'me' })], ['a', 'b', 'c'], { id: 'p', name: 'P', categoryId: 'h' })
  assert.deepEqual(r.map(i => [i.projectId, i.categoryId]), [['p', 'h'], ['p', 'x'], [undefined, null]])
})
