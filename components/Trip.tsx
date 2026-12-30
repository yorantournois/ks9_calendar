'use client'
import { useEffect, useState } from 'react'
import { addDays, diffDays, fmt } from '../lib/dates.ts'
import { place } from '../lib/place.ts'
import { AIRPORTS } from '../lib/airports.ts'
import { connection, daysOf, endsAt, nightsOf, planFor, plansFor, sorted, startsAt, trips } from '../lib/trips.ts'
import { BOTH, isFor, type Data, type Item, type Leg, type Plan, type PlanKind } from '../lib/types.ts'
import { CITIES, cityOf, clockIn, hereZone, HOME_ZONE, lasting } from '../lib/zones.ts'
import { priors, type Entry } from '../lib/occurrences.ts'
import type { Send } from './App.tsx'
import { DetailsButton, DetailsField, DetailsSheet, Extras, Tickets } from './Details.tsx'
import { Switch } from './Filters.tsx'
import { leadOf, missing, usualFor } from '../lib/usual.ts'
import { MAX_LEADS } from '../lib/validate.ts'
import { newId, sendChecklists } from './ItemSheet.tsx'
import { ListLabels } from './Lists.tsx'
import { Pin, PlaceField } from './Places.tsx'
import Sheet from './Sheet.tsx'

const ICONS: Record<PlanKind, string> = { travel: 'M3 13.500 21 5l-5 15-4-6zM12 14l9-9', stay: 'M4 19V6M4 16h16v3M20 16v-3a3 3 0 0 0-3-3h-6v6M7.500 10.500h.01', activity: 'M4 8h16v3a1.500 1.500 0 0 0 0 3v3H4v-3a1.500 1.500 0 0 0 0-3zM14 8v9', other: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6' }
const NAMES: Record<PlanKind, string> = { travel: 'Travel', stay: 'Stay', activity: 'Activity', other: 'Other' }
const BY: Partial<Record<Leg['by'], string>> = { train: 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 11h14M9 14.200h.01M15 14.200h.01M8 17l-2 3M16 17l2 3', car: 'M4 16v-4l2-5.500h12l2 5.500v4zM4 12h16M7 16v2.500M17 16v2.500M7.500 14h.01M16.500 14h.01', other: 'M4 12h15M13 6l6 6-6 6' }
const Icon = ({ kind, by }: { kind: PlanKind; by?: Leg['by'] }) => <svg className="planicon" viewBox="0 0 24 24" aria-hidden><path d={(kind === 'travel' && by && BY[by]) || ICONS[kind]} /></svg>
const short = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })
type View = 'days' | PlanKind
type Edit = { plan: Plan; isNew: boolean }

