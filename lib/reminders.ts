import { clockIn, HOME_ZONE } from './zones.ts'
import { send } from '@vercel/queue'
import { q } from './db.ts'
import { notify, phonesFor, phonesOf } from './push.ts'
import { settled } from './pause.ts'
import { dueBetween, keyParts, wording } from './remind.ts'
import type { Done, Item } from './types.ts'

export const TOPIC = 'reminders'
const AHEAD = 26 * 36e5
const WHAT = `select id, kind, title, place, person_id "personId", date, end_date "endDate", time, repeat, until, leads, skips, deadline, remind, plans, type, pause, seen_by "only" from items`
/** What needs no reminder any more, also because of a trip. */
const ticks = async (items: Item[]) => {
  const [done, trips] = await Promise.all([q<Done>('select item_id "itemId", key, at from done where item_id = any($1::uuid[])', [items.map(i => i.id)]), q<Item>(`${WHAT} where kind = 'event' and type = 'holiday'`)])
  return settled(items, done.rows, clockIn(HOME_ZONE, Date.now()).day, trips.rows)
}

/**
 * Puts the reminders of the coming day in the queue of Vercel, each to come out at its own moment. Runs after every
 * change and every night. A reminder that is in there already is left alone, and one that no longer counts is ignored
 * when it comes out, so nothing ever has to be taken back.
 */
export async function planReminders(put: (key: string, delay: number) => Promise<unknown> = (key, delay) => send(TOPIC, { key }, { delaySeconds: delay, retentionSeconds: delay + 3600 })) {
  if (!(await q('select 1 from phones limit 1')).rowCount) return 0
  const { rows: items } = await q<Item>(`${WHAT} where date is not null and (remind is not null or leads::text like '%"remind"%' or leads::text like '%"travel"%')`)
  if (!items.length) return 0
  const now = Date.now(), due = dueBetween(items, await ticks(items), now, now + AHEAD)
  let n = 0
  for (const d of due) {
    if (!(await q('insert into reminders (key, at) values ($1, to_timestamp($2)) on conflict do nothing', [d.key, d.at / 1000])).rowCount) continue
    try { await put(d.key, Math.max(0, Math.ceil((d.at - Date.now()) / 1000))); n++ }
    catch (e) { await q('delete from reminders where key = $1', [d.key]); throw e }
  }
  await q(`delete from reminders where at < now() - interval '3 days'`)
  return n
}

/** One reminder has come out of the queue. Looks again whether it still counts, and makes sure it is sent only once. */
export async function remindNow(key: string): Promise<string> {
  const { itemId, at } = keyParts(key)
  if (!(at > 0) || Date.now() - at > 36e5) return 'too late'
  const { rows } = await q<Item>(`${WHAT} where id = $1`, [itemId])
  const d = dueBetween(rows, await ticks(rows), at - 1, at).find(x => x.key === key)
  if (!d) return 'changed'
  if (!(await q('update reminders set sent_at = now() where key = $1 and sent_at is null', [key])).rowCount) return 'sent before'
  const message = { ...wording(d), tag: key }
  const results = await Promise.all((await (d.item.only ? phonesOf(d.item.only) : phonesFor(d.lead?.personId ?? d.item.personId))).map(async p => {
    const r = await notify(p, message)
    if (r !== 'failed') return r
    await new Promise(ok => setTimeout(ok, 3000))
    return notify(p, message)
  }))
  return results.join(' ') || 'no phones'
}
