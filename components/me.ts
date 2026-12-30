'use client'
import { useSyncExternalStore } from 'react'
import { someone } from '../lib/log.ts'

/** Whose phone this is. Kept on the phone itself, and sent along with every change so the app can say who did what. */
const KEY = 'ks9-me', heard = new Set<() => void>()
let held: string | null = null
export function getMe(): string { try { return someone(localStorage.getItem(KEY)) ?? '' } catch { return held ?? '' } }
export function setMe(id: string) {
  held = id
  try { localStorage.setItem(KEY, id) } catch {}
  heard.forEach(f => f())
  tellServer(id).catch(() => {})
}
export const useMe = () => useSyncExternalStore(f => { heard.add(f); return () => heard.delete(f) }, getMe, () => '')
/** The notifications of this phone go by the same answer. */
async function tellServer(person: string) {
  const sub = await (await navigator.serviceWorker?.getRegistration('/'))?.pushManager?.getSubscription()
  if (sub) await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'on', phone: sub.toJSON(), person }) })
}
