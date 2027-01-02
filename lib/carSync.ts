import { charge, soon } from './car.ts'
import { q } from './db.ts'
import { readCar } from './pleos.ts'
import type { Car, Item } from './types.ts'
import { clockIn, HOME_ZONE } from './zones.ts'

type Asked = { car: Car | null; /** What it was asked for. */ for: string[] }
/**
 * Asks how the car is, only when that matters: once for everything that goes by car, as soon as it starts within 24 hours.
 * While it has to be charged it asks again every hour, so the line on Home goes away after charging. Never more than once
 * in 5 minutes, also when it goes wrong. Without a key there is no car.
 */
export async function syncCar() {
  const id = process.env.PLEOS_CLIENT_ID, secret = process.env.PLEOS_CLIENT_SECRET ?? process.env.PLEOS_SECRET
  if (!id || !secret) return
  const { rows } = await q<Item>(`select id, kind, title, place, type, going, date, end_date "endDate", time, repeat, until, leads, skips, deadline, start_date "startDate", status from items where going = 'car' and place <> '' and date is not null`)
  if (!rows.length) return
  const done = await q<{ k: string }>(`select item_id || '#' || key k from done where item_id = any($1::uuid[])`, [rows.map(i => i.id)])
  const now = clockIn(HOME_ZONE, Date.now()), ticked = new Set(done.rows.map(d => d.k))
  const due = soon(rows, ticked, now.day, now.time).map(e => `${e.item.id}#${e.start}`)
  const last = (await q<{ value: Asked }>(`select value from settings where key = 'car'`)).rows[0]?.value
  const again = last?.car && charge(rows, ticked, now.day, now.time, last.car, {})
  if (due.every(k => last?.for?.includes(k)) && !again) return
  const turn = `car-${Math.floor(Date.now() / (due.every(k => last?.for?.includes(k)) ? 36e5 : 3e5))}`
  if (!(await q('insert into meta values ($1) on conflict do nothing', [turn])).rowCount) return
  await q(`delete from meta where key like 'car-%' and key <> $1`, [turn])
  const car = await readCar(id, secret)
  await q(`insert into settings (key, value) values ('car', $1) on conflict (key) do update set value = excluded.value`, [JSON.stringify({ car, for: due })])
  console.info('car read')
}
