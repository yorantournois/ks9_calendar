'use client'
import { useState } from 'react'
import { fmt } from '../lib/dates.ts'
import { PACKING } from '../lib/packing.ts'
import { forTrip, listsFor, listTurn, openEntries, reorder } from '../lib/lists.ts'
import { leadMoment } from '../lib/occurrences.ts'
import type { Data, Item, List, ListEntry, ListKind } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { Switch } from './Filters.tsx'
import { followName } from './Follow.tsx'
import { newId } from './ItemSheet.tsx'
import Picker from './Picker.tsx'
import Places from './Places.tsx'
import { alike, Lock, other } from './Private.tsx'
import QuickAdd from './QuickAdd.tsx'
import Sheet from './Sheet.tsx'
import useSort from './useSort.ts'

type Base = { data: Data; done: Set<string>; now: string; send: Send; openList: (id: string) => void }

const PEEK = 5
const SEEN: [string, string][] = [['', 'Both of you'], ['me', 'Only me']]
const KINDS: [string, string][] = [['list', 'List'], ['checklist', 'Checklist']]
const EXPLAIN: Record<ListKind, string> = {
  list: 'For things you deal with once, like groceries. Remove what you have. Empties when it is done. Hold an item to move it.',
  checklist: 'For things you use again, like packing. Items stay and can be ticked, and you can untick them all for the next time. Hold an item to move it.',
}
export const count = (l: List) => {
  if (l.kind === 'checklist' && l.entries.length) return `${l.entries.filter(e => e.checked).length} of ${l.entries.length} done`
  const n = openEntries(l).length; return n === 1 ? '1 item' : `${n} items` }
const tonight = (l: List) => (l.kind === 'checklist' ? 'resets tonight' : 'clears tonight')
const patch = (d: Data, id: string, f: (l: List) => List): Data => ({ ...d, lists: d.lists.map(l => (l.id === id ? f(l) : l)) })

function addEntry(send: Send, l: List, text: string) {
  const entry: ListEntry = { id: newId(), text, checked: false, late: l.closedKey !== null }
  return send({ action: 'addEntry', listId: l.id, entry }, d => patch(d, l.id, x => ({ ...x, entries: [...x.entries, entry] })))
}
export function createList(send: Send, name: string, itemId: string | null = null, leadId: string | null = null, kind: ListKind = 'list', only: string | null = null) {
  const list: List = { id: newId(), name, kind, itemId, leadId, closedKey: null, entries: [], ...(only && { only }) }
  return { id: list.id, saved: send({ action: 'saveList', list, isNew: true }, d => ({ ...d, lists: [...d.lists, list] })) }
}
const when = (day: string, time?: string | null) => fmt(day, { weekday: 'short', day: 'numeric', month: 'short' }) + (time ? ` ${time}` : '')

/** What a list is linked to, in words. */
function target(l: List, { data, done, now }: Pick<Base, 'data' | 'done' | 'now'>) {
  const item = data.items.find(i => i.id === l.itemId)
  if (!item) return null
  const lead = item.leads.find(x => x.id === l.leadId), after = item.follows.find(x => x.id === l.leadId)
  if (after) return { item, title: followName(after, item), at: `after ${item.title}`, after: true }
  const start = l.closedKey !== null ? l.closedKey.split('|')[0] : listTurn(item, l.leadId, done, now)
  const at = start ? (lead ? leadMoment(start, item.time, lead) : { day: start, time: item.time }) : null
  return { item, title: lead ? lead.text || `Get ready for ${item.title}` : item.title, at: at?.day ? when(at.day, at.time) : '', after: false }
}

type Shown = { seen: 'both' | 'me' | 'all'; kind: '' | ListKind }
/** What is only for you stays out of sight until you ask for it, as the other one can be looking along. Starts over each time the tab opens. */
const USUAL: Shown = { seen: 'both', kind: '' }
const NAMES = { both: 'For both', me: 'Only me', all: 'All', '': 'All', list: 'Lists', checklist: 'Checklists' }

