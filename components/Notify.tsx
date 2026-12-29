'use client'
import { useEffect, useState } from 'react'
import Sheet from './Sheet.tsx'

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i])
/** null when it worked, otherwise what went wrong. */
async function ask(body: unknown): Promise<string | null> {
  try {
    const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return r.ok ? null : (await r.json()).error
  } catch { return 'No connection. Try again.' }
}
type State = 'looking' | 'cannot' | 'install' | 'blocked' | 'off' | 'on'

/** Notifications of this phone: on or off, and a test. Every phone has its own switch. */
export default function Notify({ close }: { close: () => void }) {
  const [state, setState] = useState<State>('looking')
  const [key, setKey] = useState('')
  const [phone, setPhone] = useState<PushSubscription | null>(null)
  const [error, setError] = useState('')
  const [said, setSaid] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { (async () => {
    // Asked for beforehand: an iPhone only shows its question straight after a tap.
    const r = await fetch('/api/push').then(async r => ({ ok: r.ok, j: await r.json() })).catch(() => ({ ok: false, j: { error: 'No connection. Try again.' } }))
    if (!r.ok) { setError(r.j.error); return setState('cannot') }
    setKey(r.j.key)
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState(/iPhone|iPad/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent) ? 'install' : 'cannot')
    if (Notification.permission === 'denied') return setState('blocked')
    const reg = await navigator.serviceWorker.getRegistration('/'), sub = await reg?.pushManager.getSubscription()
    if (sub && Notification.permission === 'granted' && same(sub.options.applicationServerKey, bytes(r.j.key))) { setPhone(sub); await ask({ action: 'on', phone: sub.toJSON() }); return setState('on') }
    setState('off')
  })().catch(() => { setError('This browser cannot show notifications.'); setState('cannot') }) }, [])

  async function run(work: () => Promise<string | null | void>) {
    if (busy) return
    setBusy(true); setError(''); setSaid('')
    try { const e = await work(); if (e) setError(e) } catch (e) { setError(`This did not work: ${(e as Error).message}`) }
    setBusy(false)
  }
  const on = () => run(async () => {
    const answer = await Notification.requestPermission()
    if (answer === 'denied') return setState('blocked')
    if (answer !== 'granted') return 'You need to allow notifications first.'
    await navigator.serviceWorker.register('/sw.js')
    const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription()
    if (old) await old.unsubscribe()
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })
    const failed = await ask({ action: 'on', phone: sub.toJSON() })
    if (failed) { await sub.unsubscribe(); return failed }
    setPhone(sub); setState('on')
  })
  const off = () => run(async () => { const e = await ask({ action: 'off', phone: phone!.toJSON() }); if (e) return e; await phone!.unsubscribe(); setPhone(null); setState('off') })
  const test = (later: boolean) => run(async () => { const e = await ask({ action: 'test', later, phone: phone!.toJSON() }); if (e) return e; setSaid(later ? 'It comes in 15 seconds. Close the app or lock your phone now.' : 'Sent. It should show up within a few seconds.') })
  return <Sheet title="Notifications" close={close}>
    <div className="details">
      {state === 'looking' && <p className="explain" role="status">Looking…</p>}
      {state === 'install' && <p>On an iPhone this only works from the icon on your Home Screen. In Safari, tap Share and then Add to Home Screen, open the app from there, and come back to this screen.</p>}
      {state === 'cannot' && !error && <p>This browser cannot show notifications.</p>}
      {state === 'blocked' && <p>Notifications of this app are blocked on this phone. Allow them in the settings of your phone, under Notifications or Apps, and open this screen again.</p>}
      {state === 'off' && <><p className="explain">Off on this phone. Each phone has its own switch.</p><button type="button" className="primary" disabled={busy} onClick={on}>{busy ? 'Turning on…' : 'Turn on for this phone'}</button></>}
      {state === 'on' && <><p className="explain">On for this phone. For now only tests are sent, no reminders yet.</p>
        <div className="chips"><button type="button" className="chip" disabled={busy} onClick={() => test(false)}>Send a test now</button><button type="button" className="chip" disabled={busy} onClick={() => test(true)}>Send a test in 15 seconds</button></div>
        <button type="button" className="link" disabled={busy} onClick={off}>Turn off for this phone</button></>}
      {said && <p role="status">{said}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </Sheet>
}
