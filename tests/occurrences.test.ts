import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths, weekStart } from '../lib/dates.ts'
import { currentTurn, entriesBetween, leadMoment, line, overdue, priors, starts, upcomingDeadlines, upcomingEvents } from '../lib/occurrences.ts'
import type { Item, Lead } from '../lib/types.ts'
import { cleanItem } from '../lib/validate.ts'

const item = (p: Partial<Item>): Item => ({ id: 'a', kind: 'todo', title: 't', notes: '', place: '', extras: [], categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
const none = new Set<string>()
const prior = (p: Partial<Lead> = {}): Lead => ({ id: 'p', text: 'x', amount: 7, unit: 'days', personId: null, ...p })

test('month ends stay inside the month', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28')
  assert.deepEqual(starts(item({ date: '2027-01-31', repeat: 'monthly' }), '2027-02-01', '2027-04-30'), ['2027-02-28', '2027-03-31', '2027-04-30'])
  assert.deepEqual(starts(item({ date: '2024-02-29', repeat: 'yearly' }), '2027-01-01', '2028-12-31'), ['2027-02-28', '2028-02-29'])
})
test('repeats match a day-by-day walk, far from the start too', () => {
  assert.deepEqual(starts(item({ date: '2020-01-06', repeat: 'biweekly' }), '2026-12-01', '2026-12-31'), ['2026-12-14', '2026-12-28'])
  assert.deepEqual(starts(item({ date: '2000-05-31', repeat: 'monthly' }), '2050-06-30', '2050-06-30'), ['2050-06-30'])
  assert.deepEqual(starts(item({ date: '1960-12-31', repeat: 'yearly' }), '2099-12-31', '2099-12-31'), ['2099-12-31'])
})
test('lead-up steps cross the year and skipped dates vanish with them', () => {
  const b = item({ kind: 'event', date: '2020-01-03', repeat: 'yearly', leads: [prior({ text: 'Present' })] })
  assert.deepEqual(entriesBetween([b], none, '2026-12-27', '2026-12-27').map(e => [e.lead?.text, e.start]), [['Present', '2027-01-03']])
  assert.equal(entriesBetween([{ ...b, skips: ['2027-01-03'] }], none, '2026-12-01', '2027-01-31').length, 0)
})
test('several-day events show on each day', () => {
  const e = item({ kind: 'event', date: '2026-12-30', endDate: '2027-01-02' })
  assert.deepEqual(entriesBetween([e], none, '2027-01-01', '2027-01-31').map(x => x.day), ['2027-01-01', '2027-01-02'])
})
test('only the latest missed turn is overdue', () => {
  const w = item({ date: '2026-12-01', repeat: 'weekly' })
  assert.deepEqual(overdue([w], none, '2026-12-28').map(e => e.day), ['2026-12-22'])
  assert.equal(overdue([w], new Set(['a#2026-12-22']), '2026-12-28').length, 0)
  assert.equal(currentTurn(w, new Set(['a#2026-12-22']), '2026-12-28'), '2026-12-29')
  assert.equal(overdue([item({ date: '2026-12-27', repeat: 'daily' })], none, '2026-12-28').length, 0)
  assert.equal(overdue([item({ date: '2020-01-01' })], none, '2026-12-28').length, 1)
})
test('a missed lead-up stays until its event starts', () => {
  const e = item({ kind: 'event', date: '2026-12-30', leads: [prior()] })
  assert.equal(overdue([e], none, '2026-12-30').length, 1)
  assert.equal(overdue([e], none, '2026-12-31').length, 0)
})
test('weeks start on Monday', () => assert.equal(weekStart('2027-01-03'), '2026-12-28'))
test('bad input is refused or cleaned', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  assert.throws(() => cleanItem({ id, title: ' ' }), /name/)
  assert.throws(() => cleanItem({ id, title: 'x', kind: 'event', date: '2026-02-30' }), /date/)
  assert.equal(cleanItem({ id, title: 'x', repeat: 'weekly' }).repeat, 'none')
})

