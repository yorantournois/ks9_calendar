import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOTH, isFor, PEOPLE } from '../lib/types.ts'

test('what is for both is in the view of each', () => {
  const [su, yoran] = PEOPLE.map(p => p.id)
  assert.ok(isFor(BOTH, su) && isFor(BOTH, yoran) && isFor(BOTH, BOTH) && isFor(BOTH, ''))
  assert.ok(!isFor(su, BOTH) && !isFor(su, yoran) && !isFor(null, su) && isFor(null, ''))
})
