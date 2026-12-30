import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nearness } from '../lib/near.ts'

test('soon in the last hour, late once it has passed, and events are never late', () => {
  const at = (t: string, c: string, todo = true) => nearness(t, c, todo)?.text ?? null
  assert.deepEqual([at('14:00', '12:59'), at('14:00', '13:00'), at('14:00', '13:25'), at('14:00', '14:00'), at('14:00', '14:01'), at('14:00', '15:40'), at('14:00', '18:20')], [null, 'in 1 h', 'in 35 min', 'now', '1 min late', '1.5 h late', '4 h late'])
  assert.equal(at('14:00', '14:01', false), null); assert.equal(at('14:00', '13:50', false), 'in 10 min')
})
