import { atHome } from './car.ts'
import { place, toSpot } from './place.ts'

const API = 'https://api.heigit.org'
type Point = [lng: number, lat: number]
const point = (lat: unknown, lng: unknown): Point | null => { const a = Number(lat), b = Number(lng); return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180 && (a || b) ? [b, a] : null }
const mapsHost = (h: string) => /^(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.|consent\.)?google\.(com|nl|be|de|fr|co\.uk))$/.test(h)

/** What a long Google Maps link says about where it leads: the spot itself, or else the address, or else the middle of the map. */
export function fromMaps(link: string): { at: Point | null; text: string; near: Point | null } {
  const none = { at: null, text: '', near: null }
  let u: URL
  try { u = new URL(link) } catch { return none }
  if (!mapsHost(u.hostname)) return none
  const on = u.searchParams.get('continue')
  if (on) return fromMaps(on)
  const pin = [...u.href.matchAll(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/g)].at(-1), q = u.searchParams.get('q') ?? u.searchParams.get('query') ?? u.searchParams.get('destination') ?? ''
  const two = q.match(/^\s*(-?\d+\.\d+),\s*(-?\d+\.\d+)\s*$/), mid = u.pathname.match(/\/@(-?\d+\.\d+),(-?\d+\.\d+)/)
  let named = ''
  try { named = decodeURIComponent(u.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/)?.[1] ?? '').replace(/\+/g, ' ') } catch {}
  return { at: pin ? point(pin[1], pin[2]) : two ? point(two[1], two[2]) : null, text: (two ? '' : q) || named, near: mid ? point(mid[1], mid[2]) : null }
}
/** What to look up for an address with a name in front: the address alone first, as a name is often not known. */
export const queries = (text: string) => {
  const parts = text.split(',').map(p => p.trim()).filter(Boolean), street = parts.findIndex(p => /\p{L}.*\d/u.test(p) && !/^\d{4}\s?[A-Z]{2}\b/.test(p))
  return [...new Set([street > 0 ? parts.slice(street).join(', ') : '', parts.join(', ')])].filter(Boolean)
}
export type Ask = { key: string; call?: typeof fetch }
const fail = (what: string, r: Response) => new Error(`${what} answered ${r.status}`)

/** Where a location is. Null when nobody knows. */
export async function locate(text: string, { key, call = fetch }: Ask, near?: Point | null): Promise<Point | null> {
  const p = place(text), stop = AbortSignal.timeout(20_000)
  if (!p) return null
  let words = p.label, around = near
  if (/https?:\/\//i.test(text)) {
    let link = p.url, known = fromMaps(link)
    // A short link leads to a long one. Only Google is followed, and never further than needed.
    for (let n = 0; n < 4 && !known.at && !known.text; n++) {
      if (!link.startsWith('https://') || !mapsHost(new URL(link).hostname)) break
      const r = await call(link, { redirect: 'manual', cache: 'no-store', signal: stop }), to = r.headers.get('location')
      if (!to) break
      link = new URL(to, link).href; known = fromMaps(link)
    }
    if (known.at) return known.at
    words = known.text || words; around = known.near ?? near
    if (!words) return known.near
  } else if (!/\d/.test(words) && toSpot(words).place) words = `${toSpot(words).name}, ${toSpot(words).place}`
  for (const q of queries(words)) {
    const r = await call(`${API}/pelias/v1/search?${new URLSearchParams({ text: q, size: '1', ...(around && { 'focus.point.lon': String(around[0]), 'focus.point.lat': String(around[1]) }) })}`, { headers: { Authorization: key }, cache: 'no-store', signal: stop })
    if (!r.ok) throw fail('search', r)
    const f = (await r.json())?.features?.[0], at = point(f?.geometry?.coordinates?.[1], f?.geometry?.coordinates?.[0])
    if (at && (f.properties?.confidence ?? 1) >= 0.6) return at
  }
  return null
}
/** How many km it is by road, one way. */
export async function road(from: Point, to: Point, { key, call = fetch }: Ask): Promise<number | null> {
  // The second time it may start and end further away from a road, such as in a park.
  for (const more of [{}, { radiuses: [-1, -1] }]) {
    const r = await call(`${API}/openrouteservice/v2/directions/driving-car`, { method: 'POST', headers: { Authorization: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ coordinates: [from, to], instructions: false, geometry: false, ...more }), cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    if (r.status === 404) continue
    if (!r.ok) throw fail('directions', r)
    const m = Number((await r.json())?.routes?.[0]?.summary?.distance)
    return Number.isFinite(m) ? Math.round(m / 100) / 10 : null
  }
  return null
}
/** The location of home among the favourites. */
export const homeOf = (spots: { name: string; place: string }[]) => spots.find(s => atHome(s.name) && s.place)?.place ?? ''
