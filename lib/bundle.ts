import type { Data, Item } from './types.ts'

const key = (i: Item) => i.date ?? ''
const open = (i: Item, done: Set<string>) => !done.has(`${i.id}#${key(i)}`)
/** The to-dos in a bundle. A bundle is a plain to-do that others point to. */
export const partsOf = (items: Item[], id: string) => items.filter(i => i.bundleId === id)
export const openParts = (items: Item[], done: Set<string>, id: string) => partsOf(items, id).filter(i => open(i, done))
/** The bundle something is in, as long as that is still open. */
export function bundleOf(items: Item[], done: Set<string>, item: Item) {
  const b = item.bundleId ? items.find(i => i.id === item.bundleId) : undefined
  return b && open(b, done) ? b : undefined
}
/** Whether something can go in a bundle: a one-time, open to-do that is not a bundle itself and not in one. */
export const canBundle = (items: Item[], done: Set<string>, i: Item) =>
  i.kind === 'todo' && i.repeat === 'none' && !i.awaiting && open(i, done) && !bundleOf(items, done, i) && !items.some(x => x.bundleId === i.id)
/**
 * Whether a to-do only has to show under its bundle. One with a date of its own that comes before the bundle's (or when
 * the bundle has none) also keeps its own place, so that its day or deadline is not missed.
 */
export function covered(items: Item[], done: Set<string>, i: Item) {
  const b = bundleOf(items, done, i)
  return !!b && (!i.date || (!!b.date && b.date <= i.date))
}
type Tick = { item: Item; key: string }
/** Everything that changes along with one tick: a bundle takes its parts, and the last part closes the bundle. */
export function together(data: Pick<Data, 'items' | 'done'>, done: Set<string>, item: Item, at: string, on: boolean): Tick[] {
  const self = { item, key: at }
  if (at.includes('|') || item.kind !== 'todo') return [self]
  const parts = partsOf(data.items, item.id), b = item.bundleId ? data.items.find(i => i.id === item.bundleId) : undefined
  if (on) {
    if (parts.length) return [...parts.filter(i => open(i, done)).map(i => ({ item: i, key: key(i) })), self]
    return b && open(b, done) && !openParts(data.items, done, b.id).some(i => i.id !== item.id) ? [self, { item: b, key: key(b) }] : [self]
  }
  // Undoing a bundle brings back what was ticked along with it, not the parts that were done before that.
  const when = (i: Item) => Date.parse(data.done.find(d => d.itemId === i.id && d.key === key(i))?.at ?? '')
  if (parts.length) return [self, ...parts.filter(i => !open(i, done) && Math.abs(when(i) - when(item)) < 20_000).map(i => ({ item: i, key: key(i) }))]
  return b && !open(b, done) ? [self, { item: b, key: key(b) }] : [self]
}
