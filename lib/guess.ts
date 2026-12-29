import type { Category, Data, Item } from './types.ts'

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const split = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export const wordsOf = (c: Pick<Category, 'words'>) => (c.words ?? '').split(/[,\n]/).map(w => w.trim()).filter(Boolean)

/**
 * The category whose word comes first in a name: "retour stofzuiger" is a return, whatever is being returned.
 * Only whole words count, so "stofzuigen" does not match "stofzuiger". Of two that start together the longest wins.
 */
export function guess(title: string, categories: Category[]): { id: string; word: string } | null {
  const said = split(title)
  let best: { id: string; word: string; at: number; long: number } | null = null
  for (const c of categories) for (const word of wordsOf(c)) {
    const want = split(word)
    if (!want.length) continue
    const at = said.findIndex((_, i) => want.every((w, n) => said[i + n] === w))
    if (at >= 0 && (!best || at < best.at || (at === best.at && want.length > best.long))) best = { id: c.id, word, at, long: want.length }
  }
  return best && { id: best.id, word: best.word }
}
const SMALL = new Set('de het een en of voor van met naar in op bij uit aan om te the a an and or for of with to at on from new nieuw nieuwe'.split(' '))
/** Words of a name that could be remembered for a category. */
export const candidates = (title: string) => [...new Set(split(title))].filter(w => w.length > 2 && !SMALL.has(w) && !/^\d+$/.test(w)).slice(0, 4)
/** Adds a word to a category and takes it away from any other, as it can only point to one. */
export function teach(word: string, id: string, categories: Category[]): Category[] {
  const same = (w: string) => split(w).join(' ') === split(word).join(' ')
  return categories.flatMap(c => {
    const words = wordsOf(c), rest = words.filter(w => !same(w))
    if (c.id === id) return rest.length === words.length ? [{ ...c, words: [...words, word].join(', ') }] : []
    return rest.length === words.length ? [] : [{ ...c, words: rest.join(', ') }]
  })
}
/** Open to-dos without a category that the words do know. */
export const unsorted = (data: Pick<Data, 'items' | 'categories' | 'done'>) => data.items.flatMap((item): { item: Item; id: string }[] => {
  const g = item.kind === 'todo' && !item.categoryId && !item.awaiting ? guess(item.title, data.categories) : null
  return g && !(item.repeat === 'none' && data.done.some(d => d.itemId === item.id && d.key === (item.date ?? ''))) ? [{ item, id: g.id }] : []
})
