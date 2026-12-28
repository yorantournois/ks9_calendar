'use client'
import { useState } from 'react'
import type { Data, Tag } from '../lib/types.ts'
import { COLORS, nextColor } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import { newId } from './ItemSheet.tsx'
import Sheet from './Sheet.tsx'

export default function Settings({ data, send, close }: { data: Data; send: Send; close: () => void }) {
  const tags = data.categories
  const [name, setName] = useState('')
  const [sure, setSure] = useState('')
  const save = (tag: Tag, isNew = false) => send({ action: 'saveCategory', tag, isNew })
  return (
    <Sheet title="To-do categories" close={close}>
      <section className="tags">
        <ul>{tags.map(t => (
          <li key={t.id}>
            <button className={`swatch c-${t.color}`} aria-label={`Change the colour of ${t.name}`} onClick={() => save({ ...t, color: COLORS[(COLORS.indexOf(t.color) + 1) % COLORS.length] })} />
            <input key={t.name} defaultValue={t.name} maxLength={40} aria-label={`Name of ${t.name}`} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = t.name; else if (n !== t.name) save({ ...t, name: n }) }} />
            <button className="link red" onClick={() => sure === t.id ? send({ action: 'deleteCategory', id: t.id }) : setSure(t.id)}>{sure === t.id ? 'Yes, remove' : 'Remove'}</button>
          </li>))}</ul>
        <form className="quick" onSubmit={async e => { e.preventDefault(); if (name.trim() && !(await save({ id: newId(), name, color: nextColor(tags) }, true))) setName('') }}>
          <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Add a category" aria-label="Add a category" />
          {name.trim() && <button>Add</button>}
        </form>
        <p className="empty">Tap a colour to change it. Removing a category keeps its to-dos; they just have no category.</p>
      </section>
    </Sheet>
  )
}
