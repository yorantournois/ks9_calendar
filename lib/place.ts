/**
 * Turns what someone typed or pasted as a location into something to show and a link to open. A name or address opens
 * as a Google Maps search, which needs no account or key. Text shared from Google Maps holds a name and a link: both are used.
 * The label is empty for a bare Google Maps link, which does not say where it leads.
 */
export function place(text: string): { label: string; url: string } | null {
  const t = text.trim()
  if (!t) return null
  const link = t.match(/https?:\/\/\S+/i)?.[0]
  let url: URL | null = null
  try { url = link ? new URL(link) : null } catch {}
  if (!url) return { label: t, url: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(t) }
  const maps = /(^|\.)(goo\.gl|google\.[a-z.]+)$/.test(url.hostname)
  const named = url.pathname.match(/\/maps\/place\/([^/@]+)/)?.[1]
  let name = ''
  try { name = named ? decodeURIComponent(named).replace(/\+/g, ' ') : '' } catch {}
  return { label: t.replace(link!, '').replace(/\s+/g, ' ').trim() || name || (maps ? '' : url.hostname.replace(/^www\./, '')), url: url.href }
}

/** What a favourite puts in the location of an item: its name, with the address or link behind it. */
export const spotText = (s: { name: string; place: string }) => {
  if (!s.place || s.place.toLowerCase().startsWith(s.name.toLowerCase())) return s.place || s.name
  return /^https?:\/\//i.test(s.place) ? `${s.name} ${s.place}` : `${s.name}, ${s.place}`
}
/** The other way around: splits a location into a name and the rest, to start a favourite from. */
export function toSpot(text: string): { name: string; place: string } {
  const t = text.trim(), link = t.match(/https?:\/\/\S+/i)?.[0]
  if (link) return { name: place(t)!.label.slice(0, 60), place: link }
  const at = t.indexOf(',')
  // "Winthontlaan 1, Utrecht" starts with a street, not with a name.
  return at > 0 && !/\d/.test(t.slice(0, at)) ? { name: t.slice(0, at).slice(0, 60), place: t.slice(at + 1).trim() } : { name: /\d/.test(t) ? '' : t.slice(0, 60), place: /\d/.test(t) ? t : '' }
}
