import { charge, chargeTodo, soon } from './car.ts'
import { q, together } from './db.ts'
import { guess } from './guess.ts'
import { readCar } from './pleos.ts'
import type { Car, Category, Item } from './types.ts'
import { clockIn, HOME_ZONE } from './zones.ts'

type Known = { car: Car | null; /** What it was asked for. */ for: string[] }
/**
 * Asks how the car is, only when that matters: once for everything that goes by car, as soon as it starts within 24 hours.
 * While it has to be charged it asks again every hour, so the to-do gets ticked off after charging. Never more than once
 * in 5 minutes, also when it goes wrong. Without a key there is no car.
 */
export async function syncCar() {
  const id = process.env.PLEOS_CLIENT_ID, secret = process.env.PLEOS_CLIENT_SECRET ?? process.env.PLEOS_SECRET
  if (!id || !secret) return
  const get = async <T,>(key: string) => (await q<{ value: T }>('select value from settings where key = $1', [key])).rows[0]?.value
  const { rows } = await q<Item>(`select id, kind, title, place, type, going, person_id "personId", seen_by "only", date, end_date "endDate", time, repeat, until, leads, skips, deadline, start_date "startDate", status from items where going = 'car' and place <> '' and date is not null`)
  const todo = await get<{ id: string }>('car-todo')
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
    await t.query(`select pg_advisory_xact_lock(hashtext('car-todo'))`)
    const at = (await t.query(`select value->>'id' id from settings where key = 'car-todo'`)).rows[0]?.id as string | undefined
    const open = at && (await t.query(`select i.id, i.title, coalesce(i.date, '') key from items i where i.id = $1 and not exists (select 1 from done d where d.item_id = i.id)`, [at])).rows[0]
    if (c && open) {
      const title = chargeTodo(c, now.day).title
      if (/^Charge the car to \d+%$/.test(open.title) && open.title !== title) await t.query('update items set title = $2 where id = $1', [open.id, title])
      return
    }
    if (c) {
      // Once for everything that it is for: a to-do that someone ticked or removed does not come back.
      const keys = c.items.map(i => `charge ${i.id}#${starts.find(e => e.item.id === i.id)!.start}`)
      const made = await t.query('insert into meta select * from unnest($1::text[]) on conflict do nothing', [keys])
      await t.query(`delete from meta where key like 'charge %' and right(key, 10) < $1`, [now.day])
      if (!made.rowCount) return
      const i = chargeTodo(c, now.day), to = crypto.randomUUID()
      const { rows: categories } = await t.query<Category>('select id, name, color, words from categories order by created_at, id')
      await t.query(`insert into items (id, kind, title, notes, category_id, person_id, date, seen_by) values ($1, 'todo', $2, $3, $4, $5, $6, $7)`, [to, i.title, i.notes, guess(i.title, categories)?.id ?? null, i.personId, i.date, i.only])
      await t.query(`insert into settings (key, value) values ('car-todo', $1) on conflict (key) do update set value = excluded.value`, [JSON.stringify({ id: to })])
      return
    }
    // There is enough in it: ticked. Or nobody goes by car any more: gone. Only when it was still open.
    if (open) await t.query(starts.length ? 'insert into done (item_id, key) values ($1, $2) on conflict do nothing' : 'delete from items where id = $1 and $2 = $2', [open.id, open.key])
    await t.query(`delete from settings where key = 'car-todo'`)
  })
}
