import { after } from 'next/server'
import { session, signedIn } from '../../../lib/auth.ts'
import { cleanPhone, dropPhone, keys, savePhone } from '../../../lib/push.ts'
import { planReminders } from '../../../lib/reminders.ts'
import { someone } from '../../../lib/log.ts'

const no = (error: string, status: number) => Response.json({ error }, { status })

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
  if (b.action === 'on') {
    // Whoever is signed in; only an app that is still open from before there were accounts says it itself.
    const person = await savePhone(phone, (await session())?.person ?? someone(b.person))
    after(() => planReminders().catch(e => console.error('reminders not planned', e)))
    return Response.json({ person })
  }
  if (b.action === 'off') { await dropPhone(phone.endpoint); return Response.json({}) }
  return no('Unknown request.', 400)
})
