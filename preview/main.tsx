// The real screens on a pretend server, so changes can be tried without touching real data.
import { createRoot } from 'react-dom/client'
import App from '../components/App.tsx'
import { addDays, today } from '../lib/dates.ts'
import type { Data, Item, Tag } from '../lib/types.ts'
import { cleanItem, cleanTag, Invalid } from '../lib/validate.ts'

const KEY = 'ks9-preview-1'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function sample(): Data {
  const D = (n: number) => addDays(today(), n)
  const [house, events, groceries, birthdays] = [1, 2, 3, 4].map(id), [alex, sam] = [11, 12].map(id)
  let n = 100
  const it = (p: Partial<Item>): Item => ({ id: id(n++), kind: 'todo', title: '', notes: '', categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], ...p })
  return {
    categories: [{ id: house, name: 'House', color: 'blue' }, { id: events, name: 'Events', color: 'red' }, { id: groceries, name: 'Groceries', color: 'green' }, { id: birthdays, name: 'Birthdays', color: 'purple' }],
    people: [{ id: alex, name: 'Alex', color: 'teal' }, { id: sam, name: 'Sam', color: 'orange' }],
    done: [],
    items: [
      it({ kind: 'event', title: 'Dentist', date: D(0), time: '16:30', endTime: '17:00', personId: sam, categoryId: events }),
      it({ kind: 'event', title: "Mum's birthday", date: D(3), repeat: 'yearly', categoryId: birthdays, leads: [{ days: 3, text: 'Buy a present' }] }),
      it({ title: 'Put the bins out', date: D(1), repeat: 'weekly', personId: alex, categoryId: house }),
      it({ title: 'Pay the plumber', date: D(-2), categoryId: house }),
      it({ kind: 'event', title: 'Dinner with the neighbours', date: D(2), time: '19:00', categoryId: events }),
      it({ kind: 'event', title: 'Weekend in Ghent', date: D(4), endDate: D(6), categoryId: events }),
      it({ title: 'Fix the bathroom tap', categoryId: house }),
      it({ title: 'Hang the hallway mirror', categoryId: house, personId: alex }),
      it({ title: 'Coffee', categoryId: groceries }), it({ title: 'Dishwasher tablets', categoryId: groceries }),
    ],
  }
}
let data: Data
try { data = JSON.parse(localStorage.getItem(KEY)!) ?? sample() } catch { data = sample() }

function apply(b: any) {
  if (b.action === 'save') {
    const item = cleanItem(b.item)
    data.items = data.items.some(i => i.id === item.id) ? data.items.map(i => (i.id === item.id ? item : i)) : [...data.items, item]
  } else if (b.action === 'delete') {
    data.items = data.items.filter(i => i.id !== b.id)
    data.done = data.done.filter(d => d.itemId !== b.id)
  } else if (b.action === 'tick') {
    data.done = data.done.filter(d => !(d.itemId === b.id && d.key === b.key))
    if (b.done) data.done.unshift({ itemId: b.id, key: b.key, at: new Date().toISOString() })
  } else {
    const list = b.type === 'person' ? 'people' : 'categories', field = b.type === 'person' ? 'personId' : 'categoryId'
    if (b.action === 'deleteTag') {
      data[list] = data[list].filter(t => t.id !== b.id)
      data.items = data.items.map(i => (i[field] === b.id ? { ...i, [field]: null } : i))
    } else {
      const t = cleanTag(b.tag), tag: Tag = { ...t, id: t.id ?? id(Date.now() % 1e12) }
      data[list] = t.id ? data[list].map(x => (x.id === t.id ? tag : x)) : [...data[list], tag]
    }
  }
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch {}
}
window.fetch = async (_url, init) => {
  try { if (init?.method === 'POST') apply(JSON.parse(String(init.body))) } catch (e) {
    return Response.json({ error: e instanceof Invalid ? e.message : 'Something went wrong in the preview.' }, { status: 400 })
  }
  return Response.json(data)
}
// The preview frame does not send forms, so hand the submit straight to the app.
const submit = (e: Event, form: HTMLFormElement | null) => { if (form) { e.preventDefault(); form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) } }
document.addEventListener('click', e => { const b = (e.target as Element).closest('button'); if (b && b.type === 'submit' && !b.disabled) submit(e, b.form) }, true)
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target instanceof HTMLInputElement) submit(e, e.target.form) }, true)

function Preview() {
  return <>
    <div className="previewbar"><span>Preview with made-up data</span><button className="link" onClick={() => { try { localStorage.removeItem(KEY) } catch {}; data = sample(); root.render(<Preview key={Date.now()} />) }}>Start over</button></div>
    <App />
  </>
}
const root = createRoot(document.getElementById('root')!)
root.render(<Preview />)
