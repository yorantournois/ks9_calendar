'use client'
import { left, MARGIN, soon } from '../lib/car.ts'
import { fmt } from '../lib/dates.ts'
import { clockIn, HOME_ZONE } from '../lib/zones.ts'
import type { Data, Item } from '../lib/types.ts'

/** When the car last said so, as it only does that now and then. */
const since = (at: string, now: string) => { const c = clockIn(HOME_ZONE, Date.parse(at)); return c.day === now ? `at ${c.time}` : `on ${fmt(c.day, { weekday: 'short', day: 'numeric', month: 'short' })}` }
/** In the form of something that you go to by car. */
export function Enough({ data, item, km, now }: { data: Data; item: Item; km?: number; now: string }) {
  const { car } = data
  // The car is only asked shortly before. What it said for something else, days ago, says nothing about this.
  if (!soon([{ ...item, going: 'car' }], new Set(), now, clockIn(HOME_ZONE, Date.now()).time).length) return <p className="explain">24 hours before, KS9 Home checks the battery of the car.</p>
  if (!car) return null
  if (!km) return <p className="explain">The car has {car.percent}% {since(car.at, now)}, good for {car.guess ? 'roughly' : 'about'} {car.range} km.</p>
  const there = `About ${Math.round(km)} km, ${Math.round(km * 2)} km there and back.`
  return <p className="explain">{there} {km * 2 * MARGIN > car.range ? `The car has ${car.percent}% ${since(car.at, now)}, which is not enough.` : `The car has ${car.percent}% ${since(car.at, now)}, and about ${left(km, car)}% when you are back.`} <small>Distance: openrouteservice.org by HeiGIT, map data © OpenStreetMap contributors.</small></p>
}
