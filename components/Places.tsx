'use client'
import { useState } from 'react'
import { place, spotText, toSpot } from '../lib/place.ts'
import type { Data, Spot } from '../lib/types.ts'
import type { Send } from './App.tsx'
import { newId } from './ItemSheet.tsx'
import Sheet from './Sheet.tsx'

const byName = (places: Spot[]) => [...places].sort((a, b) => a.name.localeCompare(b.name))
export const Pin = () => <svg viewBox="0 0 24 24" aria-hidden><path d="M12 21s6.5-6.2 6.5-11a6.5 6.5 0 0 0-13 0c0 4.800 6.500 11 6.500 11z" /><circle cx="12" cy="10" r="2.300" /></svg>
const store = (send: Send, spot: Spot, isNew: boolean) => send({ action: 'savePlace', place: spot, isNew }, d => ({ ...d, places: isNew ? [...d.places, spot] : d.places.map(x => (x.id === spot.id ? spot : x)) }))

/** A location: pick a favourite, type it, or find it in Google Maps and bring it back as a copied link. */
export function PlaceField({ value, set, places, send }: { value: string; set: (v: string) => void; places: Spot[]; send: Send }) {
  const [hint, setHint] = useState('')
  const [saving, setSaving] = useState<Spot | null>(null)
  const [picking, setPicking] = useState(false)
  const found = place(value), linked = /https?:\/\//i.test(value)
  const mine = places.find(s => spotText(s) === value.trim())
  return <div className="placefield">
    <label>Location<input value={value} maxLength={1000} onChange={e => { set(e.target.value); setHint('') }} placeholder="Address, name or Google Maps link" autoComplete="off" /></label>
    <button type="button" className="chip" onClick={() => setPicking(true)}><Star />Favourites</button>
    <div className="placelinks">
      <a className="link maplink" href={found?.url ?? 'https://www.google.com/maps'} target="_blank" rel="noreferrer">{linked ? 'Open link' : 'Find in Google Maps'}</a>
      <PasteLink value={value} set={set} say={setHint} />
      {found && !mine && <button type="button" className="link" onClick={() => setSaving({ id: newId(), ...toSpot(value) })}>Add to favourites</button>}
    </div>
    {hint && <p className="explain" role="status">{hint}</p>}
    {picking && <Favourites places={places} current={mine?.id} close={() => setPicking(false)} pick={s => { set(spotText(s)); setHint(''); setPicking(false) }} add={() => { setPicking(false); setSaving({ id: newId(), name: '', place: '' }) }} />}
    {saving && <SpotSheet spot={saving} isNew send={send} close={() => setSaving(null)} saved={s => set(spotText(s))} />}
  </div>
}
/** The popup to pick a favourite from. Searching only shows once there are enough to need it. */
function Favourites({ places, current, pick, add, close }: { places: Spot[]; current?: string; pick: (s: Spot) => void; add: () => void; close: () => void }) {
  const [find, setFind] = useState('')
  const list = byName(places).filter(s => `${s.name} ${s.place}`.toLowerCase().includes(find.trim().toLowerCase()))
  return <Sheet title="Favourites" close={close}>
    <div className="spot">
      {places.length > 8 && <input data-own-enter enterKeyHint="done" value={find} placeholder="Search" aria-label="Search your favourites" onChange={e => setFind(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (list.length === 1) pick(list[0]) } }} />}
      {list.length > 0 && <ul className="favs">{list.map(s => <li key={s.id} className="row place"><button type="button" className="body" aria-current={s.id === current || undefined} onClick={() => pick(s)}>
        <span className="title">{s.name}</span>{s.place && !/^https?:/i.test(s.place) && <span className="sub">{s.place}</span>}</button></li>)}</ul>}
      {!list.length && <p className="empty">{places.length ? 'No favourite with that name.' : 'No favourites yet.'}</p>}
      <button type="button" className="chip new" onClick={add}>+ Add a place</button>
    </div>
  </Sheet>
}
const Star = () => <svg className="sicon" viewBox="0 0 24 24" aria-hidden><path d="m12 4 2.500 5.100 5.600.8-4 4 .9 5.600-5-2.700-5 2.700.9-5.600-4-4 5.600-.8z" /></svg>
function PasteLink({ value, set, say }: { value: string; set: (v: string) => void; say: (hint: string) => void }) {
  async function paste() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (!text) return say('Nothing is copied yet. In Google Maps, tap Share and then Copy link.')
      // What was typed stays as the name in front of a bare link.
      const name = value.replace(/https?:\/\/\S+/gi, '').trim()
      set((/^https?:\/\/\S+$/i.test(text) && name ? `${name} ${text}` : text).slice(0, 1000)); say('')
    } catch { say('Pasting is not allowed here. Hold the field and choose Paste instead.') }
  }
  return <button type="button" className="link" onClick={paste}>Paste link</button>
}

