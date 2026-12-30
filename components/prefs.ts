'use client'
import { useEffect, useState } from 'react'
import type { Data } from '../lib/types.ts'
import { OLD } from './phone.ts'

/** What somebody likes, kept with the account and also on the phone, so it is there at once and without internet. */
const KEYS = { reminder: 'ks9-reminder', ahead: 'ks9-ahead', home: 'ks9-home-filter' }
export type Pref = keyof typeof KEYS
const NAMES = Object.keys(KEYS) as Pref[], OF = 'ks9-prefs-of', UNSENT = 'ks9-prefs-unsent'
const get = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const put = (key: string, v: string | null) => { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, v) } catch {} }
const unsent = () => (get(UNSENT) ?? '').split(',').filter(n => n in KEYS) as Pref[]
const mark = (n: Pref, on: boolean) => { const all = unsent().filter(x => x !== n); if (on) all.push(n); put(UNSENT, all.length ? all.join(',') : null) }

const watching = new Set<() => void>()
const changed = () => watching.forEach(f => f())
export const readPref = (n: Pref): unknown => JSON.parse(get(KEYS[n]) ?? 'null')
/** Goes along when it changes, here or on another phone. */
export function usePref<T>(load: () => T, first: () => T = load): T {
  const [v, set] = useState(first)
  useEffect(() => { const f = () => set(load()); f(); watching.add(f); return () => { watching.delete(f) } }, [load])
  return v
}

// An answer that was asked for before the last change here does not know about it yet.
let count = 0
export const prefsNow = () => count
let sending: Promise<void> = Promise.resolve()
/** Hands over what the account does not have yet. Without internet it stays for later. */
export const sendPrefs = () => (sending = sending.then(async () => {
  for (const n of unsent()) {
    const value = get(KEYS[n])
    if (value === null) { mark(n, false); continue }
    try {
      const r = await fetch('/api/prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: n, value: JSON.parse(value) }) })
      if (!r.ok) continue
      count++
      if (get(KEYS[n]) === value) mark(n, false)
    } catch { return }
  }
}))
export function savePref(n: Pref, value: unknown) { put(KEYS[n], JSON.stringify(value)); mark(n, true); count++; changed(); sendPrefs() }

/** What the account knows, as it was when it was asked for. What only this phone has goes to the account: that is how the choices from before there were accounts come along. */
export function takePrefs(d: Data, asked: number) {
  if (!d.me || !d.prefs) return
  const of = get(OF) ?? get(OLD)
  if (of && of !== d.me) forgetPrefs()
  put(OF, d.me); put(OLD, null)
  if (asked === count) {
    let other = false
    for (const n of NAMES) {
      if (unsent().includes(n)) continue
      if (n in d.prefs) { const v = JSON.stringify(d.prefs[n]); if (v !== get(KEYS[n])) { put(KEYS[n], v); other = true } }
      else if (get(KEYS[n]) !== null) mark(n, true)
    }
    if (other) changed()
  }
  if (unsent().length) sendPrefs()
}
export function forgetPrefs() { for (const n of NAMES) put(KEYS[n], null); put(UNSENT, null); put(OF, null) }
