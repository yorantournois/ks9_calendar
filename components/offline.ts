'use client'
import { isTrip } from '../lib/trips.ts'
import type { Data } from '../lib/types.ts'

// Names shared with public/sw.js, which serves what is kept here.
const APP = 'ks9-app', DATA = 'ks9-data', FILES = 'ks9-files'
/** Says that data came out of the phone itself, and from when it is. */
export const SAVED_AT = 'X-Saved-At'

/** The files of trips that are not over yet: those are needed at a gate or abroad. */
export function tripFiles(data: Data, now: string): string[] {
  return [...new Set(data.items.filter(i => isTrip(i) && (i.endDate ?? i.date!) >= now)
    .flatMap(i => [...i.extras, ...(i.plans ?? []).flatMap(p => p.extras), ...i.leads.flatMap(l => l.extras ?? [])]).filter(x => x.file).map(x => x.id))]
}
const url = (id: string) => `/api/files?id=${id}`

/** Turns it on, and keeps the app itself. False where it cannot work, like in the preview. */
export async function keepApp(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return false
  try {
    await navigator.serviceWorker.register('/sw.js')
    navigator.storage?.persist?.().catch(() => {})
    const page = await fetch('/', { cache: 'no-store' })
    if (!page.ok) return true
    const html = await page.clone().text(), cache = await caches.open(APP)
    // The page as it is now, with everything it loads: scripts and styles, and the letters those styles ask for.
    const parts = new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+\.(?:js|css)/g)].map(m => m[0].split('?')[0]))
    for (const e of performance.getEntriesByType('resource')) { const p = new URL(e.name).pathname; if (p.startsWith('/_next/static/')) parts.add(p) }
    for (const p of parts) if (!(await cache.match(p))) { const r = await fetch(p); if (r.ok) await cache.put(p, r) }
    await cache.put('/', page)
    for (const r of await cache.keys()) { const p = new URL(r.url).pathname; if (p !== '/' && !parts.has(p)) await cache.delete(r) }
    return true
  } catch { return false }
}

let last = ''
/** Keeps the newest data, and the files of coming trips. Returns how many of those files are on the phone. */
export async function keepData(data: Data, now: string): Promise<{ kept: number; of: number }> {
  const body = JSON.stringify(data), want = tripFiles(data, now), files = await caches.open(FILES)
  // Also without a change now and then, as the time shows how old it is.
  const minute = String(Math.floor(Date.now() / 3e5))
  if (last !== minute + body) { await (await caches.open(DATA)).put('/api/data', new Response(body, { headers: { 'Content-Type': 'application/json', [SAVED_AT]: String(Date.now()) } })); last = minute + body }
  for (const r of await files.keys()) if (!want.includes(new URL(r.url).searchParams.get('id') ?? '')) await files.delete(r)
  let kept = 0
  for (const id of want) {
    if (await files.match(url(id))) { kept++; continue }
    try { const r = await fetch(url(id)); if (r.ok) { await files.put(url(id), r); kept++ } } catch {}
  }
  return { kept, of: want.length }
}
/** Someone who is signed out keeps nothing. */
export const forgetAll = async () => { try { for (const c of [APP, DATA, FILES]) await caches.delete(c) } catch {} }
