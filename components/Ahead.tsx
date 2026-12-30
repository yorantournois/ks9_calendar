'use client'
import { useState } from 'react'
import { cleanAhead, wholeSpan, type Ahead, type Span } from '../lib/ahead.ts'

/** Kept on the phone itself, like the usual reminder. */
const KEY = 'ks9-ahead'
export function loadAhead(): Ahead { try { return cleanAhead(JSON.parse(localStorage.getItem(KEY)!)) } catch { return cleanAhead(null) } }
const save = (a: Ahead) => { try { localStorage.setItem(KEY, JSON.stringify(a)) } catch {} }

export default function AheadFields() {
  const [ahead, setAhead] = useState(loadAhead)
  const change = (k: keyof Ahead, s: Span) => { const a = { ...ahead, [k]: s }; setAhead(a); save(a) }
  return <div className="aheads">{([['events', 'Events'], ['trips', 'Trips'], ['birthdays', 'Birthdays']] as const).map(([k, name]) => <Row key={k} name={name} value={ahead[k]} set={s => change(k, s)} />)}</div>
}
function Row({ name, value, set }: { name: string; value: Span; set: (s: Span) => void }) {
  const [text, setText] = useState(String(value.n))
  return <div><span>{name}</span>
    {value.unit !== 'all' ? <input type="number" inputMode="numeric" min={1} max={999} aria-label={`${name}: how many ${value.unit} ahead`} value={text} onChange={e => { setText(e.target.value); if (e.target.value) set({ ...value, n: wholeSpan(e.target.value) }) }} onBlur={() => setText(String(value.n))} /> : <span />}
    <select aria-label={`${name}: days, weeks or no limit`} value={value.unit} onChange={e => set({ ...value, unit: e.target.value as Span['unit'] })}><option value="days">days</option><option value="weeks">weeks</option><option value="all">no limit</option></select></div>
}
