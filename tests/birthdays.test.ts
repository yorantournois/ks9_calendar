import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextBirthday, saturdayAfter } from '../lib/birthdays.ts'
import { picked, spawn } from '../lib/follow.ts'
import { nestAfter } from '../lib/nest.ts'
import { cleanFollows, cleanItem } from '../lib/validate.ts'

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const event = (p: object) => cleanItem({ id: id(1), kind: 'event', title: 'x', date: '1960-03-04', ...p })
test('a birthday is yearly, whatever is asked, and lasts one day', () => {
  const b = event({ type: 'birthday', repeat: 'none', endDate: '1960-03-06', partyOf: id(2) })
  assert.deepEqual([b.type, b.repeat, b.endDate, b.partyOf], ['birthday', 'yearly', null, null])
  assert.equal(event({ type: 'holiday', repeat: 'weekly', endDate: '1960-03-06' }).repeat, 'none')
  assert.equal(event({ type: 'nonsense', partyOf: id(2) }).partyOf, id(2))
  assert.equal(cleanItem({ id: id(1), kind: 'todo', title: 'x', type: 'birthday' }).type, null)
})
test('finds the next birthday, also from a year of birth', () => {
  const b = event({ type: 'birthday' })
  assert.equal(nextBirthday(b, '2026-12-29'), '2027-03-04')
  assert.equal(nextBirthday(b, '2027-03-04'), '2027-03-04')
  assert.equal(nextBirthday(b, '2026-12-29', '2028-03-04'), '2028-03-04')
})
test('the Saturday after', () => {
  assert.equal(saturdayAfter('2027-01-01'), '2027-01-02')
  assert.equal(saturdayAfter('2027-01-02'), '2027-01-09')
  assert.equal(saturdayAfter('2027-01-03'), '2027-01-09')
})
test('a holiday that waits its turn is still a holiday afterwards', () => {
  const { parent } = nestAfter(event({ id: id(2), type: 'holiday', date: '2027-05-01' }), event({ title: 'Save up' }), '2026-12-29', new Set(), 'f')
  const [f] = cleanFollows(parent.follows), waiting = cleanItem(spawn(parent, f, { day: '2027-01-01', time: null }, id(3)))
  assert.deepEqual([waiting.kind, waiting.type, picked(waiting).kind, picked(waiting).type], ['todo', 'holiday', 'event', 'holiday'])
})
