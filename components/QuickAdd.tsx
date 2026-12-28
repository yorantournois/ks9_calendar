'use client'
import { useState } from 'react'

/** One line to add things to a list, ready for the next one after Enter. */
export default function QuickAdd({ label, add, id, placeholder, what = 'a to-do', focus }: { label: string; add: (title: string) => Promise<string | null>; id?: string; placeholder?: string; what?: string; focus?: boolean }) {
  const [v, setV] = useState('')
  return (
    <form className="quick" onSubmit={async e => {
      e.preventDefault()
      const t = v.trim()
      if (!t) return
      setV('')
      if (await add(t)) setV(cur => cur || t)
    }}>
      <input id={id} data-focus={focus || undefined} value={v} onChange={e => setV(e.target.value)} maxLength={200} placeholder={placeholder ?? `Add to ${label}`} aria-label={placeholder ?? `Add ${what} to ${label}`} enterKeyHint="done" />
      {v.trim() && <button>Add</button>}
    </form>
  )
}
