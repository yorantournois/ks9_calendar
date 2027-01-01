'use client'
import { alike } from './Private.tsx'
import { useState } from 'react'
import { bundleOf, canBundle, openParts, partsOf } from '../lib/bundle.ts'
import { relative } from '../lib/dates.ts'
import type { Data, Item } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { blank } from './ItemSheet.tsx'
import Sheet from './Sheet.tsx'

const when = (i: Item, now: string) => (i.date ? (i.deadline ? 'Deadline ' : '') + relative(i.date, now) : '')

/** Choosing to-dos to bundle: into a new bundle, or into one that is there. */
export function BundleSheet({ data, done, now, send, close, first, into }: { data: Data; done: Set<string>; now: string; send: Send; close: () => void; first?: Item; into?: Item }) {
  const [on, setOn] = useState<string[]>(first ? [first.id] : [])
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [who, setWho] = useState<string | null>(first?.personId ?? null)
  const [target, setTarget] = useState(into?.id ?? '')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const free = data.items.filter(i => i.id !== target && canBundle(data.items, done, i) && alike(i, data.items.find(x => x.id === target) ?? first ?? {}))
  const bundles = data.items.filter(i => openParts(data.items, done, i.id).length && alike(i, first ?? {}) && bundleOf(data.items, done, { ...i, bundleId: i.id }))
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  // What is chosen stays in sight, also while searching for something else.
  const list = free.filter(i => on.includes(i.id) || words.every(w => i.title.toLowerCase().includes(w)))
  const groups = [...data.categories, { id: '', name: data.categories.length ? 'No category' : 'To-dos', color: 'grey' }]
  async function save() {
    const ids = on.filter(id => free.some(i => i.id === id))
    if (!target && !name.trim()) return setError('Give the bundle a name first.')
    if (ids.length < (target ? 1 : 2)) return setError(target ? 'Choose at least one to-do.' : 'Choose at least two to-dos.')
    const mine = [...(target ? [target] : []), ...ids].map(id => data.items.find(i => i.id === id)?.only ?? null)
    if (new Set(mine).size > 1) return setError('Some of these only you can see. Bundle those apart.')
    setBusy(true); setError('')
    const cats = [...new Set(ids.map(id => free.find(i => i.id === id)!.categoryId))]
    const item: Item = { ...blank('todo', date || null), title: name.trim(), personId: mine[0] ?? who, only: mine[0], categoryId: cats.length === 1 ? cats[0] : null }
    const failed = (!target && await send({ action: 'save', item, isNew: true })) || await send({ action: 'bundle', id: target || item.id, ids })
    if (failed) { setError(failed); return setBusy(false) }
    close()
  }
  const enter = { 'data-own-enter': true, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLElement).blur() } } }
  return <Sheet title={into ? `Add to ${into.title}` : 'New bundle'} close={close}>
    <div className="spot">
      {!into && first && bundles.length > 0 && <div className="chips" role="group" aria-label="Which bundle?">
        <button type="button" className="chip" aria-pressed={!target} onClick={() => setTarget('')}>New bundle</button>
        {bundles.map(b => <button type="button" key={b.id} className="chip" aria-pressed={target === b.id} onClick={() => setTarget(b.id)}>{b.title}</button>)}
      </div>}
      {!target && <>
        <label>Name<input {...enter} value={name} maxLength={200} placeholder="Like Errands" onChange={e => { setName(e.target.value); setError('') }} /></label>
        <label>Date, if you like<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <fieldset><legend>For</legend><div className="chips">
          <button type="button" className="chip" aria-pressed={!who} onClick={() => setWho(null)}>Unassigned</button>
          {data.people.map(p => <button type="button" key={p.id} className="chip" aria-pressed={who === p.id} onClick={() => setWho(p.id)}><i className={`c-${p.color}`} aria-hidden />{p.name}</button>)}
        </div></fieldset>
      </>}
      {free.length > 8 && <input {...enter} value={search} placeholder="Search to-dos" aria-label="Search to-dos" onChange={e => setSearch(e.target.value)} />}
      {!list.length && <p className="empty">{words.length ? 'Nothing fits this search.' : 'There are no to-dos to add. Repeating ones cannot be bundled.'}</p>}
      <div className="picker">{groups.map(g => {
        const mine = list.filter(i => (i.categoryId ?? '') === g.id)
        return mine.length > 0 && <section key={g.id} className={`group c-${g.color}`}><h3><i aria-hidden />{g.name}</h3>
          <ul>{mine.map(i => <li key={i.id} className="row"><label className="tickrow">
            <span className="check"><input type="checkbox" checked={on.includes(i.id)} onChange={e => { setOn(e.target.checked ? [...on, i.id] : on.filter(x => x !== i.id)); setError('') }} /><span aria-hidden /></span>
            <span className="title">{i.title}{i.date && <small className="sub">{when(i, now)}</small>}</span></label></li>)}</ul></section>
      })}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="primary" disabled={busy} onClick={save}>{target ? 'Add to the bundle' : 'Make the bundle'}{on.length > 0 && ` (${on.length})`}</button>
    </div>
  </Sheet>
}

/** In the form of a to-do: the bundle it is in, or what is in it when it is one, or a button to start one. */
export function BundleField({ item, data, done, now, send, open }: { item: Item; data: Data; done: Set<string>; now: string; send: Send; open: (i: Item) => void }) {
  const [picking, setPicking] = useState(false)
  const [error, setError] = useState('')
  const parts = partsOf(data.items, item.id), b = bundleOf(data.items, done, item)
  if (!parts.length && !b && !canBundle(data.items, done, item)) return null
  const out = async (ids: string[]) => setError(await send({ action: 'unbundle', ids }, d => ({ ...d, items: d.items.map(i => (ids.includes(i.id) ? { ...i, bundleId: null } : i)) })) ?? '')
  return <fieldset><legend>{parts.length ? 'In this bundle' : 'Bundle'}</legend>
    {b && <div className="linkedto"><span>Part of <b>{b.title}</b></span><button type="button" className="link" onClick={() => open(b)}>Open</button><button type="button" className="link red" onClick={() => out([item.id])}>Take out</button></div>}
    {parts.map(i => <div className="linkedto" key={i.id}><span><b>{i.title}</b><small>{done.has(`${i.id}#${i.date ?? ''}`) ? 'Done' : when(i, now)}</small></span>
      <button type="button" className="link" onClick={() => open(i)}>Open</button><button type="button" className="link red" onClick={() => out([i.id])}>Take out</button></div>)}
    {parts.length > 0 && <p className="explain">Ticking this bundle ticks everything in it. Take out what you did not get to.</p>}
    {!b && <div className="chips"><button type="button" className="chip new" onClick={() => setPicking(true)}>{parts.length ? '+ Add to-dos' : '+ Bundle with others'}</button></div>}
    {error && <p className="error" role="alert">{error}</p>}
    {picking && <BundleSheet data={data} done={done} now={now} send={send} close={() => setPicking(false)} {...(parts.length ? { into: item } : { first: item })} />}
  </fieldset>
}
