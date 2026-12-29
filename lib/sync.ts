import { q, together } from './db.ts'
import { parsePickups, pickupItem } from './pickups.ts'

const TODAY = `to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM-DD')`
/**
 * Brings in the pick-up days of the municipality, every six hours at most. The link says where we live, so it is in
 * PICKUPS_URL and not in this (public) code. meta remembers which days were added: one that someone deletes stays deleted.
 */
export async function syncPickups() {
  const url = process.env.PICKUPS_URL
  if (!url) return
  const turn = `synced-${Math.floor(Date.now() / 216e5)}`
  if (!(await q('insert into meta values ($1) on conflict do nothing', [turn])).rowCount) return
  await q(`delete from meta where key like 'synced-%' and key <> $1`, [turn])
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000), cache: 'no-store' })
  if (!r.ok) throw new Error(`The pick-up calendar answered ${r.status}`)
  const all = parsePickups(await r.text())
  // An empty file is more likely a fault over there than a year without bins.
  if (!all.length) throw new Error('The pick-up calendar is empty')
  const { rows: [{ today }] } = await q<{ today: string }>(`select ${TODAY} today`)
  await together(async c => {
    for (const p of all.filter(p => p.date >= today)) {
      if (!(await c.query('insert into meta values ($1) on conflict do nothing', [`pickup ${p.key}`])).rowCount) continue
      const i = pickupItem(p, crypto.randomUUID())
      await c.query('insert into items (id, kind, title, date, leads, source) values ($1, $2, $3, $4, $5, $6)', [i.id, i.kind, i.title, i.date, JSON.stringify(i.leads), p.key])
    }
    // A day that is no longer in the file was moved or cancelled, as far as the file goes. One that we moved ourselves stays.
    const keys = all.map(p => p.key), last = all.at(-1)!.date
    const gone = `$1 <= day and day <= $2 and key <> all($3::text[])`
    await c.query(`delete from items where source in (select key from (select source key, substr(source, 1, 10) as day from items where source is not null) x where ${gone}) and date = substr(source, 1, 10)`, [today, last, keys])
    await c.query(`delete from meta where key in (select 'pickup ' || key from (select substr(key, 8) key, substr(key, 8, 10) as day from meta where key like 'pickup %') x where ${gone})`, [today, last, keys])
    await c.query(`delete from meta where key like 'pickup %' and substr(key, 8, 10) < $1`, [today])
  })
}