/** The favourites themselves, in the Lists tab. */
export default function Places({ data, send }: { data: Data; send: Send }) {
  const [open, setOpen] = useState<{ spot: Spot; isNew: boolean } | null>(null)
  return <section><h2>Places</h2>
    {!data.places.length && <p className="empty">Your favourite places, to pick when you add a location.</p>}
    {data.places.length > 0 && <ul>{byName(data.places).map(s => <li key={s.id} className="row place">
      <button className="body" onClick={() => setOpen({ spot: s, isNew: false })}><span className="title">{s.name}</span>{s.place && !/^https?:/i.test(s.place) && <span className="sub">{s.place}</span>}</button>
      <a className="where" data-bare href={place(spotText(s))!.url} target="_blank" rel="noreferrer" aria-label={`Open ${s.name} in Google Maps`}><Pin /></a>
    </li>)}</ul>}
    <button className="chip new" onClick={() => setOpen({ spot: { id: newId(), name: '', place: '' }, isNew: true })}>+ Add a place</button>
    {open && <SpotSheet key={open.spot.id} {...open} send={send} close={() => setOpen(null)} />}
  </section>
}
function SpotSheet({ spot, isNew, send, close, saved }: { spot: Spot; isNew: boolean; send: Send; close: () => void; saved?: (s: Spot) => void }) {
  const [s, setS] = useState(spot)
  const [hint, setHint] = useState('')
  const [error, setError] = useState('')
  const [sure, setSure] = useState(false)
  const set = (p: Partial<Spot>) => { setS(x => ({ ...x, ...p })); setError(''); setHint('') }
  async function save() {
    const to = { ...s, name: s.name.trim(), place: s.place.trim() }
    if (!to.name) return setError('Give the place a name first.')
    const failed = await store(send, to, isNew)
    if (failed) return setError(failed)
    saved?.(to); close()
  }
  // Not a form of its own: it can open from inside the form of an item.
  const enter = { 'data-own-enter': true, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); save() } } }
  return <Sheet title={isNew ? 'New place' : 'Edit place'} close={close}>
    <div className="spot">
      <label>Name<input {...enter} data-focus={!s.name || undefined} value={s.name} maxLength={60} placeholder="Like Garden centre" onChange={e => set({ name: e.target.value })} /></label>
      <label>Address or Google Maps link<input {...enter} value={s.place} maxLength={900} placeholder="Not needed if the name is enough" autoComplete="off" onChange={e => set({ place: e.target.value })} /></label>
      <div className="placelinks">
        <a className="link maplink" href={place([s.name, s.place].filter(Boolean).join(' '))?.url ?? 'https://www.google.com/maps'} target="_blank" rel="noreferrer">{/https?:/i.test(s.place) ? 'Open link' : 'Find in Google Maps'}</a>
        <PasteLink value="" set={v => { const t = toSpot(v); set(/https?:/i.test(v) ? { place: t.place, name: s.name || t.name } : { place: v.slice(0, 900) }) }} say={setHint} />
      </div>
      {hint && <p className="explain" role="status">{hint}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="primary" onClick={save}>{isNew ? 'Add to favourites' : 'Save'}</button>
      {!isNew && <div className="danger"><button type="button" className="link red" onClick={async () => { if (!sure) return setSure(true); if (!(await send({ action: 'deletePlace', id: s.id }, d => ({ ...d, places: d.places.filter(x => x.id !== s.id) })))) close() }}>{sure ? 'Yes, remove it' : 'Remove from favourites'}</button></div>}
    </div>
  </Sheet>
}
