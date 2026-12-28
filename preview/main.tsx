// The real screens on a pretend server, so changes can be tried without touching real data.
import { createRoot } from 'react-dom/client'
import App from '../components/App.tsx'
import { addDays, today, weekStart } from '../lib/dates.ts'
import { PEOPLE, type Data, type Item } from '../lib/types.ts'
import { cleanItem, cleanTag, COLORS, Invalid } from '../lib/validate.ts'

const KEY = 'ks9-preview-3'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

function sample(): Data {
  const D = (n: number) => addDays(today(), n)
  const house = id(1), [su, yoran] = PEOPLE.map(p => p.id)
  let n = 100
  const thisWeek = addDays(weekStart(today()), 5), saturday = thisWeek > D(2) ? thisWeek : addDays(thisWeek, 7)
  const it = (p: Partial<Item>): Item => ({ id: id(n++), kind: 'todo', title: '', notes: '', categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], ...p })
  return {
    categories: [{ id: house, name: 'House', color: 'blue' }, { id: id(3), name: 'Garden', color: 'green' }],
    people: PEOPLE,
    done: [],
    items: [
      it({ kind: 'event', title: 'Dentist', date: D(0), time: '16:30', endTime: '17:00', personId: su }),
      it({ kind: 'event', title: "Mum's birthday", date: D(3), repeat: 'yearly', leads: [{ id: 'a', text: 'Buy a present', amount: 3, unit: 'days', personId: null }] }),
      it({ title: 'Groceries delivered', date: saturday, time: '11:00', categoryId: house, leads: [{ id: 'a', text: 'Fill the order up to the minimum', amount: 48, unit: 'hours', personId: su }] }),
      it({ title: 'Put the bins out', date: D(1), repeat: 'weekly', personId: yoran, categoryId: house }),
      it({ title: 'Pay the plumber', date: D(-2), categoryId: house }),
      it({ kind: 'event', title: 'Dinner with the neighbours', date: D(2), time: '19:00' }),
      it({ kind: 'event', title: 'Weekend in Ghent', date: D(4), endDate: D(6), time: '10:00', personId: yoran, leads: [{ id: 'a', text: 'Charge the car', amount: 24, unit: 'hours', personId: null }, { id: 'b', text: 'Pack the bags', amount: 1, unit: 'days', personId: su }] }),
      it({ title: 'Fix the bathroom tap', categoryId: house }),
      it({ title: 'Hang the hallway mirror', categoryId: house, personId: yoran }),
      it({ title: 'Prune the roses', date: D(5), categoryId: id(3) }), it({ title: 'Ask for a new library card', personId: su }), it({ title: 'Order dishwasher tablets', categoryId: house }),
    ],
  }
}
/** Brings what someone tried in an earlier preview along: events lose their category, as in the real app. */
function upgrade(d: Data): Data {
  const categories = d.categories.filter(c => c.id !== id(2)).map(c => (COLORS.includes(c.color) ? c : { ...c, color: 'purple' }))
  return { ...d, categories, items: d.items.map(i => (i.kind === 'event' || i.categoryId === id(2) ? { ...i, categoryId: null } : i)) }
}
let data: Data
try { const kept = localStorage.getItem(KEY); data = kept ? upgrade(JSON.parse(kept)) : sample() } catch { data = sample() }

function apply(b: any) {
  if (b.action === 'save') {
    const item = cleanItem(b.item), old = data.items.find(i => i.id === item.id)
    if (old?.date && item.date && old.repeat === 'none' && item.repeat === 'none')
      data.done = data.done.map(d => (d.itemId === item.id && d.key.startsWith(old.date + '|') ? { ...d, key: item.date + d.key.slice(10) } : d))
    data.items = data.items.some(i => i.id === item.id) ? data.items.map(i => (i.id === item.id ? item : i)) : [...data.items, item]
  } else if (b.action === 'delete') {
    data.items = data.items.filter(i => i.id !== b.id)
    data.done = data.done.filter(d => d.itemId !== b.id)
  } else if (b.action === 'tick') {
    data.done = data.done.filter(d => !(d.itemId === b.id && d.key === b.key))
    if (b.done) data.done.unshift({ itemId: b.id, key: b.key, at: new Date().toISOString() })
  } else if (b.action === 'saveCategory') {
    const tag = cleanTag(b.tag)
    data.categories = b.isNew ? [...data.categories, tag] : data.categories.map(c => (c.id === tag.id ? tag : c))
  } else if (b.action === 'deleteCategory') {
    data.categories = data.categories.filter(c => c.id !== b.id)
    data.items = data.items.map(i => (i.categoryId === b.id ? { ...i, categoryId: null } : i))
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
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target instanceof HTMLInputElement && !('ownEnter' in e.target.dataset)) submit(e, e.target.form) }, true)

function Preview() {
  return <>
    <div className="previewbar"><span>Preview with made-up data</span><button className="link" onClick={() => { try { localStorage.removeItem(KEY) } catch {}; data = sample(); root.render(<Preview key={Date.now()} />) }}>Start over</button></div>
    <App />
  </>
}
const root = createRoot(document.getElementById('root')!)
root.render(<Preview />)
