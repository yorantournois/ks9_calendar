import { after } from 'next/server'
import { signedIn } from '../../../lib/auth.ts'
import { cleanPhone, dropPhone, findPhone, keys, notify, savePhone, type Message } from '../../../lib/push.ts'

export const maxDuration = 60
const no = (error: string, status: number) => Response.json({ error }, { status })
const LATER = 15
const test = (body: string): Message => ({ title: 'KS9 Home', body, tag: 'test' })

async function guarded(run: () => Promise<Response>) {
  if (!(await signedIn())) return no('Sign in again.', 401)
  try { return await run() } catch (e) {
    console.error(e)
    return no('This did not work. Try again in a moment.', 503)
  }
}
export const GET = () => guarded(async () => Response.json({ key: (await keys()).publicKey }, { headers: { 'Cache-Control': 'no-store' } }))
export const POST = (req: Request) => guarded(async () => {
  // A type that forms cannot send, so another site cannot post here.
  if (!req.headers.get('content-type')?.startsWith('application/json')) return no('Unknown request.', 415)
  const b = await req.json().catch(() => null), phone = cleanPhone(b?.phone)
  if (!phone) return no('This browser gave an address for notifications that the app does not know.', 400)
  if (b.action === 'on') { await savePhone(phone); return Response.json({ ok: true }) }
  if (b.action === 'off') { await dropPhone(phone.endpoint); return Response.json({ ok: true }) }
  if (b.action !== 'test') return no('Unknown request.', 400)
  const known = await findPhone(phone.endpoint)
  if (!known) return no('Notifications are not on for this phone any more. Turn them on again.', 409)
  if (b.later === true) {
    after(async () => { await new Promise(ok => setTimeout(ok, LATER * 1000)); await notify(known, test('This test came 15 seconds later, also with the app closed.')) })
    return Response.json({ ok: true })
  }
  const r = await notify(known, test('It works. Notifications arrive on this phone.'))
  return r === 'sent' ? Response.json({ ok: true }) : r === 'gone' ? no('This phone no longer takes notifications. Turn them off and on again.', 409) : no('The notification could not be sent. Try again in a moment.', 502)
})
