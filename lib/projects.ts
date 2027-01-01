import { clockIn, HOME_ZONE } from './zones.ts'
import { own, type Entry } from './occurrences.ts'
import type { Done, Item, Project } from './types.ts'

/** What is in a project, in its own order; what was added last and never moved comes last. */
export const inProject = (items: Item[], id: string): Item[] =>
  items.map((i, n) => ({ i, n })).filter(({ i }) => i.projectId === id).sort((a, b) => (a.i.projectSort ?? 1e6) - (b.i.projectSort ?? 1e6) || a.n - b.n).map(x => x.i)
/** How far a project is. Something that repeats never ends, so it does not count. */
export function progress(items: Item[], done: Set<string>): { done: number; of: number } {
  const once = items.filter(i => i.kind === 'todo' && i.repeat === 'none')
  return { done: once.filter(i => done.has(`${i.id}#${i.date ?? ''}`)).length, of: once.length }
}

export type Idea = { name: string; categoryId: string | null; items: { id: string; title: string }[] }
/** To-dos that are kept together by how their name begins, like "Garden: buy a hose": each such beginning could be a project. */
export function ideas(items: Item[], done: Set<string>): Idea[] {
  const found = new Map<string, { name: string; items: Item[]; titles: string[] }>()
  for (const i of items) {
    if (i.kind !== 'todo' || i.projectId || i.only || i.awaiting || i.synced || (i.repeat === 'none' && done.has(`${i.id}#${i.date ?? ''}`))) continue
    const m = /^([^:]{2,40}):\s+(\S.*)$/.exec(i.title)
    if (!m) continue
    const key = m[1].trim().toLowerCase(), f = found.get(key) ?? found.set(key, { name: m[1].trim(), items: [], titles: [] }).get(key)!
    f.items.push(i); f.titles.push(m[2][0].toUpperCase() + m[2].slice(1))
  }
  return [...found.values()].filter(f => f.items.length > 1).sort((a, b) => b.items.length - a.items.length).map(f => {
    // The category that most of them have.
    const count = new Map<string, number>()
    for (const i of f.items) if (i.categoryId) count.set(i.categoryId, (count.get(i.categoryId) ?? 0) + 1)
    return { name: f.name, categoryId: [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, items: f.items.map((i, n) => ({ id: i.id, title: f.titles[n] })) }
  })
}

/** To-dos and ordinary events can be in a project. */
export const canJoin = (i: Item) => i.kind === 'todo' || (!i.type && !i.synced && !i.partyOf)
/** What was done without having a day of its own, on the day that it was ticked. */
export const doneOn = (items: Item[], done: Done[]): Entry[] => items.flatMap(i => {
  const d = i.kind === 'todo' && !i.date ? done.find(x => x.itemId === i.id && x.key === '') : undefined
  return d ? [{ ...own(i, '', true), day: clockIn(HOME_ZONE, Date.parse(d.at)).day }] : []
})
/** Puts to-dos in a project: they get its category if they had none, and what goes in one that only you see is only for you as well. */
export const putIn = (items: Item[], ids: string[], p: Project | null): Item[] => items.map(i => (!ids.includes(i.id) || !canJoin(i) ? i : {
  ...i, projectId: p?.id ?? null, projectSort: i.projectId === (p?.id ?? null) ? i.projectSort : null, categoryId: i.categoryId ?? (i.kind === 'todo' ? p?.categoryId : null) ?? null, ...(p?.only && { only: p.only, personId: p.only }),
}))
