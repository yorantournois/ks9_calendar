import { addDays, diffDays, relative } from './dates.ts'
import { leadMoment, starts } from './occurrences.ts'
import { beforeLeaving } from './trips.ts'
import type { Item, Lead, Plan } from './types.ts'
import { clockIn, HOME_ZONE, moment } from './zones.ts'

/**
 * A reminder is a number of minutes before something starts. Without a time it counts back from midnight, so that a
 * number below zero is a time on the day itself: -540 is 09:00, and 240 is 20:00 the evening before.
 */
export const MOST = 28 * 1440
export const NEW_TIMED = 30, NEW_DAY = -540
export const cleanRemind = (v: unknown): number | null => (Number.isInteger(v) && (v as number) > -1440 && (v as number) <= MOST ? (v as number) : null)

/** The day and clock time on which it goes off. */
export function goesOff(day: string, time: string | null, remind: number): { day: string; time: string } {
  if (time) return clockIn(HOME_ZONE, moment(day, time, HOME_ZONE) - remind * 6e4)
  const shift = Math.floor(-remind / 1440), left = -remind - shift * 1440
  return { day: addDays(day, shift), time: `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}` }
}
const atOf = (day: string, time: string | null, remind: number) => { const g = goesOff(day, time, remind); return moment(g.day, g.time, HOME_ZONE) }

/** key names one reminder of one turn, with its moment: change anything about when it is, and it is another reminder. */
export type Due = { key: string; at: number; item: Item; lead: Lead | null; day: string; time: string | null; plan?: Plan | null }
/** The reminders after `from`, up to and including `to`. Nothing that is already done. */
export function dueBetween(items: Item[], done: Set<string>, from: number, to: number): Due[] {
  const out: Due[] = [], first = clockIn(HOME_ZONE, from).day, last = clockIn(HOME_ZONE, to).day
  for (const item of items) {
    if (!item.date) continue
    const parts: { lead: Lead | null; remind: number; ahead: number }[] = [
      ...(item.remind != null ? [{ lead: null, remind: item.remind, ahead: 0 }] : []),
      // Leaving can be a day earlier or later than the trip itself.
      ...item.leads.flatMap(l => (l.travel != null ? [{ lead: l, remind: l.travel + 2880, ahead: l.amount }] : l.remind != null && l.unit !== 'none' ? [{ lead: l, remind: l.remind, ahead: l.unit === 'days' ? l.amount : Math.ceil(l.amount / 24) }] : [])),
    ]
    for (const { lead, remind, ahead } of parts) for (const start of starts(item, addDays(first, -1), addDays(last, ahead + Math.ceil(Math.max(0, remind) / 1440) + 1))) {
      if (item.kind === 'todo' && done.has(`${item.id}#${start}`)) continue
      if (lead && done.has(`${item.id}#${start}|${lead.id}`)) continue
      const { day, time } = lead ? leadMoment(start, item.time, lead) : { day: start, time: item.time }
      const leaving = lead?.travel != null ? beforeLeaving(item, lead.travel) : null, at = leaving ? leaving.at : atOf(day, time, remind)
      if (at > from && at <= to) out.push({ key: [item.id, start, lead?.id ?? '', at].join('|'), at, item, lead, day, time, ...(leaving && { plan: leaving.plan }) })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}
export const keyParts = (key: string) => { const [itemId, start, leadId, at] = key.split('|'); return { itemId, start, leadId, at: Number(at) } }

/** What the phone shows. */
export function wording({ item, lead, day, time, at, plan }: Due): { title: string; body: string } {
  if (plan) return { title: lead!.text || `Get ready for ${item.title}`, body: `${plan.title} leaves ${relative(plan.date, clockIn(plan.zone, at).day).toLowerCase()} at ${plan.time}` }
  const now = clockIn(HOME_ZONE, at).day, when = `${relative(day, now)}${time ? ` at ${time}` : ''}`, deadline = lead ? lead.deadline : item.deadline
  const where = ((lead ? lead.place : item.place) ?? '').replace(/https?:\/\/\S+/g, '').trim()
  return { title: lead ? lead.text || `Get ready for ${item.title}` : item.title, body: [deadline ? `Deadline ${/^(Today|Tomorrow)/.test(when) ? when.toLowerCase() : when}` : when, lead && `for ${item.title}`, where].filter(Boolean).join(', ') }
}
/** "30 minutes before", "1 day before", "at the time itself"; without a time "at 09:00 on the day". */
export function said(remind: number, timed: boolean): string {
  if (!timed) { const g = goesOff('2027-01-10', null, remind), back = diffDays(g.day, '2027-01-10'); return `at ${g.time} ${back === 0 ? 'on the day' : back === 1 ? 'the day before' : `${back} days before`}` }
  if (remind <= 0) return 'at the time itself'
  const [n, unit] = remind % 1440 === 0 ? [remind / 1440, 'day'] : remind % 60 === 0 ? [remind / 60, 'hour'] : [remind, 'minute']
  return `${n} ${unit}${n === 1 ? '' : 's'} before`
}
