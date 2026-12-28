'use client'
import { useState } from 'react'
import { addDays, fmt, today } from '../lib/dates.ts'
import type { Data, Item, Repeat, Tag } from '../lib/types.ts'
import { nextColor } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import Sheet from './Sheet.tsx'

export type Draft = { item: Item; isNew: boolean; start?: string }

// crypto.randomUUID needs https, so this also works on a phone testing over local wifi.
export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128
  return [...b].map(x => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}
export const blank = (kind: Item['kind'], date: string | null): Item => ({
  id: newId(), kind, title: '', notes: '', categoryId: null, personId: null, date, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [],
})
const LEADS: [number, string][] = [[1, '1 day'], [3, '3 days'], [7, '1 week'], [14, '2 weeks'], [30, '30 days']]
const REPEATS: [Repeat, string][] = [['none', 'Never'], ['daily', 'Every day'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Every month'], ['yearly', 'Every year']]

export default function ItemSheet({ draft, data, send, close }: { draft: Draft; data: Data; send: Send; close: () => void }) {
  const [it, setIt] = useState(draft.item)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const set = (p: Partial<Item>) => { setIt(x => ({ ...x, ...p })); setError('') }
  /** The name being typed for a new category, or null when that box is closed. */
  const [newCat, setNewCat] = useState<string | null>(null)
  const event = it.kind === 'event'
  const now = today()
  const repeating = !draft.isNew && draft.item.repeat !== 'none'

  async function run(body: Record<string, unknown>) {
    setBusy(true)
    const e = await send(body)
    if (e) { setError(e); setBusy(false) } else close()
  }
  /** Creates the typed category, or picks the existing one with that name. Returns its id, or null when it failed. */
  async function addCategory(): Promise<string | null> {
    const name = newCat!.trim()
    const same = data.categories.find(c => c.name.toLowerCase() === name.toLowerCase())
    const id = same?.id ?? newId()
    if (!same) {
      setBusy(true)
      const e = await send({ action: 'saveCategory', isNew: true, tag: { id, name, color: nextColor(data.categories) } })
      setBusy(false)
      if (e) { setError(e); return null }
    }
    set({ categoryId: id }); setNewCat(null)
    return id
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!it.title.trim()) return setError('Give it a name first.')
    if (event && !it.date) return setError('Pick a date for this event.')
    // Someone who types a new category and goes straight to Save means to use it.
    const categoryId = newCat?.trim() ? await addCategory() : it.categoryId
    if (newCat?.trim() && !categoryId) return
    run({ action: 'save', item: { ...it, categoryId }, isNew: draft.isNew })
  }
  const toggleLead = (days: number) => set({ leads: it.leads.some(l => l.days === days) ? it.leads.filter(l => l.days !== days) : [...it.leads, { days, text: '' }].sort((a, b) => b.days - a.days) })
  const extra = it.leads.filter(l => !LEADS.some(([d]) => d === l.days)).map(l => [l.days, `${l.days} days`] as [number, string])

  return (
    <Sheet title={draft.isNew ? 'Add' : 'Edit'} close={close}>
      <form onSubmit={save} noValidate>
        <div className="switch" role="group" aria-label="What is it?">
          <button type="button" aria-pressed={event} onClick={() => set({ kind: 'event', date: it.date ?? now })}>Event</button>
          <button type="button" aria-pressed={!event} onClick={() => set({ kind: 'todo' })}>To-do</button>
        </div>
        <input className="name" autoFocus={draft.isNew} value={it.title} maxLength={200} onChange={e => set({ title: e.target.value })} placeholder={event ? 'What is happening?' : 'What needs doing?'} aria-label="Name" />
        <div className="chips" role="group" aria-label="Date">
          {!event && <Chip on={!it.date} onClick={() => set({ date: null, time: null, repeat: 'none' })}>Any time</Chip>}
          <Chip on={it.date === now} onClick={() => set({ date: now, endDate: null })}>Today</Chip>
          <Chip on={it.date === addDays(now, 1)} onClick={() => set({ date: addDays(now, 1), endDate: null })}>Tomorrow</Chip>
        </div>
        <div className="pair">
          <label>Date<input type="date" value={it.date ?? ''} onChange={e => { const d = e.target.value || null; set({ date: d, endDate: d && it.endDate && it.endDate > d ? it.endDate : null }) }} /></label>
          {it.date && <label>Time<input type="time" value={it.time ?? ''} onChange={e => set({ time: e.target.value || null, endTime: e.target.value ? it.endTime : null })} /></label>}
        </div>
        {event && it.date && <div className="pair">
          <label>Last day<input type="date" min={it.date} value={it.endDate ?? it.date} onChange={e => set({ endDate: e.target.value > it.date! ? e.target.value : null })} /></label>
          {it.time && <label>Ends at<input type="time" value={it.endTime ?? ''} onChange={e => set({ endTime: e.target.value || null })} /></label>}
        </div>}
        <Pick label="Category" tags={data.categories} value={it.categoryId} none="None" onPick={categoryId => { set({ categoryId }); setNewCat(null) }}>
          {newCat === null ? <button type="button" className="chip new" onClick={() => setNewCat('')}>+ New category</button> : <div className="newcat">
            <input autoFocus data-own-enter value={newCat} maxLength={40} placeholder="Name of the category" aria-label="Name of the new category" onChange={e => setNewCat(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (newCat.trim() && !busy) addCategory() } }} />
            <button type="button" className="link" disabled={busy} onClick={() => newCat.trim() ? addCategory() : setNewCat(null)}>{newCat.trim() ? 'Create' : 'Cancel'}</button>
          </div>}
        </Pick>
        <Pick label="For" tags={data.people} value={it.personId} none="Unassigned" onPick={personId => set({ personId })} />
        {it.date && <label>Repeat<select value={it.repeat} onChange={e => set({ repeat: e.target.value as Repeat })}>{REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>}
        {event && it.date && <fieldset><legend>Remind us before</legend>
          <div className="chips">{[...LEADS, ...extra].map(([d, l]) => <Chip key={d} on={it.leads.some(x => x.days === d)} onClick={() => toggleLead(d)}>{l}</Chip>)}</div>
          {it.leads.map(l => <label key={l.days}>{l.days === 1 ? '1 day before' : `${l.days} days before`}, on {fmt(addDays(it.date!, -l.days), { weekday: 'short', day: 'numeric', month: 'short' })}
            <input value={l.text} maxLength={200} placeholder="What to do, like buy a present" onChange={e => set({ leads: it.leads.map(x => x.days === l.days ? { ...x, text: e.target.value } : x) })} /></label>)}
        </fieldset>}
        <label>Notes<textarea rows={2} value={it.notes} maxLength={4000} onChange={e => set({ notes: e.target.value })} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{draft.isNew ? 'Add' : 'Save'}</button>
        {!draft.isNew && <div className="danger">
          {repeating && draft.start && <button type="button" className="link" disabled={busy} onClick={() => run({ action: 'save', item: { ...draft.item, skips: [...draft.item.skips, draft.start!] }, isNew: false })}>Skip {fmt(draft.start, { day: 'numeric', month: 'short' })} only</button>}
          <button type="button" className="link red" disabled={busy} onClick={() => sure ? run({ action: 'delete', id: it.id }) : setSure(true)}>{sure ? (repeating ? 'Yes, delete every repeat' : 'Yes, delete it') : 'Delete'}</button>
        </div>}
      </form>
    </Sheet>
  )
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" className="chip" aria-pressed={on} onClick={onClick}>{children}</button>
}
function Pick({ label, tags, value, none, onPick, children }: { children?: React.ReactNode; label: string; tags: Tag[]; value: string | null; none: string; onPick: (id: string | null) => void }) {
  return <fieldset><legend>{label}</legend><div className="chips">
    <Chip on={!value} onClick={() => onPick(null)}>{none}</Chip>
    {tags.map(t => <Chip key={t.id} on={value === t.id} onClick={() => onPick(t.id)}><i className={`c-${t.color}`} aria-hidden />{t.name}</Chip>)}
    {children}
  </div></fieldset>
}
