import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../lib/dates.ts'
import { entriesBetween, overdue } from '../lib/occurrences.ts'
import type { Data, Item } from '../lib/types.ts'
import { leadOf, missing, USUAL, usualFor } from '../lib/usual.ts'
import { cleanItem } from '../lib/validate.ts'
import { finished } from '../lib/wipe.ts'

const id = '00000000-0000-4000-8000-000000000001', now = '2027-01-04'
const trip = (left: number): Item => { const date = addDays(now, left); return cleanItem({ id, kind: 'event', type: 'holiday', title: 'Japan', date, repeat: 'none', leads: usualFor(date, now).map((u, i) => leadOf(u, `a${i}`, left)) }) }

test('with time enough each has its own moment', () => {
  const t = trip(90), by = Object.fromEntries(t.leads.map(l => [l.text, l]))
  assert.equal(t.leads.length, 8); assert.equal(by['Research the destination'].amount, 56); assert.equal(by['Book restaurants'].amount, 14)
  const prep = by['Prepare the trip']; assert.deepEqual([prep.amount, prep.run, prep.deadline], [1, 1, true])
  const last = by['Final check before leaving']; assert.deepEqual([last.amount, last.deadline, last.remind], [0, undefined, -420])
  assert.ok(entriesBetween([t], new Set(), t.date!, t.date!).some(e => e.lead?.text === 'Final check before leaving'))
  assert.equal(entriesBetween([t], new Set(), addDays(t.date!, -2), addDays(t.date!, -2)).find(e => e.lead)?.role, 'start')
})
test('a trip that is soon never starts with something late', () => {
  for (let left = 0; left <= 70; left++) {
    const t = trip(left)
    assert.equal(overdue([t], new Set(), now).length, 0, `${left}`)
    assert.ok(t.leads.some(l => l.amount === 0), `${left}`)
    for (const l of t.leads) assert.ok(l.amount + (l.run ?? 0) <= left, `${left} ${l.text}`)
  }
  assert.equal(trip(0).leads.length, 1); assert.equal(trip(20).leads.length, 8)
})
test('one that is there already is not added again', () => {
  const t = trip(90); assert.equal(missing(t, usualFor(t.date!, now)).length, 0)
  assert.equal(missing({ ...t, leads: t.leads.slice(1) }, usualFor(t.date!, now)).length, 1); assert.equal(USUAL.length, 8)
})
test('a trip stays for a month after it, another event for a day', () => {
  const ev = (type: string | null, end: string) => ({ ...trip(0), type, date: end, endDate: null }) as Item, none: Data['done'] = []
  assert.equal(finished(ev('holiday', addDays(now, -30)), none, now, 0), false); assert.equal(finished(ev('holiday', addDays(now, -31)), none, now, 0), true)
  assert.equal(finished(ev(null, addDays(now, -1)), none, now, 0), false); assert.equal(finished(ev(null, addDays(now, -2)), none, now, 0), true)
})
