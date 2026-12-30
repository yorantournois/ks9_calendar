import { addDays, relative } from './dates.ts'
import { isTrip } from './trips.ts'
import { BOTH, PEOPLE, type Item, type Plan } from './types.ts'

/**
 * One thing somebody did. Titles are written down as they were, since what it is about can be gone later.
 * by: who did it, null when that phone never said whose it is. who: whom it is for. sub: the event or list it belongs to.
 * day and time: when it is for. The log only exists for the overview of yesterday, and to tell the other about something new.
 */
export type LogRow = { what: 'added' | 'given' | 'done' | 'skipped' | 'moved' | 'removed' | 'listed'; itemId: string; key: string; kind: 'todo' | 'event' | 'trip' | 'birthday' | 'list' | 'plan' | 'entry'; title: string; sub: string; who: string | null; day: string | null; time: string | null; by: string | null }
export type Logged = LogRow & { at: string }
export type LogDay = { day: string; rows: Logged[] }
/** What the thing was before the change, as far as the log needs it. */
export type Was = { item?: Pick<Item, 'id' | 'kind' | 'type' | 'title' | 'date' | 'time' | 'personId' | 'leads'> & { plans?: Plan[] }; list?: string }
type Change = { add: Omit<LogRow, 'by'>[]; drop: Pick<LogRow, 'what' | 'itemId' | 'key'>[] }

const kindOf = (i: Pick<Item, 'kind' | 'type' | 'date'>): LogRow['kind'] => (isTrip(i as Item) ? 'trip' : i.type === 'birthday' ? 'birthday' : i.kind)
const nameOf = (l: { text: string }, i: { title: string }) => l.text || `Get ready for ${i.title}`

/** What one request to the server means for the log. b is what was sent, and passed all checks. Most of it means nothing. */
export function changeOf(b: any, was: Was): Change {
  const add: Change['add'] = [], drop: Change['drop'] = [], none = { sub: '', day: null, time: null, who: null }
  if (b.action === 'save') {
    const i = b.item as Item, old = b.isNew ? undefined : was.item, title = i.title.trim(), id = i.id
    const base = { ...none, itemId: id, key: '', kind: kindOf(i), title, who: i.personId ?? null, day: i.date ?? null, time: i.time ?? null }
    if (b.isNew) add.push({ ...base, what: 'added' })
    else if (!old) return { add, drop }
    else {
      if ((old.date ?? null) !== base.day || (old.time ?? null) !== base.time) add.push({ ...base, what: 'moved' })
      if (base.who && base.who !== (old.personId ?? null)) add.push({ ...base, what: 'given' })
    }
    for (const l of i.leads ?? []) {
      const before = old?.leads.find(x => x.id === l.id), lead = { ...none, itemId: id, key: '|' + l.id, kind: 'todo' as const, title: nameOf(l, i), sub: title, who: l.personId ?? base.who }
      // The to-dos a new thing comes with go without saying, apart from one that is for someone else.
      if (!before && (old || (l.personId && l.personId !== base.who))) add.push({ ...lead, what: 'added' })
      else if (before && l.personId && l.personId !== before.personId) add.push({ ...lead, what: 'given' })
    }
  } else if (b.action === 'delete' && was.item) {
    drop.push({ what: 'added', itemId: b.id, key: '' })
    add.push({ ...none, what: 'removed', itemId: b.id, key: '', kind: kindOf(was.item), title: was.item.title, who: was.item.personId })
  } else if (b.action === 'tick' && was.item) {
    const leadId = String(b.key).split('|')[1], lead = was.item.leads.find(l => l.id === leadId)
    for (const what of ['done', 'skipped'] as const) drop.push({ what, itemId: b.id, key: b.key })
    if (b.done && (leadId ? lead : was.item.kind === 'todo')) add.push({ ...none, what: b.skipped ? 'skipped' : 'done', itemId: b.id, key: b.key, kind: 'todo', title: lead ? nameOf(lead, was.item) : was.item.title, sub: lead ? was.item.title : '', who: lead?.personId ?? was.item.personId })
  } else if (b.action === 'savePlan' && was.item) {
    const p = b.plan as Plan
    if (p.id !== 'page' && !was.item.plans?.some(x => x.id === p.id)) add.push({ ...none, what: 'added', itemId: b.tripId, key: 'plan:' + p.id, kind: 'plan', title: p.title, sub: was.item.title })
  } else if (b.action === 'deletePlan' && was.item) {
    const p = was.item.plans?.find(x => x.id === b.planId)
    drop.push({ what: 'added', itemId: b.tripId, key: 'plan:' + b.planId })
    if (p && p.id !== 'page') add.push({ ...none, what: 'removed', itemId: b.tripId, key: 'plan:' + p.id, kind: 'plan', title: p.title, sub: was.item.title })
  } else if (b.action === 'saveList' && b.isNew) add.push({ ...none, what: 'added', itemId: b.list.id, key: '', kind: 'list', title: String(b.list.name).trim() })
  else if (b.action === 'addEntry' && was.list != null) add.push({ ...none, what: 'listed', itemId: b.entry.id, key: '', kind: 'entry', title: String(b.entry.text).trim(), sub: was.list })
  else if (b.action === 'deleteEntries') for (const id of b.ids) drop.push({ what: 'listed', itemId: id, key: '' })
  return { add, drop }
}
/** Removing or moving something that was only added that day says nothing: then it was just made that way. */
export const needless = (what: LogRow['what']) => what === 'removed' || what === 'moved'

