import assert from 'node:assert/strict'
import { test } from 'node:test'
import { firstTurn } from '../lib/kinds.ts'
import { overdue } from '../lib/occurrences.ts'
import { cleanItem } from '../lib/validate.ts'

const item = (kind: string, date: string, repeat: string) => cleanItem({ id: '00000000-0000-4000-8000-000000000001', kind, title: 'x', date, repeat })
const turn = (date: string, repeat: string) => firstTurn(item('event', date, repeat), item('todo', date, repeat), '2026-12-29')
test('a repeating event that becomes a to-do has no missed turns', () => {
  assert.equal(turn('2026-12-03', 'weekly'), '2026-12-31')
  assert.equal(turn('2026-12-01', 'biweekly'), '2026-12-29')
  assert.equal(turn('2026-11-15', 'monthly'), '2027-01-15')
  assert.deepEqual(overdue([item('todo', turn('2026-12-03', 'weekly')!, 'weekly')], new Set(), '2026-12-29'), [])
})
test('otherwise the date stays', () => {
  assert.equal(turn('2026-12-03', 'none'), '2026-12-03')
  assert.equal(turn('2027-01-03', 'weekly'), '2027-01-03')
  const t = item('todo', '2026-12-03', 'weekly')
  assert.equal(firstTurn(t, t, '2026-12-29'), '2026-12-03')
  // Counting on from 28 February would lose the 31st.
  assert.equal(firstTurn(item('event', '2026-01-31', 'monthly'), item('todo', '2026-01-31', 'monthly'), '2027-02-10'), '2026-01-31')
})
