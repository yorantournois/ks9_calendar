// The real screens on a pretend server, so changes can be tried without touching real data.
import { createRoot } from 'react-dom/client'
import App from '../components/App.tsx'
import { addDays, today, weekStart } from '../lib/dates.ts'
import { moveTo, restarted } from '../lib/late.ts'
import { PEOPLE, type Data, type Follow, type Item, type List } from '../lib/types.ts'
import { endOfDay, tickLists } from '../lib/lists.ts'
import { dueFollows, spawn, type Moment } from '../lib/follow.ts'
import { nest, nestAfter, unnest, withStatus } from '../lib/nest.ts'
import { doneSet } from '../lib/occurrences.ts'
import { finished, KEEP_DAYS } from '../lib/wipe.ts'
import { pickupItem } from '../lib/pickups.ts'
import { sniff } from '../lib/files.ts'
import { cleanEntry, cleanItem, cleanList, cleanSpot, cleanCategory, COLORS, Invalid } from '../lib/validate.ts'

const KEY = 'ks9-preview-3'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const GROCERIES = id(102)
function sampleLists(link = true): List[] {
  let n = 500
  const of = (name: string, texts: string[], to: Partial<List> = {}): List => ({ id: id(n++), name, kind: 'list', itemId: null, leadId: null, closedKey: null, entries: texts.map(text => ({ id: id(n++), text, checked: false, late: false })), ...to })
  return [of('Groceries', ['Eggs', 'Milk', 'Coffee', 'Dishwasher tablets', 'Bananas', 'Rice', 'Butter', 'Apples', 'Olive oil'], link ? { itemId: GROCERIES, leadId: 'a' } : {}), of('Questions for the landlord', ['When is the boiler check?', 'Can we paint the hallway?'])]
}
const sampleWords = [{ id: id(960), name: 'Errands', color: 'purple' }, { id: id(961), name: 'Returns', color: 'pink' }, { id: id(962), name: 'Cooking', color: 'sand' }]
const samplePlaces = () => [{ id: id(950), name: 'Garden centre', place: 'Hoofdweg 12, Utrecht' }, { id: id(951), name: 'IKEA Utrecht', place: '' }, { id: id(952), name: 'Vet', place: 'Kerkstraat 3, Utrecht' }]
const samplePickups = () => ([[3, 'Rest+pmd'], [10, 'GFE+T'], [17, 'Rest+pmd'], [21, 'Papier en karton'], [31, 'Rest+pmd']] as const).map(([n, what], i) => pickupItem({ key: '', date: addDays(today(), n), what }, id(970 + i)))
function sample(): Data {
  const D = (n: number) => addDays(today(), n)
  const house = id(1), [su, yoran] = PEOPLE.map(p => p.id)
  let n = 100
  const thisWeek = addDays(weekStart(today()), 5), saturday = thisWeek > D(2) ? thisWeek : addDays(thisWeek, 7)
  const it = (p: Partial<Item>): Item => ({ id: id(n++), kind: 'todo', title: '', notes: '', place: '', extras: [], categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', ...p })
  return {
    places: samplePlaces(),
    categories: [{ id: house, name: 'House', color: 'blue' }, { id: id(3), name: 'Garden', color: 'green' }, ...sampleWords],
    people: PEOPLE,
    done: [],
    lists: sampleLists(),
    items: [...samplePickups(),
      it({ kind: 'event', title: 'Dentist', place: 'Dam 1, Amsterdam', date: D(0), time: '16:30', endTime: '17:00', personId: su, remind: 30 }),
      it({ kind: 'event', title: "Mum's birthday", type: 'birthday', date: D(3), repeat: 'yearly', leads: [{ id: 'a', text: 'Buy a present', amount: 3, unit: 'days', personId: null, place: 'Bookshop, Oudegracht 20, Utrecht', status: 'progress', categoryId: id(960), notes: 'She wants the new cookbook' }] }),
      it({ title: 'Groceries delivered', date: saturday, time: '11:00', repeat: 'weekly', categoryId: house, leads: [{ id: 'a', text: 'Fill the order up to the minimum', amount: 48, unit: 'hours', personId: su }] }),
      it({ title: 'Put the bins out', date: D(1), repeat: 'weekly', personId: yoran, categoryId: house }),
      it({ title: 'Pay the plumber', date: D(-2), categoryId: house }), it({ title: 'Water the plants', date: D(-2), repeat: 'weekly', restart: true, categoryId: house }),
      it({ kind: 'event', title: 'Dinner with the neighbours', date: D(2), time: '19:00' }),
      it({ kind: 'event', title: 'Weekend in Ghent', type: 'holiday', date: D(4), endDate: D(6), time: '10:00', personId: yoran, extras: [{ id: id(900), label: 'Booking number', text: 'GH-48213', file: null }, { id: id(901), label: 'Check-in', text: 'From 15:00. The key is in the box next to the door.', file: null }], leads: [{ id: 'a', text: 'Charge the car', amount: 24, unit: 'hours', personId: null }, { id: 'b', text: 'Pack the bags', amount: 1, unit: 'days', time: '20:00', personId: su }, { id: 'c', text: 'Buy the train tickets', amount: 2, unit: 'days', deadline: true, personId: yoran, extras: [{ id: id(902), label: 'Discount code', text: 'WINTER10', file: null }] }] }),
      it({ title: 'Change the water filter', date: D(1), repeat: 'every:6:weeks', categoryId: house }),
      it({ title: 'Cavity wall insulation', categoryId: house, leads: [{ id: 'a', text: 'Prune the branches', amount: 0, unit: 'none', personId: yoran }] }),
      it({ title: 'Do the tax return', startDate: D(2), date: D(12), deadline: true, personId: yoran, categoryId: house }),
      it({ title: 'Pay the gym invoice', date: D(5), deadline: true, personId: su, status: 'progress' }),
      it({ title: 'Paint the guest room', categoryId: house, status: 'blocked', leads: [{ id: 'a', text: 'Choose a colour', amount: 0, unit: 'none', personId: su }] }),
      it({ title: 'Plan the boiler check', categoryId: house, personId: yoran, follows: [{ id: 'f', kind: 'event', text: 'Boiler check', personId: null, when: 'ask', amount: 0, since: D(0) }] }),
      it({ title: 'Fix the bathroom tap', categoryId: house }),
      it({ title: 'Hang the hallway mirror', categoryId: house, personId: PEOPLE[2].id }),
      it({ title: 'Prune the roses', date: D(5), categoryId: id(3) }), it({ title: 'Ask for a new library card', personId: su }), it({ title: 'Order dishwasher tablets', categoryId: house }),
      it({ id: id(980), title: 'Errands in town', date: D(1), personId: yoran }), it({ title: 'Retour schoenen', categoryId: id(961), bundleId: id(980) }), it({ title: 'Buy light bulbs', categoryId: id(960), bundleId: id(980), leads: [{ id: 'a', text: 'Check which size fits', amount: 0, unit: 'none', personId: null }] }), it({ title: 'Return library books', categoryId: id(961), bundleId: id(980), date: D(4), deadline: true }),
    ],
  }
}
/** Brings what someone tried in an earlier preview along: events lose their category, as in the real app. */
function upgrade(d: Data): Data {
  const categories = d.categories.filter(c => c.id !== id(2)).map(c => (COLORS.includes(c.color) ? c : { ...c, color: 'purple' }))
  const lists = d.lists ?? sampleLists(d.items.some(i => i.id === GROCERIES && i.leads.some(l => l.id === 'a')))
  return { ...d, people: PEOPLE, places: d.places ?? samplePlaces(), lists: lists.map(l => ({ ...l, kind: l.kind ?? 'list' })), categories, items: d.items.map(i => ({ ...i, place: i.place ?? '', extras: i.extras ?? [], follows: i.follows ?? [], awaiting: i.awaiting ?? null, deadline: i.deadline ?? false, startDate: i.startDate ?? null, status: i.status ?? 'open', type: i.type !== undefined ? i.type : i.title === "Mum's birthday" ? 'birthday' as const : i.title === 'Weekend in Ghent' ? 'holiday' as const : null })).map(i => (i.kind === 'event' || i.categoryId === id(2) ? { ...i, categoryId: null } : i)) }
}
let data: Data
try { const kept = localStorage.getItem(KEY); data = kept ? upgrade(JSON.parse(kept)) : sample() } catch { data = sample() }
try { if (localStorage.getItem(KEY + '-pickups') !== '3') { localStorage.setItem(KEY + '-pickups', '3'); data.items = [...data.items.filter(i => !i.synced), ...samplePickups()] } } catch {}

// New in 2.9: the two events that show what priors can do come fresh.
try { if (localStorage.getItem(KEY + '-priors') !== '1') { localStorage.setItem(KEY + '-priors', '1'); const names = ["Mum's birthday", 'Weekend in Ghent'], fresh = sample().items.filter(i => names.includes(i.title)); data.items = [...data.items.filter(i => !names.includes(i.title) && !fresh.some(f => f.id === i.id)), ...fresh] } } catch {}
// New in 2.10: something that is late and counts from the day it is done.
try { if (localStorage.getItem(KEY + '-late') !== '1') { localStorage.setItem(KEY + '-late', '1'); if (!data.items.some(i => i.title === 'Water the plants')) data.items.push(sample().items.find(i => i.title === 'Water the plants')!) } } catch {}
/** Which first date a late tick replaced by which other one, for undo. */
const was = new Map<string, [string, string]>()
const change = (listId: string, f: (l: List) => List) => { data.lists = data.lists.map(l => (l.id === listId ? f(l) : l)) }
try {
  if (localStorage.getItem(KEY + '-bundles') !== '2') {
    localStorage.setItem(KEY + '-bundles', '2')
    data.items = data.items.map(i => (i.title === 'Buy light bulbs' && i.bundleId === id(980) && !i.leads.length ? { ...i, leads: [{ id: 'a', text: 'Check which size fits', amount: 0, unit: 'none' as const, personId: null }] } : i))
    if (!data.items.some(i => i.id === id(980))) {
      const fresh = sample()
      data.items = [...data.items, ...fresh.items.filter(i => i.id === id(980) || i.bundleId === id(980)).map((i, n) => (i.id === id(980) ? i : { ...i, id: id(981 + n) }))]
      data.categories = [...data.categories.map(c => ({ ...c, words: c.words })), ...sampleWords]
    }
  }
} catch {}
try { const day = localStorage.getItem(KEY + '-day'); if (day && day < today()) data.lists = endOfDay(data.lists, data.items) } catch {}
{
  const gone = new Set(data.items.filter(i => finished(i, data.done, today(), Date.now(), KEEP_DAYS)).map(i => i.id))
  data = { ...data, items: data.items.filter(i => !gone.has(i.id)), done: data.done.filter(d => !gone.has(d.itemId)), lists: data.lists.map(l => (l.itemId && gone.has(l.itemId) ? { ...l, itemId: null, leadId: null, closedKey: null } : l)) }
}

/** Which tick made an item, until someone edits it, so that unticking can take it back. */
const born = new Map<string, string>()
let copies = 0
function start(parent: Item, f: Follow, at: Moment, itemId: string, from: string | null) {
  data.items = [...data.items, spawn(parent, f, at, itemId)]
  if (from) born.set(itemId, from)
  const mine = (l: List) => l.itemId === parent.id && l.leadId === f.id
  if (parent.repeat === 'none' || !from) data.lists = data.lists.map(l => (mine(l) ? { ...l, itemId, leadId: null } : l))
  else data.lists = [...data.lists, ...data.lists.filter(mine).map(l => ({ ...l, id: id(7e11 + Date.now() % 1e11 + copies++), itemId, leadId: null, entries: l.entries.map(e => ({ ...e, id: id(8e11 + Date.now() % 1e11 + copies++), checked: false })) }))]
}
function follow() {
  for (const item of data.items) for (const due of dueFollows(item, doneSet(data.done), today())) {
    data.done = [{ itemId: item.id, key: due.key, at: new Date().toISOString() }, ...data.done]
    start(item, due.follow, due.at, id(6e11 + Date.now() % 1e11 + copies++), `${item.id}#${due.key}`)
  }
}
follow()

function apply(b: any) {
  if (b.action === 'nestAfter') {
    const item = data.items.find(i => i.id === b.id)!, into = data.items.find(i => i.id === b.parentId)!
    const { parent, follow: f } = nestAfter(item, into, b.since, doneSet(data.done), Date.now().toString(36).slice(-8))
    data.items = data.items.filter(i => i.id !== b.id).map(i => (i.id === parent.id ? cleanItem(parent) : i))
    data.lists = data.lists.map(l => (l.itemId === b.id ? { ...l, itemId: parent.id, leadId: f.id } : l))
  } else if (b.action === 'startNow') {
    const parent = data.items.find(i => i.id === b.parentId)!
    start(parent, parent.follows.find(f => f.id === b.followId)!, b.at, b.id, null)
    data.items = data.items.map(i => (i.id === parent.id ? { ...i, follows: i.follows.filter(f => f.id !== b.followId) } : i))
  } else if (b.action === 'save') {
    born.delete(b.item?.id)
    const old = data.items.find(i => i.id === b.item?.id), item = { ...cleanItem(b.item), synced: old?.synced, bundleId: b.item.kind === 'todo' && b.item.repeat === 'none' ? old?.bundleId : null }
    if (old && old.date !== item.date && old.repeat === 'none' && item.repeat === 'none')
      data.done = data.done.map(d => (d.itemId === item.id && d.key.startsWith((old.date ?? '') + '|') ? { ...d, key: (item.date ?? '') + d.key.slice((old.date ?? '').length) } : d))
    data.lists = data.lists.map(l => (l.itemId === item.id && l.leadId && ![...item.leads, ...item.follows].some(x => x.id === l.leadId) ? { ...l, itemId: null, leadId: null, closedKey: null } : l))
    data.items = data.items.some(i => i.id === item.id) ? data.items.map(i => (i.id === item.id ? item : i)) : [...data.items, item]
    if (item.kind !== 'todo' || item.repeat !== 'none') data.items = data.items.map(i => (i.bundleId === item.id ? { ...i, bundleId: null } : i))
    if (item.type !== 'birthday') data.items = data.items.map(i => (i.partyOf === item.id ? { ...i, partyOf: null } : i))
  } else if (b.action === 'bundle') {
    data.items = data.items.map(i => (b.ids.includes(i.id) && i.id !== b.id ? { ...i, bundleId: b.id } : i))
  } else if (b.action === 'skip') {
    data.items = data.items.map(i => (i.id === b.id ? { ...i, skips: [...i.skips.filter(d => d !== b.date), ...(b.on ? [b.date] : [])] } : i))
  } else if (b.action === 'unbundle') {
    data.items = data.items.map(i => (b.ids.includes(i.id) ? { ...i, bundleId: null } : i))
  } else if (b.action === 'nest') {
    const todo = data.items.find(i => i.id === b.id)!, into = data.items.find(i => i.id === b.parentId)!
    let n = Date.now()
    const { parent, ids } = nest(todo, into, into.date ? b.start : '', doneSet(data.done), () => (n++).toString(36).slice(-8))
    data.items = data.items.filter(i => i.id !== b.id).map(i => (i.id === parent.id ? cleanItem(parent) : i))
    data.done = data.done.filter(d => d.itemId !== b.id)
    data.lists = data.lists.map(l => (l.itemId !== b.id ? l : { ...l, itemId: ids[l.leadId ?? ''] ? parent.id : null, leadId: ids[l.leadId ?? ''] ?? null }))
  } else if (b.action === 'unnest') {
    const from = data.items.find(i => i.id === b.parentId)!
    const { parent, todo } = unnest(from, b.leadId, from.date ? b.start : '', id(Date.now() % 1e12))
    data.items = [...data.items.map(i => (i.id === parent.id ? parent : i)), todo]
    data.lists = data.lists.map(l => (l.itemId === parent.id && l.leadId === b.leadId ? { ...l, itemId: todo.id, leadId: null, closedKey: null } : l))
  } else if (b.action === 'delete') {
    data.items = data.items.filter(i => i.id !== b.id).map(i => (i.partyOf === b.id ? { ...i, partyOf: null } : i.bundleId === b.id ? { ...i, bundleId: null } : i))
    data.done = data.done.filter(d => d.itemId !== b.id)
    data.lists = data.lists.map(l => (l.itemId === b.id ? { ...l, itemId: null, leadId: null } : l))
  } else if (b.action === 'status') {
    data.items = data.items.map(i => (i.id !== b.id ? i : b.leadId ? { ...i, leads: withStatus(i.leads, b.leadId, b.status) } : { ...i, status: b.status }))
  } else if (b.action === 'tick') {
    if (b.done && String(b.key).includes('|')) data.items = data.items.map(i => (i.id === b.id && i.repeat !== 'none' ? { ...i, leads: withStatus(i.leads, b.key.split('|')[1], 'open') } : i))
    if (b.done && !String(b.key).includes('|')) data.items = data.items.map(i => (i.id === b.id && i.repeat !== 'none' ? { ...i, status: 'open' } : i))
    if (!String(b.key).includes('|')) data.items = data.items.map(i => { if (i.id !== b.id) return i; if (b.done) { const n = restarted(i, b.key, b.at.day); if (n) was.set(`${b.id}#${b.key}`, [i.date!, n.date!]); return { ...i, ...n } } const w = was.get(`${b.id}#${b.key}`); return w && w[1] === i.date ? { ...i, ...moveTo(i, w[0]) } : i })
    data.done = data.done.filter(d => !(d.itemId === b.id && d.key === b.key))
    const item = data.items.find(i => i.id === b.id)!
    data.lists = tickLists(data.lists, b.id, b.key, b.done, item.follows.map(f => f.id))
    if (!String(b.key).includes('|') && b.done && item.kind === 'todo') for (const f of item.follows) start(item, f, b.at, b.made[f.id], `${b.id}#${b.key}#${f.id}`)
    if (!String(b.key).includes('|') && !b.done) for (const [x, from] of born) if (from.startsWith(`${b.id}#${b.key}#`) && !data.done.some(d => d.itemId === x)) {
      data.items = data.items.filter(i => i.id !== x)
      data.lists = item.repeat === 'none' ? data.lists.map(l => (l.itemId === x ? { ...l, itemId: b.id, leadId: from.split('#')[2] } : l)) : data.lists.filter(l => l.itemId !== x)
      born.delete(x)
    }
    if (b.done) data.done.unshift({ itemId: b.id, key: b.key, at: new Date().toISOString() })
  } else if (b.action === 'saveCategory') {
    const tag = cleanCategory(b.tag)
    data.categories = b.isNew ? [...data.categories, tag] : data.categories.map(c => (c.id === tag.id ? tag : c))
  } else if (b.action === 'deleteCategory') {
    data.categories = data.categories.filter(c => c.id !== b.id)
    data.items = data.items.map(i => (i.categoryId === b.id ? { ...i, categoryId: null } : i))
  }
  else if (b.action === 'savePlace') { const p = cleanSpot(b.place); data.places = b.isNew ? [...data.places, p] : data.places.map(x => (x.id === p.id ? p : x)) }
  else if (b.action === 'deletePlace') data.places = data.places.filter(p => p.id !== b.id)
  else if (b.action === 'saveList') {
    const l = cleanList(b.list)
    if (b.isNew) data.lists = [...data.lists, { ...l, closedKey: null, entries: [] }]
    else change(l.id, x => ({ ...x, ...l, closedKey: x.itemId === l.itemId && x.leadId === l.leadId ? x.closedKey : null }))
  } else if (b.action === 'deleteList') data.lists = data.lists.filter(l => l.id !== b.id)
  else if (b.action === 'addEntry') change(b.listId, l => ({ ...l, entries: [...l.entries, { ...cleanEntry(b.entry), checked: false, late: l.closedKey !== null }] }))
  else if (b.action === 'editEntry') { const n = cleanEntry(b.entry); data.lists = data.lists.map(l => ({ ...l, entries: l.entries.map(e => (e.id === n.id ? { ...e, text: n.text } : e)) })) }
  else if (b.action === 'checkEntry') data.lists = data.lists.map(l => ({ ...l, entries: l.entries.map(e => (e.id === b.id ? { ...e, checked: b.checked } : e)) }))
  else if (b.action === 'uncheckAll') change(b.id, l => ({ ...l, entries: l.entries.map(e => ({ ...e, checked: false })) }))
  else if (b.action === 'deleteEntries') data.lists = data.lists.map(l => ({ ...l, entries: l.entries.filter(e => !b.ids.includes(e.id)) }))
  follow()
  keep()
}
function keep() {
  try { localStorage.setItem(KEY + '-day', today())
    localStorage.setItem(KEY, JSON.stringify(data)) } catch {}
}
/** Files stay in this browser, as far as they fit; otherwise only until the page is reloaded. */
const files = new Map<string, string>()
async function pretendFiles(id: string, init?: RequestInit) {
  if (init?.method !== 'POST') {
    let kept = files.get(id)
    try { kept ??= localStorage.getItem(`${KEY}-file-${id}`) ?? undefined } catch {}
    if (!kept) return Response.json({ error: 'The preview did not keep this file.' }, { status: 404 })
    const [head, body] = kept.split(',')
    return new Response(Uint8Array.from(atob(body), c => c.charCodeAt(0)), { headers: { 'Content-Type': head.slice(5, -7) } })
  }
  const body = init.body as Blob, type = sniff(new Uint8Array(await body.arrayBuffer()))
  if (!type) return Response.json({ error: 'Only photos, screenshots and PDFs can be added.' }, { status: 415 })
  const text = await new Promise<string>(ok => { const f = new FileReader(); f.onload = () => ok(String(f.result)); f.readAsDataURL(body) })
  files.set(id, text)
  try { localStorage.setItem(`${KEY}-file-${id}`, text) } catch {}
  return Response.json({ type, size: body.size })
}
window.fetch = async (url, init) => {
  if (String(url).startsWith('/api/push')) return Response.json({ error: 'Notifications only work in the live app, not in this preview.' }, { status: 503 })
  if (String(url).startsWith('/api/files')) return pretendFiles(String(url).split('id=')[1], init)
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
    <div className="previewbar"><span>V2 preview of 07:48, made-up data</span><button className="link" onClick={() => { try { localStorage.removeItem(KEY) } catch {}; data = sample(); root.render(<Preview key={Date.now()} />) }}>Start over</button></div>
    <App />
  </>
}
const root = createRoot(document.getElementById('root')!)
root.render(<Preview />)