/** The other one of the two, or null when it is not known who asks. */
export const otherOf = (by: string | null) => (by === PEOPLE[0].id ? PEOPLE[1].id : by === PEOPLE[1].id ? PEOPLE[0].id : null)
/** Someone who lives here, or null; 'Both' cannot do anything. */
export const someone = (v: unknown): string | null => (typeof v === 'string' && v !== BOTH && PEOPLE.some(p => p.id === v) ? v : null)
export const newFor = (rows: LogRow[], person: string) => rows.filter(r => (r.what === 'added' || r.what === 'given') && r.who === person && r.by === otherOf(person))
/** The notification about what the other one gave you, all of the last minutes in one. */
export function tidings(rows: LogRow[], now: string): { title: string; body: string } {
  const from = PEOPLE.find(p => p.id === rows[0].by)?.name, one = rows[0]
  const when = one.day ? `${relative(one.day, now)}${one.time ? ` at ${one.time}` : ''}` : ''
  const names = rows.slice(0, 3).map(r => r.title).join(', ')
  return rows.length === 1 ? { title: `New from ${from}: ${one.title}`, body: [when, one.sub && `For ${one.sub}`].filter(Boolean).join(', ') || (one.kind === 'todo' ? 'A to-do for you' : 'For you') }
    : { title: `${rows.length} new things from ${from}`, body: names + (rows.length > 3 ? ` and ${rows.length - 3} more` : '') }
}

export type Group = { id: string; name: string; rows: Logged[] }
const GROUPS: [string, string, LogRow['what'][]][] = [['done', 'Done', ['done']], ['added', 'Added', ['added', 'listed']], ['given', 'Passed on', ['given']], ['moved', 'Another day or time', ['moved']], ['skipped', 'Skipped', ['skipped']], ['removed', 'Removed', ['removed']]]
/** What was done and added, by whom. Things put on a list count as one per list. */
export function summary(log: LogDay | undefined, now: string) {
  const rows = log && log.day === addDays(now, -1) ? log.rows : []
  const folded: Logged[] = [], lists = new Map<string, string[]>()
  for (const r of rows) {
    if (r.what !== 'listed') { folded.push(r); continue }
    const k = `${r.by}|${r.sub}`, there = lists.get(k)
    if (there) there.push(r.title); else { lists.set(k, [r.title]); folded.push(r) }
  }
  const all = folded.map(r => { const names = r.what === 'listed' ? lists.get(`${r.by}|${r.sub}`)! : null
    return names ? { ...r, title: `${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}`, sub: `On ${r.sub}` } : r })
  const count = (by: string | null, what: string) => GROUPS.find(g => g[0] === what)![2].reduce((n, w) => n + all.filter(r => r.what === w && r.by === by).length, 0)
  const people = [...PEOPLE.slice(0, 2).map(p => p.id), null].map(by => ({ by, done: count(by, 'done'), added: count(by, 'added') })).filter(p => p.done || p.added)
  const groups: Group[] = GROUPS.map(([id, name, whats]) => ({ id, name, rows: all.filter(r => whats.includes(r.what)) })).filter(g => g.rows.length)
  return { people, groups, done: people.reduce((n, p) => n + p.done, 0), added: people.reduce((n, p) => n + p.added, 0) }
}
export const counted = (done: number, added: number) => [done && `${done} done`, added && `${added} added`].filter(Boolean).join(', ')
