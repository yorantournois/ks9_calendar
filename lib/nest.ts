import { addDays, diffDays } from './dates.ts'
import { picked } from './follow.ts'
import { leadMoment, runUp } from './occurrences.ts'
import type { Follow, Item, Lead, Status } from './types.ts'
import { Invalid, MAX_LEADS } from './validate.ts'

/** How long before the parent something is, as close as a prior can say it. Without a date, or not before it: any time. */
function before(day: string, time: string | null, start: string, parentTime: string | null): Pick<Lead, 'amount' | 'unit' | 'time'> {
  if (!day || !start) return { amount: 0, unit: 'none' }
  const days = diffDays(day, start)
  if (time && parentTime && time.slice(3) === parentTime.slice(3)) {
    const hours = days * 24 + Number(parentTime.slice(0, 2)) - Number(time.slice(0, 2))
    if (hours >= 1 && hours <= 720) return { amount: hours, unit: 'hours' }
  }
  return days >= 1 && days <= 365 ? { amount: days, unit: 'days', ...(time && { time }) } : { amount: 0, unit: 'none' }
}

/** A deadline stays one, as long as there is a day to go with it. */
const due = (at: Pick<Lead, 'amount' | 'unit' | 'time'>, deadline: boolean, run = 0) => ({ ...at, ...(deadline && at.unit !== 'none' && { deadline: true as const, ...(run > 0 && { run }) }) })
/** What goes along unchanged, left out when there is nothing. */
const along = (x: { notes?: string; extras?: Lead['extras']; status?: Lead['status']; categoryId?: string | null; remind?: number | null }): Partial<Lead> =>
  ({ ...(x.notes && { notes: x.notes }), ...(x.extras?.length && { extras: x.extras }), ...(x.status && x.status !== 'open' && { status: x.status }), ...(x.categoryId && { categoryId: x.categoryId }), ...(x.remind != null && { remind: x.remind }) })

/** Something private inside something for both would show after all, and the other way around it would disappear for the other one. */
const together = (a: Item, b: Item) => { if ((a.only ?? null) !== (b.only ?? null)) throw new Invalid(`Only you can see ${a.only ? a.title : b.title}, so the two cannot go together.`) }
/**
 * Moves a to-do under another item as a prior. Its own open priors move along beside it, and it keeps everything it has.
 * start is the turn of the parent to count back from. ids tells which prior took over from what ('' is the to-do itself).
 */
export function nest(todo: Item, parent: Item, start: string, done: Set<string>, newId: () => string): { parent: Item; ids: Record<string, string> } {
  if (todo.id === parent.id) throw new Invalid('A to-do cannot be a prior of itself.')
  together(todo, parent)
  if (todo.kind !== 'todo') throw new Invalid('Only a to-do can become a prior.')
  if (todo.repeat !== 'none') throw new Invalid('A repeating to-do cannot become a prior. Set Repeat to Never first.')
  const own = `${todo.id}#${todo.date ?? ''}`
  if (done.has(own)) throw new Invalid('This to-do is already done.')
  if (todo.follows.length) throw new Invalid('A to-do with posteriors cannot become a prior. Take its posteriors out first.')
  const ids: Record<string, string> = { '': newId() }
  const moved: Lead[] = [{ id: ids[''], text: todo.title, personId: todo.personId, ...(todo.place && { place: todo.place }), ...along(todo), ...due(before(todo.date ?? '', todo.time, start, parent.time), todo.deadline, runUp(todo)) }]
  for (const l of todo.leads) {
    if (done.has(`${own}|${l.id}`)) continue
    const at = todo.date ? leadMoment(todo.date, todo.time, l) : { day: '', time: null }
    ids[l.id] = newId()
    moved.push({ id: ids[l.id], text: l.text || `Get ready for ${todo.title}`, personId: l.personId ?? todo.personId, ...(l.place && { place: l.place }), ...along({ ...l, categoryId: l.categoryId ?? todo.categoryId }), ...due(before(at.day, at.time, start, parent.time), !!l.deadline, l.run) })
  }
  const leads = [...parent.leads, ...moved]
  if (leads.length > MAX_LEADS) throw new Invalid(`${parent.title} would get more than ${MAX_LEADS} priors.`)
  return { parent: { ...parent, leads }, ids }
}

/** The way back: turns a prior into a to-do of its own, on the day it was due. The parent loses it, for every repeat. */
export function unnest(parent: Item, leadId: string, start: string, id: string): { parent: Item; todo: Item } {
  const lead = parent.leads.find(l => l.id === leadId)
  if (!lead) throw new Invalid('This prior is already gone.')
  const { day, time } = start ? leadMoment(start, parent.time, lead) : { day: '', time: null }
  return {
    parent: { ...parent, leads: parent.leads.filter(l => l.id !== leadId) },
    todo: {
      id, kind: 'todo', title: lead.text || `Get ready for ${parent.title}`.slice(0, 200), notes: lead.notes ?? '', place: lead.place ?? '', extras: lead.extras ?? [], categoryId: lead.categoryId ?? parent.categoryId, personId: lead.personId ?? parent.personId, only: parent.only ?? null,
      date: day || null, endDate: null, time, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: !!lead.deadline && !!day, startDate: lead.deadline && lead.run && day ? addDays(day, -lead.run) : null, status: lead.status ?? 'open', remind: day ? lead.remind ?? null : null,
    },
  }
}

/** Moves an item under another one as a posterior: it waits there, with everything it has but its date, until the other is done. */
export function nestAfter(item: Item, parent: Item, since: string, done: Set<string>, id: string): { parent: Item; follow: Follow } {
  if (item.id === parent.id) throw new Invalid('Something cannot come after itself.')
  together(item, parent)
  if (item.repeat !== 'none') throw new Invalid('Something that repeats cannot become a posterior. Set Repeat to Never first.')
  if (done.has(`${item.id}#${item.date ?? ''}`)) throw new Invalid('This to-do is already done.')
  if (parent.follows.length >= MAX_LEADS) throw new Invalid(`${parent.title} would get more than ${MAX_LEADS} posteriors.`)
  const leads = item.leads.filter(l => !done.has(`${item.id}#${item.date ?? ''}|${l.id}`))
  const follow: Follow = { id, kind: picked(item).kind, text: picked(item).title, personId: item.personId, when: 'ask', amount: 0, since, rest: { notes: item.notes, place: item.place, extras: item.extras, ...(item.type && { type: item.type }), categoryId: item.categoryId, leads, follows: item.follows } }
  return { parent: { ...parent, follows: [...parent.follows, follow] }, follow }
}

/** Gives one prior another status; 'open' is not kept, as that is what it is without one. */
export const withStatus = (leads: Lead[], id: string, status: Status): Lead[] =>
  leads.map(l => { if (l.id !== id) return l; const { status: _, ...rest } = l; return status === 'open' ? rest : { ...rest, status } })
