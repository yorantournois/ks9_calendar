import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sniff } from '../lib/files.ts'
import { unused } from '../lib/store.ts'
import { cleanExtras, cleanFollows } from '../lib/validate.ts'

const A = '00000000-0000-4000-8000-000000000001', B = '00000000-0000-4000-8000-000000000002', C = '00000000-0000-4000-8000-000000000003'
const bytes = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0))
test('a file is judged by what is in it', () => {
  assert.equal(sniff(bytes('%PDF-1.7')), 'application/pdf')
  assert.equal(sniff(bytes('\xff\xd8\xff\xe0')), 'image/jpeg')
  assert.equal(sniff(bytes('<svg onload=')), null)
  assert.equal(sniff(bytes('<!DOCTYPE html>')), null)
  assert.equal(sniff(bytes('')), null)
})
test('empty lines are dropped, files stay', () => {
  const x = cleanExtras([{ id: A, label: ' ', text: ' ' }, { id: B, label: '', text: ' 12 ' }, { id: C, label: 'Ticket', text: 'x', file: { type: 'application/pdf', size: 9 } }])
  assert.deepEqual(x, [{ id: B, label: '', text: '12', file: null }, { id: C, label: 'Ticket', text: '', file: { type: 'application/pdf', size: 9 } }])
  assert.equal(cleanExtras([{ id: A, label: 'Row 12', text: '' }])[0].label, 'Row 12')
  assert.throws(() => cleanExtras([{ id: A, file: { type: 'text/html', size: 9 } }]))
  assert.deepEqual(cleanExtras(undefined), [])
})
test('something that waits keeps its details', () => {
  const f = cleanFollows([{ id: 'f', kind: 'todo', text: 'x', when: 'none', since: '2026-12-29', rest: { notes: '', extras: [{ id: A, label: '', text: '1' }] } }])
  assert.equal(f[0].rest!.extras![0].text, '1')
})
test('only old files that nothing points to are deleted', () => {
  const now = Date.parse('2026-12-29'), file = (id: string, days: number) => ({ pathname: 'files/' + id, uploadedAt: new Date(now - days * 864e5) })
  assert.deepEqual(unused([file(A, 9), file(B, 9), file(C, 1)], `[{"id":"${A}"}]`, now), ['files/' + B])
})
