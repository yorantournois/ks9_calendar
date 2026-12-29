import { THEMES } from './keywords.ts'
import type { Category, Data, Item } from './types.ts'

const SURE = 12, OWN = 8, BUY = 7

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const split = (s: string) => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export const wordsOf = (c: Pick<Category, 'words'>) => (c.words ?? '').split(/[,\n]/).map(w => w.trim()).filter(Boolean)

type Rule = { want: string[]; weight: number }
type Known = { names: Rule[]; or: string[]; rules: Rule[] }
const compile = (list: string | undefined, weight: number): Rule[] => (list ?? '').split(/\s+/).filter(Boolean).map(w => ({ want: plain(w).split('_'), weight }))
const KNOWN: Record<string, Known> = Object.fromEntries(Object.entries(THEMES).map(([k, t]) => [k, {
  names: compile(t.names, 1), or: t.or ?? [],
  rules: [...compile(t.sure, SURE), ...compile(t.buy, BUY), ...compile(t.strong, 3), ...compile(t.plain, 2), ...compile(t.weak, 1)],
}]))
const fits = (word: string | undefined, want: string) => !!word && (want.endsWith('*') ? word.startsWith(want.slice(0, -1)) : want.startsWith('*') ? word.length > want.length + 1 && word.endsWith(want.slice(1)) : word === want)
const find = (said: string[], want: string[]) => said.findIndex((_, i) => want.every((w, n) => fits(said[i + n], w)))

/** The themes that a category stands for by its name, like cleaning for "Schoonmaak". */
export const themesOf = (name: string) => Object.keys(KNOWN).filter(k => KNOWN[k].names.some(n => find(split(name), n.want) >= 0))
/** Which category each theme goes to: one with a fitting name, or else one for something close to it. */
function places(categories: Category[]) {
  const own: Record<string, string> = {}
  for (const c of categories) for (const t of themesOf(c.name)) own[t] ??= c.id
  return (theme: string) => own[theme] ?? KNOWN[theme].or.map(t => own[t]).find(Boolean)
}

/**
 * The category that fits a name best. Everything in the name counts: words of the built-in themes add up, and a word
 * that someone gave to a category themselves is worth more than those. Only a return is stronger still: "retour stofzuiger" is a
 * return, whatever is being returned. When it is a draw, what is said first wins. words says what it was based on.
 */
export function guess(title: string, categories: Category[]): { id: string; words: string[] } | null {
  const said = split(title)
  if (!said.length || !categories.length) return null
  const place = places(categories)
  type Hit = { at: number; long: number; weight: number }
  const found = new Map<string, Hit[]>()
  const add = (id: string, h: Hit) => found.set(id, [...(found.get(id) ?? []), h])
  for (const c of categories) for (const w of wordsOf(c)) {
    const want = split(w), at = want.length ? said.findIndex((_, i) => want.every((x, n) => said[i + n] === x)) : -1
    if (at >= 0) add(c.id, { at, long: want.length, weight: OWN + want.length - 1 })
  }
  for (const [theme, k] of Object.entries(KNOWN)) {
    const id = place(theme)
    if (id) for (const r of k.rules) { const at = find(said, r.want); if (at >= 0) add(id, { at, long: r.want.length, weight: r.weight }) }
  }
  let best: { id: string; words: string[]; score: number; at: number } | null = null
  for (const [id, hits] of found) {
    // Every word counts once per category, for the most it is worth.
    const taken = new Set<number>(), used: Hit[] = []
    for (const h of hits.sort((a, b) => b.weight - a.weight || b.long - a.long)) {
      const span = Array.from({ length: h.long }, (_, n) => h.at + n)
      if (span.some(n => taken.has(n))) continue
      span.forEach(n => taken.add(n)); used.push(h)
    }
    const small = used.filter(h => h.weight <= 3).reduce((n, h) => n + h.weight, 0)
    // Topics together never outdo what is being done: "ingredients for dinner kopen" is still shopping.
    const score = used.filter(h => h.weight > 3).reduce((n, h) => n + h.weight, 0) + Math.min(small, BUY - 1), at = Math.min(...used.map(h => h.at))
    if (score >= 2 && (!best || score > best.score || (score === best.score && at < best.at))) best = { id, score, at, words: used.sort((a, b) => a.at - b.at).map(h => said.slice(h.at, h.at + h.long).join(' ')) }
  }
  return best && { id: best.id, words: best.words }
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
