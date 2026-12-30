'use client'
import { Fragment, useEffect, useRef, useState } from 'react'
import { addDays, diffDays, fmt } from '../lib/dates.ts'
import { place } from '../lib/place.ts'
import { AIRPORTS } from '../lib/airports.ts'
import { connection, daysOf, endsAt, ideasOf, lockIn, locked, nightsOf, nowIndex, PAGE, pageOf, planFor, plansFor, progress, sorted, startsAt, trips, underway } from '../lib/trips.ts'
import { inOrder, isFlight, openIn, planForGap, routesFor, WAYS, type Gap, type Night } from '../lib/route.ts'
import { flightFor, isPickup, tellLeads } from '../lib/pickup.ts'
import { BOTH, isFor, type Data, type Item, type Leg, type Plan, type PlanKind } from '../lib/types.ts'
import { CITIES, cityOf, clockIn, hereZone, HOME_ZONE, lasting } from '../lib/zones.ts'
import { priors, type Entry } from '../lib/occurrences.ts'
import type { Send } from './App.tsx'
import { DetailsButton, DetailsField, DetailsSheet, Extras, Linked, Tickets } from './Details.tsx'
import { Switch } from './Filters.tsx'
import { leadOf, missing, usualFor } from '../lib/usual.ts'
import { MAX_LEADS, MAX_PAGE } from '../lib/validate.ts'
import { newId, sendChecklists } from './ItemSheet.tsx'
import { ListLabels } from './Lists.tsx'
import { Pin, PlaceField } from './Places.tsx'
import Sheet from './Sheet.tsx'

