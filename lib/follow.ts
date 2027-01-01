import { addDays, diffDays } from './dates.ts'
import { leadMoment, starts } from './occurrences.ts'
import type { Follow, Item } from './types.ts'

export type Moment = { day: string; time: string | null }
const PICK = 'Pick a date: '

/** The item a posterior becomes. One that has to be asked about is a to-do to pick a date, so that it cannot get lost. */
export function spawn(parent: Item, f: Follow, at: Moment, id: string): Item {
  const ask = f.when === 'ask' || (f.kind === 'event' && f.when === 'none')
  const due = ask || f.when === 'none' ? { day: '', time: null } : leadMoment(at.day, at.time, { amount: -f.amount, unit: f.when as 'hours' | 'days' })
  const kind = ask ? 'todo' : f.kind
  const name = f.text || `After ${parent.title}`
  return {
    id, kind, title: (ask ? PICK + name : name).slice(0, 200), notes: f.rest?.notes ?? '', place: f.rest?.place ?? '', extras: f.rest?.extras ?? [],
    categoryId: kind === 'event' ? null : f.rest?.categoryId ?? parent.categoryId, personId: f.personId ?? parent.personId, only: parent.only ?? null, projectId: (ask || f.kind === 'todo') && parent.kind === 'todo' ? parent.projectId ?? null : null,
    date: due.day || null, endDate: null, time: due.time, endTime: null, repeat: 'none', skips: [],
    type: f.kind === 'event' ? f.rest?.type ?? null : null, leads: f.rest?.leads ?? [], follows: f.rest?.follows ?? [], awaiting: ask ? f.kind : null, deadline: false, startDate: null, status: 'open',
  }
}
/** The form for an item that still needs its details: already what it is going to be, under its own name. */
export const picked = (i: Item): Item => ({ ...i, kind: i.awaiting ?? i.kind, awaiting: null, title: i.title.startsWith(PICK) ? i.title.slice(PICK.length) : i.title, categoryId: i.awaiting === 'event' ? null : i.categoryId })

/** Posteriors of events that are over and have not started yet. An event has no tick, so the day itself decides. */
export function dueFollows(item: Item, done: Set<string>, today: string): { key: string; follow: Follow; at: Moment }[] {
  if (item.kind !== 'event' || !item.date || !item.follows.length) return []
  const span = item.endDate ? diffDays(item.date, item.endDate) : 0
  // A one-time event waits for as long as nobody looks; a repeating one does not dig up old turns.
  const from = item.repeat === 'none' ? item.date : addDays(today, -span - 8)
  return starts(item, from, today).flatMap(start => {
    const last = addDays(start, span)
    return item.follows.filter(f => last >= f.since && (f.when === 'hours' ? last : addDays(last, 1)) <= today && !done.has(`${item.id}#${start}|${f.id}`))
      .map(follow => ({ key: `${start}|${follow.id}`, follow, at: { day: last, time: item.endTime ?? item.time } }))
  })
}
