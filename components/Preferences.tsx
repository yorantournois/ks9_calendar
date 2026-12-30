'use client'
import { useState } from 'react'
import { PEOPLE } from '../lib/types.ts'
import { leave } from './phone.ts'
import { usePref } from './prefs.ts'
import AheadFields from './Ahead.tsx'
import Notify from './Notify.tsx'
import { Before, loadUsual, OnDay, saveUsual } from './Remind.tsx'
import Sheet from './Sheet.tsx'

/** The settings of this phone, and the way to the categories, which are shared. */
export default function Preferences({ me, close, categories }: { me: string; close: () => void; categories: () => void }) {
  const who = PEOPLE.find(p => p.id === me), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const out = async () => { setBusy(true); setError(''); const e = await leave(); if (e) { setError(e); setBusy(false) } }
  const usual = usePref(loadUsual)
  const change = (p: Partial<typeof usual>) => saveUsual({ ...usual, ...p })
  return <Sheet title="Settings" close={close}>
    <div className="details preferences">
      <section className={`signedin c-${who?.color ?? 'grey'}`}><i aria-hidden>{who?.name[0] ?? '?'}</i><h3>{who?.name ?? 'Signed in'}</h3><button type="button" className="link" disabled={busy} onClick={out}>{busy ? 'Signing out…' : 'Sign out'}</button>
        {error && <p className="error" role="alert">{error}</p>}</section>
      <Notify me={me} />
      <section><h3>Usual reminder</h3>
        <div className="setting"><p className="explain">The one you can pick with one tap. New things start without a reminder. Only for you; reminders you already set stay as they are.</p>
          <div><p>With a time</p><Before value={usual.timed} set={timed => change({ timed })} /></div>
          <div><p>Without a time</p><OnDay value={usual.day} set={day => change({ day })} /></div></div></section>
      <section><h3>Upcoming in the calendar</h3>
        <div className="setting"><p className="explain">How far the lists under the calendar look ahead. Later ones are behind a button. Only for you.</p><AheadFields /></div></section>
      <section><h3>Categories</h3>
        <div className="setting"><p className="explain">Shared by both of you.</p><button type="button" className="chip" onClick={categories}>Edit categories</button></div></section>
    </div>
  </Sheet>
}
