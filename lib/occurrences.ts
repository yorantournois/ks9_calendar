import { addDays, diffDays } from './dates.ts'
import { dates, isDaily, parse, period } from './repeat.ts'
import type { Done, Item, Lead } from './types.ts'

/** One line on one day: an event, a to-do, or a prior of either. */
export type Entry = {
  id: string; item: Item; day: string
  /** Start date of the occurrence this belongs to. */
  start: string
  lead: Lead | null
  time: string | null
  /** For a to-do with a deadline: whether this is its first or its last day. */
  role?: 'start' | 'deadline'
  key: string; tickable: boolean; done: boolean
}
/** The day, and for hours also the time, on which a prior is due. The day is '' for a prior without a date. Clock time is kept across summer time changes. */
export function leadMoment(start: string, time: string | null, l: Pick<Lead, 'amount' | 'unit' | 'time'>): { day: string; time: string | null } {
  if (l.unit === 'none' || !start) return { day: '', time: null }
  // A whole day starts at midnight, so 4 hours before it is 20:00 the day before.
  if (!time && l.unit === 'hours' && l.amount > 0 && l.amount < 24) time = '00:00'
  if (l.unit === 'days' || !time) return { day: addDays(start, -(l.unit === 'days' ? l.amount : Math.floor(l.amount / 24))), time: (l.unit === 'days' && l.time) || null }
  const [h, m] = time.split(':')
  const hours = Number(h) - l.amount, shift = Math.floor(hours / 24)
  return { day: addDays(start, shift), time: `${String(hours - shift * 24).padStart(2, '0')}:${m}` }
}
/** How many days before its deadline a to-do starts; 0 without a start. */
export const runUp = (it: Item) => (it.deadline && it.date && it.startDate && it.startDate < it.date ? diffDays(it.startDate, it.date) : 0)

/** How many days ahead to look to be sure of finding the next turn, also when some are skipped. */
export function horizon(it: Item) { const r = parse(it.repeat); return 800 + (r ? 3 * period(r) : 0) }

/** Start dates of an item from `from` up to and including `to`. */
export function starts(it: Item, from: string, to: string): string[] {
  if (!it.date) return []
  const rule = parse(it.repeat)
  const all = rule ? [...dates(it.date, rule, from, it.until && it.until < to ? it.until : to)] : it.date >= from && it.date <= to ? [it.date] : []
  return all.filter(d => !it.skips.includes(d))
}
export const doneSet = (done: Done[]) => new Set(done.map(d => d.itemId + '#' + d.key))

const rank = (e: Entry) => (e.time ?? (e.lead ? '99:98' : e.item.kind === 'event' ? '' : '99:99'))
const byMoment = (a: Entry, b: Entry) => (a.day || '9999').localeCompare(b.day || '9999') || rank(a).localeCompare(rank(b)) || a.item.title.localeCompare(b.item.title)

/** The priors of one occurrence, first one first and those without a date last. Ticking the parent to-do makes them all go away. */
export function priors(item: Item, start: string, done: Set<string>): Entry[] {
  if (item.kind === 'todo' && done.has(`${item.id}#${start}`)) return []
  return item.leads.map((lead): Entry => {
    const key = `${start}|${lead.id}`
    return { id: `${item.id}#${key}`, item, ...leadMoment(start, item.time, lead), start, lead, key, tickable: true, done: done.has(`${item.id}#${key}`), ...(lead.deadline && lead.unit !== 'none' && start && { role: 'deadline' as const }) }
  }).sort(byMoment)
}

export function entriesBetween(items: Item[], done: Set<string>, from: string, to: string): Entry[] {
  const out: Entry[] = []
  for (const item of items) {
    if (!item.date) continue
    const run = runUp(item)
    const span = item.endDate ? Math.max(0, diffDays(item.date, item.endDate)) : 0
    const ahead = Math.max(run, ...item.leads.map(l => (l.unit === 'days' ? l.amount : Math.ceil(l.amount / 24)) + (l.run ?? 0)))
    for (const start of starts(item, addDays(from, -span), addDays(to, ahead))) {
      for (let i = 0; i <= span; i++) {
        const day = addDays(start, i)
        if (day < from || day > to) continue
        out.push({ id: `${item.id}#${start}#${i}`, item, day, start, lead: null, time: i ? null : item.time, key: start, tickable: item.kind === 'todo', done: done.has(`${item.id}#${start}`), ...(item.deadline && { role: 'deadline' as const }) })
      }
      const first = addDays(start, -run)
      if (run && first >= from && first <= to) out.push({ id: `${item.id}#${start}#start`, item, day: first, start, lead: null, time: null, key: start, tickable: true, done: done.has(`${item.id}#${start}`), role: 'start' })
      for (const e of priors(item, start, done)) {
        if (e.day >= from && e.day <= to) out.push(e)
        const begin = e.lead!.run && e.day ? addDays(e.day, -e.lead!.run) : ''
        if (begin && begin >= from && begin <= to) out.push({ ...e, id: `${e.id}#start`, day: begin, time: null, role: 'start' })
      }
    }
  }
  return out.sort(byMoment)
}

/**
 * Unticked things from before today. A repeating to-do shows only its latest missed turn,
 * a daily one never piles up, and a prior disappears once its parent's day has passed.
 */
