import { q } from './db.ts'
import { addDays } from './dates.ts'
import { changeOf, needless, newFor, otherOf, someone, tidings, type LogDay, type Logged, type LogRow, type Was } from './log.ts'
import { notify, phonesOf } from './push.ts'
import { isId } from './validate.ts'
import { clockIn, HOME_ZONE } from './zones.ts'

const ROW = `what, item_id "itemId", key, kind, title, sub, who, day, time, by, at`
const TODAY = `date_trunc('day', now() at time zone '${HOME_ZONE}') at time zone '${HOME_ZONE}'`

/** Looks up what the log needs to know from before a change. */
export async function wasBefore(b: any): Promise<Was> {
  const id = b.action === 'save' ? (b.isNew ? null : b.item?.id) : b.action === 'delete' || b.action === 'tick' ? b.id : b.action === 'savePlan' || b.action === 'deletePlan' ? b.tripId : null
  if (isId(id)) return { item: (await q(`select id, kind, type, title, date, time, person_id "personId", leads, plans from items where id = $1`, [id])).rows[0] as Was['item'] }
  if (b.action === 'addEntry' && isId(b.listId)) return { list: (await q<{ name: string }>('select name from lists where id = $1', [b.listId])).rows[0]?.name }
  return {}
}
/** Writes down who did what. Returns what was added to the log. */
export async function record(b: any, was: Was): Promise<LogRow[]> {
  const by = someone(b.by), { add, drop } = changeOf(b, was)
  let fresh = false
  for (const d of drop) { const r = await q(`delete from log where what = $1 and item_id = $2 and key = $3 and at >= ${TODAY}`, [d.what, d.itemId, d.key]); if (d.what === 'added' && r.rowCount) fresh = true }
  const rows: LogRow[] = []
  for (const a of add) {
    if (needless(a.what) && (fresh || (await q(`select 1 from log where what = 'added' and item_id = $1 and key = $2 and at >= ${TODAY}`, [a.itemId, a.key])).rowCount)) continue
    await q(`insert into log (what, item_id, key, kind, title, sub, who, day, time, by) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      on conflict (what, item_id, key) do update set title = excluded.title, sub = excluded.sub, who = excluded.who, day = excluded.day, time = excluded.time, by = excluded.by, at = now()`,
      [a.what, a.itemId, a.key, a.kind, a.title.slice(0, 200), a.sub.slice(0, 200), a.who, a.day, a.time, by])
    rows.push({ ...a, by })
  }
  return rows
}
/** Tells the other one what is new for them. What came in the last minutes goes along, in one message that replaces the one before. */
export async function tell(rows: LogRow[]) {
  const by = rows[0]?.by ?? null, person = otherOf(by)
  if (!person || !newFor(rows, person).length) return
  const phones = await phonesOf(person)
  if (!phones.length) return
  const recent = newFor((await q<Logged>(`select ${ROW} from log where by = $1 and who = $2 and at > now() - interval '10 minutes' order by at desc`, [by, person])).rows, person)
  if (!recent.length) return
  const message = { ...tidings(recent, clockIn(HOME_ZONE, Date.now()).day), tag: 'new-for-you' }
  await Promise.all(phones.map(p => notify(p, message, 86_400)))
}
/** Everything that happened yesterday, on the clock at home. */
export async function yesterday(): Promise<LogDay> {
  const day = addDays(clockIn(HOME_ZONE, Date.now()).day, -1)
  const { rows } = await q<Logged>(`select ${ROW} from log where at >= ${TODAY} - interval '1 day' - interval '2 hours' and to_char(at at time zone '${HOME_ZONE}', 'YYYY-MM-DD') = $1 order by at`, [day])
  return { day, rows }
}
export const forgetOld = () => q(`delete from log where at < now() - interval '3 days'`)