const ICONS: Record<PlanKind, string> = { travel: 'M3 13.500 21 5l-5 15-4-6zM12 14l9-9', stay: 'M4 19V6M4 16h16v3M20 16v-3a3 3 0 0 0-3-3h-6v6M7.500 10.500h.01', activity: 'M4 8h16v3a1.500 1.500 0 0 0 0 3v3H4v-3a1.500 1.500 0 0 0 0-3zM14 8v9', other: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6' }
const NAMES: Record<PlanKind, string> = { travel: 'Travel', stay: 'Stay', activity: 'Activity', other: 'Other' }
const BY: Partial<Record<Leg['by'], string>> = { shuttle: 'M3 7a2 2 0 0 1 2-2h11l5 6v5H3zM3 11h18M9 5v6M15 5v6M7.500 16v2.500M16.500 16v2.500', train: 'M7 4h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM5 11h14M9 14.200h.01M15 14.200h.01M8 17l-2 3M16 17l2 3', car: 'M4 16v-4l2-5.500h12l2 5.500v4zM4 12h16M7 16v2.500M17 16v2.500M7.500 14h.01M16.500 14h.01', other: 'M4 12h15M13 6l6 6-6 6' }
const Icon = ({ kind, by }: { kind: PlanKind; by?: Leg['by'] }) => <svg className="planicon" viewBox="0 0 24 24" aria-hidden><path d={(kind === 'travel' && by && BY[by]) || ICONS[kind]} /></svg>
const short = (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })
type View = 'days' | 'ideas' | PlanKind
/** pick: an idea that is being locked in. */
type Edit = { plan: Plan; isNew: boolean; pick?: boolean }
/** Something open, and whose it is when the other one does have it sorted. */
type Open<T> = T & { person: string | null }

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
  const [choosing, setChoosing] = useState<Open<Night> | null>(null)
  const [asking, setAsking] = useState<Open<Gap> | null>(null)
  const [about, setAbout] = useState(false)
  const spot0 = useRef<HTMLLIElement>(null)
  const [paper, setPaper] = useState<'' | 'files' | 'edit'>('')
  const trip = all.find(t => t.id === id) ?? all[0]
  // During a trip the timeline opens where you are.
  useEffect(() => { if (view === 'days' && trip && now > trip.date!) spot0.current?.scrollIntoView({ block: 'center' }) }, [view, trip?.id])
  useEffect(() => {
    if (!adding) return
    added()
    if (trip) setEdit({ plan: blankPlan(trip, 'activity', now), isNew: true }); else newTrip()
  })
  if (!trip) return <main><header className="month"><h1>Trip</h1></header><p className="empty">No trip planned. A trip is an event of the kind Trip.</p><button className="chip new" onClick={newTrip}>+ Plan a trip</button></main>

  const mine = plansFor(trip, who), plans = locked(mine), ideas = ideasOf(mine), end = trip.endDate ?? trip.date!
  const person = data.people.find(p => p.id === trip.personId)
  const where = now < trip.date! ? diffDays(now, trip.date!) === 1 ? 'Starts tomorrow' : `Starts in ${diffDays(now, trip.date!)} days` : now > end ? 'This trip is over' : `Day ${diffDays(trip.date!, now) + 1} of ${diffDays(trip.date!, end) + 1}`
  // What the way there and back still misses, on the day where it belongs; nothing for what is over.
  const open0 = openIn(routesFor(trip, who)), days = daysOf(trip, plans)
  const onDay = (d: string) => (days.some(x => x.day === d) ? d : d < days[0].day ? days[0].day : days.at(-1)!.day)
  const gapsOn = (d: string) => (d < now ? [] : open0.gaps.filter(g => onDay(g.day) === d)), // Every night without a bed asks, like every night with one shows it. Answering fills it from that night on.
    sleepsOn = (d: string) => (d < now ? [] : open0.sleeps.filter(x => x.from <= d && d < x.to).map(x => ({ ...x, from: d, nights: diffDays(d, x.to), n: diffDays(x.from, d) + 1, of: x.nights })))
  const props = { trip, data, at, plans, open: (plan: Plan) => setViewing(plan.id) }
  const page = pageOf(trip)
  const doing = sorted(plans).findLast(p => p.kind !== 'stay' && p.kind !== 'other' && underway(p, at)), next = sorted(plans).find(p => p.kind !== 'stay' && p.kind !== 'other' && p.time && startsAt(p) > at && startsAt(p) - at < 432e5)
  const line = <li className="nowline" ref={spot0}><b>{clockIn(hereZone(), at).time}</b><span>{doing ? `${doing.title}${doing.endTime ? `, ${doing.kind === 'travel' ? doing.leg?.by === 'flight' ? 'lands' : 'arrives' : 'ends'} in ${lasting(Math.max(6e4, endsAt(doing) - at))}` : ''}` : next ? `${next.title} in ${lasting(startsAt(next) - at)}` : 'You are here'}</span></li>
  const free = open0.sleeps.find(x => x.from >= now)
  const pick = (p: Plan, nights = free) => { setChoosing(null); setViewing(''); setEdit({ plan: lockIn(trip, p, now, nights), isNew: false, pick: true }) }
  const newStay = (x: Open<Night>) => { setChoosing(null); setEdit({ plan: { ...blankPlan(trip, 'stay', x.from), endDate: x.to, personId: x.person }, isNew: true }) }
  const beds = ideas.filter(p => p.kind === 'stay')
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
  /** Saves or deletes a plan. A pickup brings its to-do along: sending them the flight number. */
  const sendPlan: Send = async body => {
    const error = await send(body)
    if (error || (body.action !== 'savePlan' && body.action !== 'deletePlan')) return error
    const plan = body.action === 'savePlan' ? (body.plan as Plan) : null, leads = tellLeads(trip, plan?.id ?? String(body.planId), plan, now)
    // The plan itself is saved by now, so when this fails the app says so by itself.
    if (leads && leads.length <= MAX_LEADS) await send({ action: 'save', isNew: false, item: { ...trip, leads } })
    return error
  }
  const viewed = mine.find(p => p.id === viewing)
  const here = hereZone(), abroad = here !== HOME_ZONE
  return (
    <main className="trip">
      <header className="today"><div><h1>{fmt(now, { weekday: 'long' })}</h1><p>{fmt(now, { day: 'numeric', month: 'long', year: 'numeric' })}{abroad && `, ${clockIn(here, at).time} here and ${clockIn(HOME_ZONE, at).time} at home`}</p></div></header>
      {all.length > 1 && <div className="chips" role="group" aria-label="Which trip?">{all.map(t => <button key={t.id} className="chip" aria-pressed={t.id === trip.id} onClick={() => setId(t.id)}>{t.title}</button>)}</div>}
      <div className="triphead c-red"><i aria-hidden /><div><h2>{trip.title}</h2><p>{where}. {short(trip.date!)} to {short(end)}</p>
        <div className="placelinks">{trip.extras.length > 0 && <DetailsButton item={trip} show={() => setAbout(true)} />}<ListLabels data={data} done={done} now={now} openList={openList} item={trip} leadId={null} start={trip.date!} /></div></div>
        {person && <span className={`who c-${person.color}`}>{person.name}</span>}<button className="link" onClick={() => open(trip)}>Edit</button></div>
      <Switch label="Show plans of" value={who} options={[['', 'All'], ...data.people.map(x => [x.id, x.name] as [string, string])]} onPick={setWho} />

      <div className="viewpick"><Switch label="Show" value={view} options={[['days', 'Timeline'], ['ideas', 'Ideas'], ['travel', 'Travel'], ['stay', 'Stays'], ['activity', 'Activities'], ['other', 'Other']]} onPick={v => setView(v as View)} /></div>
      {view === 'days' ? <ol className="days">
        {(first.length > 0 || now < trip.date!) && <li><h3><b>Before you go</b><button className="link" aria-label="Add something to do before the trip" onClick={() => addPrior(trip, trip.date!)}>+ Add</button></h3>
          {first.length ? <ul className="before">{first.map(before)}</ul> : <p className="empty">Nothing to do before this trip.</p>}
          {/* Offered to a trip from before there were any, not to one where some were left out or are done. */}
          {absent.length === usualFor(trip.date!, now).length && absent.length > 0 && <button className="chip new" disabled={filling} onClick={fill}>{filling ? 'Adding…' : '+ Add the usual to-dos'}</button>}</li>}
        {days.map(({ day, n, leaving, landing, stay, list }) => (
        // Halfway a stay with nothing planned is only a dot: the stay itself says from when to when.
        stay.length && stay.every(p => p.date < day) && day !== now && !list.length && !leaving.length && !landing.length && !gapsOn(day).length && !sleepsOn(day).length
          ? <li key={day} className="dot" data-stay data-past={day < now}><button aria-label={`${short(day)}, nothing planned. Add something`} onClick={() => add('activity', day)}><span aria-hidden>+</span></button></li>
          : <li key={day} data-now={day === now} data-past={day < now} data-stay={stay.length > 0 || undefined}>
          <h3><b>{fmt(day, { weekday: 'short', day: 'numeric', month: 'short' })}</b>{day === now ? <span className="tag">Today</span> : n > 0 && <span>Day {n}</span>}<button className="link" aria-label={`Add something on ${short(day)}`} onClick={() => add('activity', day)}>+ Add</button></h3>
          {day === now && landing.some(p => underway(p, at)) && <ul>{line}</ul>}
          {landing.map(p => <button key={p.id} className="staying out" onClick={() => props.open(p)}><Icon kind="travel" by={p.leg?.by} /><span>Arrive {p.leg?.to && `in ${cityAt(p.leg, 'to') || p.leg.to} `}{p.endTime && <b>{p.endTime}</b>}, {p.title}</span></button>)}
          {leaving.map(p => <button key={p.id} className="staying out" onClick={() => props.open(p)}><Icon kind="stay" /><span>Check out of <b>{p.title}</b>{p.endTime && ` before ${p.endTime}`}</span></button>)}
          {(list.length > 0 || gapsOn(day).length > 0 || day === now) && <ul>{withGaps(inOrder(list), gapsOn(day)).map((x, i, xs) => <Fragment key={'key' in x ? x.key : x.id}>{day === now && !landing.some(p => underway(p, at)) && nowIndex(xs, at) === i && line}{'key' in x ? <GapRow gap={x} data={data} ask={() => setAsking(x)} /> : <PlanRow {...props} plan={x} />}</Fragment>)}
            {day === now && !landing.some(p => underway(p, at)) && (xs => nowIndex(xs, at) === xs.length)(withGaps(inOrder(list), gapsOn(day))) && line}</ul>}
          {stay.filter(p => p.date === day).map(p => <StayRow key={p.id} {...props} plan={p} />)}
          {sleepsOn(day).map(x => <SleepRow key={x.from} sleep={x} data={data} ideas={beds.length} ask={() => (beds.length ? setChoosing(x) : newStay(x))} />)}
          {!list.length && !gapsOn(day).length && !sleepsOn(day).length && !stay.length && !leaving.length && !landing.length && <p className="empty">Nothing planned.</p>}
        </li>))}</ol>
        : view === 'ideas' ? <section className="ideas">
          {!ideas.length && <p className="empty">No ideas yet. Keep what you might do here, like restaurants or hotels to choose from. Lock one in when you are sure, and it moves to the timeline.</p>}
          {(['stay', 'activity', 'travel'] as const).map(k => { const list = ideas.filter(p => p.kind === k); return list.length > 0 && <div key={k}><h3><b>{k === 'stay' ? 'Stays' : k === 'activity' ? 'Activities' : 'Travel'}</b></h3><ul>{list.map(p => <IdeaRow key={p.id} {...props} plan={p} pick={() => pick(p)} />)}</ul></div> })}
          <button className="chip new" onClick={() => setEdit({ plan: { ...blankPlan(trip, 'activity', now), idea: true }, isNew: true })}>+ Add an idea</button>
          <div className="page"><h3><b>Notes and links</b>{page && <button className="link" aria-label="Edit the notes and links" onClick={() => setPaper('edit')}>Edit</button>}</h3>
            {page ? <>{page.notes && <p className="plannotes"><Linked text={page.notes} /></p>}{page.extras.length > 0 && <div className="placelinks"><DetailsButton item={page} show={() => setPaper('files')} /></div>}</>
              : <><p className="empty">One page for the whole trip: a video, a blog, anything you find.</p><button className="chip new" onClick={() => setPaper('edit')}>+ Add notes or links</button></>}</div></section>
        : <section>{sorted(plans.filter(p => p.kind === view)).length ? <ul>{sorted(plans.filter(p => p.kind === view)).map(p => <PlanRow key={p.id} {...props} plan={p} dated />)}</ul> : <p className="empty">{view === 'other' ? 'Nothing here yet. Keep papers for the whole trip here, like the insurance or copies of your passports.' : `No ${view === 'travel' ? 'travel' : view === 'stay' ? 'stays' : 'activities'} yet.`}</p>}
          <button className="chip new" onClick={() => add(view)}>+ Add {view === 'activity' ? 'an activity' : view === 'stay' ? 'a stay' : view === 'other' ? 'documents' : 'travel'}</button></section>}
      {saved && saved.of > 0 && <p className="explain kept">{saved.kept === saved.of ? `Saved on this phone, so this also works without internet, with ${saved.of === 1 ? 'the file' : `all ${saved.of} files`} of your coming trips.` : `${saved.kept} of ${saved.of} files are saved on this phone so far.`}</p>}
      {paper === 'edit' && <PageSheet trip={trip} send={send} close={() => setPaper('')} />}
      {paper === 'files' && page && <DetailsSheet item={page} close={() => setPaper('')} edit={() => setPaper('edit')} />}
      {choosing && !edit && <Sheet title="Where do you sleep?" close={() => setChoosing(null)}><div className="details"><p className="explain">{nightsLine(choosing)}. Pick one of your ideas, or add something else.</p><ul className="ideas">{beds.map(p => <IdeaRow key={p.id} {...props} plan={p} pick={() => pick(p, choosing)} />)}</ul><button type="button" className="chip new" onClick={() => newStay(choosing)}>+ Something else</button></div></Sheet>}
      {asking && !edit && <GapSheet key={asking.key} gap={asking} trip={trip} send={sendPlan} close={() => setAsking(null)} more={plan => { setAsking(null); setEdit({ plan, isNew: true }) }} />}
      {edit && <PlanSheet key={edit.plan.id} {...edit} trip={trip} data={data} send={sendPlan} lock={p => lockIn(trip, p, now, free)} close={() => { setEdit(null); setViewing('') }} />}
      {viewed && !edit && <PlanView key={viewed.id} {...props} plan={viewed} close={() => setViewing('')} edit={() => setEdit({ plan: viewed, isNew: false })} pick={() => pick(viewed)} />}
      {about && <DetailsSheet item={trip} close={() => setAbout(false)} edit={() => { setAbout(false); open(trip) }} />}
    </main>
  )
}

