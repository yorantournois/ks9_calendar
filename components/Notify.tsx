'use client'
import { useEffect, useState } from 'react'
import { PEOPLE } from '../lib/types.ts'
import { Switch } from './Filters.tsx'
import Sheet from './Sheet.tsx'

const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i])
/** The answer of the server, or in error what went wrong. person is whose phone this is. */
async function ask(body: unknown): Promise<{ person?: string | null; error?: string }> {
  try {
    const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return await r.json()
  } catch { return { error: 'No connection. Try again.' } }
}
type State = 'looking' | 'cannot' | 'install' | 'blocked' | 'off' | 'on'

/** Notifications of this phone: on or off, and whose phone it is. */
export default function Notify({ close }: { close: () => void }) {
  const [state, setState] = useState<State>('looking')
  const [key, setKey] = useState('')
  const [phone, setPhone] = useState<PushSubscription | null>(null)
  const [error, setError] = useState('')
  const [person, setPerson] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { (async () => {
    // Asked for beforehand: an iPhone only shows its question straight after a tap.
    const r = await fetch('/api/push').then(async r => ({ ok: r.ok, j: await r.json() })).catch(() => ({ ok: false, j: { error: 'No connection. Try again.' } }))
    if (!r.ok) { setError(r.j.error); return setState('cannot') }
    setKey(r.j.key)
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setState(/iPhone|iPad/.test(navigator.userAgent) || navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent) ? 'install' : 'cannot')
    if (Notification.permission === 'denied') return setState('blocked')
    const reg = await navigator.serviceWorker.getRegistration('/'), sub = await reg?.pushManager.getSubscription()
    if (sub && Notification.permission === 'granted' && same(sub.options.applicationServerKey, bytes(r.j.key))) { setPhone(sub); setPerson((await ask({ action: 'on', phone: sub.toJSON() })).person ?? ''); return setState('on') }
    setState('off')
  })().catch(() => { setError('This browser cannot show notifications.'); setState('cannot') }) }, [])

  async function run(work: () => Promise<string | null | void>) {
    if (busy) return
    setBusy(true); setError('')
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
    const { person, error } = await ask({ action: 'on', phone: sub.toJSON() })
    if (error) { await sub.unsubscribe(); return error }
    setPerson(person ?? ''); setPhone(sub); setState('on')
  })
  const off = () => run(async () => { const { error } = await ask({ action: 'off', phone: phone!.toJSON() }); if (error) return error; await phone!.unsubscribe(); setPhone(null); setState('off') })
  const mine = (id: string) => run(async () => { const { error } = await ask({ action: 'on', person: id, phone: phone!.toJSON() }); if (error) return error; setPerson(id) })
  return <Sheet title="Notifications" close={close}>
    <div className="details">
      {state === 'looking' && <p className="explain" role="status">Looking…</p>}
      {state === 'install' && <p>On an iPhone this only works from the icon on your Home Screen. In Safari, tap Share and then Add to Home Screen, open the app from there, and come back to this screen.</p>}
      {state === 'cannot' && !error && <p>This browser cannot show notifications.</p>}
      {state === 'blocked' && <p>Notifications of this app are blocked on this phone. Allow them in the settings of your phone, under Notifications or Apps, and open this screen again.</p>}
      {state === 'off' && <><p className="explain">Off on this phone. Each phone has its own switch.</p><button type="button" className="primary" disabled={busy} onClick={on}>{busy ? 'Turning on…' : 'Turn on for this phone'}</button></>}
      {state === 'on' && <><p>On for this phone. You can set a reminder on any event, to-do or prior with a date.</p>
        <div><h3>Whose phone is this?</h3><Switch label="Whose phone is this?" value={person} options={PEOPLE.slice(0, 2).map(p => [p.id, p.name] as [string, string])} onPick={mine} />
          <p className="explain">{person ? `It gets the reminders for ${PEOPLE.find(p => p.id === person)?.name}, for both, and for things nobody is assigned to.` : 'Until you choose, it gets all reminders.'}</p></div>
        <button type="button" className="link" disabled={busy} onClick={off}>Turn off for this phone</button></>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </Sheet>
}
