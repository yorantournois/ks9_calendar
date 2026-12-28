import { addDays, diffDays, isDate } from './dates.ts'
import { tidy } from './repeat.ts'
import { STATUSES, type Item, type Lead, type ListKind, type Tag } from './types.ts'

/** Colours for to-do categories. Red is left out: it always means an event. Teal and orange are Su and Yoran. */
export const COLORS = ['blue', 'green', 'purple', 'lime', 'pink', 'sand']
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
export const MAX_LEADS = 20
export const isLeadId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export class Invalid extends Error {}

export function cleanItem(v: any): Item {
  if (!isId(v?.id)) throw new Invalid('This item has no valid id.')
  const title = text(v.title, 200)
  if (!title) throw new Invalid('Give it a name first.')
  const kind = v.kind === 'event' ? 'event' : 'todo'
  const picked = isDate(v.date) ? v.date : null
  const pattern = picked && v.repeat && v.repeat !== 'none' ? tidy(picked, String(v.repeat)) : null
  if (picked && v.repeat && v.repeat !== 'none' && !pattern) throw new Invalid('Fill in how often it repeats, like every 6 weeks.')
  const date = pattern?.date ?? picked
  if (kind === 'event' && !date) throw new Invalid('An event needs a date.')
  const event = kind === 'event'
  const endDate = event && isDate(v.endDate) && v.endDate > picked! ? addDays(v.endDate, diffDays(picked!, date!)) : null
  if (endDate && (Date.parse(endDate) - Date.parse(date!)) / 864e5 > 90) throw new Invalid('An event can last 90 days at most.')
  const time = date && isTime(v.time) ? v.time : null
  const endTime = event && time && isTime(v.endTime) ? v.endTime : null
  if (endTime && !endDate && endTime <= time!) throw new Invalid('The end time must be after the start time.')
  const leads = new Map<string, Lead>()
  if (Array.isArray(v.leads)) for (const l of v.leads.slice(0, MAX_LEADS)) {
    if (!isLeadId(l?.id)) throw new Invalid('This prior has no valid id.')
    const unit: Lead['unit'] = l.unit === 'hours' || l.unit === 'none' ? l.unit : 'days'
    if (unit !== 'none' && !date) throw new Invalid('This prior counts back from a date. Pick a date, or set the prior to any time.')
    if (unit !== 'none' && (!Number.isInteger(l.amount) || l.amount < 1 || l.amount > (unit === 'hours' ? 720 : 365)))
      throw new Invalid(unit === 'hours' ? 'A prior can be 1 to 720 hours before.' : 'A prior can be 1 to 365 days before.')
    leads.set(l.id, { id: l.id, text: text(l.text, 200), amount: unit === 'none' ? 0 : l.amount, unit, personId: isId(l.personId) ? l.personId : null })
  }
  const deadline = !event && !!date && v.deadline === true
  const shifted = deadline && isDate(v.startDate) ? addDays(v.startDate, diffDays(picked!, date!)) : null
  if (shifted && shifted > date!) throw new Invalid('The start must be before the deadline.')
  if (!event && v.deadline === true && !date) throw new Invalid('Pick a deadline first.')
  return {
    id: v.id, kind, title, notes: text(v.notes, 4000),
    categoryId: !event && isId(v.categoryId) ? v.categoryId : null, personId: isId(v.personId) ? v.personId : null,
    date, endDate, time, endTime,
    repeat: pattern?.repeat ?? 'none',
    leads: [...leads.values()],
    deadline, startDate: shifted === date ? null : shifted, status: event ? 'open' : STATUSES.find(s => s.id === v.status)?.id ?? 'open',
    skips: Array.isArray(v.skips) ? v.skips.filter(isDate).slice(-500) : [],
  }
}
export const nextColor = (tags: Tag[]) => COLORS.find(c => !tags.some(t => t.color === c)) ?? COLORS[tags.length % COLORS.length]
export function cleanList(v: any) {
  if (!isId(v?.id)) throw new Invalid('This list has no valid id.')
  const name = text(v.name, 60)
  if (!name) throw new Invalid('Give the list a name first.')
  const itemId = isId(v.itemId) ? v.itemId : null
  return { id: v.id, name, kind: (v.kind === 'checklist' ? 'checklist' : 'list') as ListKind, itemId, leadId: itemId && isLeadId(v.leadId) ? v.leadId : null }
}
export function cleanEntry(v: any) {
  const t = text(v?.text, 200)
  if (!isId(v?.id) || !t) throw new Invalid('Type something to add first.')
  return { id: v.id, text: t }
}
export function cleanTag(v: any): Tag {
  if (!isId(v?.id)) throw new Invalid('This category has no valid id.')
  const name = text(v?.name, 40)
  if (!name) throw new Invalid('Give it a name first.')
  return { id: v.id, name, color: COLORS.includes(v.color) ? v.color : 'blue' }
}