/** Everything about one trip: what day it is, and the plans per day or per kind. */
export default function Trip({ data, done, now, send, open, openList, adding, added, newTrip, before, addPrior, saved }: {
  data: Data; done: Set<string>; now: string; send: Send; open: (i: Item) => void; openList: (id: string) => void
  /** Set when Add is tapped in the bar. */
  adding: boolean; added: () => void; newTrip: () => void
  /** Draws one prior, the same as everywhere else. */
  before: (e: Entry) => React.ReactNode; addPrior: (trip: Item, start: string) => void
  /** How many files of coming trips are on this phone. */
  saved: { kept: number; of: number } | null
}) {
  const [at, setAt] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setAt(Date.now()), 30_000); return () => clearInterval(t) }, [])
  const all = trips(data.items, now)
  const [id, setId] = useState('')
  const [who, setWho] = useState('')
  const [view, setView] = useState<View>('days')
  const [edit, setEdit] = useState<Edit | null>(null)
  const [viewing, setViewing] = useState('')
  const [about, setAbout] = useState(false)
  const trip = all.find(t => t.id === id) ?? all[0]
  useEffect(() => {
    if (!adding) return
    added()
    if (trip) setEdit({ plan: blankPlan(trip, 'activity', now), isNew: true }); else newTrip()
  })
  if (!trip) return <main><header className="month"><h1>Trip</h1></header><p className="empty">No trip planned. A trip is an event of the kind Trip.</p><button className="chip new" onClick={newTrip}>+ Plan a trip</button></main>

  const plans = plansFor(trip, who), end = trip.endDate ?? trip.date!
  const person = data.people.find(p => p.id === trip.personId)
  const where = now < trip.date! ? diffDays(now, trip.date!) === 1 ? 'Starts tomorrow' : `Starts in ${diffDays(now, trip.date!)} days` : now > end ? 'This trip is over' : `Day ${diffDays(trip.date!, now) + 1} of ${diffDays(trip.date!, end) + 1}`
  const props = { trip, data, at, plans, open: (plan: Plan) => setViewing(plan.id) }
  const add = (kind: PlanKind, day = now) => setEdit({ plan: blankPlan(trip, kind, day), isNew: true })
  const first = priors(trip, trip.date!, done).filter(e => !e.done && (!who || isFor(e.lead!.personId ?? trip.personId, who)))
  const absent = now < trip.date! ? missing(trip, usualFor(trip.date!, now)) : []
  const [filling, setFilling] = useState(false)
  async function fill() {
    setFilling(true)
    const made = absent.slice(0, MAX_LEADS - trip.leads.length).map(u => ({ u, lead: leadOf(u, newId().slice(0, 8), diffDays(now, trip.date!)) }))
    if (!(await send({ action: 'save', isNew: false, item: { ...trip, leads: [...trip.leads, ...made.map(x => x.lead)] } }))) await sendChecklists(send, trip, made)
    setFilling(false)
  }
  const viewed = plans.find(p => p.id === viewing)
  const here = hereZone(), abroad = here !== HOME_ZONE
  return (
    <main className="trip">
      <header className="today"><div><h1>{fmt(now, { weekday: 'long' })}</h1><p>{fmt(now, { day: 'numeric', month: 'long', year: 'numeric' })}{abroad && `, ${clockIn(here, at).time} here and ${clockIn(HOME_ZONE, at).time} at home`}</p></div></header>
      {all.length > 1 && <div className="chips" role="group" aria-label="Which trip?">{all.map(t => <button key={t.id} className="chip" aria-pressed={t.id === trip.id} onClick={() => setId(t.id)}>{t.title}</button>)}</div>}
      <div className="triphead c-red"><i aria-hidden /><div><h2>{trip.title}</h2><p>{where}. {short(trip.date!)} to {short(end)}</p>
        <div className="placelinks">{trip.extras.length > 0 && <DetailsButton item={trip} show={() => setAbout(true)} />}<ListLabels data={data} done={done} now={now} openList={openList} item={trip} leadId={null} start={trip.date!} /></div></div>
        {person && <span className={`who c-${person.color}`}>{person.name}</span>}<button className="link" onClick={() => open(trip)}>Edit</button></div>
      <Switch label="Show plans of" value={who} options={[['', 'All'], ...data.people.map(x => [x.id, x.name] as [string, string])]} onPick={setWho} />

      <div className="viewpick"><Switch label="Show" value={view} options={[['days', 'Timeline'], ['travel', 'Travel'], ['stay', 'Stays'], ['activity', 'Activities'], ['other', 'Other']]} onPick={v => setView(v as View)} /></div>
      {view === 'days' ? <ol className="days">
        {(first.length > 0 || now < trip.date!) && <li><h3><b>Before you go</b><button className="link" aria-label="Add something to do before the trip" onClick={() => addPrior(trip, trip.date!)}>+ Add</button></h3>
          {first.length ? <ul className="before">{first.map(before)}</ul> : <p className="empty">Nothing to do before this trip.</p>}
          {/* Offered to a trip from before there were any, not to one where some were left out or are done. */}
          {absent.length === usualFor(trip.date!, now).length && absent.length > 0 && <button className="chip new" disabled={filling} onClick={fill}>{filling ? 'Adding…' : '+ Add the usual to-dos'}</button>}</li>}
        {daysOf(trip, plans).map(({ day, n, leaving, landing, stay, list }) => (
        <li key={day} data-now={day === now} data-past={day < now}>
          <h3><b>{fmt(day, { weekday: 'short', day: 'numeric', month: 'short' })}</b>{day === now ? <span className="tag">Today</span> : n > 0 && <span>Day {n}</span>}<button className="link" aria-label={`Add something on ${short(day)}`} onClick={() => add('activity', day)}>+ Add</button></h3>
          {landing.map(p => <button key={p.id} className="staying out" onClick={() => props.open(p)}><Icon kind="travel" by={p.leg?.by} /><span>Arrive {p.leg?.to && `in ${cityAt(p.leg, 'to') || p.leg.to} `}{p.endTime && <b>{p.endTime}</b>}, {p.title}</span></button>)}
          {leaving.map(p => <button key={p.id} className="staying out" onClick={() => props.open(p)}><Icon kind="stay" /><span>Check out of <b>{p.title}</b>{p.endTime && ` before ${p.endTime}`}</span></button>)}
          {list.length > 0 && <ul>{list.map(p => <PlanRow key={p.id} {...props} plan={p} />)}</ul>}
          {stay.map(p => <Night key={p.id} {...props} plan={p} day={day} />)}
          {!list.length && !stay.length && !leaving.length && !landing.length && <p className="empty">Nothing planned.</p>}
        </li>))}</ol>
        : <section>{sorted(plans.filter(p => p.kind === view)).length ? <ul>{sorted(plans.filter(p => p.kind === view)).map(p => <PlanRow key={p.id} {...props} plan={p} dated />)}</ul> : <p className="empty">{view === 'other' ? 'Nothing here yet. Keep papers for the whole trip here, like the insurance or copies of your passports.' : `No ${view === 'travel' ? 'travel' : view === 'stay' ? 'stays' : 'activities'} yet.`}</p>}
          <button className="chip new" onClick={() => add(view)}>+ Add {view === 'activity' ? 'an activity' : view === 'stay' ? 'a stay' : view === 'other' ? 'documents' : 'travel'}</button></section>}
      {saved && saved.of > 0 && <p className="explain kept">{saved.kept === saved.of ? `Saved on this phone, so this also works without internet, with ${saved.of === 1 ? 'the file' : `all ${saved.of} files`} of your coming trips.` : `${saved.kept} of ${saved.of} files are saved on this phone so far.`}</p>}
      {edit && <PlanSheet key={edit.plan.id} {...edit} trip={trip} data={data} send={send} close={() => { setEdit(null); setViewing('') }} />}
      {viewed && !edit && <PlanView key={viewed.id} {...props} plan={viewed} close={() => setViewing('')} edit={() => setEdit({ plan: viewed, isNew: false })} />}
      {about && <DetailsSheet item={trip} close={() => setAbout(false)} edit={() => { setAbout(false); open(trip) }} />}
    </main>
  )
}

