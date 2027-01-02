// The real screens on a pretend server, so changes can be tried without touching real data.
import { charge, chargeTodo } from '../lib/car.ts'
import { GOING } from '../lib/types.ts'
import { createRoot } from 'react-dom/client'
import App from '../components/App.tsx'
import { addDays, today, weekStart } from '../lib/dates.ts'
import { moveTo, restarted } from '../lib/late.ts'
import { PEOPLE, type Leg, type Plan, type Data, type Follow, type Item, type List } from '../lib/types.ts'
import { PACKING, PACKING_ITEMS, PACKING_NAME } from '../lib/packing.ts'
import { endOfDay, tickLists, reorder } from '../lib/lists.ts'
import { dueFollows, spawn, type Moment } from '../lib/follow.ts'
import { nest, nestAfter, unnest, withStatus } from '../lib/nest.ts'
import { doneSet } from '../lib/occurrences.ts'
import { finished, KEEP_DAYS } from '../lib/wipe.ts'
import { pickupItem } from '../lib/pickups.ts'
import { sniff } from '../lib/files.ts'
import type { LogDay } from '../lib/log.ts'
import Login from '../components/Login.tsx'
import { again } from '../components/phone.ts'
import { putIn } from '../lib/projects.ts'
import { usualStatus } from '../lib/kinds.ts'
import { cleanEntry, cleanItem, cleanList, cleanSpot, cleanPlan, cleanProject, cleanCategory, COLORS, Invalid } from '../lib/validate.ts'

