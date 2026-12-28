'use client'
import { useState } from 'react'
import type { Data, Tag } from '../lib/types.ts'
import { COLORS } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import Sheet from './Sheet.tsx'

export default function Settings({ data, send, close }: { data: Data; send: Send; close: () => void }) {
  return (
    <Sheet title="People and categories" close={close}>
      <TagList title="People" type="person" tags={data.people} send={send} placeholder="Add a person" />
      <TagList title="Categories" type="category" tags={data.categories} send={send} placeholder="Add a category" />
    </Sheet>
  )
}
function TagList({ title, type, tags, send, placeholder }: { title: string; type: string; tags: Tag[]; send: Send; placeholder: string }) {
  const [name, setName] = useState('')
  const [sure, setSure] = useState('')
  const free = COLORS.find(c => !tags.some(t => t.color === c)) ?? COLORS[tags.length % COLORS.length]
  const save = (tag: Partial<Tag>) => send({ action: 'saveTag', type, tag })
  return (
    <section className="tags"><h3>{title}</h3>
      <ul>{tags.map(t => (
        <li key={t.id}>
          <button className={`swatch c-${t.color}`} aria-label={`Change the colour of ${t.name}`} onClick={() => save({ ...t, color: COLORS[(COLORS.indexOf(t.color) + 1) % COLORS.length] })} />
          <input key={t.name} defaultValue={t.name} maxLength={40} aria-label={`Name of ${t.name}`} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = t.name; else if (n !== t.name) save({ ...t, name: n }) }} />
          <button className="link red" onClick={() => sure === t.id ? send({ action: 'deleteTag', type, id: t.id }) : setSure(t.id)}>{sure === t.id ? 'Yes, remove' : 'Remove'}</button>
        </li>))}</ul>
      <form className="quick" onSubmit={async e => { e.preventDefault(); if (name.trim() && !(await save({ name, color: free }))) setName('') }}>
        <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder={placeholder} aria-label={placeholder} />
        {name.trim() && <button>Add</button>}
      </form>
    </section>
  )
}
