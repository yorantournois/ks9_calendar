'use client'
import { useState } from 'react'
import { fmt } from '../lib/dates.ts'
import { eventColor } from '../lib/kinds.ts'
import type { Data, Follow, Item, Kind, Tag } from '../lib/types.ts'
import { MAX_STEPS } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import { Switch } from './Filters.tsx'
import { newId, type Draft, type ListTools } from './ItemSheet.tsx'
import { LinkedLists } from './Lists.tsx'
import Sheet from './Sheet.tsx'

export const newFollow = (id: string, since: string): Follow => ({ id: id.slice(0, 8), kind: 'event', text: '', personId: null, when: 'ask', amount: 0, since })
/** What a posterior hangs under: an item, or another posterior. */
type Above = { kind: Kind; title: string }
export const followName = (f: Follow, parent: Above) => f.text || `After ${parent.title}`
export const next = (f: Follow) => f.rest?.follows ?? []
const withNext = (f: Follow, follows: Follow[]): Follow => ({ ...f, rest: { notes: '', place: '', categoryId: null, leads: [], ...f.rest, follows } })
export function followWhen(f: Follow, parent: Above) {
  if (f.when === 'ask') return parent.kind === 'event' ? 'Asks for a date when it is over' : 'Asks for a date when done'
  if (f.when === 'none') return 'Any time after'
  return `${f.amount} ${f.amount === 1 ? f.when.slice(0, -1) : f.when} after`
}

export function FollowFields({ follow: f, parentIsEvent, people, focus, set, children }: { follow: Follow; parentIsEvent: boolean; people: Tag[]; focus?: boolean; set: (p: Partial<Follow>) => void; children?: React.ReactNode }) {
  const counted = f.when === 'hours' || f.when === 'days'
  const chip = (id: string | null, name: string, color?: string) => <button type="button" key={name} className="chip" aria-pressed={f.personId === id} onClick={() => set({ personId: id })}>{color && <i className={`c-${color}`} aria-hidden />}{name}</button>
  return <>
    <input autoFocus={focus} value={f.text} maxLength={200} placeholder="What comes after this?" aria-label="What comes after this?" onChange={e => set({ text: e.target.value })} />
    <Switch label="What it becomes" value={f.kind} options={[['event', 'Event'], ['todo', 'To-do']]} onPick={k => set({ kind: k as Kind, ...(k === 'event' && f.when === 'none' && { when: 'ask' as const }) })} />
    <div className="when" data-loose={!counted}>
      {counted && <input type="number" inputMode="numeric" min={1} max={f.when === 'hours' ? 720 : 365} value={f.amount || ''} aria-label="How long after" onChange={e => set({ amount: Math.trunc(Number(e.target.value)) || 0 })} />}
      <select value={f.when} aria-label="When it starts" onChange={e => { const when = e.target.value as Follow['when']; set({ when, amount: when === 'hours' || when === 'days' ? f.amount || 1 : 0 }) }}>
        <option value="ask">{parentIsEvent ? 'Ask me when it is over' : 'Ask me when it is done'}</option>
        <option value="days">{counted ? (f.amount === 1 ? 'day' : 'days') : 'Some days after'}</option>
        <option value="hours">{counted ? (f.amount === 1 ? 'hour' : 'hours') : 'Some hours after'}</option>
        {f.kind === 'todo' && <option value="none">Any time after</option>}
      </select>
      {counted && <span>after</span>}
    </div>
    <div className="chips">{chip(null, 'Same person')}{people.map(p => chip(p.id, p.name, p.color))}{children}</div>
  </>
}

/** One step of a chain with everything that comes after it, so a whole process can be filled in at once. */
export function FollowSteps({ follow: f, parentIsEvent, people, focus, depth = 1, set, children }: { follow: Follow; parentIsEvent: boolean; people: Tag[]; focus?: boolean; depth?: number; set: (f: Follow) => void; children?: React.ReactNode }) {
  const [fresh, setFresh] = useState('')
  const change = (id: string, to: Follow | null) => set(withNext(f, next(f).flatMap(x => (x.id !== id ? [x] : to ? [to] : next(x)))))
  return <>
    <FollowFields follow={f} parentIsEvent={parentIsEvent} people={people} focus={focus} set={p => set({ ...f, ...p })}>{children}</FollowFields>
    {next(f).map(x => <div className="step" key={x.id} role="group" aria-label={`After ${f.text || 'this'}`}>
      <p className="explain">Then, after {f.text ? <b>{f.text}</b> : 'that'}</p>
      <FollowSteps follow={x} parentIsEvent={f.kind === 'event'} people={people} depth={depth + 1} focus={x.id === fresh} set={to => change(x.id, to)}>
        <button type="button" className="link red" onClick={() => change(x.id, null)}>Remove</button>
      </FollowSteps>
    </div>)}
    {depth < MAX_STEPS && <button type="button" className="chip new" onClick={() => { const x = { ...newFollow(newId(), f.since), kind: 'todo' as const }; setFresh(x.id); set(withNext(f, [...next(f), x])) }}>+ Then after {f.text ? `"${f.text.length > 18 ? f.text.slice(0, 17) + '…' : f.text}"` : 'this'}</button>}
  </>
}