type RowProps = { trip: Item; data: Data; at: number; plans: Plan[]; plan: Plan; open: (p: Plan) => void }
const Who = ({ trip, data, plan }: Pick<RowProps, 'trip' | 'data' | 'plan'>) => {
  // Only worth saying when it is not simply for whoever is on the trip.
  const p = plan.personId && planFor(trip, plan) !== trip.personId ? data.people.find(x => x.id === plan.personId) : null
  return p ? <span className={`who c-${p.color}`}>{p.name}</span> : null
}
/** Says what is behind a line in the timeline, so it is clear that there is more. */
function Inside({ plan: p }: { plan: Plan }) {
  const tickets = p.extras.filter(x => x.file), l = p.leg
  const names = [...(tickets.length > 1 ? [`${tickets.length} ${p.kind === 'stay' || p.kind === 'other' ? 'files' : 'tickets'}`] : tickets.map(x => x.label || 'ticket')), ...p.extras.filter(x => !x.file).map(x => x.label || 'note')]
  const more = [...names, ...(l && (l.spot || l.seat || l.terminal) ? [l.by === 'flight' ? 'gate and seat' : 'seat'] : [])]
  return <span className="inside">{more.length ? `Show ${more.slice(0, 3).map(x => x.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())).join(', ')}` : 'Show details'}<svg viewBox="0 0 24 24" aria-hidden><path d="m9.500 5 7 7-7 7" /></svg></span>
}
/** Where you sleep that night. */
function Night({ plan: p, day, open, trip, data }: RowProps & { day: string }) {
  const n = diffDays(p.date, day) + 1, first = n === 1, where = place(p.place)
  return <div className="night"><Icon kind="stay" />
    <div className="cellbody"><button className="body" onClick={() => open(p)}><span className="title">{p.title}</span><span className="sub">Night {n} of {nightsOf(p)}{first && p.time && `, check in from ${p.time}`}</span><Inside plan={p} /></button>
      {where && <a className="where" href={where.url} target="_blank" rel="noreferrer"><Pin /><span>{where.label || 'Open in Google Maps'}</span></a>}</div>
    <Who trip={trip} data={data} plan={p} /></div>
}
const cityAt = (leg: Leg, end: 'from' | 'to') => (leg.by === 'flight' ? AIRPORTS[leg[end]]?.city ?? '' : '')
/** AMS 10:20 ... LHR 10:45, with how long it takes in between. */
function LegLine({ plan: p, big }: { plan: Plan; big?: boolean }) {
  const leg = p.leg!, late = p.endDate ? diffDays(p.date, p.endDate) : 0, flight = leg.by === 'flight'
  const end = (side: 'from' | 'to') => <span className="end"><b data-long={leg[side].length > 4}>{leg[side] || '?'}</b><span className="clock">{(side === 'from' ? p.time : p.endTime) ?? '--:--'}{side === 'to' && late !== 0 && <sup>{late > 0 ? `+${late}` : late}</sup>}</span>{big && <small>{cityAt(leg, side) || `${cityOf(side === 'from' ? p.zone : p.endZone)} time`}</small>}</span>
  return <span className="leg" data-big={big}>{end('from')}<span className="way"><i>{p.time && p.endTime ? lasting(endsAt(p) - startsAt(p)) : ''}</i><svg viewBox="0 0 24 24" aria-label="to"><path d={flight ? ICONS.travel : 'M4 12h15M13 6l6 6-6 6'} /></svg></span>{end('to')}</span>
}
/** What to know before leaving, as far as it is filled in. */
const facts = (p: Plan): [string, string][] => { const l = p.leg, rail = l?.by === 'train'
  return l ? ([['Check-in', l.checkIn ? (p.time && l.checkIn > p.time ? `${l.checkIn}, day before` : l.checkIn) : ''], ['Terminal', l.terminal], [rail ? 'Platform' : 'Gate', l.spot], [l.seat.includes(',') || l.seat.includes(' and ') ? 'Seats' : 'Seat', l.seat], ['Arrival', l.toTerminal && `Terminal ${l.toTerminal}`]] as [string, string][]).filter(f => f[1]) : [] }
