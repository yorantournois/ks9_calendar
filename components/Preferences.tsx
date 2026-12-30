'use client'
import { useState } from 'react'
import { PEOPLE } from '../lib/types.ts'
import { Switch } from './Filters.tsx'
import { setMe, useMe } from './me.ts'
import AheadFields from './Ahead.tsx'
import Notify from './Notify.tsx'
import { Before, loadUsual, OnDay, saveUsual } from './Remind.tsx'
import Sheet from './Sheet.tsx'

/** The settings of this phone, and the way to the categories, which are shared. */
export default function Preferences({ close, categories }: { close: () => void; categories: () => void }) {
  const me = useMe()
  const [usual, setUsual] = useState(loadUsual)
  const change = (p: Partial<typeof usual>) => { const u = { ...usual, ...p }; setUsual(u); saveUsual(u) }
  return <Sheet title="Settings" close={close}>
    <div className="details preferences">
      <section><h3>Whose phone is this?</h3>
        <div className="setting"><Switch label="Whose phone is this?" value={me} options={PEOPLE.slice(0, 2).map(p => [p.id, p.name] as [string, string])} onPick={setMe} /><p className="explain">Shows who added or did something.</p></div></section>
      <Notify me={me} />
      <section><h3>Usual reminder</h3>
        <div className="setting"><p className="explain">The one you can pick with one tap. New things start without a reminder. Saved on this phone; reminders you already set stay as they are.</p>
          <div><p>With a time</p><Before value={usual.timed} set={timed => change({ timed })} /></div>
          <div><p>Without a time</p><OnDay value={usual.day} set={day => change({ day })} /></div></div></section>
      <section><h3>Upcoming in the calendar</h3>
        <div className="setting"><p className="explain">How far the lists under the calendar look ahead. Later ones are behind a button. Saved on this phone.</p><AheadFields /></div></section>
      <section><h3>Categories</h3>
        <div className="setting"><p className="explain">Shared by both of you.</p><button type="button" className="chip" onClick={categories}>Edit categories</button></div></section>
    </div>
  </Sheet>
}
