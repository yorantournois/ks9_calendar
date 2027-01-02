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
const POST = /\b(\d{4})\s?([A-Z]{2})\b[\s,]*([^,\d]*)/
/** The postcode and the town in a Dutch address. */
export const dutch = (text: string) => { const m = text.match(POST); return m ? { digits: m[1], code: `${m[1]} ${m[2]}`, town: m[3].replace(/[^\p{L}\s'-]/gu, '').replace(/['\s-]+$/, '').trim() } : null }
/**
 * What to look up for a location, one after the other. First the address without the name in front, as a name is often not
 * known. An abbreviated street may not be found either: then the postcode or the town is close enough.
 */
export const queries = (text: string) => {
  const parts = text.split(',').map(p => p.trim().replace(/^'+|'+$/g, '')).filter(Boolean), street = parts.findIndex(p => /\p{L}.*\d/u.test(p) && !/^\d{4}\s?[A-Z]{2}\b/.test(p)), nl = dutch(text)
  return [...new Set([street > 0 ? parts.slice(street).join(', ') : '', parts.join(', '), ...(nl?.town ? [`${nl.code} ${nl.town}`, nl.town] : [])])].filter(Boolean)
}
const plain = (v: unknown) => String(v ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Whether what was found can be it. With a Dutch postcode that is checked, as the same street is in many places. */
export function fits(f: any, text: string): boolean {
  const p = f?.properties ?? {}, nl = dutch(text)
  if (!nl) return (p.confidence ?? 1) >= 0.6
  if (p.country_a && p.country_a !== 'NLD') return false
  return String(p.postalcode ?? '').startsWith(nl.digits) || (!!nl.town && [p.locality, p.localadmin, p.name, p.label].some(v => plain(v).includes(plain(nl.town))))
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
  const nl = dutch(words)
  for (const q of queries(words)) {
    const r = await call(`${API}/pelias/v1/search?${new URLSearchParams({ text: q, size: '5', ...(nl && { 'boundary.country': 'NLD' }), ...(around && { 'focus.point.lon': String(around[0]), 'focus.point.lat': String(around[1]) }) })}`, { headers: { Authorization: key }, cache: 'no-store', signal: stop })
    if (!r.ok) throw fail('search', r)
    const f = ((await r.json())?.features ?? []).find((f: any) => fits(f, words)), at = point(f?.geometry?.coordinates?.[1], f?.geometry?.coordinates?.[0])
    if (at) return at
  }
  return null
}
/** Further than this in one go is more likely a mistake than a drive. */
const FAR = 800
/** How many km it is by road, one way. */
export async function road(from: Point, to: Point, { key, call = fetch }: Ask): Promise<number | null> {
  // The second time it may start and end further away from a road, such as in a park.
  for (const more of [{}, { radiuses: [-1, -1] }]) {
    const r = await call(`${API}/openrouteservice/v2/directions/driving-car`, { method: 'POST', headers: { Authorization: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ coordinates: [from, to], instructions: false, geometry: false, ...more }), cache: 'no-store', signal: AbortSignal.timeout(20_000) })
    if (r.status === 404) continue
    if (!r.ok) throw fail('directions', r)
    const m = Number((await r.json())?.routes?.[0]?.summary?.distance)
    return Number.isFinite(m) && m <= FAR * 1000 ? Math.round(m / 100) / 10 : null
  }
  return null
}
/** The location of home among the favourites. */
export const homeOf = (spots: { name: string; place: string }[]) => spots.find(s => atHome(s.name) && s.place)?.place ?? ''
