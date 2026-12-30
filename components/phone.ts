'use client'
import { forgetAll } from './offline.ts'
import { forgetPrefs, sendPrefs } from './prefs.ts'

/** Loads the page again, now for someone else or for nobody. The preview does this in its own way. */
export const again = { run: () => location.reload() }
/** Where a phone kept whose it was before there were accounts. */
export const OLD = 'ks9-me'
const TOLD = 'ks9-phone-of'
const kept = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const keep = (key: string, v: string | null) => { try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key) } catch {} }
const subscription = async () => (await navigator.serviceWorker?.getRegistration('/'))?.pushManager?.getSubscription()
const tell = (body: unknown) => fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

/** The reminders of this phone are for whoever is signed in on it. */
export async function claimPhone(me: string) {
  if (kept(TOLD) === me) return
  const sub = await subscription()
  if (sub && !(await tell({ action: 'on', phone: sub.toJSON() })).ok) return
  keep(TOLD, me)
}
/** Returns an error message, or nothing. A phone that nobody is signed in on gets no reminders and keeps nothing. */
export async function leave(): Promise<string | void> {
  try {
    await sendPrefs()
    const sub = await subscription().catch(() => null)
    if (sub) { await tell({ action: 'off', phone: sub.toJSON() }); await sub.unsubscribe() }
    if (!(await fetch('/api/login', { method: 'DELETE' })).ok) return 'This did not work. Try again in a moment.'
  } catch { return 'No connection. Try again when you have internet.' }
  keep(TOLD, null); keep(OLD, null); forgetPrefs()
  await forgetAll()
  again.run()
}
export const whoseBefore = () => kept(OLD)
