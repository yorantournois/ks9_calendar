'use client'
import { useEffect, useRef, useState } from 'react'
import { fileSize, MAX_FILE, TYPES } from '../lib/files.ts'
import type { Extra, Item } from '../lib/types.ts'
import { MAX_EXTRAS } from '../lib/validate.ts'
import { newId } from './ItemSheet.tsx'
import Sheet from './Sheet.tsx'

const isPdf = (x: Extra) => x.file?.type === 'application/pdf'
const nameOf = (x: Extra) => x.label || (!x.file ? x.text.split('\n')[0] : isPdf(x) ? 'PDF' : 'Photo')
const url = (id: string) => `/api/files?id=${id}`

/** Makes a photo small enough to keep, but sharp enough to scan a code from. */
async function shrink(file: File): Promise<Blob> {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_FILE) throw new Error('This PDF is too big. The most is 4 MB. A screenshot of the page you need also works.')
    return file
  }
  if (TYPES.includes(file.type) && file.size < 600_000) return file
  const img = new Image(), src = URL.createObjectURL(file)
  try {
    img.src = src
    await img.decode().catch(() => { throw new Error('This file cannot be opened. Use a photo, a screenshot or a PDF.') })
    const by = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * by); c.height = Math.round(img.naturalHeight * by)
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
    const out = await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/jpeg', .82))
    if (!out) throw new Error('This photo cannot be made smaller. Try a screenshot of it.')
    return out
  } finally { URL.revokeObjectURL(src) }
}

/** The details in the form of an item. A file is stored as soon as it is picked; one that is not saved is cleaned up later. */
export function DetailsField({ extras, change, setBusy }: { extras: Extra[]; change: (f: (x: Extra[]) => Extra[]) => void; setBusy: (b: boolean) => void }) {
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [added, setAdded] = useState('')
  const [view, setView] = useState<Extra | null>(null)
  const pick = useRef<HTMLInputElement>(null)
  const set = (id: string, p: Partial<Extra>) => change(xs => xs.map(x => (x.id === id ? { ...x, ...p } : x)))
  async function add(files: File[]) {
    setError(''); setAdding(true); setBusy(true)
    const room = MAX_EXTRAS - extras.length
    try { for (const file of files.slice(0, room)) {
      const body = await shrink(file), id = newId()
      const r = await fetch(url(id), { method: 'POST', headers: { 'Content-Type': body.type }, body }).catch(() => { throw new Error('Not added: no connection. Try again.') })
      const j = await r.json().catch(() => ({ error: 'The file could not be added. Try again.' }))
      if (!r.ok) throw new Error(j.error)
      // The names that phones give to photos say nothing, those of documents often do.
      const label = j.type === 'application/pdf' ? file.name.replace(/\.pdf$/i, '').slice(0, 80) : ''
      change(xs => [...xs, { id, label, text: '', file: { type: j.type, size: j.size } }])
    }
    if (files.length > room) setError(`Only the first ${room} were added. The most is ${MAX_EXTRAS} details.`) } catch (e) { setError((e as Error).message) }
    setAdding(false); setBusy(false)
  }
  return <fieldset><legend>Details</legend>
    {!extras.length && <p className="explain">Things to have at hand: a booking number, a ticket, a QR code, a PDF.</p>}
    {extras.map((x, n) => <div className="prior" key={x.id} role="group" aria-label={`Detail ${n + 1}`}>
      {!x.file && <textarea autoFocus={x.id === added} rows={Math.min(6, x.text.split('\n').length)} value={x.text} maxLength={4000} placeholder="Number, code, link or text of an email" aria-label="Number, code, link or text" onChange={e => set(x.id, { text: e.target.value })} />}
      <input value={x.label} maxLength={80} placeholder={x.file ? 'Name, like Ticket (optional)' : 'Name, like Booking number (optional)'} aria-label="Name of this detail, optional" onChange={e => set(x.id, { label: e.target.value })} />
      <div className="placelinks">
        {x.file && <><span className="filekind">{isPdf(x) ? 'PDF' : 'Photo'}, {fileSize(x.file.size)}</span><button type="button" className="link" onClick={() => setView(x)}>View</button></>}
        <button type="button" className="link red" onClick={() => change(xs => xs.filter(y => y.id !== x.id))}>Remove</button>
      </div>
    </div>)}
    {extras.length < MAX_EXTRAS && <div className="chips">
      <button type="button" className="chip new" onClick={() => { const id = newId(); setAdded(id); change(xs => [...xs, { id, label: '', text: '', file: null }]) }}>+ Add a number or text</button>
      <button type="button" className="chip new" disabled={adding} onClick={() => pick.current!.click()}>{adding ? 'Adding…' : '+ Add photos or PDFs'}</button>
      <input ref={pick} hidden multiple type="file" accept="image/*,application/pdf" aria-label="Photos or PDFs" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) add(f) }} />
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
    {view && <Sheet title={nameOf(view)} close={() => setView(null)}><FileView x={view} /></Sheet>}
  </fieldset>
}

