import { isDate } from './dates.ts'
import type { Item, Lead, Repeat, Tag } from './types.ts'

export const COLORS = ['blue', 'red', 'green', 'purple', 'orange', 'teal', 'pink', 'grey']
const REPEATS = ['none', 'daily', 'weekly', 'biweekly', 'monthly', 'yearly']
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export class Invalid extends Error {}

export function cleanItem(v: any): Item {
  if (!isId(v?.id)) throw new Invalid('This item has no valid id.')
  const title = text(v.title, 200)
  if (!title) throw new Invalid('Give it a name first.')
  const kind = v.kind === 'event' ? 'event' : 'todo'
  const date = isDate(v.date) ? v.date : null
  if (kind === 'event' && !date) throw new Invalid('An event needs a date.')
  const event = kind === 'event'
  const endDate = event && isDate(v.endDate) && v.endDate > date! ? v.endDate : null
  if (endDate && (Date.parse(endDate) - Date.parse(date!)) / 864e5 > 90) throw new Invalid('An event can last 90 days at most.')
  const time = date && isTime(v.time) ? v.time : null
  const endTime = event && time && isTime(v.endTime) ? v.endTime : null
  if (endTime && !endDate && endTime <= time!) throw new Invalid('The end time must be after the start time.')
  const days = new Map<number, Lead>()
  if (event && Array.isArray(v.leads)) for (const l of v.leads.slice(0, 10))
    if (Number.isInteger(l?.days) && l.days >= 1 && l.days <= 365) days.set(l.days, { days: l.days, text: text(l.text, 200) })
  return {
    id: v.id, kind, title, notes: text(v.notes, 4000),
    categoryId: isId(v.categoryId) ? v.categoryId : null, personId: isId(v.personId) ? v.personId : null,
    date, endDate, time, endTime,
    repeat: date && REPEATS.includes(v.repeat) ? (v.repeat as Repeat) : 'none',
    leads: [...days.values()].sort((a, b) => b.days - a.days),
    skips: Array.isArray(v.skips) ? v.skips.filter(isDate).slice(-500) : [],
  }
}
export const nextColor = (tags: Tag[]) => COLORS.find(c => !tags.some(t => t.color === c)) ?? COLORS[tags.length % COLORS.length]
export function cleanTag(v: any): Tag {
  if (!isId(v?.id)) throw new Invalid('This category has no valid id.')
  const name = text(v?.name, 40)
  if (!name) throw new Invalid('Give it a name first.')
  return { id: v.id, name, color: COLORS.includes(v.color) ? v.color : 'blue' }
}
