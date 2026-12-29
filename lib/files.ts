/** Vercel takes at most 4.5 MB per request, so a file has to stay under that. */
export const MAX_FILE = 4_000_000
/** No uploads above this, to stay well clear of the free 1 GB: going over that blocks all files for 30 days. */
export const MAX_TOTAL = 700_000_000
export const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
/** What a file really is, by its first bytes, whatever its name says. Null for anything that is not allowed. */
export function sniff(b: Uint8Array): string | null {
  const is = (at: number, text: string) => [...text].every((c, i) => b[at + i] === c.charCodeAt(0))
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b[0] === 0x89 && is(1, 'PNG')) return 'image/png'
  if (is(0, 'RIFF') && is(8, 'WEBP')) return 'image/webp'
  return is(0, '%PDF-') ? 'application/pdf' : null
}
export const fileSize = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`)
