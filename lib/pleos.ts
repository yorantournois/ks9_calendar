import type { Car } from './types.ts'

const API = 'https://api.pleos.ai/v1'
type Get = (path: string, body?: object) => Promise<any>
/** The official way to read your own Kia, which needs the key of its main user. It only reads, and gives what the car last sent. */
const ask = (brand: string, call: typeof fetch): Get => {
  let bearer = ''
  const get: Get = async (path, body) => {
    const r = await call(API + path, { method: body ? 'POST' : 'GET', headers: { Brand: brand, ...(body ? { 'Content-Type': 'application/json' } : { Authorization: `Bearer ${bearer}` }) }, ...(body && { body: JSON.stringify(body) }), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000) })
    const answer = await r.json().catch(() => null)
    // Never the whole address or answer in an error: those hold the number of the car.
    const code = answer?.error?.code ?? answer?.meta?.code
    if (!r.ok || answer?.error) {
      // Which field it is about, when it says so. Only names, never what was in them.
      const about = [answer?.error?.details ?? answer?.details ?? []].flat().map((d: any) => d?.field).filter((f: unknown) => typeof f === 'string' && /^[a-zA-Z.]{1,30}$/.test(f))
      throw new Error(`${path.split('/').at(-1)} answered ${r.status}${/^\w{1,12}$/.test(String(code)) ? ` (${code})` : ''}${about.length ? ` about ${about.join(', ')}` : ''}`)
    }
    if (body) bearer = answer?.data?.accessToken ?? ''
    return answer?.data
  }
  return get
}
const num = (v: unknown) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v))
/** In km, as a car can also say it in miles. */
const km = (d: any) => { const v = num(d?.value), per = { km: 1, mile: 1.609344, miles: 1.609344, meter: 0.001, feet: 0.0003048 }[String(d?.unit ?? 'km').toLowerCase()]; return v && v > 0 && per ? v * per : null }
/** What a battery needs for 100 km in winter, in kWh: for a car that says how big its battery is, but not how far it goes. */
const USE = 18
const size = (v: unknown) => { const n = num(v) ?? 0; return n >= 20_000 && n <= 150_000 ? n / 1000 : n >= 20 && n <= 150 ? n : null }
/**
 * How full the battery is, how far that goes and since when, out of the two answers about a car. Null when one is missing.
 * A car can leave out a part, or call it invalid. Without a range of its own it is worked out, and then it is a guess.
 */
export function toCar(batteries: any, powertrains: any): Car | null {
  const ratio = (v: unknown) => { const n = num(v); return n !== null && n >= 0 && n <= 100 ? n : null }
  const percent = ratio(batteries?.charge?.stateOfCharge) ?? ratio(powertrains?.batteries?.find?.((b: any) => b?.type === 'main')?.remainRatio)
  const far = powertrains?.distanceToEmpties, own = Array.isArray(far) ? km(far.find((d: any) => d?.type === 'EV')) ?? (far.length === 1 ? km(far[0]) : null) : null
  const kwh = size(batteries?.charge?.batteryCapacity)
  const at = [batteries?.timestamp, powertrains?.timestamp].find(t => typeof t === 'string' && !Number.isNaN(Date.parse(t)))
  const range = own ?? (kwh && percent !== null ? (kwh * percent) / USE : null)
  if (percent === null || range === null || !at) return null
  return { percent: Math.round(percent), range: Math.round(range), at: new Date(at).toISOString(), ...(own === null && { guess: true }) }
}
/** What the car said for the parts that matter here, for when something is missing. None of it says which car or where. */
const said = (b: any, p: any) => JSON.stringify({ soc: b?.charge?.stateOfCharge, size: b?.charge?.batteryCapacity, main: p?.batteries, far: p?.distanceToEmpties, at: [b?.timestamp, p?.timestamp] }).slice(0, 400)
/** What gets along with copying: spaces, line ends, quotes and characters that do not show. */
const tidy = (v: string) => v.replace(/[\s"'\u200B-\u200D\u2060\uFEFF]/g, '')
/** How a code looks, to find a copy that went wrong, without saying anything of the code itself. */
const looks = (v: string) => `${v.length} characters${/[*•…]/.test(v) ? ', partly hidden' : ''}${/[^\w\-.~+/=*•…]/.test(v) ? ', some odd' : ''}`
export async function readCar(clientId: string, clientSecret: string, call: typeof fetch = fetch): Promise<Car> {
  const get = ask('kia', call)
  const [id, secret] = [tidy(clientId), tidy(clientSecret)]
  // The two codes look alike, so they are easily put in each other's place. Then it works the other way around.
  await get('/auth/personal-token', { clientId: id, clientSecret: secret }).catch(async (e: Error) => {
    await get('/auth/personal-token', { clientId: secret, clientSecret: id }).catch(() => { throw new Error(`${e.message}; the id has ${looks(id)}, the secret ${looks(secret)}`) })
  })
  const cars = (await get('/vehicles/consent'))?.vehicles
  if (!Array.isArray(cars) || !cars.length) throw new Error('the key works, but there is no car behind it')
  const path = `/vehicles/${encodeURIComponent(cars[0].vin)}`
  const [b, p] = [await get(`${path}/batteries`), await get(`${path}/powertrains`)]
  const car = toCar(b, p)
  if (!car) throw new Error(`the car left something out: ${said(b, p)}`)
  return car
}