export default function Lists(p: Base) {
  const { data, send, openList } = p
  const [kind, setKind] = useState<ListKind>('list')
  const [only, setOnly] = useState(false)
  const [filter, setFilter] = useState(USUAL), [open, setOpen] = useState(false)
  const set = (c: Partial<Shown>) => { setFilter({ ...filter, ...c }); if (c.seen) setOnly(c.seen === 'me'); if (c.kind) setKind(c.kind) }
  const shown = data.lists.filter(l => (filter.seen === 'all' || (filter.seen === 'me') === !!l.only) && (!filter.kind || l.kind === filter.kind))
  const active = [...(filter.seen !== USUAL.seen ? [{ label: filter.seen === 'all' ? 'Also only me' : NAMES[filter.seen], off: () => set({ seen: USUAL.seen }) }] : []), ...(filter.kind ? [{ label: NAMES[filter.kind], off: () => set({ kind: '' }) }] : [])]
  const sort = useSort(ids => send({ action: 'sortLists', ids: reorder(data.lists, ids).map(l => l.id) }, d => ({ ...d, lists: reorder(d.lists, ids) })))
  return (
    <main ref={sort.box} data-moving={sort.moving}>
      <header className="month"><h1>Lists</h1>
        <button className="filterbtn" aria-expanded={open} onClick={() => setOpen(!open)}><svg viewBox="0 0 24 24" aria-hidden><path d="M4 7h16M7 12h10M10 17h4" /></svg>Filter{active.length > 0 && <b>{active.length}</b>}</button>
      </header>
      {open ? <div className="filters">
        <h3>Visible to</h3>
        <Switch label="Visible to" value={filter.seen} options={(['both', 'me', 'all'] as const).map(v => [v, NAMES[v]])} onPick={v => set({ seen: v as Shown['seen'] })} />
        <h3>Kind</h3>
        <Switch label="Kind" value={filter.kind} options={(['', 'list', 'checklist'] as const).map(v => [v, NAMES[v]])} onPick={v => set({ kind: v as Shown['kind'] })} />
        <div className="filterend">{active.length > 0 && <button className="link" onClick={() => set(USUAL)}>Clear</button>}<button className="link" onClick={() => setOpen(false)}>Done</button></div>
      </div> : active.length > 0 && <div className="chips active" role="group" aria-label="Active filters">
        {active.map(a => <button key={a.label} className="chip" onClick={a.off} aria-label={`Stop filtering on ${a.label}`}>{a.label}<svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button>)}
      </div>}
      {!shown.length && active.length > 0 && <p className="empty">{filter.seen === 'me' ? 'Nothing here that is only for you.' : 'No lists like this.'}</p>}
      {!shown.length && !active.length && <p className="empty">Collect things here as you think of them: groceries, a packing list, questions for the landlord.</p>}
      {shown.map(l => {
        const t = target(l, p), open = openEntries(l)
        // In your own order if there is one. Otherwise the newest first, so what was just added is always in sight. "1 more" would take the line of the item itself.
        const peek = (l.own ? open : [...open].reverse()).slice(0, open.length > PEEK + 1 ? PEEK : PEEK + 1)
        return (
          <section key={l.id} className="listcard" {...sort.line(l.id, 'lists')}>
            <button className="listhead" onClick={() => openList(l.id)}>
              <span className="title">{l.only && <Lock label="Only you can see this" />}{l.name}</span><span className="count">{count(l)}</span>
              {l.id === PACKING && !t && <span className="sub">For every trip</span>}
              {t && <span className="sub">{l.closedKey !== null ? `${t.title} is done. ${l.kind === 'checklist' ? 'Unticked tonight for next time.' : t.item.repeat === 'none' ? 'This list goes away tonight.' : 'Clears tonight for next time.'}` : `For ${t.title}${t.at && `, ${t.at}`}`}</span>}
              {open.length > 0 && <span className="peek">
                {peek.map(e => <span key={e.id}>{e.text}</span>)}
                {open.length > peek.length && <span className="more">… and {open.length - peek.length} more</span>}
              </span>}
            </button>
            <QuickAdd label={l.name} what="an item" add={text => addEntry(send, l, text)} />
          </section>
        )
      })}
      <section><h2>{kind === 'list' ? 'New list' : 'New checklist'}</h2>
        <Switch label="Kind of list" value={kind} options={KINDS} onPick={k => setKind(k as ListKind)} />
        <p className="explain">{EXPLAIN[kind]}</p>
        <Switch label="Who can see it" value={only ? 'me' : ''} options={SEEN} onPick={v => setOnly(!!v)} />
        {only && <p className="explain">{other(data.me)} can’t see this list. It stays out of sight for you too, until you choose Only me under Filter.</p>}
        <QuickAdd id="newlist" label="a list" placeholder={`Name of the ${kind}`} what="a list" add={async name => {
          const l = createList(send, name, null, null, kind, only ? data.me : null), e = await l.saved
          if (filter.kind && filter.kind !== kind) setFilter({ ...filter, kind: '' })
          if (!e) openList(l.id)
          return e
        }} />
      </section>
      <Places data={data} send={send} />
    </main>
  )
}

