'use client'
import { useState } from 'react'
import { fmt } from '../lib/dates.ts'
import { listsFor, listTurn, openEntries } from '../lib/lists.ts'
import { leadMoment, line } from '../lib/occurrences.ts'
import type { Data, Item, List, ListEntry } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { newId } from './ItemSheet.tsx'
import QuickAdd from './QuickAdd.tsx'
import Sheet from './Sheet.tsx'

type Base = { data: Data; done: Set<string>; now: string; send: Send; openList: (id: string) => void }

const PEEK = 5
export const count = (l: List) => { const n = openEntries(l).length; return n === 1 ? '1 item' : `${n} items` }
const patch = (d: Data, id: string, f: (l: List) => List): Data => ({ ...d, lists: d.lists.map(l => (l.id === id ? f(l) : l)) })

function addEntry(send: Send, l: List, text: string) {
  const entry: ListEntry = { id: newId(), text, checked: false, late: l.closedKey !== null }
  return send({ action: 'addEntry', listId: l.id, entry }, d => patch(d, l.id, x => ({ ...x, entries: [...x.entries, entry] })))
}
function createList(send: Send, name: string, itemId: string | null = null, leadId: string | null = null) {
  const list: List = { id: newId(), name, itemId, leadId, closedKey: null, entries: [] }
  return { id: list.id, saved: send({ action: 'saveList', list, isNew: true }, d => ({ ...d, lists: [...d.lists, list] })) }
}
const when = (day: string, time?: string | null) => fmt(day, { weekday: 'short', day: 'numeric', month: 'short' }) + (time ? ` ${time}` : '')

/** What a list is linked to, in words. */
function target(l: List, { data, done, now }: Pick<Base, 'data' | 'done' | 'now'>) {
  const item = data.items.find(i => i.id === l.itemId)
  if (!item) return null
  const lead = item.leads.find(x => x.id === l.leadId)
  const start = l.closedKey !== null ? l.closedKey.split('|')[0] : listTurn(item, l.leadId, done, now)
  const at = start ? (lead ? leadMoment(start, item.time, lead) : { day: start, time: item.time }) : null
  return { item, title: lead ? lead.text || `Get ready for ${item.title}` : item.title, at: at?.day ? when(at.day, at.time) : '' }
}

export default function Lists(p: Base) {
  const { data, send, openList } = p
  return (
    <main>
      <header className="month"><h1>Lists</h1></header>
      {!data.lists.length && <p className="empty">Collect things here as you think of them: groceries, a packing list, questions for the landlord.</p>}
      {data.lists.map(l => {
        const t = target(l, p), open = openEntries(l)
        // The newest first, so what was just added is always in sight. "1 more" would take the line of the item itself.
        const peek = [...open].reverse().slice(0, open.length > PEEK + 1 ? PEEK : PEEK + 1)
        return (
          <section key={l.id} className="listcard">
            <button className="listhead" onClick={() => openList(l.id)}>
              <span className="title">{l.name}</span><span className="count">{count(l)}</span>
              {t && <span className="sub">{l.closedKey !== null ? `${t.title} is done. ${t.item.repeat === 'none' ? 'This list goes away tonight.' : 'Clears tonight for next time.'}` : `For ${t.title}${t.at && `, ${t.at}`}`}</span>}
              {open.length > 0 && <span className="peek">
                {peek.map(e => <span key={e.id}>{e.text}</span>)}
                {open.length > peek.length && <span className="more">… and {open.length - peek.length} more</span>}
              </span>}
            </button>
            <QuickAdd label={l.name} what="an item" add={text => addEntry(send, l, text)} />
          </section>
        )
      })}
      <section><h2>New list</h2>
        <QuickAdd id="newlist" label="a list" placeholder="Name of the list" what="a list" add={async name => {
          const l = createList(send, name), e = await l.saved
          if (!e) openList(l.id)
          return e
        }} />
      </section>
    </main>
  )
}

