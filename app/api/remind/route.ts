import { handleCallback } from '@vercel/queue'
import { remindNow } from '../../../lib/reminders.ts'

/** Only the queue of Vercel can call this; see vercel.json. */
export const POST = handleCallback<{ key: string }>(async m => { if (typeof m?.key === 'string') console.log('reminder', await remindNow(m.key)) })