/** On the line of an item: opens its details without opening the form. */
export function DetailsButton<T extends Pick<Item, 'title' | 'extras'>>({ item, show }: { item: T; show: (i: T) => void }) {
  return <button className="where" onClick={() => show(item)} aria-label={`Details of ${item.title}: ${item.extras.map(nameOf).join(', ')}`}>
    <svg viewBox="0 0 24 24" aria-hidden><path d="m19.500 11.500-7.600 7.600a4.600 4.600 0 0 1-6.500-6.500l8-8a3.100 3.100 0 0 1 4.400 4.400l-7.900 7.900a1.500 1.500 0 0 1-2.200-2.200l7-7" /></svg><span>{item.extras.map(nameOf).join(', ')}</span>
  </button>
}
/** Everything at hand: codes to copy and files to show, large enough to scan. */
export function DetailsSheet({ item, close, edit }: { item: Pick<Item, 'title' | 'extras'>; close: () => void; edit: () => void }) {
  return <Sheet title={item.title} close={close}>
    <div className="details">
      <Extras extras={item.extras} />
      <button type="button" className="link" onClick={edit}>Edit</button>
    </div>
  </Sheet>
}
export function Extras({ extras }: { extras: Extra[] }) {
  return <>{extras.map(x => <section key={x.id}>{(x.file || (x.label && x.text)) && <h3>{nameOf(x)}</h3>}{x.file ? <FileView x={x} /> : <TextView text={x.text || x.label} />}</section>)}</>
}
/** The tickets of one journey, one at a time: swipe, or use the arrows. All are loaded at once, so the next one is there right away. */
export function Tickets({ tickets, what = 'ticket' }: { tickets: Extra[]; what?: string }) {
  const row = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(0)
  const go = (to: number) => row.current!.scrollTo({ left: to * row.current!.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const many = tickets.length > 1
  const arrow = (to: number, label: string, d: string) => <button type="button" className="turn" aria-label={label} disabled={to < 0 || to >= tickets.length} onClick={() => go(to)}><svg viewBox="0 0 24 24" aria-hidden><path d={d} /></svg></button>
  return <section className="tickets">
    <div className="turner">{many && arrow(n - 1, `Previous ${what}`, 'm14.500 5-7 7 7 7')}
      <h3 aria-live="polite">{nameOf(tickets[Math.min(n, tickets.length - 1)])}{many && <small>{n + 1} of {tickets.length}</small>}</h3>
      {many && arrow(n + 1, `Next ${what}`, 'm9.500 5 7 7-7 7')}</div>
    <div className="pages" ref={row} onScroll={e => setN(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}>
      {tickets.map((x, i) => <div key={x.id} inert={i !== n}><FileView x={x} /></div>)}
    </div>
  </section>
}
/** Text in which links can be tapped. A full stop or comma after a link is not part of it. */
export function Linked({ text }: { text: string }) {
  return <>{text.split(/((?:https?:\/\/|\bwww\.)[^\s<>"]*[^\s<>"().,;:!?])/).map((t, n) => (n % 2 ? <a key={n} href={t.startsWith('www.') ? `https://${t}` : t} target="_blank" rel="noreferrer">{t}</a> : t))}</>
}
function TextView({ text }: { text: string }) {
  const [said, setSaid] = useState('')
  async function copy() {
    try { await navigator.clipboard.writeText(text); setSaid('Copied') } catch { setSaid('Hold the text to copy it') }
    setTimeout(() => setSaid(''), 2500)
  }
  return <>
    <p className="value" data-long={text.length > 40}><Linked text={text} /></p>
    <button type="button" className="link" onClick={copy}><span role="status">{said || 'Copy'}</span></button>
  </>
}
export function FileView({ x }: { x: Extra }) {
  const [got, setGot] = useState<{ blob: Blob; src: string } | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let on = true
    fetch(url(x.id)).then(async r => {
      if (!r.ok) throw new Error((await r.json()).error)
      const blob = await r.blob()
      const src = await new Promise<string>(ok => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(blob) })
      if (on) setGot({ blob, src })
    }).catch(e => { if (on) setError(e instanceof TypeError ? 'No connection, so this file cannot be loaded.' : e.message) })
    return () => { on = false }
  }, [x.id])
  if (error) return <p className="error" role="alert">{error}</p>
  if (!got) return <p className="explain" role="status">Loading…</p>
  const file = new File([got.blob], `${nameOf(x).replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'file'}.${x.file!.type.split('/')[1].replace('jpeg', 'jpg')}`, { type: x.file!.type })
  const share = typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  return <>
    {!isPdf(x) && <img className="shot" src={got.src} alt={nameOf(x)} />}
    <div className="placelinks">
      {isPdf(x) && <a className="link maplink" href={url(x.id)} target="_blank" rel="noreferrer">Open PDF</a>}
      {/* Closing the share menu is not an error. */}
      {share && <button type="button" className="link" onClick={() => navigator.share({ files: [file] }).catch(() => {})}>Share or save</button>}
    </div>
  </>
}