export function ListSheet({ id, close, ...p }: Base & { id: string; close: () => void }) {
  const { data, send, done, now } = p
  const l = data.lists.find(x => x.id === id)
  const [sure, setSure] = useState(false)
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  /** What was removed last, to put back after a slip. */
  const [gone, setGone] = useState<string | null>(null)
  const sort = useSort(ids => {
    const now = p.data.lists.find(x => x.id === id)
    if (now) send({ action: 'sortEntries', listId: id, ids: reorder(now.entries, ids).map(e => e.id) }, d => patch(d, id, x => ({ ...x, own: true, entries: reorder(x.entries, ids) })))
  })
  if (!l) return <Sheet title="List" close={close}><p className="empty">This list is gone. It was cleared or removed.</p></Sheet>
  const t = target(l, p)
  const save = (c: Partial<List>) => {
    const list = { ...l, ...c }
    const moved = list.itemId !== l.itemId || list.leadId !== l.leadId
    if (moved) list.closedKey = null
    return send({ action: 'saveList', list }, d => patch(d, id, x => ({ ...x, name: list.name, kind: list.kind, itemId: list.itemId, leadId: list.leadId, closedKey: list.closedKey, only: list.only })))
  }
  const remove = (ids: string[]) => send({ action: 'deleteEntries', ids }, d => patch(d, id, x => ({ ...x, entries: x.entries.filter(e => !ids.includes(e.id)) })))
  const closed = l.closedKey !== null, check = l.kind === 'checklist'
  const current = l.entries.filter(e => !closed || check || e.late), old = closed && !check ? l.entries.filter(e => !e.late) : []
  const sorted = (es: ListEntry[]) => [...es.filter(e => !e.checked), ...es.filter(e => e.checked)]
  const edit = (e: ListEntry, text: string) => {
    setEditing(null)
    // Emptying it by accident should not lose it; the cross is there to remove it.
    if (text && text !== e.text) send({ action: 'editEntry', entry: { id: e.id, text } }, d => patch(d, id, x => ({ ...x, entries: x.entries.map(y => (y.id === e.id ? { ...y, text } : y)) })))
  }
  const row = (e: ListEntry) => (editing === e.id ? <EditEntry key={e.id} text={e.text} save={text => edit(e, text)} cancel={() => setEditing(null)} /> :
    <li key={e.id} className="row c-blue" data-done={e.checked} {...sort.line(e.id, e.checked ? 'ticked' : 'open')}>
      {check ? <label className="tickrow">
        <span className="check"><input type="checkbox" checked={e.checked} onChange={v => { const checked = v.target.checked; send({ action: 'checkEntry', id: e.id, checked }, d => patch(d, id, x => ({ ...x, entries: x.entries.map(y => (y.id === e.id ? { ...y, checked } : y)) }))) }} /><span aria-hidden /></span>
        <span className="title">{e.text}</span>
      </label>
        : <button className="body" aria-label={`Edit ${e.text}`} onClick={() => setEditing(e.id)}><span className="title">{e.text}</span></button>}
      <button className="icon" aria-label={`Edit ${e.text}`} onClick={() => setEditing(e.id)}><svg viewBox="0 0 24 24" aria-hidden><path d="M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3" /></svg></button>
      <button className="icon" aria-label={`Remove ${e.text}`} onClick={() => { remove([e.id]); setGone(e.text) }}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button>
    </li>
  )
  const ticked = current.filter(e => e.checked)
  return (
    <Sheet title={l.name} close={close}>
      <div className="listsheet" ref={sort.box}>
        {closed && <p className="explain">{t?.title ?? 'The to-do'} is done, so {check ? 'everything here is unticked tonight, ready for next time.' : t && t.item.repeat !== 'none' ? 'these items clear tonight. What you add now is for next time.' : 'this list goes away tonight.'} Ticked it by accident? Untick it under Completed in the To-do tab.</p>}
        <QuickAdd label={l.name} what="an item" focus={!l.entries.length} add={text => addEntry(send, l, text)} />
        {gone && <p className="undo" role="status"><span>Removed {gone}</span><button type="button" className="link" onClick={() => { addEntry(send, l, gone); setGone(null) }}>Undo</button></p>}
        {current.length > 0 && <ul className="entries" data-moving={sort.moving}>{sorted(current).map(row)}</ul>}
        {check && ticked.length > 0 && <button className="link" onClick={() => send({ action: 'uncheckAll', id }, d => patch(d, id, x => ({ ...x, entries: x.entries.map(e => ({ ...e, checked: false })) })))}>Untick everything</button>}
        {!check && ticked.length > 0 && <button className="link" onClick={() => remove(ticked.map(e => e.id))}>Remove ticked items</button>}
        {old.length > 0 && <><h3>Clears tonight</h3><ul className="entries" data-moving={sort.moving}>{sorted(old).map(row)}</ul></>}
        <fieldset><legend>Linked to</legend>
          {l.id === PACKING && !t ? <p className="explain">Every trip. The day after a trip everything is unticked, ready for the next one.</p> : t ? <div className="linkedto"><span><b>{t.title}</b>{t.at && <small>{t.at}</small>}</span>
            <button type="button" className="link" onClick={() => setPicking(true)}>Change</button>
            <button type="button" className="link red" onClick={() => save({ itemId: null, leadId: null })}>Unlink</button></div>
            : <button type="button" className="chip new" onClick={() => setPicking(true)}>+ Link to a to-do, event or prior</button>}
        </fieldset>
        {t && !closed && <p className="explain">{t.after ? 'Moves along when its turn comes.' : check ? (t.item.kind === 'event' && !l.leadId ? 'Stays here. Untick everything yourself when you want to use it again.' : 'Stays here. Everything is unticked at the end of the day you tick that.') : t.item.kind === 'event' && !l.leadId ? 'Stays until you delete it, because an event has nothing to tick.'
          : t.item.repeat === 'none' ? 'Goes away at the end of the day you tick that.' : 'Emptied at the end of the day you tick that, ready for next time.'}</p>}
        <fieldset><legend>Kind</legend><Switch label="Kind of list" value={l.kind} options={KINDS} onPick={k => save({ kind: k as ListKind })} /><p className="explain">{EXPLAIN[l.kind]}</p></fieldset>
        {id !== PACKING && <fieldset><legend>Who can see it</legend>
          {t?.item.only ? <p className="explain">Only you, like {t.item.title}.</p> : <><Switch label="Who can see it" value={l.only ? 'me' : ''} options={SEEN} onPick={v => save({ only: v ? data.me : null })} />{l.only && <p className="explain">{other(data.me)} can’t see this list.</p>}</>}
        </fieldset>}
        <label>Name<input key={l.name} defaultValue={l.name} maxLength={60} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = l.name; else if (n !== l.name) save({ name: n }) }} /></label>
        <div className="danger"><button className="link red" onClick={async () => { if (!sure) return setSure(true); if (!(await send({ action: 'deleteList', id }))) close() }}>{sure ? `Yes, delete this ${l.kind}` : `Delete ${l.kind}`}</button></div>
      </div>
      {picking && <Picker data={{ ...data, items: data.items.filter(i => alike(i, l)) }} done={done} now={now} title="Link this list to" withPriors close={() => setPicking(false)} onPick={x => save({ itemId: x.itemId, leadId: x.leadId })} />}
    </Sheet>
  )
}

