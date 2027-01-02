import { charge, CHARGE, soon, withCharge } from './car.ts'
import { q, together } from './db.ts'
import { readCar } from './pleos.ts'
import type { Car, Item } from './types.ts'
import { clockIn, HOME_ZONE } from './zones.ts'

type Prior = { id: string; start: string }
type Known = { car: Car | null; /** What it was asked for. */ for: string[] }
/**
 * Asks how the car is, only when that matters: once for everything that goes by car, as soon as it starts within 24 hours.
 * While it has to be charged it asks again every hour, so the prior gets ticked off after charging. Never more than once
 * in 5 minutes, also when it goes wrong. Without a key there is no car.
 */
export async function syncCar() {
  const id = process.env.PLEOS_CLIENT_ID, secret = process.env.PLEOS_CLIENT_SECRET ?? process.env.PLEOS_SECRET
  if (!id || !secret) return
  const get = async <T,>(key: string) => (await q<{ value: T }>('select value from settings where key = $1', [key])).rows[0]?.value
  const { rows } = await q<Item>(`select id, kind, title, place, type, going, person_id "personId", seen_by "only", date, end_date "endDate", time, repeat, until, leads, skips, deadline, start_date "startDate", status from items where going = 'car' and place <> '' and date is not null`)
  const todo = await get<Prior>('car-prior')
  if (!rows.length && !todo) return
  const done = await q<{ k: string }>(`select item_id || '#' || key k from done where item_id = any($1::uuid[])`, [rows.map(i => i.id)])
  const now = clockIn(HOME_ZONE, Date.now()), ticked = new Set(done.rows.map(d => d.k)), drives = (await get<Record<string, number>>('drives')) ?? {}
  const due = soon(rows, ticked, now.day, now.time).map(e => `${e.item.id}#${e.start}`)
  const last = await get<Known>('car'), need = (car?: Car | null) => (car ? charge(rows, ticked, now.day, now.time, car, drives) : null)
  let car = last?.car
  const fresh = due.some(k => !last?.for?.includes(k))
  if (fresh || need(car)) {
    const turn = `car-${Math.floor(Date.now() / (fresh ? 3e5 : 36e5))}`
    if ((await q('insert into meta values ($1) on conflict do nothing', [turn])).rowCount) {
      await q(`delete from meta where key like 'car-%' and key <> $1`, [turn])
      car = await readCar(id, secret)
      await q(`insert into settings (key, value) values ('car', $1) on conflict (key) do update set value = excluded.value`, [JSON.stringify({ car, for: due })])
      console.info('car read')
    }
  }
  const c = need(car)
  if (!c && !todo) return
  const starts = soon(rows, ticked, now.day, now.time)
  await together(async t => {
    // One at a time, as both phones can be here at once.
    await t.query(`select pg_advisory_xact_lock(hashtext('car-prior'))`)
    const at = (await t.query<{ value: Prior }>(`select value from settings where key = 'car-prior'`)).rows[0]?.value
    const fetch = async (id: string) => (await t.query<Item>('select id, time, repeat, leads from items where id = $1 for update', [id])).rows[0]
    const keep = (id: string, leads: Item['leads']) => t.query('update items set leads = $2 where id = $1', [id, JSON.stringify(leads)])
    if (at) {
      const item = await fetch(at.id), key = `${at.start}|${CHARGE}`, goes = starts.some(e => e.item.id === at.id && e.start === at.start)
      const open = item?.leads.some(l => l.id === CHARGE) && !(await t.query('select 1 from done where item_id = $1 and key = $2', [at.id, key])).rowCount
      if (open && goes && c?.some(i => i.id === at.id)) return
      // There is enough in it: ticked. Nobody goes there by car any more: gone. What is over stays as it was, but a repeating event starts without it again.
      if (open && goes) await t.query('insert into done (item_id, key) values ($1, $2) on conflict do nothing', [at.id, key])
      else if (item && !goes && (at.start > now.day ? open : item.repeat !== 'none' || open)) await keep(at.id, item.leads.filter(l => l.id !== CHARGE))
      await t.query(`delete from settings where key = 'car-prior'`)
    }
    if (!c) return
    // Once for everything that it is for: one that someone ticked or removed does not come back.
    const first = starts.find(e => e.item.id === c[0].id)!, made = await t.query('insert into meta select * from unnest($1::text[]) on conflict do nothing', [c.map(i => `charge ${i.id}#${starts.find(e => e.item.id === i.id)!.start}`)])
    await t.query(`delete from meta where key like 'charge %' and right(key, 10) < $1`, [now.day])
    const item = made.rowCount ? await fetch(first.item.id) : null
    if (!item) return
    await keep(item.id, withCharge(item))
    await t.query(`insert into settings (key, value) values ('car-prior', $1) on conflict (key) do update set value = excluded.value`, [JSON.stringify({ id: item.id, start: first.start })])
  })
}
