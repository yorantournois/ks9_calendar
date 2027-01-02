'use client'
import { PriorIcon } from './StatusIcon.tsx'
import { Fragment, useState } from 'react'
import { relative } from '../lib/dates.ts'
import { listTurn } from '../lib/lists.ts'
import { priors, type Entry } from '../lib/occurrences.ts'
import { isFor } from '../lib/types.ts'
import type { Data, Item } from '../lib/types.ts'
import { followName } from './Follow.tsx'
import useFilters, { EVENTS, groupOf, noFilter, passes, Switch } from './Filters.tsx'
import Private from './Private.tsx'
import Sheet from './Sheet.tsx'

export type Picked = { itemId: string; leadId: string | null; start: string }
type Props = { data: Data; done: Set<string>; now: string; title: string; withPriors?: boolean; without?: string; close: () => void; onPick: (p: Picked) => void }

/** Choosing a to-do, event or prior in a list like the To-do tab, with the same filters and a search box. */
export default function Picker({ data, done, now, title, withPriors, without, close, onPick }: Props) {
  const [filter, setFilter] = useState(noFilter)
  const [search, setSearch] = useState('')
  const filters = useFilters({ data, filter, set: setFilter, on: 'pick' })
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const found = (text: string) => words.every(w => text.toLowerCase().includes(w))
  const { who } = filter

  const lines = data.items.flatMap(item => {
    const start = item.id === without || !passes(filter, item, data) ? null : listTurn(item, null, done, now)
    if (start === null) return []
    // An item that fits comes with all its priors; otherwise only the priors that fit, under their parent.
    const fits = isFor(item.personId, who) && found(item.title)
    const open = withPriors ? priors(item, start, done).filter(e => !e.done && (fits || (isFor(e.lead!.personId ?? item.personId, who) && found(nameOf(e))))) : []
    const after = withPriors ? item.follows.filter(f => fits || (isFor(f.personId ?? item.personId, who) && found(followName(f, item)))) : []
    return fits || open.length || after.length ? [{ item, start, open, after }] : []
  }).sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999') || (a.item.time ?? '99').localeCompare(b.item.time ?? '99'))

  const groups = [{ id: EVENTS, name: 'Events', color: 'red' }, ...data.categories, { id: '', name: data.categories.length ? 'No category' : 'To-dos', color: 'grey' }]
  const pick = (p: Picked) => { onPick(p); close() }
  const name = (id: string | null) => data.people.find(p => p.id === id)
  const row = (key: string, text: string, sub: string, person: string | null, color: string, nested: boolean, p: Picked, secret = !!data.items.find(i => i.id === p.itemId)?.only) => (
    <li key={key} className={`row c-${color}`} data-nested={nested}>
      <span className="bar" aria-hidden />
      <button type="button" className="body" onClick={() => pick(p)}><span className="title">{p.leadId && sub !== 'Posterior' && <PriorIcon />}{text}</span>{sub && <span className="sub">{sub}</span>}</button>
      {secret ? <Private /> : name(person) && <span className={`who c-${name(person)!.color}`}>{name(person)!.name}</span>}
    </li>
  )
  return (
    <Sheet title={title} close={close}>
      <div className="picker">
        <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search" aria-label="Search" enterKeyHint="search" />
        <Switch label="Show" value={who} options={[['', 'All'], ...data.people.map(x => [x.id, x.name] as [string, string])]} onPick={w => setFilter({ ...filter, who: w })} />
        <div className="tools">{filters.button}{filters.panel}</div>
        {!lines.length && <p className="empty">{words.length || who || filters.active ? 'Nothing fits this search or filter.' : 'There is nothing to choose from yet.'}</p>}
        {groups.map(g => {
          const list = lines.filter(l => groupOf(l.item) === g.id)
          return list.length > 0 && (
            <section key={g.id} className={`group c-${g.color}`}>
              <h3><i aria-hidden />{g.name}</h3>
              <ul>{list.map(({ item, start, open, after }) => <Fragment key={item.id}>
                {row(item.id, item.title, start && (item.deadline ? 'Deadline ' : '') + relative(start, now) + (item.time ? ` ${item.time}` : ''), item.personId, g.color, false, { itemId: item.id, leadId: null, start })}
                {open.map(e => row(e.id, nameOf(e), e.day && relative(e.day, now) + (e.time ? ` ${e.time}` : ''), e.lead!.personId ?? item.personId, g.id === EVENTS ? 'grey' : g.color, true, { itemId: item.id, leadId: e.lead!.id, start }))}
                {after.map(f => row(item.id + f.id, followName(f, item), 'Posterior', f.personId ?? item.personId, 'grey', true, { itemId: item.id, leadId: f.id, start }))}
              </Fragment>)}</ul>
            </section>
          )
        })}
      </div>
    </Sheet>
  )
}
const nameOf = (e: Entry) => e.lead!.text || `Get ready for ${e.item.title}`
