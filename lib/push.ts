import { generateVAPIDKeys, sendNotification } from 'web-push'
import { q } from './db.ts'
import { BOTH } from './types.ts'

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
/** Keeps whose phone it is, unless that is given. Returns it. */
export const savePhone = async (p: Phone, person: string | null) => (await q<{ person: string | null }>(`insert into phones (endpoint, p256dh, auth, person_id) values ($1, $2, $3, $4)
  on conflict (endpoint) do update set p256dh = $2, auth = $3, person_id = coalesce($4, phones.person_id) returning person_id person`, [p.endpoint, p.keys.p256dh, p.keys.auth, person])).rows[0].person
export const dropPhone = (endpoint: string) => q('delete from phones where endpoint = $1', [endpoint])
/** Who gets the reminders of someone: their own phones, and those that nobody said whose they are. Things for both or for nobody go to all. */
export async function phonesFor(person: string | null): Promise<Phone[]> {
  const { rows } = await q<{ endpoint: string; p256dh: string; auth: string; person: string | null }>('select endpoint, p256dh, auth, person_id person from phones')
  return rows.filter(r => !person || person === BOTH || !r.person || r.person === person).map(r => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }))
}

/** Strictly the phones of one of you, for what the other one may not see. */
export const phonesOf = async (person: string): Promise<Phone[]> =>
  (await q<{ endpoint: string; p256dh: string; auth: string }>('select endpoint, p256dh, auth from phones where person_id = $1', [person])).rows.map(r => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }))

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