/** The plans of a day with what is still open in between, each at its place on the way. */
function withGaps(list: Plan[], gaps: Open<Gap>[]): (Plan | Open<Gap>)[] {
  const out: (Plan | Open<Gap>)[] = [...list], at = (id: string | null) => (id ? out.findIndex(x => 'id' in x && x.id === id) : -1)
  for (const g of gaps) {
    const next = at(g.before), prev = at(g.after)
    // After a night flight the flight itself is on the day before, so then it comes first.
    out.splice(next >= 0 ? next : prev >= 0 ? prev + 1 : g.after || g.key.startsWith('home>') ? 0 : out.length, 0, g)
  }
  return out
}
const Ask = () => <span className="ask" aria-hidden>?</span>
const Whose = ({ id, data }: { id: string | null; data: Data }) => { const p = data.people.find(x => x.id === id); return p ? <span className={`who c-${p.color}`}>{p.name}</span> : null }
function GapRow({ gap: g, data, ask }: { gap: Open<Gap>; data: Data; ask: () => void }) {
  return <li className="row plan open"><Ask /><div className="cellbody"><button className="body" onClick={ask}><span className="title">{g.to === 'Home' ? 'How do you get home?' : `How do you get to ${g.to}?`}</span><span className="sub">{[`From ${g.from === 'Home' ? 'home' : g.from}`, g.hint].filter(Boolean).join('. ')}</span></button></div><Whose id={g.person} data={data} /></li>
}
const nightsLine = (x: Night) => (x.nights === 1 ? `1 night, ${short(x.from)}` : `${x.nights} nights, ${short(x.from)} to ${short(x.to)}`)
function SleepRow({ sleep: x, data, ideas, ask }: { sleep: Open<Night> & { n: number; of: number }; data: Data; ideas: number; ask: () => void }) {
  return <div className="night open"><Ask /><div className="cellbody"><button className="body" onClick={ask}><span className="title">Where do you sleep?</span><span className="sub">{x.n === 1 ? nightsLine(x) : `Night ${x.n} of ${x.of} without a stay`}</span>{x.n === 1 && ideas > 0 && <span className="sub">{ideas === 1 ? '1 idea' : `${ideas} ideas to choose from`}</span>}</button></div><Whose id={x.person} data={data} /></div>
}
/** Closes a gap in two taps; tickets, a QR code or anything else goes in the full form. */
function GapSheet({ gap: g, trip, send, close, more }: { gap: Open<Gap>; trip: Item; send: Send; close: () => void; more: (p: Plan) => void }) {
  const [way, setWay] = useState<typeof WAYS[number] | null>(null)
  const [time, setTime] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const plan = (w: typeof WAYS[number]) => planForGap(g, newId().slice(0, 8), w, time || null, g.person)
  return <Sheet title={g.to === 'Home' ? 'How do you get home?' : `How do you get to ${g.to}?`} close={close}>
    <form noValidate onSubmit={async e => { e.preventDefault(); if (busy) return; if (!way) return setError('Pick how you go first.'); setBusy(true); const x = await send({ action: 'savePlan', tripId: trip.id, plan: plan(way) }); if (x) { setError(x); setBusy(false) } else close() }}>
      <p className="explain">{[`From ${g.from === 'Home' ? 'home' : g.from}, ${short(g.day)}`, g.hint].filter(Boolean).join('. ')}.</p>
      <div className="chips" role="group" aria-label="How?">
        {g.big && <button type="button" className="chip" onClick={() => more({ ...blankPlan(trip, 'travel', g.day), date: g.day, personId: g.person })}>Flight</button>}
        {WAYS.map(w => <button type="button" key={w[0]} className="chip" aria-pressed={way === w} onClick={() => { setWay(w); setError('') }}>{w[0]}</button>)}
        <button type="button" className="chip" onClick={() => more({ ...plan(['', 'other'] as unknown as typeof WAYS[number]), title: '' })}>Something else</button></div>
      {way?.[1] === 'shuttle' && <PickupNote trip={trip} plan={plan(way)} />}
      {way && <label>{way[1] === 'shuttle' ? 'Pickup at, if you know' : 'Leave at, if you know'}<input type="time" value={time} onChange={e => setTime(e.target.value)} /></label>}
      {error && <p className="error" role="alert">{error}</p>}
      {way && <button type="button" className="chip new" onClick={() => more(plan(way))}>+ Add a ticket, QR code or details</button>}
      <button className="primary" disabled={busy}>Save</button>
    </form>
  </Sheet>
}