const Facts = ({ plan }: { plan: Plan }) => { const f = facts(plan); return f.length > 0 ? <span className="facts2">{f.map(([k, v]) => <span key={k}><small>{k}</small><b>{v}</b></span>)}</span> : null }

/** "13:15 Amsterdam to 15:30 New York, 8 h 15 min". The cities only show when the clock changes on the way. */
function route(p: Plan) {
  const moves = p.zone !== p.endZone, later = p.endDate && p.endDate !== p.date ? ` ${fmt(p.endDate, { weekday: 'short' })}` : ''
  const from = p.time && `${p.time}${moves ? ` ${cityOf(p.zone)}` : ''}`, to = p.endTime && `${p.endTime}${later}${moves ? ` ${cityOf(p.endZone)}` : ''}`
  return [[from, to].filter(Boolean).join(' to '), p.kind === 'travel' && p.time && p.endTime && lasting(endsAt(p) - startsAt(p))].filter(Boolean).join(', ')
}
/** In the timeline only the outline; dated, in the lists per kind, with more. Tapping shows everything. */
function PlanRow({ trip, data, at, plans, plan: p, open, dated }: RowProps & { dated?: boolean }) {
  const where = place(p.place), to = place(p.toPlace)
  const nights = p.kind === 'stay' ? nightsOf(p) : 0, leg = p.kind === 'travel' && p.leg?.from && p.leg.to ? p.leg : null, next = connection(p, plans)
  const bits = p.kind === 'stay' ? [`${short(p.date)} to ${p.endDate ? short(p.endDate) : ''}, ${nights} night${nights > 1 ? 's' : ''}`, [p.time && `in from ${p.time}`, p.endTime && `out by ${p.endTime}`].filter(Boolean).join(', ')] : leg ? [[dated && short(p.date), leg.number].filter(Boolean).join(', ')] : p.kind === 'other' ? [] : [dated && short(p.date), route(p)]
  return <><li className="row plan" data-past={p.kind !== 'other' && endsAt(p) < at}>
    <Icon kind={p.kind} by={p.leg?.by} />
    <div className="cellbody"><button className="body" onClick={() => open(p)}><span className="title">{p.title}</span>{bits.filter(Boolean).map(b => <span key={String(b)} className="sub">{b}</span>)}{leg && <LegLine plan={p} />}{leg && dated && <Facts plan={p} />}<Inside plan={p} /></button>
      {dated && [where, to].map((w, i) => w && <a key={i} className="where" href={w.url} target="_blank" rel="noreferrer"><Pin /><span>{w.label || 'Open in Google Maps'}</span></a>)}
      {dated && p.kind !== 'other' && p.extras.length > 0 && <DetailsButton item={p} show={() => open(p)} />}</div>
    <Who trip={trip} data={data} plan={p} />
  </li>
  {next && <li className="layover" data-past={startsAt(next.to) < at}>{next.wait < 36e5 ? 'Short layover' : 'Layover'} in {cityAt(p.leg!, 'to') || p.leg!.to}, <b>{lasting(next.wait)}</b></li>}</>
}
/** Everything about one plan, tickets first. */
function PlanView({ trip, data, plans, plan: p, close, edit }: RowProps & { close: () => void; edit: () => void }) {
  const leg = p.leg?.from && p.leg.to ? p.leg : null, next = connection(p, plans), person = data.people.find(x => x.id === planFor(trip, p)), nights = nightsOf(p)
  const spots = [place(p.place), place(p.toPlace)].filter(x => x !== null)
  const line = p.kind === 'stay' ? `${nights} night${nights > 1 ? 's' : ''}` : p.kind === 'other' ? 'For the whole trip' : [short(p.date), leg ? leg.number : route(p)].filter(Boolean).join(', ')
  const pictures = p.extras.filter(x => x.file), texts = p.extras.filter(x => !x.file)
  return <Sheet title={p.title} close={close}>
    <div className="details planview">
      <div><p className="explain">{line}{person && `, ${person.id === BOTH ? 'for both' : `for ${person.name}`}`}</p>
        {leg && <><LegLine plan={p} big /><Facts plan={p} /></>}
        {p.kind === 'stay' && <span className="facts2"><span><small>Check-in</small><b>{short(p.date)}{p.time && `, from ${p.time}`}</b></span>{p.endDate && <span><small>Check-out</small><b>{short(p.endDate)}{p.endTime && `, before ${p.endTime}`}</b></span>}</span>}
        {next && <p className="then">Then {next.to.title} at {next.to.time}, after a layover of {lasting(next.wait)}</p>}</div>
      {pictures.length > 0 && <Tickets tickets={pictures} what={p.kind === 'stay' || p.kind === 'other' ? 'file' : 'ticket'} />}
      <Extras extras={texts} />
      {spots.map((w, i) => <a key={i} className="where" href={w.url} target="_blank" rel="noreferrer"><Pin /><span>{w.label || 'Open in Google Maps'}</span></a>)}
      {p.notes && <p className="plannotes">{p.notes}</p>}
      {!p.extras.length && <p className="explain">No tickets or details yet. Add them with Edit.</p>}
      <button type="button" className="chip" onClick={edit}>Edit</button>
    </div>
  </Sheet>
}