export function overdue(items: Item[], done: Set<string>, now: string): Entry[] {
  const latest = new Map<string, Entry>()
  const yesterday = addDays(now, -1)
  for (const item of items) {
    if (!item.date || (item.kind === 'todo' && isDaily(item.repeat))) continue
    const from = item.repeat === 'none' ? addDays(item.date, -366) : addDays(now, -horizon(item))
    if (from > yesterday) continue
    for (const e of entriesBetween([item], done, from, yesterday)) {
      if (!e.tickable || e.role === 'start' || (e.lead && e.start < now)) continue
      // Skipping a later turn settles the ones before it, so that those do not come back up.
      if (item.repeat !== 'none' && item.skips.some(d => d > e.start && d < now)) continue
      latest.set(item.id + (e.lead ? '|' + e.lead.id : ''), e)
    }
  }
  return [...latest.values()].filter(e => !e.done).sort((a, b) => a.day.localeCompare(b.day))
}

/** The turn of a dated to-do to show in the list: the missed one, else the next open one. */
export function currentTurn(item: Item, done: Set<string>, now: string): string | null {
  const missed = overdue([item], done, now).find(e => !e.lead)
  if (missed) return missed.start
  const to = item.repeat === 'none' ? '9999-12-31' : addDays(now, horizon(item))
  return starts(item, now, to).find(d => !done.has(`${item.id}#${d}`)) ?? null
}

/** What the to-do tab shows for one item: the parent's turn with its open priors, or null when there is nothing to do. */
export type Line = { item: Item; start: string; priors: Entry[]; sort: string }
export function line(item: Item, done: Set<string>, now: string): Line | null {
  const make = (start: string): Line => {
    const open = priors(item, start, done).filter(e => !e.done)
    return { item, start, priors: open, sort: [start || '9999', ...open.map(e => e.day || '9999')].sort()[0] }
  }
  if (item.kind === 'todo') {
    if (!item.date) return done.has(item.id + '#') ? null : make('')
    const turn = currentTurn(item, done, now)
    return turn ? make(turn) : null
  }
  // Events only show up for their open priors and their posteriors, and repeating ones not until two weeks before a prior is due.
  if (!item.date || !(item.leads.length || item.follows.length)) return null
  const soon = item.repeat === 'none' ? '9999-12-31' : addDays(now, 14)
  for (const start of starts(item, now, item.repeat === 'none' ? '9999-12-31' : addDays(now, horizon(item)))) {
    const l = make(start)
    if (l.priors.length || item.follows.length) return (l.priors[0]?.day || start) <= soon ? l : null
  }
  return null
}

/** Events that are on now or still to come, each once with its next date, soonest first. */
export function upcomingEvents(items: Item[], now: string): { item: Item; start: string }[] {
  return items.flatMap(item => {
    if (item.kind !== 'event' || !item.date) return []
    const span = item.endDate ? diffDays(item.date, item.endDate) : 0
    const [start] = starts(item, addDays(now, -span), item.repeat === 'none' ? '9999-12-31' : addDays(now, horizon(item)))
    return start ? [{ item, start }] : []
  }).sort((a, b) => a.start.localeCompare(b.start) || (a.item.time ?? '').localeCompare(b.item.time ?? '') || a.item.title.localeCompare(b.item.title))
}

/** To-dos and priors with a deadline after today, each once with its next open turn, soonest first. */
export function upcomingDeadlines(items: Item[], done: Set<string>, now: string): Entry[] {
  return items.flatMap(item => {
    if (!item.date) return []
    const before = item.leads.some(l => l.deadline), todo = item.kind === 'todo'
    if (!before && !(todo && item.deadline)) return []
    const start = todo ? currentTurn(item, done, now) : starts(item, now, item.repeat === 'none' ? '9999-12-31' : addDays(now, horizon(item)))[0]
    if (!start) return []
    const own: Entry[] = todo && item.deadline && start > now ? [{ id: item.id, item, day: start, start, lead: null, time: item.time, key: start, tickable: true, done: false, role: 'deadline' }] : []
    // Of something that repeats, the next turn can be a year away.
    const soon = item.repeat === 'none' ? '9999-12-31' : addDays(now, 14)
    return before ? [...own, ...priors(item, start, done).filter(e => e.role === 'deadline' && !e.done && e.day > now && e.day <= soon)] : own
  }).sort(byMoment)
}

/** The line for an item itself, on the day of one of its turns ('' for a to-do without a date). */
export const own = (item: Item, start: string, done: boolean): Entry =>
  ({ id: item.id, item, day: start, start, lead: null, time: start ? item.time : null, key: start, tickable: item.kind === 'todo', done, ...(item.deadline && start && { role: 'deadline' as const }) })
/** The turn that matters now: the open one, or else the last one there was. */
export function turnNow(item: Item, done: Set<string>, now: string): string {
  if (!item.date) return ''
  if (item.kind === 'todo') return currentTurn(item, done, now) ?? item.date
  const span = item.endDate ? diffDays(item.date, item.endDate) : 0
  return starts(item, addDays(now, -span), item.repeat === 'none' ? '9999-12-31' : addDays(now, horizon(item)))[0] ?? item.date
}
