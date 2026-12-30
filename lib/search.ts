import { addDays } from './dates.ts'
import { settled } from './pause.ts'
import { priors, turnNow } from './occurrences.ts'
import type { Data, Extra, Item, List } from './types.ts'

/** Something that was found. where says in which other words than its name; leadId when it is a prior of the item. */
export type Hit = { item: Item; start: string; leadId: string | null; done: boolean; where: string; day: string }
export type Found = { open: Hit[]; done: Hit[]; lists: { list: List; entries: string[] }[] }

/** Without capitals and accents, so that "cafe" finds "Café". */
const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export const wordsOf = (query: string) => plain(query).split(/\s+/).filter(Boolean)
const details = (extras: Extra[] = []) => extras.map(x => [x.label, x.text].filter(Boolean).join(': ')).filter(Boolean).map(t => ['Details', t] as const)

/** A bit of text around the first word that was found. */
function piece(text: string, words: string[]) {
  const one = text.replace(/\s+/g, ' ').trim(), at = Math.max(0, Math.min(...words.map(w => plain(one).indexOf(w)).filter(i => i >= 0)))
  const from = at > 24 ? one.indexOf(' ', at - 20) + 1 : 0
  return `${from > 0 ? '…' : ''}${one.slice(from, from + 70).trim()}${one.length > from + 70 ? '…' : ''}`
}
/** null when it does not fit; '' when the name says it all, otherwise where the rest was found. */
function match(words: string[], name: string, more: readonly (readonly [string, string])[]): string | null {
  const title = plain(name), all = [title, ...more.map(m => plain(m[1]))].join('\n')
  if (!words.every(w => all.includes(w))) return null
  const left = words.filter(w => !title.includes(w)), hit = left.length ? more.find(m => plain(m[1]).includes(left[0])) : undefined
  return hit ? `${hit[0]}: ${piece(hit[1], left)}` : ''
}

/** Looks through everything: names, notes, locations, details, priors, posteriors and lists, and also what is done but still kept. */
export function search(data: Data, now: string, query: string): Found {
  const words = wordsOf(query), found: Found = { open: [], done: [], lists: [] }
  if (!words.length) return found
  const done = settled(data.items, data.done, now)
  for (const item of data.items) {
    // Pick-up days go on for a year; the coming weeks are enough.
    if (item.synced && item.date! > addDays(now, 14)) continue
    const start = turnNow(item, done, now), over = item.kind === 'todo' ? done.has(`${item.id}#${start}`) : !!start && (item.repeat === 'none') && (item.endDate ?? start) < now
    const where = match(words, item.title, [['Notes', item.notes], ['Location', item.place], ...details(item.extras), ...item.follows.map(f => ['Posterior', f.text] as const),
      ...(item.plans ?? []).flatMap(p => [['Plan', [p.title, p.leg?.number, p.place, p.notes].filter(Boolean).join(', ')] as const, ...details(p.extras).map(d => ['Plan', `${p.title}, ${d[1]}`] as const)])])
    if (where !== null) found[over ? 'done' : 'open'].push({ item, start, leadId: null, done: over, where, day: start })
    for (const e of priors(item, start, item.kind === 'todo' ? new Set([...done].filter(k => k !== `${item.id}#${start}`)) : done)) {
      const l = e.lead!, why = match(words, l.text || `Get ready for ${item.title}`, [['Notes', l.notes ?? ''], ['Location', l.place ?? ''], ...details(l.extras)])
      // Once its parent is over, a prior no longer matters.
      if (why !== null && !(over && !e.done)) found[e.done ? 'done' : 'open'].push({ item, start, leadId: l.id, done: e.done, where: why, day: e.day })
    }
  }
  const order = (a: Hit, b: Hit) => Number(!!a.where) - Number(!!b.where) || (a.day || '9999').localeCompare(b.day || '9999') || a.item.title.localeCompare(b.item.title)
  found.open.sort(order); found.done.sort((a, b) => b.day.localeCompare(a.day))
  for (const list of data.lists) {
    const entries = list.entries.map(e => e.text).filter(t => words.every(w => plain(t).includes(w)))
    if (entries.length || words.every(w => plain(list.name).includes(w))) found.lists.push({ list, entries })
  }
  return found
}