function blankPlan(trip: Item, kind: PlanKind, day: string): Plan {
  const before = sorted(trip.plans ?? []).filter(p => p.date <= day).at(-1), zone = before?.endZone ?? HOME_ZONE
  const inside = day < trip.date! ? trip.date! : day > (trip.endDate ?? trip.date!) ? trip.date! : day
  return { id: newId().slice(0, 8), kind, title: '', date: inside, time: null, zone, endDate: kind === 'stay' ? addDays(inside, 1) : null, endTime: null, endZone: zone, place: '', toPlace: '', notes: '', personId: null, extras: [], leg: kind === 'travel' ? blankLeg : null }
}
const blankLeg: Leg = { by: 'flight', number: '', from: '', to: '', checkIn: null, terminal: '', spot: '', toTerminal: '', seat: '' }
function Zone({ label, value, set }: { label: string; value: string; set: (z: string) => void }) {
  return <label>{label}<select value={value} onChange={e => set(e.target.value)}>
    {!CITIES.some(c => c[1] === value) && <option value={value}>{cityOf(value)}</option>}
    {[...CITIES].sort((a, b) => a[0].localeCompare(b[0])).map(([name, zone]) => <option key={name} value={zone}>{name} time</option>)}
  </select></label>
}
function PlanSheet({ plan, isNew, trip, data, send, close }: Edit & { trip: Item; data: Data; send: Send; close: () => void }) {
  const [p, setP] = useState(plan)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const set = (x: Partial<Plan>) => { setP(o => ({ ...o, ...x })); setError('') }
  const travel = p.kind === 'travel', stay = p.kind === 'stay', other = p.kind === 'other'
  const leg = p.leg ?? blankLeg, flight = leg.by === 'flight'
  const setLeg = (x: Partial<Leg>) => set({ leg: { ...leg, ...x } })
  /** A known airport brings its time zone. */
  const setCode = (side: 'from' | 'to', v: string) => { const code = flight && /^[a-z]{3}$/i.test(v.trim()) ? v.trim().toUpperCase() : v, zone = flight ? AIRPORTS[code]?.zone : undefined
    set({ leg: { ...leg, [side]: code }, ...(zone && (side === 'from' ? { zone, ...(!leg.to && { endZone: zone }) } : { endZone: zone })) }) }
  const title = p.title.trim() || (travel && leg.to ? `${flight ? 'Flight' : leg.by === 'train' ? 'Train' : 'Trip'} to ${cityAt(leg, 'to') || leg.to}` : '')
  const setKind = (kind: PlanKind) => set({ kind, ...(kind === 'travel' && !p.leg && { leg: blankLeg }), endDate: kind === 'stay' ? p.endDate ?? addDays(p.date, 1) : null, ...(kind !== 'travel' && { endZone: p.zone, toPlace: '' }) })
  const setDate = (date: string) => date && set({ date, endDate: p.endDate && p.endDate <= date ? (stay ? addDays(date, 1) : null) : p.endDate })
  async function run(body: Record<string, unknown>) { setBusy(true); const e = await send(body); if (e) { setError(e); setBusy(false) } else close() }
  return <Sheet title={`${isNew ? 'New' : 'Edit'} ${other ? 'documents' : NAMES[p.kind].toLowerCase()}`} close={close}>
    <form noValidate onSubmit={e => { e.preventDefault(); if (busy) return; if (!title) return setError('Give it a name first.'); run({ action: 'savePlan', tripId: trip.id, plan: { ...p, title } }) }}>
      <Switch label="What is it?" value={p.kind} options={(Object.keys(NAMES) as PlanKind[]).map(k => [k, NAMES[k]])} onPick={v => setKind(v as PlanKind)} />
      <input className="name" data-focus={isNew || undefined} value={p.title} maxLength={200} aria-label="Name" placeholder={travel ? title || 'Name, or just fill in where to' : stay ? 'Name of the hotel' : other ? 'Name, like Travel insurance' : 'What are you going to do?'} onChange={e => set({ title: e.target.value })} />
      {travel && <>
        <div className="chips" role="group" aria-label="How?">{([['flight', 'Flight'], ['train', 'Train'], ['car', 'Car'], ['other', 'Other']] as [Leg['by'], string][]).map(([v, l]) => <button type="button" key={v} className="chip" aria-pressed={leg.by === v} onClick={() => setLeg({ by: v })}>{l}</button>)}</div>
        <div className="pair"><label>{flight ? 'From (airport code)' : 'From'}<input value={leg.from} maxLength={60} autoCapitalize={flight ? 'characters' : 'words'} autoComplete="off" placeholder={flight ? 'AMS' : ''} onChange={e => setCode('from', e.target.value)} /></label>
          <label>{flight ? 'To (airport code)' : 'To'}<input value={leg.to} maxLength={60} autoCapitalize={flight ? 'characters' : 'words'} autoComplete="off" placeholder={flight ? 'JFK' : ''} onChange={e => setCode('to', e.target.value)} /></label></div>
        {flight && (cityAt(leg, 'from') || cityAt(leg, 'to')) && <p className="explain">{[cityAt(leg, 'from'), cityAt(leg, 'to')].filter(Boolean).join(' to ')}. The time zone is filled in.</p>}
      </>}
      {!other && <><div className="pair"><label>{travel ? 'Leaves on' : stay ? 'Check-in' : 'Date'}<input type="date" value={p.date} onChange={e => setDate(e.target.value)} /></label>
        <label>{stay ? 'From' : 'Time'}<input type="time" value={p.time ?? ''} onChange={e => set({ time: e.target.value || null })} /></label></div>
      <Zone label={travel ? 'Time zone where you leave' : 'Time zone'} value={p.zone} set={zone => set({ zone, ...(!travel || p.endZone === p.zone ? { endZone: zone } : {}) })} />
      <div className="pair">{(travel || stay) && <label>{travel ? 'Arrives on' : 'Check-out'}<input type="date" min={p.date} value={p.endDate ?? p.date} onChange={e => set({ endDate: e.target.value > p.date ? e.target.value : stay ? addDays(p.date, 1) : null })} /></label>}
        <label>{travel ? 'Time' : stay ? 'Before' : 'Ends at'}<input type="time" value={p.endTime ?? ''} onChange={e => set({ endTime: e.target.value || null })} /></label></div></>}
      {travel && <Zone label="Time zone where you arrive" value={p.endZone} set={endZone => set({ endZone })} />}
      {travel && p.time && p.endTime && <p className="explain">{endsAt(p) > startsAt(p) ? `Takes ${lasting(endsAt(p) - startsAt(p))}.` : 'This arrives before it leaves. Check the dates and time zones.'}</p>}
      {travel && leg.by !== 'car' && <fieldset><legend>{flight ? 'Flight details' : 'Details of the journey'}</legend>
        <div className="pair"><label>{flight ? 'Flight number' : 'Number'}<input value={leg.number} maxLength={20} onChange={e => setLeg({ number: e.target.value })} /></label><label>Check-in at<input type="time" value={leg.checkIn ?? ''} onChange={e => setLeg({ checkIn: e.target.value || null })} /></label></div>
        <div className="pair">{flight && <label>Terminal<input value={leg.terminal} maxLength={20} onChange={e => setLeg({ terminal: e.target.value })} /></label>}<label>{leg.by === 'train' ? 'Platform' : 'Gate'}<input value={leg.spot} maxLength={20} onChange={e => setLeg({ spot: e.target.value })} /></label></div>
        <div className="pair"><label>Seat<input value={leg.seat} maxLength={40} onChange={e => setLeg({ seat: e.target.value })} /></label>{flight && <label>Arrival terminal<input value={leg.toTerminal} maxLength={20} onChange={e => setLeg({ toTerminal: e.target.value })} /></label>}</div>
      </fieldset>}
      <fieldset><legend>For</legend><div className="chips"><button type="button" className="chip" aria-pressed={!p.personId} onClick={() => set({ personId: null })}>Everyone on the trip</button>
        {data.people.map(x => <button type="button" key={x.id} className="chip" aria-pressed={p.personId === x.id} onClick={() => set({ personId: x.id })}><i className={`c-${x.color}`} aria-hidden />{x.name}</button>)}</div></fieldset>
      {!other && <PlaceField value={p.place} set={v => set({ place: v })} places={data.places} send={send} />}
      <DetailsField extras={p.extras} change={f => setP(o => ({ ...o, extras: f(o.extras) }))} setBusy={setBusy} />
      <label>Notes<textarea rows={2} value={p.notes} maxLength={4000} onChange={e => set({ notes: e.target.value })} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{isNew ? 'Add' : 'Save'}</button>
      {!isNew && <div className="danger"><button type="button" className="link red" disabled={busy} onClick={() => (sure ? run({ action: 'deletePlan', tripId: trip.id, planId: p.id }) : setSure(true))}>{sure ? 'Yes, delete it' : 'Delete'}</button></div>}
    </form>
  </Sheet>
}