test('a prior in hours lands on the right day and time', () => {
  const h = (time: string | null, amount: number) => Object.values(leadMoment('2027-01-02', time, { amount, unit: 'hours' })).join(' ')
  assert.equal(h('11:00', 48), '2026-12-31 11:00')
  assert.equal(h('11:30', 12), '2027-01-01 23:30')
  assert.equal(h('11:00', 11), '2027-01-02 00:00')
  assert.equal(h('11:00', 1), '2027-01-02 10:00')
  assert.deepEqual(leadMoment('2027-01-02', null, { amount: 48, unit: 'hours' }), { day: '2026-12-31', time: null })
  const g = item({ date: '2027-01-02', time: '01:00', leads: [prior({ unit: 'hours', amount: 48 })] })
  assert.equal(entriesBetween([g], none, '2026-12-31', '2026-12-31').length, 1)
})
test('ticking a parent clears its priors, ticking a prior leaves the parent', () => {
  const g = item({ date: '2027-01-02', leads: [prior({ id: 'p' }), prior({ id: 'q', amount: 1 })] })
  assert.deepEqual(line(g, none, '2026-12-28')!.priors.map(e => e.lead!.id), ['p', 'q'])
  assert.deepEqual(line(g, new Set(['a#2027-01-02|p']), '2026-12-28')!.priors.map(e => e.lead!.id), ['q'])
  assert.equal(line(g, new Set(['a#2027-01-02']), '2026-12-28'), null)
  assert.equal(entriesBetween([g], new Set(['a#2027-01-02']), '2026-12-01', '2027-01-31').length, 1)
})
test('a repeating to-do brings its priors back for the next turn', () => {
  const g = item({ date: '2026-12-26', repeat: 'weekly', leads: [prior({ amount: 2 })] })
  const l = line(g, new Set(['a#2026-12-26', 'a#2026-12-26|p']), '2026-12-28')!
  assert.deepEqual([l.start, l.priors[0].day], ['2027-01-02', '2026-12-31'])
})
test('events show in the to-do list only for open priors, and yearly ones only when near', () => {
  const e = item({ kind: 'event', date: '2027-06-01', leads: [prior()] })
  assert.equal(line(e, none, '2026-12-28')!.priors.length, 1)
  assert.equal(line(e, new Set(['a#2027-06-01|p']), '2026-12-28'), null)
  assert.equal(line({ ...e, repeat: 'yearly' }, none, '2026-12-28'), null)
  assert.equal(line({ ...e, repeat: 'yearly' }, none, '2027-05-20')!.priors.length, 1)
  assert.equal(priors(e, '2027-06-01', none)[0].day, '2027-05-25')
})
test('priors need a date and a sensible amount', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  assert.throws(() => cleanItem({ id, title: 'x', leads: [prior()] }), /date/)
  assert.equal(cleanItem({ id, title: 'x', leads: [prior({ unit: 'none', amount: 5 })] }).leads[0].amount, 0)
  assert.throws(() => cleanItem({ id, title: 'x', date: '2027-01-02', leads: [prior({ amount: -1 })] }), /0 to 365/)
  assert.throws(() => cleanItem({ id, title: 'x', date: '2027-01-02', leads: [prior({ amount: 0, unit: 'hours' })] }), /1 to 720/)
  assert.equal(cleanItem({ id, title: 'x', date: '2027-01-02', leads: [prior()] }).leads.length, 1)
})

test('priors follow every change of their parent', () => {
  const g = item({ date: '2027-01-02', time: '11:00', leads: [prior({ unit: 'hours', amount: 48 })] })
  const at = (i: Item) => { const [e] = priors(i, i.date!, none); return `${e.day} ${e.time}` }
  assert.equal(at(g), '2026-12-31 11:00')
  assert.equal(at({ ...g, date: '2027-01-04' }), '2027-01-02 11:00')
  assert.equal(at({ ...g, time: '09:15' }), '2026-12-31 09:15')
})
test('events never get a category', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  assert.equal(cleanItem({ id, kind: 'event', title: 'x', date: '2027-01-02', categoryId: id }).categoryId, null)
  assert.equal(cleanItem({ id, kind: 'todo', title: 'x', categoryId: id }).categoryId, id)
})

