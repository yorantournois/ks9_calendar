import { addDays, diffDays } from './dates.ts'
import type { Item, Lead } from './types.ts'

/** What has to happen before every trip. days: how long before, when there is plenty of time. near: these keep their own day. */
type Usual = { id: string; text: string; days: number; near?: true; lead?: Partial<Lead>; list?: { name: string; entries: string[] } }
export const USUAL: Usual[] = [
  { id: 'research', text: 'Research the destination', days: 56, lead: { notes: 'Tips for the country, where to go, what to skip' } },
  { id: 'visa', text: 'Check if we need a visa', days: 56 },
  { id: 'tickets', text: 'Figure out plane tickets', days: 49 },
  { id: 'stays', text: 'Figure out stays', days: 42 },
  { id: 'activities', text: 'Figure out activities', days: 21 },
  { id: 'restaurants', text: 'Book restaurants', days: 14 },
  { id: 'prep', text: 'Prepare the trip', days: 1, near: true, lead: { run: 1, notes: 'Pack with the Holiday checklist, check in and save the tickets' } },
  { id: 'final', text: 'Final check before leaving', days: 0, near: true, lead: { deadline: undefined, travel: 240 }, list: { name: 'Final check', entries: ['Passports', 'Tickets and bookings', 'Wallet and cash', 'Phones and chargers', 'Medicines', 'Keys', 'Windows, lights and heating'] } },
]
export type Planned = Usual & { amount: number }
/** With less than nine weeks to go they move closer together, so that nothing starts out late. What no longer fits is left out. */
export function usualFor(date: string, now: string): Planned[] {
  const left = diffDays(now, date)
  return USUAL.flatMap(u => {
    const amount = u.near ? u.days : Math.max(2, Math.min(u.days, Math.round((u.days * left) / 63)))
    return amount <= left ? [{ ...u, amount }] : []
  })
}
/** The days someone picked instead of the usual ones, by id. One that cannot be, after the trip begins or in the past, comes back in wrong. */
export function onDays(planned: Planned[], picked: Record<string, string>, date: string, now: string): { planned: Planned[]; wrong: Set<string>; first: string } {
  const first = diffDays(now, date) > 365 ? addDays(date, -365) : now, wrong = new Set<string>()
  return { first, wrong, planned: planned.map(u => {
    const day = picked[u.id]
    if (!day) return u
    if (day < first || day > date) { wrong.add(u.id); return u }
    return { ...u, amount: diffDays(day, date) }
  }) }
}
/** The prior itself. Its start falls away when that would be before today. */
export const leadOf = (u: Planned, id: string, left: number): Lead => {
  const lead: Lead = { id, text: u.text, amount: u.amount, unit: 'days', personId: null, deadline: true, ...u.lead }
  if (lead.run && lead.amount + lead.run > left) delete lead.run
  return lead
}
/** Which of them a trip already has, also under a slightly changed name. */
export const missing = (trip: Item, planned: Planned[]) => planned.filter(u => !trip.leads.some(l => l.text.trim().toLowerCase() === u.text.toLowerCase()))