/** Leaving the box saves too, as on a phone it is easy to just tap somewhere else. Escape does not. */
function EditEntry({ text, save, cancel }: { text: string; save: (text: string) => void; cancel: () => void }) {
  const [v, setV] = useState(text)
  return <li className="row editrow">
    <input autoFocus value={v} maxLength={200} aria-label={`Edit ${text}`} enterKeyHint="done" onChange={e => setV(e.target.value)} onBlur={() => save(v.trim())}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save(v.trim()) } else if (e.key === 'Escape') { e.preventDefault(); cancel() } }} />
    <button type="button" className="link" onMouseDown={e => e.preventDefault()} onClick={() => save(v.trim())}>Save</button>
  </li>
}
/** The lists of one to-do, event or prior inside its edit screen, with a way to add one. */
export function LinkedLists({ item, leadId, start, ...p }: Base & { item: Item; leadId: string | null; start: string }) {
  const [adding, setAdding] = useState(false)
  const mine = p.data.lists.filter(l => (l.itemId === item.id && l.leadId === leadId) || forTrip(l, item, leadId, p.now))
  const loose = p.data.lists.filter(l => !l.itemId && l.id !== PACKING && alike(l, item))
  return (
    <fieldset><legend>Lists</legend>
      {mine.map(l => <button type="button" key={l.id} className="listlink" onClick={() => p.openList(l.id)}><ListIcon /><span>{l.name}{l.only && !item.only && <Lock label="Only you can see this" />}</span><small>{l.closedKey !== null ? tonight(l) : count(l)}</small></button>)}
      {adding ? <div className="newlink">
        {loose.map(l => <button type="button" key={l.id} className="chip" onClick={async () => {
          if (!(await p.send({ action: 'saveList', list: { ...l, itemId: item.id, leadId } }, d => patch(d, l.id, x => ({ ...x, itemId: item.id, leadId }))))) setAdding(false)
        }}>{l.name}</button>)}
        <NewList onCancel={() => setAdding(false)} create={async name => { const l = createList(p.send, name, item.id, leadId); if (!(await l.saved)) { setAdding(false); p.openList(l.id) } }} />
      </div> : <button type="button" className="chip new" onClick={() => setAdding(true)}>+ Add a list</button>}
    </fieldset>
  )
}
export type NewLink = { id: string; name: string }
/** Choosing lists for an item that is still being added; they are linked once it is saved. */
export function NewLists({ item, data, links, setLinks }: { item: Item; data: Data; links: NewLink[]; setLinks: (l: NewLink[]) => void }) {
  const [adding, setAdding] = useState(false)
  const loose = data.lists.filter(l => !l.itemId && l.id !== PACKING && alike(l, item) && !links.some(x => x.id === l.id))
  const add = (l: NewLink) => { setLinks([...links, l]); setAdding(false) }
  return (
    <fieldset><legend>Lists</legend>
      {links.map(l => <div key={l.id} className="linkedto"><span><b>{l.name}</b></span><button type="button" className="link red" onClick={() => setLinks(links.filter(x => x.id !== l.id))}>Remove</button></div>)}
      {adding ? <div className="newlink">
        {loose.map(l => <button type="button" key={l.id} className="chip" onClick={() => add({ id: l.id, name: l.name })}>{l.name}</button>)}
        <NewList onCancel={() => setAdding(false)} create={name => add({ id: newId(), name })} />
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
    <button key={l.id} className="listlabel" onClick={() => p.openList(l.id)}><ListIcon />{l.name}, {l.closedKey !== null ? tonight(l) : count(l)}</button>
  ))
}
const ListIcon = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></svg>
