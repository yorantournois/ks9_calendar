import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../lib/dates.ts'
import { entriesBetween, overdue } from '../lib/occurrences.ts'
import type { Data, Item } from '../lib/types.ts'
import { leadOf, missing, onDays, USUAL, usualFor } from '../lib/usual.ts'
import { cleanItem } from '../lib/validate.ts'
import { finished } from '../lib/wipe.ts'
import { dueBetween, wording } from '../lib/remind.ts'
import { cleanPlan } from '../lib/validate.ts'

const id = '00000000-0000-4000-8000-000000000001', now = '2027-01-04'
const trip = (left: number): Item => { const date = addDays(now, left); return cleanItem({ id, kind: 'event', type: 'holiday', title: 'Japan', date, repeat: 'none', leads: usualFor(date, now).map((u, i) => leadOf(u, `a${i}`, left)) }) }

test('with time enough each has its own moment', () => {
  const t = trip(90), by = Object.fromEntries(t.leads.map(l => [l.text, l]))
  assert.equal(t.leads.length, 8); assert.equal(by['Research the destination'].amount, 56); assert.equal(by['Book restaurants'].amount, 14)
  const prep = by['Prepare the trip']; assert.deepEqual([prep.amount, prep.run, prep.deadline], [1, 1, true])
  const last = by['Final check before leaving']; assert.deepEqual([last.amount, last.deadline, last.remind, last.travel], [0, undefined, undefined, 240])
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

test('the last check follows the first flight', () => {
  const t = trip(40), due = (plans: object[]) => dueBetween([{ ...t, plans: plans.map(p => cleanPlan({ kind: 'travel', title: 'Flight to Tokyo', endTime: null, extras: [], ...p })) }], new Set(), Date.parse(now), Date.parse(addDays(t.date!, 20)))
  const iso = (n: number) => new Date(n).toISOString().slice(0, 16), only = (p: object[]) => { const d = due(p); assert.equal(d.length, 1); return d[0] }
  // Not known yet: midnight at home when the day starts.
  assert.equal(iso(only([]).at), `${addDays(t.date!, -1)}T23:00`); assert.equal(wording(only([])).body, 'Today, for Japan')
  const six = only([{ id: 'a', date: t.date, time: '06:00', zone: 'Europe/Amsterdam' }])
  assert.equal(iso(six.at), `${t.date}T01:00`); assert.deepEqual(wording(six), { title: 'Final check before leaving', body: 'Flight to Tokyo leaves today at 06:00' })
  // In the small hours it comes the evening before.
  const night = only([{ id: 'a', date: t.date, time: '01:30', zone: 'Europe/Amsterdam' }]); assert.equal(iso(night.at), `${addDays(t.date!, -1)}T20:30`); assert.match(wording(night).body, /tomorrow at 01:30/)
  // The earliest one counts, and one much later is not how the trip begins.
  assert.equal(iso(only([{ id: 'b', date: t.date, time: '18:00', zone: 'Europe/Amsterdam' }, { id: 'a', date: t.date, time: '12:00', zone: 'Europe/Amsterdam' }]).at), `${t.date}T07:00`)
  assert.equal(iso(only([{ id: 'h', date: addDays(t.date!, 9), time: '12:00', zone: 'Asia/Tokyo' }]).at), `${addDays(t.date!, -1)}T23:00`)
})
test('a day someone picked takes the place of the usual one', () => {
  const date = addDays(now, 90), at = (day: string) => onDays(usualFor(date, now), { visa: day }, date, now), visa = (day: string) => at(day).planned.find(u => u.id === 'visa')!.amount
  assert.equal(visa(addDays(date, -30)), 30); assert.equal(visa(date), 0); assert.equal(visa(now), 90); assert.equal(visa(''), 56)
  assert.deepEqual([...at(addDays(date, 1)).wrong, ...at(addDays(now, -1)).wrong], ['visa', 'visa']); assert.equal(at(date).wrong.size, 0)
  assert.equal(onDays([], {}, addDays(now, 500), now).first, addDays(now, 135))
})
