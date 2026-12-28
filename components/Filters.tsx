'use client'
import type { Data, Item } from '../lib/types.ts'

/** '' stands for items without a category. Choosing nothing shows everything; a removed category stops counting. */
const live = (cats: string[], data: Data) => cats.filter(c => !c || data.categories.some(x => x.id === c))
export function passes(cats: string[], item: Item, data: Data) {
  const on = live(cats, data)
  return !on.length || on.includes(item.categoryId ?? '')
}
export default function Filters({ data, cats, setCats }: { data: Data; cats: string[]; setCats: (c: string[]) => void }) {
  const on = live(cats, data)
  const other = on.includes('') || data.items.some(i => !i.categoryId)
  const list = [...data.categories, ...(other ? [{ id: '', name: 'Other', color: 'grey' }] : [])]
  if (list.length < 2) return null
  return (
    <div className="chips filters" role="group" aria-label="Filter by category">
      <button className="chip" aria-pressed={!on.length} onClick={() => setCats([])}>All</button>
      {list.map(c => <button key={c.id} className={`chip c-${c.color}`} aria-pressed={on.includes(c.id)} onClick={() => setCats(on.includes(c.id) ? on.filter(x => x !== c.id) : [...on, c.id])}><i aria-hidden />{c.name}</button>)}
    </div>
  )
}
