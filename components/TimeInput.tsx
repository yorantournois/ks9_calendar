'use client'
import { useEffect, useRef, useState } from 'react'
import { clock, typing } from '../lib/clock.ts'

/** A time on the 24-hour clock. The one of the phone itself follows its language, and then it can be am and pm. */
export default function TimeInput({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void; 'aria-label'?: string }) {
  const [text, setText] = useState<string | null>(null), [wrong, setWrong] = useState(false)
  const box = useRef<HTMLInputElement>(null)
  const check = (bad: boolean) => { setWrong(bad); box.current?.setCustomValidity(bad ? 'Type a time like 23:00.' : '') }
  const done = () => {
    if (text === null) return
    const v = clock(text)
    if (v === undefined) return check(true)
    check(false); setText(null)
    if ((v ?? '') !== value) onChange(v ?? '')
  }
  // Saving waits until it is a time, instead of quietly keeping the one before.
  useEffect(() => {
    const form = box.current?.form
    const stop = (e: Event) => { if (box.current?.validity.customError) { e.preventDefault(); e.stopPropagation(); box.current.reportValidity() } }
    form?.addEventListener('submit', stop)
    return () => form?.removeEventListener('submit', stop)
  }, [])
  return <input ref={box} {...rest} type="text" className="time24" inputMode="numeric" autoComplete="off" enterKeyHint="done" placeholder="00:00" aria-invalid={wrong || undefined} value={text ?? value}
    onFocus={e => e.currentTarget.select()} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done() }}
    onChange={e => {
      // One more digit in a complete time begins a new one.
      const more = (e.nativeEvent as InputEvent).data, full = (text ?? value).length === 5 && e.target.value.length > 5 && more && /^\d$/.test(more)
      const t = typing(full ? more : e.target.value), v = clock(t)
      setText(t); check(false); if (v && t === v && v !== value) onChange(v)
    }} />
}
