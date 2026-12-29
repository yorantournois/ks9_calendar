import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanRemind, dueBetween, goesOff, said, wording } from '../lib/remind.ts'
import { cleanItem } from '../lib/validate.ts'
import { HOME_ZONE, moment } from '../lib/zones.ts'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const make = (p: object) => cleanItem({ id: id(1), kind: 'event', title: 'Dentist', repeat: 'none', ...p })
const at = (d: string, t: string) => moment(d, t, HOME_ZONE)
const iso = (n: number) => new Date(n).toISOString().slice(0, 16)

test('counts back from the time, or from midnight without one', () => {
  assert.deepEqual(goesOff('2027-01-10', '16:30', 30), { day: '2027-01-10', time: '16:00' })
  assert.deepEqual(goesOff('2027-01-10', '00:15', 30), { day: '2027-01-09', time: '23:45' })
  assert.deepEqual(goesOff('2027-01-10', null, -540), { day: '2027-01-10', time: '09:00' })
  assert.deepEqual(goesOff('2027-01-10', null, 240), { day: '2027-01-09', time: '20:00' })
  assert.deepEqual(goesOff('2027-01-10', null, 1440), { day: '2027-01-09', time: '00:00' })
  // The night the clock goes forward: 09:00 on the wall stays 09:00.
  assert.equal(iso(at('2027-03-28', '09:00')), '2027-03-28T07:00'); assert.deepEqual(goesOff('2027-03-28', null, -540).time, '09:00')
})
test('finds what goes off, also long before and for repeats and priors', () => {
  const far = make({ date: '2027-01-24', time: '10:00', remind: 14 * 1440 })
  const [d] = dueBetween([far], new Set(), at('2027-01-10', '00:00'), at('2027-01-11', '00:00'))
  assert.equal(d.at, at('2027-01-10', '10:00')); assert.equal(d.key, `${id(1)}|2027-01-24||${d.at}`)
  const weekly = make({ kind: 'todo', title: 'Bins', date: '2027-01-04', repeat: 'weekly', remind: 240, skips: ['2027-01-18'] })
  assert.deepEqual(dueBetween([weekly], new Set([`${id(1)}#2027-01-11`]), at('2027-01-05', '00:00'), at('2027-01-27', '00:00')).map(x => x.day), ['2027-01-25'])
  const prior = make({ date: '2027-02-20', leads: [{ id: 'a', text: 'Passport', amount: 10, unit: 'days', time: '12:00', personId: null, remind: 60 }, { id: 'b', text: 'x', amount: 10, unit: 'days', personId: null }] })
  const got = dueBetween([prior], new Set(), at('2027-02-10', '00:00'), at('2027-02-11', '00:00'))
  assert.deepEqual(got.map(x => [x.lead?.id, iso(x.at)]), [['a', '2027-02-10T10:00']])
  assert.equal(dueBetween([prior], new Set([`${id(1)}#2027-02-20|a`]), at('2027-02-10', '00:00'), at('2027-02-11', '00:00')).length, 0)
})
test('the end of the window counts, the start does not, so nothing comes twice or falls between', () => {
  const i = make({ date: '2027-01-10', time: '10:00', remind: 0 }), t = at('2027-01-10', '10:00')
  assert.equal(dueBetween([i], new Set(), t - 1, t).length, 1); assert.equal(dueBetween([i], new Set(), t, t + 1000).length, 0)
})
test('says what and when', () => {
  const say = (p: object, l?: string) => { const i = make(p), all = dueBetween([i], new Set(), 0, at('2030-01-01', '00:00')); return wording(all.find(x => (x.lead?.id ?? '') === (l ?? ''))!) }
  assert.deepEqual(say({ date: '2027-01-10', time: '16:30', remind: 30, place: 'Dam 1, Amsterdam https://maps.app.goo.gl/x' }), { title: 'Dentist', body: 'Today at 16:30, Dam 1, Amsterdam' })
  assert.equal(say({ kind: 'todo', date: '2027-01-10', deadline: true, remind: 240 }).body, 'Deadline tomorrow')
  assert.deepEqual(say({ date: '2027-01-10', leads: [{ id: 'a', text: 'Pack', amount: 1, unit: 'days', personId: null, remind: -540 }] }, 'a'), { title: 'Pack', body: 'Today, for Dentist' })
  assert.deepEqual([said(0, true), said(1, true), said(90, true), said(120, true), said(1440, true), said(-540, false), said(240, false)], ['at the time itself', '1 minute before', '90 minutes before', '2 hours before', '1 day before', 'at 09:00 on the day', 'at 20:00 the day before'])
})
test('only sensible numbers are kept, and none without a date', () => {
  assert.deepEqual([cleanRemind(30), cleanRemind(-1440), cleanRemind(1.5), cleanRemind('30'), cleanRemind(99999)], [30, null, null, null, null])
  assert.equal(make({ kind: 'todo', date: null, remind: 30 }).remind, null)
})
