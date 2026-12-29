'use client'
import { useState } from 'react'
import { themesOf, unsorted } from '../lib/guess.ts'
import type { Category, Data } from '../lib/types.ts'
import { COLORS, nextColor } from '../lib/validate.ts'
import type { Send } from './App.tsx'
import { newId } from './ItemSheet.tsx'
import Sheet from './Sheet.tsx'

export default function Settings({ data, send, close }: { data: Data; send: Send; close: () => void }) {
  const tags = data.categories
  const [name, setName] = useState('')
  const [sure, setSure] = useState('')
  const [sorting, setSorting] = useState(false)
  const loose = unsorted(data)
  async function sort() {
    setSorting(true)
    for (const { item, id } of loose) if (await send({ action: 'save', item: { ...item, categoryId: id }, isNew: false })) break
    setSorting(false)
  }
  const save = (tag: Category, isNew = false) => send({ action: 'saveCategory', tag, isNew })
  return (
    <Sheet title="To-do categories" close={close}>
      <section className="tags">
        <ul>{tags.map(t => (
          <li key={t.id}>
            <div className="tagline">
            <button className={`swatch c-${t.color}`} aria-label={`Change the colour of ${t.name}`} onClick={() => save({ ...t, color: COLORS[(COLORS.indexOf(t.color) + 1) % COLORS.length] })} />
            <input key={t.name} defaultValue={t.name} maxLength={40} aria-label={`Name of ${t.name}`} onBlur={e => { const n = e.target.value.trim(); if (!n) e.target.value = t.name; else if (n !== t.name) save({ ...t, name: n }) }} />
            <button className="link red" onClick={() => sure === t.id ? send({ action: 'deleteCategory', id: t.id }) : setSure(t.id)}>{sure === t.id ? 'Yes, remove' : 'Remove'}</button>
            </div>
            <p className="knows">{themesOf(t.name).length > 0 ? `Knows words about ${new Intl.ListFormat('en').format(themesOf(t.name))}` : 'No word list for this name yet. Add a few words below.'}</p>
            <label className="words">{themesOf(t.name).length > 0 ? 'Extra' : 'Words'}<input key={t.words} defaultValue={t.words} maxLength={1000} placeholder="Like retour, terugsturen" autoCapitalize="none" aria-label={`Words for ${t.name}`} onBlur={e => { if (e.target.value.trim() !== (t.words ?? '')) save({ ...t, words: e.target.value }) }} /></label>
          </li>))}</ul>
        <form className="quick" onSubmit={async e => { e.preventDefault(); if (name.trim() && !(await save({ id: newId(), name, color: nextColor(tags) }, true))) setName('') }}>
          <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Add a category" aria-label="Add a category" />
          {name.trim() && <button>Add</button>}
        </form>
        {loose.length > 0 && <button type="button" className="chip" disabled={sorting} onClick={sort}>{sorting ? 'Sorting…' : `Sort ${loose.length} to-do${loose.length > 1 ? 's' : ''} without a category`}</button>}
        <p className="empty">New to-dos get a category by themselves. The app knows many words, and picks what fits the whole name best. Your own words count for more: put commas in between.</p>
        <p className="empty">Tap a colour to change it. Removing a category keeps its to-dos; they just have no category.</p>
      </section>
    </Sheet>
  )
}