/** "KS 204, lands 15:50": what a driver wants to know. */
const flightLine = (p: Plan, plans: Plan[]) => { const x = isPickup(p) ? flightFor(p, plans) : null
  return x ? `${x.flight.leg!.number || x.flight.title}${x.landing ? (x.flight.endTime ? `, lands ${x.flight.endTime}` : '') : x.flight.time ? `, leaves ${x.flight.time}` : ''}` : '' }
/** Says beforehand that a to-do comes along. */
function PickupNote({ trip, plan }: { trip: Item; plan: Plan }) {
  const x = flightFor(plan, trip.plans ?? [])
  if (!isPickup(plan) || !tellLeads(trip, plan.id, plan, clockIn(hereZone(), Date.now()).day)?.some(l => !trip.leads.includes(l))) return null
  return <p className="explain">They usually need your flight number{x?.flight.leg!.number && `, ${x.flight.leg!.number}`}. You get a to-do to send it before you leave.</p>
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
/** A stay shows once, on the day it begins, with its dates. The day it ends says when to check out. */
function StayRow({ plan: p, open, trip, data }: RowProps) {
  const n = nightsOf(p), where = place(p.place)
  return <div className="night"><Icon kind="stay" />
    <div className="cellbody"><button className="body" onClick={() => open(p)}><span className="title">{p.title}</span><span className="sub">{short(p.date)}{p.endDate && ` to ${short(p.endDate)}`}, {n} night{n > 1 ? 's' : ''}</span>{p.time && <span className="sub">Check in from {p.time}</span>}<Inside plan={p} /></button>
      {where && <a className="where" href={where.url} target="_blank" rel="noreferrer"><Pin /><span>{where.label || 'Open in Google Maps'}</span></a>}</div>
    <Who trip={trip} data={data} plan={p} /></div>
}
/** Something you might do. Tapping shows what you kept about it; Lock in gives it a day. */
function IdeaRow({ trip, data, plan: p, open, pick }: RowProps & { pick: () => void }) {
  const where = place(p.place)
  return <li className="row plan idea"><Icon kind={p.kind} by={p.leg?.by} />
    <div className="cellbody"><button type="button" className="body" onClick={() => open(p)}><span className="title">{p.title}</span>{p.notes && <span className="sub">{p.notes.split('\n')[0]}</span>}</button>
      {where && <a className="where" href={where.url} target="_blank" rel="noreferrer"><Pin /><span>{where.label || 'Open in Google Maps'}</span></a>}</div>
    <Who trip={trip} data={data} plan={p} /><button type="button" className="chip" aria-label={`Lock in ${p.title}`} onClick={pick}>Lock in</button></li>
}
const cityAt = (leg: Leg, end: 'from' | 'to') => (leg.by === 'flight' ? AIRPORTS[leg[end]]?.city ?? '' : '')
/** AMS 10:20 ... LHR 10:45, with how long it takes in between. */
function LegLine({ plan: p, big, at }: { plan: Plan; big?: boolean; at: number }) {
  const done = progress(p, at)
  const leg = p.leg!, late = p.endDate ? diffDays(p.date, p.endDate) : 0, flight = leg.by === 'flight'
  const end = (side: 'from' | 'to') => <span className="end"><b data-long={leg[side].length > 4}>{leg[side] || '?'}</b><span className="clock">{(side === 'from' ? p.time : p.endTime) ?? '--:--'}{side === 'to' && late !== 0 && <sup>{late > 0 ? `+${late}` : late}</sup>}</span>{big && <small>{cityAt(leg, side) || `${cityOf(side === 'from' ? p.zone : p.endZone)} time`}</small>}</span>
  return <span className="leg" data-big={big}>{end('from')}<span className="way" data-moving={done !== null} style={done === null ? undefined : { '--done': done } as React.CSSProperties}><i>{p.time && p.endTime ? lasting(endsAt(p) - startsAt(p)) : ''}</i><svg viewBox="0 0 24 24" aria-label="to"><path d={flight ? ICONS.travel : 'M4 12h15M13 6l6 6-6 6'} /></svg></span>{end('to')}</span>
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
  // A ride between two places is a line of text, not a journey with codes.
  const ride = !!p.step && !isFlight(p)
  const nights = p.kind === 'stay' ? nightsOf(p) : 0, leg = p.kind === 'travel' && p.leg?.from && p.leg.to && !ride ? p.leg : null, next = connection(p, plans)
  const bits = p.kind === 'stay' ? [`${short(p.date)} to ${p.endDate ? short(p.endDate) : ''}, ${nights} night${nights > 1 ? 's' : ''}`, [p.time && `in from ${p.time}`, p.endTime && `out by ${p.endTime}`].filter(Boolean).join(', ')] : leg ? [[dated && short(p.date), leg.number].filter(Boolean).join(', ')] : p.kind === 'other' ? [] : ride ? [[dated && short(p.date), route(p)].filter(Boolean).join(', '), `${p.leg!.from} to ${p.leg!.to.replace(/^Home$/, 'home')}`] : [dated && short(p.date), route(p)]
  return <><li className="row plan" data-past={p.kind !== 'other' && endsAt(p) < at}>
    <Icon kind={p.kind} by={p.leg?.by} />
    <div className="cellbody"><button className="body" onClick={() => open(p)}><span className="title">{p.title}</span>{bits.filter(Boolean).map(b => <span key={String(b)} className="sub">{b}</span>)}{flightLine(p, plans) && <span className="sub">Flight {flightLine(p, plans)}</span>}{leg && <LegLine plan={p} at={at} />}{leg && dated && <Facts plan={p} />}<Inside plan={p} /></button>
      {dated && [where, to].map((w, i) => w && <a key={i} className="where" href={w.url} target="_blank" rel="noreferrer"><Pin /><span>{w.label || 'Open in Google Maps'}</span></a>)}
      {dated && p.kind !== 'other' && p.extras.length > 0 && <DetailsButton item={p} show={() => open(p)} />}</div>
    <Who trip={trip} data={data} plan={p} />
  </li>
  {next && <li className="layover" data-past={startsAt(next.to) < at}>{next.wait < 36e5 ? 'Short layover' : 'Layover'} in {cityAt(p.leg!, 'to') || p.leg!.to}, <b>{lasting(next.wait)}</b></li>}</>
}
/** Everything about one plan, tickets first. */
function PlanView({ trip, data, at, plans, plan: p, close, edit, pick }: RowProps & { close: () => void; edit: () => void; pick: () => void }) {
  const leg = !p.idea && p.leg?.from && p.leg.to && !(p.step && !isFlight(p)) ? p.leg : null, next = p.idea ? null : connection(p, plans), person = data.people.find(x => x.id === planFor(trip, p)), nights = nightsOf(p)
  const spots = [place(p.place), place(p.toPlace)].filter(x => x !== null)
  const line = p.idea ? 'An idea, not planned yet' : p.kind === 'stay' ? `${nights} night${nights > 1 ? 's' : ''}` : p.kind === 'other' ? 'For the whole trip' : [short(p.date), leg ? leg.number : route(p)].filter(Boolean).join(', ')
  const pictures = p.extras.filter(x => x.file), texts = p.extras.filter(x => !x.file)
  return <Sheet title={p.title} close={close}>
    <div className="details planview">
      <div><p className="explain">{line}{person && `, ${person.id === BOTH ? 'for both' : `for ${person.name}`}`}</p>
        {leg && <><LegLine plan={p} at={at} big /><Facts plan={p} /></>}
        {p.kind === 'stay' && !p.idea && <span className="facts2"><span><small>Check-in</small><b>{short(p.date)}{p.time && `, from ${p.time}`}</b></span>{p.endDate && <span><small>Check-out</small><b>{short(p.endDate)}{p.endTime && `, before ${p.endTime}`}</b></span>}</span>}
        {flightLine(p, plans) && <span className="facts2"><span><small>Flight number to send them</small><b>{flightLine(p, plans)}</b></span></span>}
        {next && <p className="then">Then {next.to.title} at {next.to.time}, after a layover of {lasting(next.wait)}</p>}</div>
      {pictures.length > 0 && <Tickets tickets={pictures} what={p.kind === 'stay' || p.kind === 'other' ? 'file' : 'ticket'} />}
      <Extras extras={texts} />
      {spots.map((w, i) => <a key={i} className="where" href={w.url} target="_blank" rel="noreferrer"><Pin /><span>{w.label || 'Open in Google Maps'}</span></a>)}
      {p.notes && <p className="plannotes">{p.notes}</p>}
      {p.idea && <button type="button" className="primary" onClick={pick}>Lock in</button>}
      {!p.extras.length && !p.idea && <p className="explain">No tickets or details yet. Add them with Edit.</p>}
      <button type="button" className="chip" onClick={edit}>Edit</button>
    </div>
  </Sheet>
}

/** Loose notes for the whole trip: just text, and files if you like. */
function PageSheet({ trip, send, close }: { trip: Item; send: Send; close: () => void }) {
  const old = pageOf(trip)
  const [p, setP] = useState<Plan>(() => old ?? { ...blankPlan(trip, 'other', trip.date!), id: PAGE, title: 'Notes and links' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save() {
    const empty = !p.notes.trim() && !p.extras.length
    if (empty && !old) return close()
    setBusy(true)
    const e = await send(empty ? { action: 'deletePlan', tripId: trip.id, planId: PAGE } : { action: 'savePlan', tripId: trip.id, plan: p })
    if (e) { setError(e); setBusy(false) } else close()
  }
  return <Sheet title="Notes and links" close={close}>
    <form noValidate onSubmit={e => { e.preventDefault(); if (!busy) save() }}>
      <textarea className="pagetext" data-focus={!old || undefined} aria-label="Notes and links" rows={10} value={p.notes} maxLength={MAX_PAGE} placeholder="Paste links or type anything" onChange={e => { setP(o => ({ ...o, notes: e.target.value })); setError('') }} />
      <DetailsField extras={p.extras} change={f => setP(o => ({ ...o, extras: f(o.extras) }))} setBusy={setBusy} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>Save</button>
    </form>
  </Sheet>
}
function blankPlan(trip: Item, kind: PlanKind, day: string): Plan {
  const before = sorted(locked(trip.plans ?? [])).filter(p => p.date <= day).at(-1), zone = before?.endZone ?? HOME_ZONE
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
function PlanSheet({ plan, isNew, pick, trip, data, send, lock, close }: Edit & { trip: Item; data: Data; send: Send; lock: (p: Plan) => Plan; close: () => void }) {
  const [p, setP] = useState(plan)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const set = (x: Partial<Plan>) => { setP(o => ({ ...o, ...x })); setError('') }
  const travel = p.kind === 'travel', stay = p.kind === 'stay', other = p.kind === 'other', idea = !!p.idea && !other
  const leg = p.leg ?? blankLeg, flight = leg.by === 'flight'
  const setLeg = (x: Partial<Leg>) => set({ leg: { ...leg, ...x } })
  /** A known airport brings its time zone. */
  const setCode = (side: 'from' | 'to', v: string) => { const code = flight && /^[a-z]{3}$/i.test(v.trim()) ? v.trim().toUpperCase() : v, zone = flight ? AIRPORTS[code]?.zone : undefined
    set({ leg: { ...leg, [side]: code }, ...(zone && (side === 'from' ? { zone, ...(!leg.to && { endZone: zone }) } : { endZone: zone })) }) }
  const title = p.title.trim() || (travel && leg.to ? `${flight ? 'Flight' : leg.by === 'train' ? 'Train' : leg.by === 'shuttle' ? 'Shuttle' : 'Trip'} to ${cityAt(leg, 'to') || leg.to}` : '')
  const setKind = (kind: PlanKind) => set({ kind, ...(kind === 'travel' && !p.leg && { leg: blankLeg }), endDate: kind === 'stay' ? p.endDate ?? addDays(p.date, 1) : null, ...(kind !== 'travel' && { endZone: p.zone, toPlace: '' }) })
  const setDate = (date: string) => date && set({ date, endDate: p.endDate && p.endDate <= date ? (stay ? addDays(date, 1) : null) : p.endDate })
  async function run(body: Record<string, unknown>) { setBusy(true); const e = await send(body); if (e) { setError(e); setBusy(false) } else close() }
  return <Sheet title={pick ? `Lock in ${p.title || NAMES[p.kind].toLowerCase()}` : idea ? `${isNew ? 'New' : 'Edit'} idea` : `${isNew ? 'New' : 'Edit'} ${other ? 'documents' : NAMES[p.kind].toLowerCase()}`} close={close}>
    <form noValidate onSubmit={e => { e.preventDefault(); if (busy) return; if (!title) return setError('Give it a name first.'); run({ action: 'savePlan', tripId: trip.id, plan: { ...p, title, ...(other && { idea: undefined }) } }) }}>
      <Switch label="What is it?" value={p.kind} options={(Object.keys(NAMES) as PlanKind[]).map(k => [k, NAMES[k]])} onPick={v => setKind(v as PlanKind)} />
      {!other && !pick && <Switch label="Is it decided?" value={idea ? 'idea' : 'sure'} options={[['sure', 'Planned'], ['idea', 'Just an idea']]} onPick={v => (v === 'idea' ? set({ idea: true }) : idea && setP(o => lock(o)))} />}
      <input className="name" data-focus={isNew || undefined} value={p.title} maxLength={200} aria-label="Name" placeholder={travel ? title || 'Name, or just fill in where to' : stay ? 'Name of the hotel' : other ? 'Name, like Travel insurance' : 'What are you going to do?'} onChange={e => set({ title: e.target.value })} />
      {travel && <>
        <div className="chips" role="group" aria-label="How?">{([['flight', 'Flight'], ['train', 'Train'], ['car', 'Car'], ['shuttle', 'Shuttle or pickup'], ['other', 'Other']] as [Leg['by'], string][]).map(([v, l]) => <button type="button" key={v} className="chip" aria-pressed={leg.by === v} onClick={() => setLeg({ by: v })}>{l}</button>)}</div>
        <div className="pair"><label>{flight ? 'From (airport code)' : 'From'}<input value={leg.from} maxLength={60} autoCapitalize={flight ? 'characters' : 'words'} autoComplete="off" placeholder={flight ? 'AMS' : ''} onChange={e => setCode('from', e.target.value)} /></label>
          <label>{flight ? 'To (airport code)' : 'To'}<input value={leg.to} maxLength={60} autoCapitalize={flight ? 'characters' : 'words'} autoComplete="off" placeholder={flight ? 'JFK' : ''} onChange={e => setCode('to', e.target.value)} /></label></div>
        {flight && (cityAt(leg, 'from') || cityAt(leg, 'to')) && <p className="explain">{[cityAt(leg, 'from'), cityAt(leg, 'to')].filter(Boolean).join(' to ')}. The time zone is filled in.</p>}
      </>}
      {!other && !idea && <><div className="pair"><label>{travel ? 'Leaves on' : stay ? 'Check-in' : 'Date'}<input type="date" value={p.date} onChange={e => setDate(e.target.value)} /></label>
        <label>{stay ? 'From' : 'Time'}<input type="time" value={p.time ?? ''} onChange={e => set({ time: e.target.value || null })} /></label></div>
      <Zone label={travel ? 'Time zone where you leave' : 'Time zone'} value={p.zone} set={zone => set({ zone, ...(!travel || p.endZone === p.zone ? { endZone: zone } : {}) })} />
      <div className="pair">{(travel || stay) && <label>{travel ? 'Arrives on' : 'Check-out'}<input type="date" min={p.date} value={p.endDate ?? p.date} onChange={e => set({ endDate: e.target.value > p.date ? e.target.value : stay ? addDays(p.date, 1) : null })} /></label>}
        <label>{travel ? 'Time' : stay ? 'Before' : 'Ends at'}<input type="time" value={p.endTime ?? ''} onChange={e => set({ endTime: e.target.value || null })} /></label></div></>}
      {travel && !idea && <Zone label="Time zone where you arrive" value={p.endZone} set={endZone => set({ endZone })} />}
      {travel && !idea && p.time && p.endTime && <p className="explain">{endsAt(p) > startsAt(p) ? `Takes ${lasting(endsAt(p) - startsAt(p))}.` : 'This arrives before it leaves. Check the dates and time zones.'}</p>}
      {travel && <PickupNote trip={trip} plan={{ ...p, title: title || 'the pickup' }} />}
      {travel && !idea && leg.by !== 'car' && leg.by !== 'shuttle' && <fieldset><legend>{flight ? 'Flight details' : 'Details of the journey'}</legend>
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
      <button className="primary" disabled={busy}>{pick ? 'Lock in' : isNew ? 'Add' : 'Save'}</button>
      {!isNew && !pick && <div className="danger"><button type="button" className="link red" disabled={busy} onClick={() => (sure ? run({ action: 'deletePlan', tripId: trip.id, planId: p.id }) : setSure(true))}>{sure ? 'Yes, delete it' : 'Delete'}</button></div>}
    </form>
  </Sheet>
}
