'use client'
import { charge, left, MARGIN, soon } from '../lib/car.ts'
import { addDays, fmt, relative } from '../lib/dates.ts'
import { clockIn, HOME_ZONE } from '../lib/zones.ts'
import { entriesBetween } from '../lib/occurrences.ts'
import type { Data, Item } from '../lib/types.ts'

const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0])
/** When the car last said so, as it only does that now and then. */
const since = (at: string, now: string) => { const c = clockIn(HOME_ZONE, Date.parse(at)); return c.day === now ? `at ${c.time}` : `on ${fmt(c.day, { weekday: 'short', day: 'numeric', month: 'short' })}` }
/** On Home while the car has to be charged. It goes away by itself once there is enough in it. */
export function ChargeCar({ data, done, now, open }: { data: Data; done: Set<string>; now: string; open: (i: Item) => void }) {
  const car = data.car
  const c = car && charge(data.items, done, now, clockIn(HOME_ZONE, Date.now()).time, car, data.drives ?? {})
  if (!car || !c) return null
  const first = c.items[0], day = entriesBetween([first], done, now, addDays(now, 1)).find(e => !e.lead && !e.done)?.day ?? now
  const why = `For ${list(c.items.map(i => i.title))}, ${c.items.length > 1 ? 'the first ' : ''}${relative(day, now).toLowerCase()}${first.time ? ` ${first.time}` : ''}`
  return <ul className="charge"><li className="row c-yellow"><span className="bar" aria-hidden /><div className="cellbody"><button className="body" onClick={() => open(first)}>
    <span className="title"><svg className="sicon typeicon" viewBox="0 0 24 24" aria-hidden><path d="M13 3 5 14h6l-1 7 8-11h-6z" /></svg>Charge the car to {c.to}%</span><span className="sub">{why}</span><span className="sub">{car.percent}% {since(car.at, now)}</span></button></div></li></ul>
}
/** In the form of something that you go to by car. */
export function Enough({ data, item, km, now }: { data: Data; item: Item; km?: number; now: string }) {
  const { car } = data
  // The car is only asked shortly before. What it said for something else, days ago, says nothing about this.
  if (!soon([{ ...item, going: 'car' }], new Set(), now, clockIn(HOME_ZONE, Date.now()).time).length) return <p className="explain">24 hours before, KS9 Home checks the battery of the car.</p>
  if (!car) return null
  if (!km) return <p className="explain">The car has {car.percent}% {since(car.at, now)}, good for {car.guess ? 'roughly' : 'about'} {car.range} km.</p>
  const there = `About ${Math.round(km)} km, ${Math.round(km * 2)} km there and back.`
  return <p className="explain">{there} {km * 2 * MARGIN > car.range ? `The car has ${car.percent}% ${since(car.at, now)}, which is not enough.` : `The car has ${car.percent}% ${since(car.at, now)}, and about ${left(km, car)}% when you are back.`}</p>
}
