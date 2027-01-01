import { HOME_ZONE, isZone, moment } from './zones.ts'
import { canRestart } from './late.ts'
import { cleanRemind } from './remind.ts'
import { addDays, diffDays, isDate } from './dates.ts'
import { tidy } from './repeat.ts'
import { MAX_FILE, TYPES } from './files.ts'
import { LEG_KINDS, STATUSES, type Leg, type Category, type EventType, type Extra, type Follow, type Item, type Lead, type ListKind, type Plan, type Spot, type Tag } from './types.ts'

/** Colours for to-do categories. Red is left out: it always means an event. Teal and orange are Su and Yoran. */
/** What a category can have. Green is not in it, that is for trips; red is for events, teal and orange are the two of you. */
export const COLORS = ['blue', 'brown', 'purple', 'lime', 'pink', 'sand']
export const isId = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)
export const MAX_LEADS = 20
export const isLeadId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export class Invalid extends Error {}

/** What a prior has beyond the basics. Left out when empty, so that most priors stay small. */
function leadExtras(l: any, unit: Lead['unit']): Partial<Lead> {
  const notes = text(l.notes, 4000), extras = cleanExtras(l.extras), status = STATUSES.find(s => s.id === l.status)?.id, deadline = l.deadline === true && unit !== 'none'
  return {
    ...(deadline && { deadline: true as const }), ...(deadline && Number.isInteger(l.run) && l.run >= 1 && l.run <= 365 && { run: l.run }),
    ...(unit === 'days' && isTime(l.time) && { time: l.time }), ...(isId(l.categoryId) && { categoryId: l.categoryId }),
    ...(status && status !== 'open' && { status }), ...(notes && { notes }), ...(extras.length > 0 && { extras }), ...(unit === 'days' && Number.isInteger(l.travel) && l.travel >= 0 && l.travel <= 2880 ? { travel: l.travel } : unit !== 'none' && cleanRemind(l.remind) !== null && { remind: cleanRemind(l.remind)! }),
  }
}
function cleanLeads(v: any, date: string | null): Lead[] {
  const leads = new Map<string, Lead>()
  if (Array.isArray(v)) for (const l of v.slice(0, MAX_LEADS)) {
    if (!isLeadId(l?.id)) throw new Invalid('This prior has no valid id.')
    const unit: Lead['unit'] = l.unit === 'hours' || l.unit === 'none' ? l.unit : 'days'
    if (unit !== 'none' && !date) throw new Invalid('This prior counts back from a date. Pick a date, or set the prior to any time.')
    if (unit !== 'none' && (!Number.isInteger(l.amount) || l.amount < (unit === 'hours' ? 1 : 0) || l.amount > (unit === 'hours' ? 720 : 365)))
      throw new Invalid(unit === 'hours' ? 'A prior can be 1 to 720 hours before.' : 'A prior can be 0 to 365 days before.')
    leads.set(l.id, { id: l.id, text: text(l.text, 200), amount: unit === 'none' ? 0 : l.amount, unit, personId: isId(l.personId) ? l.personId : null, ...(text(l.place, 1000) && { place: text(l.place, 1000) }), ...leadExtras(l, unit) })
  }
  return [...leads.values()]
}
export const MAX_EXTRAS = 10
/** A name or a text is enough; only lines that were left completely empty are dropped. */
export function cleanExtras(v: any): Extra[] {
  const extras = new Map<string, Extra>()
  if (Array.isArray(v)) for (const x of v) {
    if (!isId(x?.id)) throw new Invalid('This detail has no valid id.')
    const file = x.file ? { type: String(x.file.type), size: Number(x.file.size) } : null
    if (file && (!TYPES.includes(file.type) || !Number.isInteger(file.size) || file.size < 1 || file.size > MAX_FILE)) throw new Invalid('This file cannot be used.')
    const extra = { id: x.id, label: text(x.label, 80), text: file ? '' : text(x.text, 4000), file }
    if (file || extra.text || extra.label) extras.set(x.id, extra)
  }
  if (extras.size > MAX_EXTRAS) throw new Invalid(`There is room for ${MAX_EXTRAS} details at most.`)
  return [...extras.values()]
}
/** How many steps can follow each other in one chain. */
export const MAX_STEPS = 10
export function cleanFollows(v: any, depth = 0): Follow[] {
  if (depth >= MAX_STEPS && Array.isArray(v) && v.length) throw new Invalid(`A chain can have ${MAX_STEPS} steps at most.`)
  const follows = new Map<string, Follow>()
  if (Array.isArray(v)) for (const f of v.slice(0, MAX_LEADS)) {
    if (!isLeadId(f?.id)) throw new Invalid('This posterior has no valid id.')
    const kind = f.kind === 'event' ? 'event' : 'todo'
    const when: Follow['when'] = f.when === 'hours' || f.when === 'days' || (f.when === 'none' && kind === 'todo') ? f.when : 'ask'
    const counted = when === 'hours' || when === 'days'
    if (counted && (!Number.isInteger(f.amount) || f.amount < 1 || f.amount > (when === 'hours' ? 720 : 365)))
      throw new Invalid(when === 'hours' ? 'A posterior can be 1 to 720 hours after.' : 'A posterior can be 1 to 365 days after.')
    if (!isDate(f.since)) throw new Invalid('This posterior has no valid day.')
    follows.set(f.id, {
      id: f.id, kind, text: text(f.text, 200), personId: isId(f.personId) ? f.personId : null, when, amount: counted ? f.amount : 0, since: f.since,
      // What it brought along still counts from the date it is going to get, so that is not checked here.
      ...(f.rest && { rest: { notes: text(f.rest.notes, 4000), place: text(f.rest.place, 1000), extras: cleanExtras(f.rest.extras), ...(kind === 'event' && cleanType(f.rest.type) && { type: cleanType(f.rest.type) }), categoryId: isId(f.rest.categoryId) ? f.rest.categoryId : null, leads: cleanLeads(f.rest.leads, 'later'), follows: cleanFollows(f.rest.follows, depth + 1) } }),
    })
  }
  return [...follows.values()]
}

