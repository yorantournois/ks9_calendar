import { forgetOld } from '../../../lib/changes.ts'
import { planReminders } from '../../../lib/reminders.ts'
import { sweep } from '../../../lib/store.ts'
import { syncPickups } from '../../../lib/sync.ts'

export const dynamic = 'force-dynamic'
/** Called by Vercel every night, see vercel.json. Open to anyone, but it says nothing and does its work a few times a day at most. */
export async function GET() {
  for (const job of [syncPickups, sweep, forgetOld, () => planReminders()]) await job().catch(e => console.error('nightly job failed', e))
  return new Response(null, { status: 204 })
}
