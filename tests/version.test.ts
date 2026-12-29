import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VERSIONS } from '../lib/version.ts'

test('versions go up one at a time, newest first', () => {
  VERSIONS.forEach(({ v, at, added }, i) => {
    assert.match(at, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    assert.ok(added.length, v)
    const older = VERSIONS[i + 1]
    if (!older) return
    const [a, b] = v.split('.').map(Number), [x, y] = older.v.split('.').map(Number)
    assert.ok((a === x && b === y + 1) || (a === x + 1 && b === 0), `${older.v} to ${v}`)
    assert.ok(at > older.at, v)
  })
})