test('priors without a date stay with their parent and off the calendar', () => {
  const loose = item({ leads: [prior({ unit: 'none', amount: 0 })] })
  assert.deepEqual(line(loose, none, '2026-12-28')!.priors.map(e => [e.key, e.day]), [['|p', '']])
  assert.equal(line(loose, new Set(['a#|p']), '2026-12-28')!.priors.length, 0)
  assert.equal(line(loose, new Set(['a#']), '2026-12-28'), null)
  const dated = item({ date: '2027-01-02', leads: [prior({ id: 'n', unit: 'none', amount: 0 }), prior({ id: 'q', amount: 1 })] })
  assert.deepEqual(line(dated, none, '2026-12-28')!.priors.map(e => e.lead!.id), ['q', 'n'])
  assert.equal(entriesBetween([dated], none, '2026-01-01', '2027-12-31').length, 2)
  assert.equal(overdue([dated], none, '2027-01-02').length, 1)
  const event = item({ kind: 'event', date: '2027-06-01', repeat: 'yearly', leads: [prior({ unit: 'none', amount: 0 })] })
  assert.equal(line(event, none, '2026-12-28'), null)
  assert.equal(line(event, none, '2027-05-25')!.priors.length, 1)
})

test('upcoming events show each event once, with the one going on now', () => {
  const e = (id: string, p: Partial<Item>) => item({ id, title: id, kind: 'event', ...p })
  const list = upcomingEvents([e('past', { date: '2026-12-27' }), e('now', { date: '2026-12-26', endDate: '2026-12-29' }), e('weekly', { date: '2026-01-01', repeat: 'weekly' }), e('late', { date: '2027-06-01' }), item({ date: '2026-12-29' })], '2026-12-28')
  assert.deepEqual(list.map(x => [x.item.id, x.start]), [['now', '2026-12-26'], ['weekly', '2026-12-31'], ['late', '2027-06-01']])
})

test('a to-do with a deadline shows on its first and last day only', () => {
  const t = item({ date: '2027-01-08', startDate: '2027-01-04', deadline: true })
  const on = (i: Item, d = none) => entriesBetween([i], d, '2027-01-01', '2027-01-31').map(e => [e.day, e.role, e.done])
  assert.deepEqual(on(t), [['2027-01-04', 'start', false], ['2027-01-08', 'deadline', false]])
  assert.deepEqual(on(t, new Set(['a#2027-01-08'])).map(x => x[2]), [true, true])
  assert.deepEqual(on(item({ date: '2027-01-08', deadline: true })), [['2027-01-08', 'deadline', false]])
  assert.deepEqual(entriesBetween([t], none, '2027-01-04', '2027-01-04').length, 1)
  assert.equal(overdue([t], none, '2027-01-06').length, 0, 'started is not late')
  assert.equal(overdue([t], none, '2027-01-09').length, 1)
})
test('repeating deadlines keep their run-up, and only the next one is upcoming', () => {
  const t = item({ date: '2027-01-08', startDate: '2027-01-04', deadline: true, repeat: 'monthly' })
  assert.deepEqual(entriesBetween([t], none, '2027-02-01', '2027-02-28').map(e => e.day), ['2027-02-04', '2027-02-08'])
  assert.deepEqual(upcomingDeadlines([t, item({ date: '2027-01-02' })], none, '2026-12-28').map(e => e.day), ['2027-01-08'])
  assert.deepEqual(upcomingDeadlines([t], new Set(['a#2027-01-08']), '2026-12-28').map(e => e.day), ['2027-02-08'])
})
test('start, deadline and status are checked, and never apply to events', () => {
  const id = '11111111-1111-4111-8111-111111111111', c = (p: object) => cleanItem({ id, title: 'x', ...p })
  assert.throws(() => c({ date: '2027-01-08', startDate: '2027-01-09', deadline: true }), /before the deadline/)
  assert.throws(() => c({ deadline: true }), /Pick a deadline/)
  assert.deepEqual([c({ date: '2027-01-08', startDate: '2027-01-08', deadline: true }).startDate, c({ date: '2027-01-08', startDate: '2027-01-01' }).startDate], [null, null])
  const e = c({ kind: 'event', date: '2027-01-08', startDate: '2027-01-01', deadline: true, status: 'blocked' })
  assert.deepEqual([e.deadline, e.startDate, e.status], [false, null, 'open'])
  assert.deepEqual([c({ status: 'blocked' }).status, c({ status: 'closed' }).status, c({}).status], ['blocked', 'open', 'open'])
})
