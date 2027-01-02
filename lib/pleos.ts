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
    if (!r.ok || answer?.error) throw new Error(`${path.split('/').at(-1)} answered ${r.status}${/^\w{1,12}$/.test(String(code)) ? ` (${code})` : ''}`)
    if (body) bearer = answer?.data?.accessToken ?? ''
    return answer?.data
  }
  return get
}
const num = (v: unknown) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v))
/** How full the battery is, how far that goes and since when, out of the two answers about a car. Null when one is missing. */
export function toCar(batteries: any, powertrains: any): Car | null {
  const percent = num(batteries?.charge?.stateOfCharge) ?? num(powertrains?.batteries?.find?.((b: any) => b?.type !== 'aux')?.remainRatio)
  const far = powertrains?.distanceToEmpties?.find?.((d: any) => d?.type === 'EV'), value = num(far?.value)
  const at = [batteries?.timestamp, powertrains?.timestamp].find(t => typeof t === 'string' && !Number.isNaN(Date.parse(t)))
  if (percent === null || percent < 0 || percent > 100 || !value || value < 0 || !at) return null
  return { percent: Math.round(percent), range: Math.round(/^mi/i.test(far.unit ?? '') ? value * 1.609344 : value), at: new Date(at).toISOString() }
}
export async function readCar(clientId: string, clientSecret: string, call: typeof fetch = fetch): Promise<Car> {
  const get = ask('kia', call)
  await get('/auth/personal-token', { clientId, clientSecret })
  const cars = (await get('/vehicles/consent'))?.vehicles
  if (!Array.isArray(cars) || !cars.length) throw new Error('the key works, but there is no car behind it')
  const path = `/vehicles/${encodeURIComponent(cars[0].vin)}`
  const [b, p] = [await get(`${path}/batteries`), await get(`${path}/powertrains`)]
  const car = toCar(b, p)
  if (!car) throw new Error(`the car left something out: it has ${[...Object.keys(b ?? {}), ...Object.keys(b?.charge ?? {}), ...Object.keys(p ?? {})].join(', ') || 'nothing'}`)
  return car
}
