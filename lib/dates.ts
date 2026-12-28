// Calendar days are plain 'YYYY-MM-DD' strings, so time zones can never shift them.
const utc = (d: string) => new Date(d + 'T00:00:00Z')
const iso = (d: Date) => d.toISOString().slice(0, 10)

export const isDate = (v: unknown): v is string =>
  typeof v === 'string' && /^(19|20|21)\d\d-\d\d-\d\d$/.test(v) && !isNaN(+utc(v)) && iso(utc(v)) === v

/** The calendar day of a moment, on the clock of this device. */
export const localDay = (n: Date) => `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
export const today = () => localDay(new Date())
export const addDays = (d: string, n: number) => { const x = utc(d); x.setUTCDate(x.getUTCDate() + n); return iso(x) }
export const diffDays = (a: string, b: string) => Math.round((+utc(b) - +utc(a)) / 864e5)
/** Adds months, staying on the last day when the month is too short (31 Jan -> 28 Feb). */
export function addMonths(d: string, n: number) {
  const [y, m, day] = d.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(day, last))))
}
export const monthStart = (d: string) => d.slice(0, 8) + '01'
/** Monday of the week that holds d. */
export const weekStart = (d: string) => addDays(d, -((utc(d).getUTCDay() + 6) % 7))
/** 1 for Monday up to 7 for Sunday. */
export const weekday = (d: string) => ((utc(d).getUTCDay() + 6) % 7) + 1
export const fmt = (d: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(utc(d))
export function relative(d: string, now: string) {
  const n = diffDays(now, d)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  if (Math.abs(n) < 7 && n < 0) return `Last ${fmt(d, { weekday: 'long' })}`
  if (n > 1 && n < 7) return fmt(d, { weekday: 'long' })
  return fmt(d, { weekday: 'short', day: 'numeric', month: 'short', ...(d.slice(0, 4) !== now.slice(0, 4) && { year: 'numeric' }) })
}