/** A posterior under its parent in the to-do list: greyed out, because its turn has not come. */
export function FollowRow({ item, follow: f, start, data, open, label, above = item, top = f, depth = 0, person: inherited = item.personId }: { above?: Above; top?: Follow; depth?: number; person?: string | null; item: Item; follow: Follow; start: string; data: Data; open: (d: Draft) => void; label: React.ReactNode }) {
  const personId = f.personId ?? inherited, person = data.people.find(p => p.id === personId)
  return <>
    <li className="row" data-nested data-after style={{ '--depth': Math.min(depth, 4) } as React.CSSProperties}>
      <span className="arrow" aria-hidden><svg viewBox="0 0 24 24"><path d="M6 5v7a3 3 0 0 0 3 3h9M14.5 11l4 4-4 4" /></svg></span>
      <div className="cellbody"><button className="body" onClick={() => open({ item, isNew: false, start, followId: top.id })}>
        <span className="title">{followName(f, above)}</span>
        <span className="sub">{f.kind === 'event' ? 'Event' : 'To-do'}, {followWhen(f, above).replace(/^[A-Z]/, c => c.toLowerCase())}</span>
      </button>{label}</div>
      {person && <span className={`who c-${person.color}`}>{person.name}</span>}
    </li>
    {next(f).map(x => <FollowRow key={x.id} item={item} follow={x} start={start} data={data} open={open} label={null} above={{ kind: f.kind, title: followName(f, above) }} top={top} depth={depth + 1} person={personId} />)}
  </>
}

/** Edits one posterior, or starts it before its parent is done. */
export default function FollowSheet({ draft, lists, data, send, close, openParent, startNow }: { lists: ListTools; draft: Draft; data: Data; send: Send; close: () => void; openParent: () => void; startNow: (parent: Item, f: Follow) => Promise<string | null> }) {
  const parent = data.items.find(i => i.id === draft.item.id) ?? draft.item
  const [follow, setFollow] = useState<Follow>(() => draft.item.follows.find(f => f.id === draft.followId)!)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function store(follows: Follow[], now = false) {
    setBusy(true)
    const e = (await send({ action: 'save', item: { ...parent, follows }, isNew: false }))
    if (e) { setError(e); return setBusy(false) }
    close()
    if (now) startNow(parent, follow)
  }
  const edited = parent.follows.map(f => (f.id === follow.id ? follow : f))
  return (
    <Sheet title="Edit posterior" close={close}>
      <form noValidate onSubmit={e => { e.preventDefault(); if (!busy) store(edited) }}>
        <button type="button" className={`parentlink c-${parent.kind === 'event' ? eventColor(parent) : data.categories.find(c => c.id === parent.categoryId)?.color ?? 'grey'}`} onClick={openParent}>
          <i aria-hidden /><span>After <b>{parent.title}</b><small>{draft.start && fmt(draft.start, { weekday: 'short', day: 'numeric', month: 'short' })}{parent.time && ` ${parent.time}`}</small></span><em>Edit</em>
        </button>
        <LinkedLists {...lists} item={parent} leadId={follow.id} start={draft.start ?? ''} />
        <div className="prior plain"><FollowSteps follow={follow} parentIsEvent={parent.kind === 'event'} people={data.people} set={f => { setFollow(f); setError('') }} /></div>
        {parent.repeat !== 'none' && <p className="explain">{parent.title} repeats, so this comes after it every time.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>Save</button>
        <div className="danger"><button type="button" className="link" disabled={busy} onClick={() => store(edited, true)}>Start it now</button><button type="button" className="link red" disabled={busy} onClick={() => store(parent.follows.flatMap(f => (f.id === follow.id ? next(follow) : [f])))}>Remove</button></div>
      </form>
    </Sheet>
  )
}