const cleanType = (v: unknown): EventType | null => (v === 'birthday' || v === 'holiday' ? v : null)
export function cleanItem(v: any): Item {
  if (!isId(v?.id)) throw new Invalid('This item has no valid id.')
  const title = text(v.title, 200)
  if (!title) throw new Invalid('Give it a name first.')
  const kind = v.kind === 'event' ? 'event' : 'todo'
  const picked = isDate(v.date) ? v.date : null
  // Something that waits for its date is still a to-do, but already knows what it is going to be.
  const type = kind === 'event' || v.awaiting === 'event' ? cleanType(v.type) : null
  const repeat = kind !== 'event' || !type ? v.repeat : type === 'birthday' ? 'yearly' : 'none'
  const pattern = picked && repeat && repeat !== 'none' ? tidy(picked, String(repeat)) : null
  if (picked && repeat && repeat !== 'none' && !pattern) throw new Invalid('Fill in how often it repeats, like every 6 weeks.')
  const date = pattern?.date ?? picked
  if (kind === 'event' && !date) throw new Invalid('An event needs a date.')
  const event = kind === 'event'
  const endDate = event && type !== 'birthday' && isDate(v.endDate) && v.endDate > picked! ? addDays(v.endDate, diffDays(picked!, date!)) : null
  if (endDate && (Date.parse(endDate) - Date.parse(date!)) / 864e5 > 90) throw new Invalid('An event can last 90 days at most.')
  const time = date && isTime(v.time) ? v.time : null
  const endTime = event && time && isTime(v.endTime) ? v.endTime : null
  if (endTime && !endDate && endTime <= time!) throw new Invalid('The end time must be after the start time.')
  const deadline = !event && !!date && v.deadline === true
  const shifted = deadline && isDate(v.startDate) ? addDays(v.startDate, diffDays(picked!, date!)) : null
  if (shifted && shifted > date!) throw new Invalid('The start must be before the deadline.')
  if (!event && v.deadline === true && !date) throw new Invalid('Pick a deadline first.')
  const until = pattern && type !== 'birthday' && isDate(v.until) ? v.until : null
  if (until && until < date!) throw new Invalid('The repeat ends before it starts.')
  return {
    id: v.id, kind, title, notes: text(v.notes, 4000), place: text(v.place, 1000), extras: cleanExtras(v.extras),
    categoryId: !event && isId(v.categoryId) ? v.categoryId : null, personId: isId(v.personId) ? v.personId : null,
    date, endDate, time, endTime,
    repeat: pattern?.repeat ?? 'none', until, restart: !event && !!pattern && canRestart(pattern.repeat) && v.restart === true, pause: !event && !!pattern && v.pause === true,
    remind: date ? cleanRemind(v.remind) : null,
    leads: cleanLeads(v.leads, date), follows: cleanFollows(v.follows), awaiting: !event && (v.awaiting === 'event' || v.awaiting === 'todo') ? v.awaiting : null,
    deadline, startDate: shifted === date ? null : shifted, status: event ? 'open' : STATUSES.find(s => s.id === v.status)?.id ?? 'open',
    type, partyOf: event && !type && isId(v.partyOf) ? v.partyOf : null,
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
export function cleanProject(v: any) {
  if (!isId(v?.id)) throw new Invalid('This project has no valid id.')
  const name = text(v.name, 60)
  if (!name) throw new Invalid('Give the project a name first.')
  return { id: v.id as string, name, categoryId: isId(v.categoryId) ? v.categoryId as string : null, until: isDate(v.until) ? v.until as string : null, finished: !!v.finished }
}
export const MAX_PLANS = 100
function cleanLeg(v: any): Leg {
  const by = LEG_KINDS.find(k => k === v?.by) ?? 'other', code = (x: unknown) => { const t = text(x, 60); return by === 'flight' && t.length === 3 ? t.toUpperCase() : t }
  return { by, number: text(v?.number, 20), from: code(v?.from), to: code(v?.to), checkIn: isTime(v?.checkIn) ? v.checkIn : null, terminal: text(v?.terminal, 20), spot: text(v?.spot, 20), toTerminal: text(v?.toTerminal, 20), seat: text(v?.seat, 40) }
}
/** The loose notes of a whole trip may be longer than the rest. */
export const MAX_PAGE = 20_000
export function cleanPlan(v: any): Plan {
  if (!isLeadId(v?.id)) throw new Invalid('This plan has no valid id.')
  const kind = v.kind === 'travel' || v.kind === 'stay' || v.kind === 'other' ? v.kind : 'activity', title = text(v.title, 200)
  if (!title) throw new Invalid('Give it a name first.')
  if (!isDate(v.date)) throw new Invalid('Pick a date first.')
  if (kind === 'other') return { id: v.id, kind, title, date: v.date, time: null, zone: HOME_ZONE, endDate: null, endTime: null, endZone: HOME_ZONE, place: '', toPlace: '', notes: text(v.notes, v.id === 'page' ? MAX_PAGE : 4000), personId: isId(v.personId) ? v.personId : null, extras: cleanExtras(v.extras), leg: null }
  const idea = v.idea === true
  // An idea has no moment yet. Its date only holds the place until it is locked in.
  if (idea) v = { ...v, time: null, endTime: null, endDate: kind === 'stay' ? addDays(v.date, 1) : null, step: undefined }
  const zone = isZone(v.zone) ? v.zone : HOME_ZONE, endZone = kind === 'travel' && isZone(v.endZone) ? v.endZone : zone
  const endDate = kind !== 'activity' && isDate(v.endDate) && v.endDate !== v.date ? v.endDate : null
  if (kind === 'stay' && (!endDate || endDate < v.date)) throw new Invalid('The check-out must be after the check-in.')
  const time = isTime(v.time) ? v.time : null, endTime = isTime(v.endTime) ? v.endTime : null
  const at = (d: string, t: string | null, z: string) => moment(d, t ?? '12:00', z)
  if ((kind === 'travel' || (time && endTime)) && (time && endTime ? at(endDate ?? v.date, endTime, endZone) <= at(v.date, time, zone) : !!endDate && diffDays(v.date, endDate) < -1)) throw new Invalid(kind === 'travel' ? 'This arrives before it leaves. Check the dates and time zones.' : 'This ends before it starts.')
  return { id: v.id, kind, title, date: v.date, time, zone, endDate, endTime, endZone, place: text(v.place, 1000), toPlace: text(v.toPlace, 1000), notes: text(v.notes, 4000), personId: isId(v.personId) ? v.personId : null, extras: cleanExtras(v.extras), leg: kind === 'travel' && v.leg ? cleanLeg(v.leg) : null,
    ...(kind === 'travel' && typeof v.step === 'string' && /^[a-z0-9]{1,12}>[a-z0-9]{1,12}$/.test(v.step) && { step: v.step }), ...(idea && { idea }) }
}
export function cleanEntry(v: any) {
  const t = text(v?.text, 200)
  if (!isId(v?.id) || !t) throw new Invalid('Type something to add first.')
  return { id: v.id, text: t }
}
export function cleanSpot(v: any): Spot {
  if (!isId(v?.id)) throw new Invalid('This place has no valid id.')
  const name = text(v.name, 60)
  if (!name) throw new Invalid('Give the place a name first.')
  return { id: v.id, name, place: text(v.place, 900) }
}
export function cleanTag(v: any): Tag {
  if (!isId(v?.id)) throw new Invalid('This category has no valid id.')
  const name = text(v?.name, 40)
  if (!name) throw new Invalid('Give it a name first.')
  return { id: v.id, name, color: COLORS.includes(v.color) ? v.color : v.color === 'green' ? 'brown' : 'blue' }
}
export const cleanCategory = (v: any): Category => ({ ...cleanTag(v), words: [...new Set(text(v?.words, 1000).split(/[,\n]/).map(w => w.trim()).filter(Boolean))].join(', ') })
