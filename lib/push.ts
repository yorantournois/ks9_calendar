import { generateVAPIDKeys, sendNotification } from 'web-push'
import { q } from './db.ts'

/** What one phone gives to be reached: an address at Apple, Google or Mozilla, and the keys to lock a message with. */
export type Phone = { endpoint: string; keys: { p256dh: string; auth: string } }
export type Message = { title: string; body: string; tag: string; url?: string }

const HOSTS = ['fcm.googleapis.com', 'push.apple.com', 'push.services.mozilla.com', 'notify.windows.com']
/** Only the push services of the browsers themselves: the server calls this address, so it cannot be just anything. */
export function cleanPhone(v: any): Phone | null {
  const word = (x: unknown, max: number) => typeof x === 'string' && x.length <= max && /^[\w-]+=*$/.test(x)
  if (typeof v?.endpoint !== 'string' || v.endpoint.length > 1000 || !word(v.keys?.p256dh, 200) || !word(v.keys?.auth, 100)) return null
  let url: URL
  try { url = new URL(v.endpoint) } catch { return null }
  if (url.protocol !== 'https:' || url.port || url.username || !HOSTS.some(h => url.hostname === h || url.hostname.endsWith('.' + h))) return null
  return { endpoint: url.href, keys: { p256dh: v.keys.p256dh, auth: v.keys.auth } }
}

/** The pair of keys that shows a push service it is really this app. Made once, and kept in the database. */
export async function keys(): Promise<{ publicKey: string; privateKey: string }> {
  const read = async () => (await q<{ value: { publicKey: string; privateKey: string } }>(`select value from settings where key = 'push'`)).rows[0]?.value
  const there = await read()
  if (there) return there
  await q(`insert into settings (key, value) values ('push', $1) on conflict do nothing`, [JSON.stringify(generateVAPIDKeys())])
  return (await read())!
}
export const savePhone = (p: Phone) => q('insert into phones (endpoint, p256dh, auth) values ($1, $2, $3) on conflict (endpoint) do update set p256dh = $2, auth = $3', [p.endpoint, p.keys.p256dh, p.keys.auth])
export const dropPhone = (endpoint: string) => q('delete from phones where endpoint = $1', [endpoint])
export async function findPhone(endpoint: string): Promise<Phone | null> {
  const { rows: [r] } = await q<{ endpoint: string; p256dh: string; auth: string }>('select endpoint, p256dh, auth from phones where endpoint = $1', [endpoint])
  return r ? { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } } : null
}

/** Sends one message. 'gone' means that the phone no longer takes them; it is then forgotten. */
export async function notify(phone: Phone, message: Message): Promise<'sent' | 'gone' | 'failed'> {
  const { publicKey, privateKey } = await keys()
  const site = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL ?? 'example.com'}`
  try {
    await sendNotification(phone, JSON.stringify(message), { vapidDetails: { subject: site, publicKey, privateKey }, TTL: 3600, urgency: 'high', timeout: 10_000 })
    return 'sent'
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode
    if (code === 404 || code === 410) { await dropPhone(phone.endpoint); return 'gone' }
    // Never the address itself: whoever has that and the keys could reach the phone.
    console.error('notification not sent', new URL(phone.endpoint).hostname, code ?? (e as Error).message, String((e as { body?: string }).body ?? '').slice(0, 200))
    return 'failed'
  }
}
