/** What somebody typed so far as a time, with the colon put in by itself: 2300 is 23:00 and 930 is 9:30. */
export function typing(text: string): string {
  const [, before, sep, after] = /^(\D*\d*)(\D*)(.*)$/.exec(text.trim())!, h = before.replace(/\D/g, ''), rest = after.replace(/\D/g, '')
  if (h && sep && h.length <= 2) return `${h}:${rest.slice(0, 2)}`
  const d = h + rest
  if (d.length < 2 || (d.length === 2 && Number(d) < 24)) return d
  const n = Number(d.slice(0, 2)) < 24 ? 2 : 1
  return `${d.slice(0, n)}:${d.slice(n, n + 2)}`
}
/** That as 'HH:MM', null when it is empty, or undefined when it is not a time. Only an hour is on the hour. */
export function clock(text: string): string | null | undefined {
  if (!text.trim()) return null
  const m = /^(\d{1,2})(?::(\d{0,2}))?$/.exec(typing(text))
  if (!m) return
  const h = m[1].padStart(2, '0'), min = (m[2] ?? '').padEnd(2, '0')
  return Number(h) < 24 && Number(min) < 60 ? `${h}:${min}` : undefined
}
