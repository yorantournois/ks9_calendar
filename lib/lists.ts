import { addDays } from './dates.ts'
import { currentTurn, horizon, starts } from './occurrences.ts'
import { PACKING } from './packing.ts'
import { isTrip } from './trips.ts'
import type { Data, Item, List, ListEntry } from './types.ts'

/** Closes or reopens lists after a tick. Ticking a parent also closes the lists of its priors, since those go away with it. Lists of its posteriors (after) are left alone. */
export function tickLists(lists: List[], itemId: string, key: string, done: boolean, after: string[] = []): List[] {
  const lead = key.split('|')[1]
  return lists.map(l => {
    if (l.itemId !== itemId) return l
    if (done) return l.closedKey === null && (lead ? l.leadId === lead : !after.includes(l.leadId ?? '')) ? { ...l, closedKey: key } : l
    return l.closedKey === key ? { ...l, closedKey: null, entries: l.entries.map(e => ({ ...e, late: false })) } : l
  })
}
/** What the end of the day does to closed lists. The server does the same in SQL. */
export function endOfDay(lists: List[], items: Item[]): List[] {
  return lists.flatMap(l => {
    if (l.closedKey === null) return [l]
    const repeats = items.some(i => i.id === l.itemId && i.repeat !== 'none')
    if (l.kind === 'checklist') return [{ ...l, closedKey: null, ...(!repeats && { itemId: null, leadId: null }), entries: l.entries.map(e => ({ ...e, checked: false, late: false })) }]
    const entries = l.entries.filter(e => e.late).map(e => ({ ...e, late: false }))
    if (repeats) return [{ ...l, closedKey: null, entries }]
    return entries.length ? [{ ...l, itemId: null, leadId: null, closedKey: null, entries }] : []
  })
}
export const openEntries = (l: List) => l.entries.filter(e => !e.checked && (l.closedKey === null || e.late || l.kind === 'checklist'))

/** The turn a linked list is for: the first one that is still to be done. null when there is none, '' without a date. */
export function listTurn(item: Item, leadId: string | null, done: Set<string>, now: string): string | null {
  if (!item.date) return done.has(item.id + '#') || (leadId && done.has(`${item.id}#|${leadId}`)) ? null : ''
  const from = item.kind === 'todo' ? currentTurn(item, done, now) : now
  if (!from) return null
  const key = (s: string) => `${item.id}#${s}${leadId ? '|' + leadId : ''}`
  return starts(item, from, item.repeat === 'none' ? '9999-12-31' : addDays(from, horizon(item))).find(s => !done.has(key(s)) && !done.has(`${item.id}#${s}`)) ?? null
}
/** The holiday checklist goes with every trip that is not over yet. */
export const forTrip = (l: List, item: Item, leadId: string | null, now: string) => l.id === PACKING && !leadId && isTrip(item) && (item.endDate ?? item.date!) >= now
/** The lists to show with one line of the calendar or to-do list. */
export const listsFor = (data: Data, done: Set<string>, now: string, item: Item, leadId: string | null, start: string) =>
  data.lists.filter(l => forTrip(l, item, leadId, now) || l.itemId === item.id && l.leadId === leadId &&
    (l.closedKey === start + (leadId ? '|' + leadId : '') || listTurn(item, leadId, done, now) === start))
/** Puts these entries in this order, in the places they had together. The others stay where they are. */
export function reorder(entries: ListEntry[], ids: string[]): ListEntry[] {
  const moved = [...new Set(ids)].flatMap(id => entries.find(e => e.id === id) ?? []), mine = new Set(moved)
  let n = 0
  return entries.map(e => (mine.has(e) ? moved[n++] : e))
}