export function ListSheet({ id, close, ...p }: Base & { id: string; close: () => void }) {
  const { data, send, done, now } = p
  const l = data.lists.find(x => x.id === id)
  const [sure, setSure] = useState(false)
  if (!l) return <Sheet title="List" close={close}><p className="empty">This list is gone. It was cleared or removed.</p></Sheet>
  const t = target(l, p)
  const save = (c: Partial<List>) => {
    const list = { ...l, ...c }
    const moved = list.itemId !== l.itemId || list.leadId !== l.leadId
    if (moved) list.closedKey = null
    return send({ action: 'saveList', list }, d => patch(d, id, x => ({ ...x, name: list.name, itemId: list.itemId, leadId: list.leadId, closedKey: list.closedKey })))
  }
  const remove = (ids: string[]) => send({ action: 'deleteEntries', ids }, d => patch(d, id, x => ({ ...x, entries: x.entries.filter(e => !ids.includes(e.id)) })))
  const closed = l.closedKey !== null
  const current = l.entries.filter(e => !closed || e.late), old = closed ? l.entries.filter(e => !e.late) : []
  const sorted = (es: ListEntry[]) => [...es.filter(e => !e.checked), ...es.filter(e => e.checked)]
  const row = (e: ListEntry) => (
    <li key={e.id} className="row c-blue" data-done={e.checked}>
      <label className="tickrow">
        <span className="check"><input type="checkbox" checked={e.checked} onChange={v => { const checked = v.target.checked; send({ action: 'checkEntry', id: e.id, checked }, d => patch(d, id, x => ({ ...x, entries: x.entries.map(y => (y.id === e.id ? { ...y, checked } : y)) }))) }} /><span aria-hidden /></span>
        <span className="title">{e.text}</span>
      </label>
      <button className="icon" aria-label={`Remove ${e.text}`} onClick={() => remove([e.id])}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button>
    </li>
  )
  const ticked = current.filter(e => e.checked)
  // Everything still to be done, soonest first, each followed by its priors.
  const options = data.items.map(i => ({ i, l: line(i, done, now), start: listTurn(i, null, done, now) })).filter(x => x.start !== null || x.i.id === l.itemId)
    .sort((a, b) => (a.l?.sort ?? a.start ?? '').localeCompare(b.l?.sort ?? b.start ?? ''))
  return (
    <Sheet title={l.name} close={close}>
      <div className="listsheet">
        {closed && <p className="explain">{t?.title ?? 'The to-do'} is done, so {t && t.item.repeat !== 'none' ? 'these items clear tonight. What you add now is for next time.' : 'this list goes away tonight.'} Ticked it by accident? Untick it under Recently done.</p>}
        <QuickAdd label={l.name} what="an item" focus={!l.entries.length} add={text => addEntry(send, l, text)} />
        {current.length > 0 && <ul className="entries">{sorted(current).map(row)}</ul>}
        {ticked.length > 0 && <button className="link" onClick={() => remove(ticked.map(e => e.id))}>Remove ticked items</button>}
        {old.length > 0 && <><h3>Clears tonight</h3><ul className="entries">{sorted(old).map(row)}</ul></>}
        <label>Linked to
          <select value={l.itemId ? `${l.itemId}|${l.leadId ?? ''}` : ''} onChange={e => { const [itemId, leadId] = e.target.value.split('|'); save({ itemId: itemId || null, leadId: leadId || null }) }}>
            <option value="">Nothing, just a list</option>
            {options.map(({ i, start }) => [
              <option key={i.id} value={`${i.id}|`}>{i.title}{start && ` (${when(start)})`}</option>,
              ...i.leads.map(x => <option key={i.id + x.id} value={`${i.id}|${x.id}`}>{'\u00a0\u00a0\u00a0Prior: '}{x.text || 'Get ready'}{start && x.unit !== 'none' && ` (${when(leadMoment(start, i.time, x).day)})`}</option>),
            ])}
          </select>
        </label>
        {t && !closed && <p className="explain">{t.item.kind === 'event' && !l.leadId ? 'Stays until you delete it, because an event has nothing to tick.'
          : t.item.repeat === 'none' ? 'Goes away at the end of the day you tick that.' : 'Emptied at the end of the day you tick that, ready for next time.'}</p>}
        <label>Name<input key={l.name} defaultValue={l.name} maxLength={60} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = l.name; else if (n !== l.name) save({ name: n }) }} /></label>
        <div className="danger"><button className="link red" onClick={async () => { if (!sure) return setSure(true); if (!(await send({ action: 'deleteList', id }))) close() }}>{sure ? 'Yes, delete this list' : 'Delete list'}</button></div>
      </div>
    </Sheet>
  )
}

/** The lists of one to-do, event or prior inside its edit screen, with a way to add one. */
export function LinkedLists({ item, leadId, start, ...p }: Base & { item: Item; leadId: string | null; start: string }) {
  const [adding, setAdding] = useState(false)
  const mine = p.data.lists.filter(l => l.itemId === item.id && l.leadId === leadId)
  const loose = p.data.lists.filter(l => !l.itemId)
  return (
    <fieldset><legend>Lists</legend>
      {mine.map(l => <button type="button" key={l.id} className="listlink" onClick={() => p.openList(l.id)}><ListIcon /><span>{l.name}</span><small>{l.closedKey !== null ? 'clears tonight' : count(l)}</small></button>)}
      {adding ? <div className="newlink">
        {loose.map(l => <button type="button" key={l.id} className="chip" onClick={async () => {
          if (!(await p.send({ action: 'saveList', list: { ...l, itemId: item.id, leadId } }, d => patch(d, l.id, x => ({ ...x, itemId: item.id, leadId }))))) setAdding(false)
        }}>{l.name}</button>)}
        <NewList onCancel={() => setAdding(false)} create={async name => { const l = createList(p.send, name, item.id, leadId); if (!(await l.saved)) { setAdding(false); p.openList(l.id) } }} />
      </div> : <button type="button" className="chip new" onClick={() => setAdding(true)}>+ Add a list</button>}
    </fieldset>
  )
}
function NewList({ create, onCancel }: { create: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const go = () => (name.trim() ? create(name.trim()) : onCancel())
  return <div className="newcat">
    <input autoFocus data-own-enter value={name} maxLength={60} placeholder="Name of a new list" aria-label="Name of a new list" onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (name.trim()) go() } }} />
    <button type="button" className="link" onClick={go}>{name.trim() ? 'Create' : 'Cancel'}</button>
  </div>
}
/** The small label on a line in Home, Calendar and To-do that opens the list straight away. */
export function ListLabels({ item, leadId, start, ...p }: Omit<Base, 'send'> & { item: Item; leadId: string | null; start: string }) {
  return listsFor(p.data, p.done, p.now, item, leadId, start).map(l => (
    <button key={l.id} className="listlabel" onClick={() => p.openList(l.id)}><ListIcon />{l.name}, {l.closedKey !== null ? 'clears tonight' : count(l)}</button>
  ))
}
const ListIcon = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
