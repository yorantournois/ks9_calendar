'use client'
import { useState } from 'react'
import { diffDays, fmt, today } from '../lib/dates.ts'
import { eventColor } from '../lib/kinds.ts'
import type { Data, Lead } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { endOf, PriorFields, PriorMore, type Draft, type ListTools } from './ItemSheet.tsx'
import { LinkedLists } from './Lists.tsx'
import Sheet from './Sheet.tsx'

/** Edits one prior. It is stored inside its parent, so the two can never lose each other. */
export default function PriorSheet({ draft, lists, data, send, close, openParent }: { lists: ListTools; draft: Draft; data: Data; send: Send; close: () => void; openParent: () => void }) {
  const parent = data.items.find(i => i.id === draft.item.id) ?? draft.item
  /** Adding one from the trip starts here too, with an id that nothing has yet. */
  const [isNew] = useState(() => !draft.item.leads.some(l => l.id === draft.priorId))
  const [lead, setLead] = useState<Lead>(() => draft.item.leads.find(l => l.id === draft.priorId) ?? { id: draft.priorId!, text: '', amount: Math.min(7, Math.max(1, diffDays(today(), draft.start || today()))), unit: 'days', personId: null, deadline: true })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Closed is the tick of this turn, as with any to-do.
  const key = `${draft.start ?? parent.date ?? ''}|${lead.id}`, was = endOf(data, lists.done, parent.id, key)
  const [closed, setClosed] = useState(was)
  async function store(leads: Lead[], loose = false) {
    setBusy(true)
    const e = await send({ action: 'save', item: { ...parent, leads }, isNew: false })
      ?? (loose ? await send({ action: 'unnest', parentId: parent.id, leadId: lead.id, start: draft.start ?? parent.date ?? '' }) : null)
    if (e) { setError(e); return setBusy(false) }
    close()
    if (!isNew && !loose && closed !== was && leads.some(l => l.id === lead.id)) lists.tick({ ...parent, leads }, key, !!closed, closed === 'skipped')
  }
  const edited = isNew ? [...parent.leads, lead] : parent.leads.map(l => (l.id === lead.id ? lead : l))
  return (
    <Sheet title={isNew ? 'New prior' : 'Edit prior'} close={close}>
      <form noValidate onSubmit={e => { e.preventDefault(); if (busy) return; if (isNew && !lead.text.trim()) return setError('Type what has to happen first.'); store(edited) }}>
        <button type="button" className={`parentlink c-${parent.kind === 'event' ? eventColor(parent) : data.categories.find(c => c.id === parent.categoryId)?.color ?? 'grey'}`} onClick={openParent}>
          <i aria-hidden /><span>Before <b>{parent.title}</b><small>{draft.start && fmt(draft.start, { weekday: 'short', day: 'numeric', month: 'short' })}{parent.time && ` ${parent.time}`}</small></span><em>{parent.synced ? 'View' : 'Edit'}</em>
        </button>
        {!isNew && <LinkedLists {...lists} item={parent} leadId={lead.id} start={draft.start ?? ''} />}
        <div className="prior plain"><PriorFields focus={isNew} lead={lead} date={draft.start ?? parent.date} time={parent.time} people={data.people} places={data.places} send={send} set={p => { setLead(l => ({ ...l, ...p })); setError('') }} /></div>
        <PriorMore lead={lead} parent={parent} date={draft.start ?? parent.date} time={parent.time} data={data} set={p => { setLead(l => ({ ...l, ...p })); setError('') }} change={f => setLead(l => ({ ...l, extras: f(l.extras ?? []) }))} setBusy={setBusy} {...(!isNew && { closed, setClosed })} />
        {parent.repeat !== 'none' && <p className="explain">{parent.title} repeats, so this counts every time.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{isNew ? 'Add' : 'Save'}</button>
        {!isNew && <div className="danger"><button type="button" className="link" disabled={busy} onClick={() => store(edited, true)}>Make it its own to-do</button><button type="button" className="link red" disabled={busy} onClick={() => store(parent.leads.filter(l => l.id !== lead.id))}>Remove</button></div>}
      </form>
    </Sheet>
  )
}
