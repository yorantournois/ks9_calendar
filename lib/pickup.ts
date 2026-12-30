import { diffDays } from './dates.ts'
import { endsAt, startsAt } from './trips.ts'
import type { Item, Lead, Plan } from './types.ts'

/** A shuttle or someone who picks you up: they want to know your flight, to see when it lands. */
export const isPickup = (p: Plan) => p.kind === 'travel' && p.leg?.by === 'shuttle' && !p.idea && !p.rough

/** The flight a pickup belongs to: the one it was made next to, or else the nearest one just before or after it. */
export function flightFor(p: Plan, plans: Plan[]): { flight: Plan; landing: boolean } | null {
  const flights = plans.filter(f => f.kind === 'travel' && f.leg?.by === 'flight' && !f.idea), [x, y] = (p.step ?? '').split('>')
  const from = flights.find(f => f.id === x), to = flights.find(f => f.id === y)
  if (from) return { flight: from, landing: true }
  if (to) return { flight: to, landing: false }
  const near = flights.flatMap(f => {
    const landed = f.endDate ?? f.date
    if (!p.time) return landed === p.date ? [{ flight: f, landing: true, wait: 0 }] : f.date === p.date ? [{ flight: f, landing: false, wait: 1 }] : []
    const after = startsAt(p) - endsAt(f), before = startsAt(f) - startsAt(p)
    return after >= 0 && after < 432e5 ? [{ flight: f, landing: true, wait: after }] : before >= 0 && before < 432e5 ? [{ flight: f, landing: false, wait: before }] : []
  }).sort((a, b) => a.wait - b.wait)[0]
  return near ? { flight: near.flight, landing: near.landing } : null
}
export const tellId = (planId: string) => `t${planId}`.slice(0, 12)
const tellText = (p: Plan) => `Send our flight number to ${/^shuttle/i.test(p.title) ? `the s${p.title.slice(1)}` : p.title}`.slice(0, 200)

/**
 * The to-dos before the trip after a pickup was saved or deleted, or null when nothing changes. A new pickup gets one, two
 * days before leaving. One that was removed by hand does not come back, and a name someone changed stays.
 */
export function tellLeads(trip: Item, planId: string, plan: Plan | null, now: string): Lead[] | null {
  const id = tellId(planId), old = (trip.plans ?? []).find(p => p.id === planId), has = trip.leads.find(l => l.id === id), left = diffDays(now, trip.date!)
  // Between two hotels there is no flight to tell them about.
  const wants = !!plan && isPickup(plan) && (!plan.step || !!flightFor(plan, trip.plans ?? []))
  if (!wants) return has ? trip.leads.filter(l => l.id !== id) : null
  if (has) return old && has.text === tellText(old) && has.text !== tellText(plan) ? trip.leads.map(l => (l.id === id ? { ...l, text: tellText(plan) } : l)) : null
  if ((old && isPickup(old)) || left < 0) return null
  return [...trip.leads, { id, text: tellText(plan), amount: Math.min(2, left), unit: 'days', personId: plan.personId, deadline: true }]
}
