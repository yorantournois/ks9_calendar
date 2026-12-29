import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, addMonths, diffDays, weekday, weekStart } from '../lib/dates.ts'
import { currentTurn, starts } from '../lib/occurrences.ts'
import { dates, parse, tidy } from '../lib/repeat.ts'
import type { Item } from '../lib/types.ts'
import { cleanItem } from '../lib/validate.ts'

const item = (p: Partial<Item>): Item => ({ id: 'a', kind: 'todo', title: 't', notes: '', place: '', extras: [], categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
const list = (first: string, repeat: string, from: string, to: string) => [...dates(first, parse(repeat)!, from, to)]

test('custom patterns give the expected dates', () => {
  assert.deepEqual(list('2027-01-02', 'every:6:weeks', '2027-01-01', '2027-04-30'), ['2027-01-02', '2027-02-13', '2027-03-27'])
  assert.deepEqual(list('2027-01-31', 'every:3:months', '2027-02-01', '2027-12-31'), ['2027-04-30', '2027-07-31', '2027-10-31'])
  assert.deepEqual(list('2026-12-30', 'every:2:weeks:1,4', '2026-12-01', '2027-01-31'), ['2026-12-31', '2027-01-11', '2027-01-14', '2027-01-25', '2027-01-28'])
})
test('they match a day-by-day walk from any point in time', () => {
  const first = '2026-12-30'
  const hit: Record<string, (d: string) => boolean> = {
    'every:10:days': d => diffDays(first, d) % 10 === 0,
    'every:6:weeks': d => diffDays(first, d) % 42 === 0,
    'every:3:weeks:2,5,7': d => [2, 5, 7].includes(weekday(d)) && (diffDays(weekStart(first), weekStart(d)) / 7) % 3 === 0,
    'every:5:months': d => Array.from({ length: 40 }, (_, i) => addMonths(first, 5 * i)).includes(d),
  }
  for (const [rule, on] of Object.entries(hit)) for (const from of [addDays(first, -20), first, addDays(first, 41), addDays(first, 2000)]) {
    const walk = Array.from({ length: 400 }, (_, i) => addDays(from, i)).filter(d => d >= first && on(d))
    assert.deepEqual(list(first, rule, from, addDays(from, 399)), walk, `${rule} from ${from}`)
  }
})
test('patterns are checked and written in their shortest form', () => {
  for (const bad of ['', 'x', 'every:0:weeks', 'every:105:weeks', 'every:2:months:1', 'every:1:weeks:8', 'toString']) assert.equal(parse(bad), null, bad)
  assert.deepEqual(tidy('2027-01-02', 'every:1:weeks'), { date: '2027-01-02', repeat: 'weekly' })
  assert.deepEqual(tidy('2027-01-02', 'every:2:weeks:6'), { date: '2027-01-02', repeat: 'biweekly' })
  assert.deepEqual(tidy('2027-01-02', 'every:4:weeks:1,3'), { date: '2027-01-04', repeat: 'every:4:weeks:1,3' })
  const id = '11111111-1111-4111-8111-111111111111'
  assert.throws(() => cleanItem({ id, title: 'x', date: '2027-01-02', repeat: 'every:0:weeks' }), /how often/)
  const e = cleanItem({ id, kind: 'event', title: 'x', date: '2027-01-02', endDate: '2027-01-03', repeat: 'every:1:weeks:1' })
  assert.deepEqual([e.date, e.endDate, e.repeat], ['2027-01-04', '2027-01-05', 'weekly'])
})
test('rare patterns still find their next turn', () => {
  const i = item({ date: '2026-01-01', repeat: 'every:5:years' })
  assert.equal(currentTurn(i, new Set(['a#2026-01-01']), '2026-12-28'), '2031-01-01')
  assert.equal(starts(item({ date: '2026-01-01', repeat: 'every:10:years' }), '2096-01-01', '2096-01-01').length, 1)
})