const KEY = 'ks9-preview-3'
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const GROCERIES = id(102)
const packing = (): List => ({ id: PACKING, name: PACKING_NAME, kind: 'checklist', itemId: null, leadId: null, closedKey: null, entries: PACKING_ITEMS.map((text, n) => ({ id: id(700 + n), text, checked: false, late: false })) })
function sampleLists(link = true): List[] {
  let n = 500
  const of = (name: string, texts: string[], to: Partial<List> = {}): List => ({ id: id(n++), name, kind: 'list', itemId: null, leadId: null, closedKey: null, entries: texts.map(text => ({ id: id(n++), text, checked: false, late: false })), ...to })
  return [of('Groceries', ['Eggs', 'Milk', 'Coffee', 'Dishwasher tablets', 'Bananas', 'Rice', 'Butter', 'Apples', 'Olive oil'], link ? { itemId: GROCERIES, leadId: 'a' } : {}), of('Questions for the landlord', ['When is the boiler check?', 'Can we paint the hallway?']), packing()]
}
const sampleWords = [{ id: id(960), name: 'Errands', color: 'purple' }, { id: id(961), name: 'Returns', color: 'pink' }, { id: id(962), name: 'Cooking', color: 'sand' }]
const leg = (by: Leg['by'], number: string, from: string, to: string, checkIn: string | null = null, terminal = '', spot = '', seat = '', toTerminal = ''): Leg => ({ by, number, from, to, checkIn, terminal, spot, seat, toTerminal })
import { clockIn } from '../lib/zones.ts'
const LON = 'Europe/London', NY = 'America/New_York', AMS = 'Europe/Amsterdam', TICKET = { type: 'image/png', size: 4200 }
function sampleTrip(): Item {
  const [su] = PEOPLE.map(p => p.id), D = (n: number) => addDays(today(), n + 23)
  const plan = (p: Partial<Plan> & Pick<Plan, 'id' | 'kind' | 'title' | 'date'>): Plan => ({ time: null, zone: NY, endDate: null, endTime: null, endZone: p.zone ?? NY, place: '', toPlace: '', notes: '', personId: null, extras: [], ...p })
  const text = (n: number, label: string, t: string) => ({ id: id(n), label, text: t, file: null }), code = (n: number, label: string) => ({ id: id(n), label, text: '', file: TICKET })
  return { id: id(990), kind: 'event', title: 'New York and Boston', type: 'holiday', notes: '', place: '', extras: [], categoryId: null, personId: PEOPLE[2].id, date: D(1), endDate: D(8), time: null, endTime: null, repeat: 'none', leads: [{ id: 'esta', text: 'Apply for the US travel permit', amount: 10, unit: 'days', personId: null, deadline: true }, { id: 'pass', text: 'Pick up the new passport', amount: 17, unit: 'days', personId: su, deadline: true }, { id: 'dog', text: 'Plan dogsitter', amount: 14, unit: 'days', personId: PEOPLE[1].id }, { id: 'bags', text: 'Pack the bags', amount: 1, unit: 'days', personId: null }, { id: 'final', text: 'Final check before leaving', amount: 0, unit: 'days', personId: null, travel: 240 }], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', plans: [
    plan({ id: 'insure', kind: 'other', title: 'Travel insurance', date: D(1), notes: 'Call them first before going to a hospital.', extras: [code(9201, 'Policy'), code(9202, 'Insurance card'), text(9203, 'Policy number', '88-1203'), text(9204, 'Emergency number', '+31 20 555 0100')] }),
    plan({ id: 'papers', kind: 'other', title: 'Passport copies', date: D(1), extras: [code(9205, 'Passport Su'), code(9206, 'Passport Yoran')] }),
    plan({ id: 'fly1', kind: 'travel', title: 'Flight to London', date: D(1), time: '10:20', zone: AMS, endTime: '10:45', endZone: LON, place: 'Schiphol Airport', leg: leg('flight', 'KS 101', 'AMS', 'LHR', '08:20', '2', 'D14', '14A, 14B', '4'), extras: [code(9207, 'Security time slot, 08:40'), text(9001, 'Booking', 'X7K2PQ'), code(9002, 'Boarding pass Su'), code(9102, 'Boarding pass Yoran')] }),
    plan({ id: 'fly1b', kind: 'travel', title: 'Flight to New York', date: D(1), time: '12:50', zone: LON, endTime: '15:50', endZone: NY, place: 'Heathrow Terminal 4', leg: leg('flight', 'KS 204', 'LHR', 'JFK', null, '4', 'B32', '31H, 31J', '8'), extras: [code(9009, 'Boarding pass Su'), code(9109, 'Boarding pass Yoran')] }),
    plan({ id: 'taxi', kind: 'travel', title: 'Taxi to the hotel', date: D(1), time: '17:00', endTime: '17:50', leg: leg('taxi', '', 'JFK', 'Brooklyn') }),
    plan({ id: 'hotel1', kind: 'stay', title: 'Hotel in Brooklyn', date: D(1), time: '16:00', endDate: D(3), endTime: '11:00', place: 'Brooklyn Bridge Park, New York', extras: [text(9003, 'Confirmation', '40921'), text(9010, 'Breakfast', 'Included, 07:00 to 10:30')] }),
    plan({ id: 'museum', kind: 'activity', title: 'Museum of Modern Art', date: D(2), time: '10:30', place: 'MoMA, New York', extras: [code(9004, 'Ticket Su'), code(9104, 'Ticket Yoran')] }),
    plan({ id: 'walk', kind: 'activity', title: 'Walk over the Brooklyn Bridge', date: D(2) }),
    plan({ id: 'train', kind: 'travel', title: 'Train to Boston', date: D(3), time: '12:00', endTime: '15:55', place: 'Moynihan Train Hall, New York', leg: leg('train', 'KS 2160', 'New York', 'Boston', null, '', '11', '12A and 12B'), extras: [code(9006, 'Train ticket Su'), code(9106, 'Train ticket Yoran')] }),
    plan({ id: 'hotel2', kind: 'stay', title: 'Apartment in Boston', date: D(3), time: '15:00', endDate: D(6), endTime: '10:00', place: 'Beacon Hill, Boston', extras: [text(9007, 'Door code', '7714'), text(9011, 'Wifi', 'beaconhill / lighthouse')] }),
    plan({ id: 'page', kind: 'other', title: 'Notes and links', date: D(1), notes: 'Video with things to do in Boston:\nhttps://www.youtube.com/watch?v=example\n\nList of ferries: www.example.com/ferries\n\nAsk Mum which museum she liked.' }),
    plan({ id: 'idea1', kind: 'stay', title: 'Harbour hotel', date: D(1), endDate: D(2), place: 'Seaport, Boston', notes: 'Nice view, but further from the centre.', idea: true }), plan({ id: 'idea2', kind: 'stay', title: 'Bed and breakfast in Cambridge', date: D(1), endDate: D(2), place: 'Cambridge, Massachusetts', idea: true }),
    plan({ id: 'idea3', kind: 'activity', title: 'Baseball game', date: D(1), place: 'Fenway Park, Boston', idea: true }), plan({ id: 'idea4', kind: 'activity', title: 'Seafood restaurant', date: D(1), notes: 'Tip from Su. Book a few days ahead.', idea: true }), plan({ id: 'idea5', kind: 'activity', title: 'Day trip to Salem', date: D(1), idea: true }),
    plan({ id: 'dinner', kind: 'activity', title: 'Dinner with an old classmate', date: D(5), time: '19:00' }),
    plan({ id: 'whales', kind: 'activity', title: 'Boat trip', date: D(6), time: '12:00', endTime: '15:30', place: 'Long Wharf, Boston' }),
    plan({ id: 'fly2', kind: 'travel', title: 'Flight home', date: D(7), time: '18:10', endDate: D(8), endTime: '07:20', endZone: AMS, place: 'Logan Airport, Boston', leg: leg('flight', 'KS 618', 'BOS', 'AMS', '15:10', 'E', 'E8', '22A, 22B', '3'), extras: [text(9008, 'Booking', 'X7K2PQ'), code(9012, 'Boarding pass Su'), code(9112, 'Boarding pass Yoran')] }),
  ] }
}
/** A trip that is going on, always halfway its flight, to show how the timeline follows along. */
function liveTrip(): Item {
  const at = (min: number, zone: string) => clockIn(zone, Date.now() + min * 6e4), a = at(-170, AMS), b = at(-62, AMS), c = at(38, LON), d = at(85, LON)
  const plan = (p: Partial<Plan> & Pick<Plan, 'id' | 'kind' | 'title' | 'date'>): Plan => ({ time: null, zone: LON, endDate: null, endTime: null, endZone: p.zone ?? LON, place: '', toPlace: '', notes: '', personId: null, extras: [], ...p })
  return { ...sampleTrip(), id: id(991), title: 'London', date: a.day, endDate: addDays(a.day, 6), leads: [], plans: [
    plan({ id: 'cab', kind: 'travel', title: 'Taxi to Schiphol', date: a.day, time: a.time, zone: AMS, leg: leg('taxi', '', 'Home', 'Schiphol'), step: 'home>air' }),
    plan({ id: 'air', kind: 'travel', title: 'Flight to London', date: b.day, time: b.time, zone: AMS, endDate: c.day === b.day ? null : c.day, endTime: c.time, endZone: LON, leg: leg('flight', 'KS 303', 'AMS', 'LHR', null, '2', 'D8', '9A, 9B', '4') }),
    plan({ id: 'tube', kind: 'travel', title: 'Shuttle to the hotel', date: d.day, time: d.time, leg: leg('shuttle', '', 'London Heathrow airport', 'Hotel in London'), step: 'air>inn' }),
    plan({ id: 'show', kind: 'activity', title: 'Musical', date: addDays(a.day, 4), time: '19:30' }),
    plan({ id: 'inn', kind: 'stay', title: 'Hotel in London', date: a.day, endDate: addDays(a.day, 6), place: 'Covent Garden, London' }),
  ] }
}
/** A picture that looks like a code but holds nothing. */
async function fakeCode(seed: number) {
  const c = document.createElement('canvas'), n = 29, z = 12
  c.width = c.height = (n + 4) * z
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'
  const eye = (x: number, y: number) => (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (!eye(x, y) && ((x * 73 + y * 179 + seed * 31) ** 2 + x * y * seed) % 101 < 47) g.fillRect((x + 2) * z, (y + 2) * z, z, z)
  for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) { g.fillRect((x + 2) * z, (y + 2) * z, 7 * z, 7 * z); g.fillStyle = '#fff'; g.fillRect((x + 3) * z, (y + 3) * z, 5 * z, 5 * z); g.fillStyle = '#000'; g.fillRect((x + 4) * z, (y + 4) * z, 3 * z, 3 * z) }
  return new Response(await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/png')), { headers: { 'Content-Type': 'image/png' } })
}
async function fakeDoc(name: string) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = 600; c.height = 760
  g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 760); g.fillStyle = '#111'; g.font = '700 40px sans-serif'; g.fillText(name, 50, 90)
  g.fillStyle = '#555'; g.font = '24px sans-serif'; g.fillText('Made-up document', 50, 130); g.fillStyle = '#d5d9e2'
  for (let i = 0; i < 14; i++) g.fillRect(50, 180 + i * 38, i % 5 === 4 ? 260 : 500 - (i * 37) % 70, 14)
  return new Response(await new Promise<Blob | null>(ok => c.toBlob(ok, 'image/png')), { headers: { 'Content-Type': 'image/png' } })
}
const samplePlaces = () => [{ id: id(950), name: 'Garden centre', place: 'Hoofdweg 12, Utrecht' }, { id: id(951), name: 'IKEA Utrecht', place: '' }, { id: id(952), name: 'Vet', place: 'Kerkstraat 3, Utrecht' }]
const samplePickups = () => ([[3, 'Rest+pmd'], [10, 'GFE+T'], [17, 'Rest+pmd'], [21, 'Papier en karton'], [31, 'Rest+pmd']] as const).map(([n, what], i) => pickupItem({ key: '', date: addDays(today(), n), what }, id(970 + i)))
function sample(): Data {
  const D = (n: number) => addDays(today(), n)
  const house = id(1), [su, yoran] = PEOPLE.map(p => p.id)
  let n = 100
  const thisWeek = addDays(weekStart(today()), 5), saturday = thisWeek > D(2) ? thisWeek : addDays(thisWeek, 7)
  const it = (p: Partial<Item>): Item => ({ id: id(n++), kind: 'todo', title: '', notes: '', place: '', extras: [], categoryId: null, personId: null, date: null, endDate: null, time: null, endTime: null, repeat: 'none', leads: [], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: usualStatus({ kind: 'todo', repeat: 'none', ...p }), ...p })
  return {
    places: samplePlaces(),
    categories: [{ id: house, name: 'House', color: 'blue' }, { id: id(3), name: 'Garden', color: 'brown' }, ...sampleWords],
    people: PEOPLE,
    done: [],
    lists: sampleLists(),
    items: [sampleTrip(), liveTrip(), ...samplePickups(),
      it({ id: id(985), kind: 'event', title: 'Friends staying over', date: D(5), endDate: D(9), personId: PEOPLE[2].id }), it({ id: id(986), kind: 'event', title: 'Painters in the house', date: D(12), endDate: D(15), personId: yoran }),
      it({ kind: 'event', title: 'Dentist', place: 'Dam 1, Amsterdam', going: 'train', date: D(0), time: '16:30', endTime: '17:00', personId: su, remind: 30 }),
      it({ kind: 'event', title: "Mum's birthday", type: 'birthday', date: D(3), repeat: 'yearly', leads: [{ id: 'a', text: 'Buy a present', amount: 3, unit: 'days', personId: null, place: 'Bookshop, Oudegracht 20, Utrecht', status: 'progress', categoryId: id(960), notes: 'She wants the new cookbook' }] }),
      it({ title: 'Groceries delivered', date: saturday, time: '11:00', repeat: 'weekly', categoryId: house, leads: [{ id: 'a', text: 'Fill the order up to the minimum', amount: 48, unit: 'hours', personId: su }] }),
      it({ title: 'Put the bins out', date: D(1), repeat: 'weekly', personId: yoran, categoryId: house }),
      it({ title: 'Pay the plumber', date: D(-2), categoryId: house }), it({ title: 'Water the plants', date: D(-2), repeat: 'weekly', restart: true, pause: true, categoryId: house }),
      it({ kind: 'event', title: 'Dinner with the neighbours', date: D(2), time: '19:00' }),
      it({ kind: 'event', title: 'Weekend in Ghent', type: 'holiday', date: D(45), endDate: D(47), time: '10:00', personId: yoran, extras: [{ id: id(900), label: 'Booking number', text: 'GH-48213', file: null }, { id: id(901), label: 'Check-in', text: 'From 15:00. The key is in the box next to the door.', file: null }], leads: [{ id: 'a', text: 'Charge the car', amount: 24, unit: 'hours', personId: null }, { id: 'b', text: 'Pack the bags', amount: 1, unit: 'days', time: '20:00', personId: su }, { id: 'c', text: 'Buy the train tickets', amount: 2, unit: 'days', deadline: true, personId: yoran, extras: [{ id: id(902), label: 'Discount code', text: 'WINTER10', file: null }] }] }),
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
  const categories = d.categories.filter(c => c.id !== id(2)).map(c => (COLORS.includes(c.color) ? c : { ...c, color: 'brown' }))
  const lists = d.lists ?? sampleLists(d.items.some(i => i.id === GROCERIES && i.leads.some(l => l.id === 'a')))
  return { ...d, projects: d.projects ?? [], people: PEOPLE, places: d.places ?? samplePlaces(), lists: lists.map(l => ({ ...l, kind: l.kind ?? 'list' })), categories, items: d.items.map(i => ({ ...i, place: i.place ?? '', extras: i.extras ?? [], follows: i.follows ?? [], awaiting: i.awaiting ?? null, deadline: i.deadline ?? false, startDate: i.startDate ?? null, status: i.status ?? 'open', type: i.type !== undefined ? i.type : i.title === "Mum's birthday" ? 'birthday' as const : i.title === 'Weekend in Ghent' ? 'holiday' as const : null })).map(i => (i.kind === 'event' || i.categoryId === id(2) ? { ...i, categoryId: null } : i)) }
}
let data: Data
try { const kept = localStorage.getItem(KEY); data = kept ? upgrade(JSON.parse(kept)) : sample() } catch { data = sample() }
try { if (localStorage.getItem(KEY + '-pickups') !== '4') { localStorage.setItem(KEY + '-pickups', '4'); data.items = [...data.items.filter(i => !i.synced), ...samplePickups()] } } catch {}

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
try {
  if (!localStorage.getItem(KEY + '-planned')) { localStorage.setItem(KEY + '-planned', '1'); data.items = data.items.map(i => (i.status === 'open' ? { ...i, status: usualStatus(i) } : i)) }
  if (localStorage.getItem(KEY + '-trip') !== '13') {
    localStorage.setItem(KEY + '-trip', '13')
    if (!data.lists.some(l => l.id === PACKING)) data.lists = [...data.lists, packing()]
    data.items = [...data.items.filter(i => i.id !== id(990)).map(i => (i.title === 'Weekend in Ghent' ? { ...i, date: addDays(today(), 45), endDate: addDays(today(), 47) } : i)), sampleTrip()]
  }
} catch {}
// New in 3.4: events of several days.
try { if (localStorage.getItem(KEY + '-days') !== '1') { localStorage.setItem(KEY + '-days', '1'); const ids = [id(985), id(986)]; data.items = [...data.items.filter(i => !ids.includes(i.id)), ...sample().items.filter(i => ids.includes(i.id))] } } catch {}
// New in 3.5: things that only one of you sees.
try { if (localStorage.getItem(KEY + '-private') !== '1') { localStorage.setItem(KEY + '-private', '1')
  const y = PEOPLE[1].id, todo = id(987), e = (n: number, text: string) => ({ id: id(n), text, checked: false, late: false })
  if (!data.items.some(i => i.id === todo)) data.items = [...data.items, { ...cleanItem({ id: todo, kind: 'todo', title: 'Order the present for Su', date: today(), repeat: 'none', personId: y }), only: y }]
  if (!data.lists.some(l => l.id === id(988))) data.lists = [{ id: id(988), name: 'Surprise for Su', kind: 'list', itemId: null, leadId: null, closedKey: null, only: y, entries: [e(989, 'Table for two'), e(990, 'Flowers')] }, ...data.lists] } } catch {}
// New in 3.6: projects.
function withProjects(d: Data): Data {
  const t = (n: number, title: string, p: Partial<Item> = {}) => ({ ...cleanItem({ id: id(n), kind: 'todo', title, repeat: 'none', categoryId: id(1), ...p }), projectId: null, ...p }) as Item, [su, yoran] = PEOPLE.map(p => p.id)
  const make = [t(900, 'Call the electrician back', { projectId: id(930), personId: yoran }), t(901, 'Order the floor tiles', { projectId: id(930), date: addDays(today(), 2), personId: su }), t(902, 'Return the old furniture', { projectId: id(930), personId: su, status: 'progress' }), t(903, 'Paint the hallway', { projectId: id(930), status: 'blocked' }), { ...t(912, 'Electrician comes by', { projectId: id(930), kind: 'event', categoryId: null, date: addDays(today(), 6), time: '10:00', endTime: '12:00' }), status: 'open' as const }, { ...t(913, 'New floor is laid', { projectId: id(930), kind: 'event', categoryId: null, date: addDays(today(), 12), endDate: addDays(today(), 14) }), status: 'open' as const },
    t(904, 'Measure the rooms', { projectId: id(930) }), t(905, 'Choose the colours', { projectId: id(930) }), t(906, 'Ask three painters for a price', { projectId: id(930) }),
    t(907, 'Gym: hang up the rings', { personId: yoran }), t(908, 'Gym: buy a lamp'), t(909, 'Gym: sell the old bike', { categoryId: null }), t(910, 'Book the hotel', { only: yoran, personId: yoran, categoryId: null }), t(911, 'Ask for a day off', { only: yoran, personId: yoran, categoryId: null })]
  return { ...d, projects: [{ id: id(930), name: 'Renovation', categoryId: id(1), until: addDays(today(), 24) }], items: [...d.items.filter(i => !make.some(m => m.id === i.id)), ...make], done: [...d.done, ...[904, 905, 906].map(n => ({ itemId: id(n), key: '', at: new Date(Date.now() - 3 * 864e5).toISOString() }))] }
}
try { if (localStorage.getItem(KEY + '-projects') !== '3') { localStorage.setItem(KEY + '-projects', '3'); data = withProjects(data) } } catch {}
// New in 3.7: a made-up car, how to get somewhere, and whether there is enough in the battery for it.
const CAR = [50, 12, 90]
function carAt() { try { return Number(localStorage.getItem(KEY + '-car') ?? 50) } catch { return 50 } }
function nextCar() { try { localStorage.setItem(KEY, JSON.stringify(data)); localStorage.setItem(KEY + '-car', String(CAR[(CAR.indexOf(carAt()) + 1) % CAR.length])) } catch {} location.reload() }
const withDrives = (d: Data): Data => { const e = (n: number, title: string, place: string, days: number, time: string): Item => ({ ...cleanItem({ id: id(n), kind: 'event', title, place, date: addDays(today(), days), time, repeat: 'none', personId: PEOPLE[2].id }), going: 'car' })
  const more = [e(914, 'Dinner by the river', 'Restaurant De Vecht, Loenen', 1, '18:15'), e(915, 'Visit to the coast', 'Boulevard 1, Zandvoort', 4, '11:00')]; return { ...d, items: [...d.items.filter(i => !more.some(m => m.id === i.id)), ...more] } }
try { if (localStorage.getItem(KEY + '-drives') !== '2') { localStorage.setItem(KEY + '-drives', '2'); data = withDrives(data) } } catch {}
// The to-do that the server makes when there is not enough in the car, and ticks when there is.
{ const km: Record<string, number> = { [id(914)]: 20, [id(915)]: 85 }, c = charge(data.items, new Set(data.done.map(d => `${d.itemId}#${d.key}`)), today(), clockIn('Europe/Amsterdam', Date.now()).time, { percent: carAt(), range: carAt() * 3.8, at: '' }, km)
  data = { ...data, items: data.items.filter(i => i.id !== id(916)), done: data.done.filter(d => d.itemId !== id(916)) }
  if (c) data.items.push({ ...cleanItem({ id: id(916), kind: 'todo', repeat: 'none', ...chargeTodo(c, today()) }), createdAt: '' } as Item) }
/** Whether someone cleared the trips, to add one from nothing. */
const without = () => { try { return localStorage.getItem(KEY + '-notrips') === '1' } catch { return false } }
data.items = [...data.items.filter(i => i.id !== id(991)), ...(without() ? [] : [liveTrip()])]
{ // One to-do that is late and one that is almost due, whatever the time is.
  const t = new Date(), at = (n: number) => { const m = Math.max(0, Math.min(1439, t.getHours() * 60 + t.getMinutes() + n)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
  const make = (n: number, title: string, by: number): Item => ({ ...sample().items.find(i => i.title === 'Fix the bathroom tap')!, id: id(n), title, date: today(), time: at(by), personId: PEOPLE[1].id })
  data.items = [...data.items.filter(i => i.id !== id(992) && i.id !== id(993)), make(992, 'Call the garage', -135), make(993, 'Hang up the laundry', 35)]
}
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

/** A made-up yesterday. Here it is always the same; the real app writes down what happened. */
function sampleYesterday() {
  const [su, yoran] = PEOPLE.map(p => p.id), day = addDays(today(), -1)
  const it = (title: string) => data.items.find(i => i.title === title)?.id ?? id(1)
  const row = (n: number, by: string, what: string, title: string, p = {}) => ({ what, itemId: it(title) === id(1) ? id(9700 + n) : it(title), key: '', kind: 'todo', title, sub: '', who: null, day: null, time: null, by, at: `${day}T${10 + n % 10}:00:00Z`, ...p })
  return { day, rows: [
    row(1, yoran, 'done', 'Vacuum upstairs'), row(2, yoran, 'done', 'Take out the trash: paper', { sub: 'Waste collection: paper and cardboard' }), row(3, su, 'done', 'Clean the oven'), row(4, su, 'done', 'Call the chimney sweep'), row(5, yoran, 'done', 'Fix the garden gate'), row(6, su, 'done', 'Water the plants'),
    row(7, su, 'added', 'Pay the gym invoice', { who: yoran }), row(8, yoran, 'added', 'Prune the roses'), row(9, yoran, 'added', 'Hotel in Brooklyn', { kind: 'plan', sub: 'New York and Boston' }),
    ...['Eggs', 'Milk', 'Coffee', 'Bananas', 'Rice'].map((t, n) => row(20 + n, su, 'listed', t, { kind: 'entry', sub: 'Groceries' })),
    row(30, su, 'given', 'Fix the bathroom tap', { who: yoran }), row(31, yoran, 'moved', 'Do the tax return', { day: addDays(today(), 12) }), row(32, su, 'removed', 'Buy a new kettle'),
  ] } as LogDay
}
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
    const old = data.items.find(i => i.id === b.item?.id), item = { ...cleanItem(b.item), synced: old?.synced, bundleId: b.item.kind === 'todo' && b.item.repeat === 'none' ? old?.bundleId : null, plans: old?.plans ?? [], only: b.item.only === undefined ? old?.only ?? null : b.item.only ? account : null, projectId: b.item.kind !== 'todo' && b.item.type ? null : b.item.projectId === undefined ? old?.projectId ?? null : b.item.projectId, going: GOING.some(g => g.id === b.item.going) && b.item.place ? b.item.going : null, projectSort: old && old.projectId === b.item.projectId ? old.projectSort ?? null : null }
    if (item.only) { item.personId = item.only; item.projectId = null; data.lists = data.lists.map(l => (l.itemId === item.id ? { ...l, only: item.only } : l)) }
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
  } else if (b.action === 'savePlan') {
    const plan = cleanPlan(b.plan)
    data.items = data.items.map(i => (i.id === b.tripId ? { ...i, plans: [...(i.plans ?? []).filter(p => p.id !== plan.id), plan] } : i))
  } else if (b.action === 'deletePlan') {
    data.items = data.items.map(i => (i.id === b.tripId ? { ...i, plans: (i.plans ?? []).filter(p => p.id !== b.planId) } : i))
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
    if (b.done && !String(b.key).includes('|')) data.items = data.items.map(i => (i.id === b.id && i.repeat !== 'none' ? { ...i, status: usualStatus(i) } : i))
    if (!String(b.key).includes('|')) data.items = data.items.map(i => { if (i.id !== b.id) return i; if (b.done && !b.skipped) { const n = restarted(i, b.key, b.at.day); if (n) was.set(`${b.id}#${b.key}`, [i.date!, n.date!]); return { ...i, ...n } } if (b.done) return i; const w = was.get(`${b.id}#${b.key}`); return w && w[1] === i.date ? { ...i, ...moveTo(i, w[0]) } : i })
    data.done = data.done.filter(d => !(d.itemId === b.id && d.key === b.key))
    const item = data.items.find(i => i.id === b.id)!
    if (!b.skipped) data.lists = tickLists(data.lists, b.id, b.key, b.done, item.follows.map(f => f.id))
    if (!String(b.key).includes('|') && b.done && !b.skipped && item.kind === 'todo') for (const f of item.follows) start(item, f, b.at, b.made[f.id], `${b.id}#${b.key}#${f.id}`)
    if (!String(b.key).includes('|') && !b.done) for (const [x, from] of born) if (from.startsWith(`${b.id}#${b.key}#`) && !data.done.some(d => d.itemId === x)) {
      data.items = data.items.filter(i => i.id !== x)
      data.lists = item.repeat === 'none' ? data.lists.map(l => (l.itemId === x ? { ...l, itemId: b.id, leadId: from.split('#')[2] } : l)) : data.lists.filter(l => l.itemId !== x)
      born.delete(x)
    }
    if (b.done) data.done.unshift({ itemId: b.id, key: b.key, at: new Date().toISOString(), skipped: !!b.skipped })
  } else if (b.action === 'saveCategory') {
    const tag = cleanCategory(b.tag)
    data.categories = b.isNew ? [...data.categories, tag] : data.categories.map(c => (c.id === tag.id ? tag : c))
  } else if (b.action === 'deleteCategory') {
    data.categories = data.categories.filter(c => c.id !== b.id)
    data.items = data.items.map(i => (i.categoryId === b.id ? { ...i, categoryId: null } : i))
  }
  else if (b.action === 'saveProject' || b.action === 'makeProject') {
    const p = { ...cleanProject(b.project), finished: b.project.finished ? new Date().toISOString() : null }, all = data.projects ?? []
    data.projects = all.some(x => x.id === p.id) ? all.map(x => (x.id === p.id ? p : x)) : [...all, p]
    const names = new Map<string, string>((b.items ?? []).map((x: { id: string; title: string }) => [x.id, x.title]))
    data.items = putIn(data.items, [...names.keys()], p).map(i => (names.has(i.id) ? { ...i, title: names.get(i.id)! } : i))
  } else if (b.action === 'idea') data.noIdeas = [...(data.noIdeas ?? []).filter(n => n !== b.name), ...(b.on ? [] : [b.name])]
  else if (b.action === 'deleteProject') { data.projects = data.projects?.filter(p => p.id !== b.id); data.items = data.items.map(i => (i.projectId === b.id ? { ...i, projectId: null } : i)) }
  else if (b.action === 'toProject') data.items = putIn(data.items, b.ids, data.projects?.find(p => p.id === b.projectId) ?? null)
  else if (b.action === 'sortProjects') data.projects = reorder(data.projects ?? [], b.ids)
  else if (b.action === 'sortInProject') data.items = data.items.map(i => (b.ids.includes(i.id) ? { ...i, projectSort: b.ids.indexOf(i.id) } : i))
  else if (b.action === 'savePlace') { const p = cleanSpot(b.place); data.places = b.isNew ? [...data.places, p] : data.places.map(x => (x.id === p.id ? p : x)) }
  else if (b.action === 'deletePlace') data.places = data.places.filter(p => p.id !== b.id)
  else if (b.action === 'saveList') {
    const c = cleanList(b.list), on = data.items.find(i => i.id === c.itemId)?.only, l = { ...c, only: on ?? (b.list.only ? account : null) }
    if (b.isNew) data.lists = [...data.lists, { ...l, closedKey: null, entries: (b.entries ?? []).map((e: unknown) => ({ ...cleanEntry(e), checked: false, late: false })) }]
    else change(l.id, x => ({ ...x, ...l, closedKey: x.itemId === l.itemId && x.leadId === l.leadId ? x.closedKey : null }))
  } else if (b.action === 'deleteList') data.lists = data.lists.filter(l => l.id !== b.id)
  else if (b.action === 'addEntry') change(b.listId, l => ({ ...l, entries: [...l.entries, { ...cleanEntry(b.entry), checked: false, late: l.closedKey !== null }] }))
  else if (b.action === 'editEntry') { const n = cleanEntry(b.entry); data.lists = data.lists.map(l => ({ ...l, entries: l.entries.map(e => (e.id === n.id ? { ...e, text: n.text } : e)) })) }
  else if (b.action === 'checkEntry') data.lists = data.lists.map(l => ({ ...l, entries: l.entries.map(e => (e.id === b.id ? { ...e, checked: b.checked } : e)) }))
  else if (b.action === 'uncheckAll') change(b.id, l => ({ ...l, entries: l.entries.map(e => ({ ...e, checked: false })) }))
  else if (b.action === 'sortLists') data.lists = reorder(data.lists, b.ids)
  else if (b.action === 'sortEntries') change(b.listId, l => ({ ...l, own: true, entries: reorder(l.entries, b.ids) }))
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
const sampleId = (n: number) => sampleTrip().plans!.flatMap(p => p.extras).find(x => x.id.endsWith(String(n)))?.id
async function pretendFiles(id: string, init?: RequestInit) {
  if (init?.method !== 'POST') {
    let kept = files.get(id)
    try { kept ??= localStorage.getItem(`${KEY}-file-${id}`) ?? undefined } catch {}
    const doc = sampleTrip().plans!.filter(p => p.kind === 'other').flatMap(p => p.extras).find(x => x.file && x.id === id)
    if (!kept && doc) return fakeDoc(doc.label)
    if (!kept && [9002, 9004, 9006, 9009, 9012, 9102, 9104, 9106, 9109, 9112, 9207].some(n => id === sampleId(n))) return fakeCode(Number(id.slice(-4)))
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
let account = ''
try { account = localStorage.getItem(KEY + '-account') ?? '' } catch {}
function signedInAs(id: string) { account = id; try { localStorage.setItem(KEY + '-account', id) } catch {} }
again.run = () => root.render(<Preview key={Date.now()} />)
window.fetch = async (url, init) => {
  if (String(url).startsWith('/api/push')) return Response.json({ error: 'Notifications only work in the live app, not in this preview.' }, { status: 503 })
  const PREFS = `${KEY}-prefs-${account}`, prefs = () => JSON.parse(localStorage.getItem(PREFS) ?? '{}')
  if (String(url).startsWith('/api/prefs')) { const b = JSON.parse(String(init!.body)); localStorage.setItem(PREFS, JSON.stringify({ ...prefs(), [b.name]: b.value })); return Response.json({ ok: true }) }
  if (String(url).startsWith('/api/login')) {
    if (init?.method === 'DELETE') signedInAs('')
    else { const { person, password } = JSON.parse(String(init!.body)); if (!password) return Response.json({ error: 'Type something. In this preview any password works.' }, { status: 401 }); signedInAs(person) }
    return Response.json({ ok: true })
  }
  if (String(url).startsWith('/api/files')) return pretendFiles(String(url).split('id=')[1], init)
  try { if (init?.method === 'POST') apply(JSON.parse(String(init.body))) } catch (e) {
    return Response.json({ error: e instanceof Invalid ? e.message : 'Something went wrong in the preview.' }, { status: 400 })
  }
  const mine = (x: { only?: string | null }) => !x.only || x.only === account
  return Response.json({ ...data, items: data.items.filter(mine), lists: data.lists.filter(mine), car: { percent: carAt(), range: carAt() * 3.8, at: new Date(Date.now() - 40 * 6e4).toISOString() }, drives: Object.fromEntries(data.items.filter(i => i.place).map(i => [i.id, i.id === id(914) ? 20 : i.id === id(915) ? 85 : 35])), projects: data.projects ?? [], yesterday: sampleYesterday(), me: account, prefs: prefs() })
}
// The preview frame does not send forms, so hand the submit straight to the app.
const submit = (e: Event, form: HTMLFormElement | null) => { if (form) { e.preventDefault(); form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) } }
document.addEventListener('click', e => { const b = (e.target as Element).closest('button'); if (b && b.type === 'submit' && !b.disabled) submit(e, b.form) }, true)
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target instanceof HTMLInputElement && !('ownEnter' in e.target.dataset)) submit(e, e.target.form) }, true)

function Preview() {
  const restart = (trips: boolean) => {
    data = withDrives(withProjects(sample()))
    if (!trips) data.items = data.items.filter(i => i.type !== 'holiday')
    try { localStorage.setItem(KEY + '-notrips', trips ? '0' : '1'); localStorage.setItem(KEY, JSON.stringify(data)) } catch {}
    root.render(<Preview key={Date.now()} />)
  }
  return <>
    <div className="previewbar"><span>Preview of 19:11</span><button className="link" onClick={() => restart(false)}>Clear trips</button><button className="link" onClick={() => restart(true)}>Show examples</button><button className="link" onClick={nextCar}>Car at {carAt()}%</button></div>
    {account ? <App /> : <><p className="previewnote">Any password works here. Don’t use your real one.</p><Login /></>}
  </>
}
const root = createRoot(document.getElementById('root')!)
root.render(<Preview />)
