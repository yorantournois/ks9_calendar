/** Places to pick a time zone by. The names are what people see; what is stored is the zone itself. */
export const CITIES: [string, string][] = [
  ['Amsterdam', 'Europe/Amsterdam'], ['Athens', 'Europe/Athens'], ['Auckland', 'Pacific/Auckland'], ['Bali', 'Asia/Makassar'], ['Bangkok', 'Asia/Bangkok'], ['Beijing', 'Asia/Shanghai'],
  ['Bogotá', 'America/Bogota'], ['Buenos Aires', 'America/Argentina/Buenos_Aires'], ['Cairo', 'Africa/Cairo'], ['Cape Town', 'Africa/Johannesburg'], ['Chicago', 'America/Chicago'], ['Curaçao', 'America/Curacao'],
  ['Delhi', 'Asia/Kolkata'], ['Denver', 'America/Denver'], ['Dubai', 'Asia/Dubai'], ['Helsinki', 'Europe/Helsinki'], ['Hong Kong', 'Asia/Hong_Kong'], ['Honolulu', 'Pacific/Honolulu'], ['Istanbul', 'Europe/Istanbul'],
  ['Jakarta', 'Asia/Jakarta'], ['Kuala Lumpur', 'Asia/Kuala_Lumpur'], ['Lima', 'America/Lima'], ['Lisbon', 'Europe/Lisbon'], ['London', 'Europe/London'], ['Los Angeles', 'America/Los_Angeles'], ['Manila', 'Asia/Manila'],
  ['Marrakesh', 'Africa/Casablanca'], ['Mexico City', 'America/Mexico_City'], ['Nairobi', 'Africa/Nairobi'], ['New York', 'America/New_York'], ['Paramaribo', 'America/Paramaribo'], ['Reykjavik', 'Atlantic/Reykjavik'],
  ['Rio de Janeiro', 'America/Sao_Paulo'], ['San José', 'America/Costa_Rica'], ['Santiago', 'America/Santiago'], ['Seoul', 'Asia/Seoul'], ['Singapore', 'Asia/Singapore'], ['Sydney', 'Australia/Sydney'], ['Taipei', 'Asia/Taipei'],
  ['Tenerife', 'Atlantic/Canary'], ['Tokyo', 'Asia/Tokyo'], ['Toronto', 'America/Toronto'], ['Vancouver', 'America/Vancouver'], ['Hanoi', 'Asia/Ho_Chi_Minh'],
]
export const HOME_ZONE = 'Europe/Amsterdam'
export const isZone = (v: unknown): v is string => { if (typeof v !== 'string' || !/^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)*$/.test(v)) return false; try { new Intl.DateTimeFormat('en', { timeZone: v }); return true } catch { return false } }
/** The zone of this device, which moves along when travelling. */
export const hereZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || HOME_ZONE
export const cityOf = (zone: string) => CITIES.find(c => c[1] === zone)?.[0] ?? zone.split('/').at(-1)!.replaceAll('_', ' ')

/** What a clock in a zone shows at a moment. */
export function clockIn(zone: string, at: number): { day: string; time: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at).map(x => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}
/** The moment at which the clock in a zone shows this day and time. */
export function moment(day: string, time: string, zone: string): number {
  const want = Date.parse(`${day}T${time}:00Z`)
  let at = want
  // Twice, because the first guess can land on the other side of a clock change.
  for (let i = 0; i < 2; i++) { const c = clockIn(zone, at); at += want - Date.parse(`${c.day}T${c.time}:00Z`) }
  return at
}
/** "8 h 15 min" */
export function lasting(ms: number) {
  const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60)
  return h >= 48 ? `${Math.floor(h / 24)} days` : [h && `${h} h`, (m % 60 || !h) && `${m % 60} min`].filter(Boolean).join(' ')
}
