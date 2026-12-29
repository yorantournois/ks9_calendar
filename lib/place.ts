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
