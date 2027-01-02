import { q } from './db.ts'
import { readCar } from './pleos.ts'

/** Asks how the car is, every 15 minutes at most and only while someone uses the app. Without a key there is no car. */
export async function syncCar() {
  const id = process.env.PLEOS_CLIENT_ID, secret = process.env.PLEOS_CLIENT_SECRET ?? process.env.PLEOS_SECRET
  if (!id || !secret) return
  const turn = `car-${Math.floor(Date.now() / 9e5)}`
  if (!(await q('insert into meta values ($1) on conflict do nothing', [turn])).rowCount) return
  await q(`delete from meta where key like 'car-%' and key <> $1`, [turn])
  const car = await readCar(id.trim(), secret.trim())
  await q(`insert into settings (key, value) values ('car', $1) on conflict (key) do update set value = excluded.value`, [JSON.stringify(car)])
  console.info('car read')
}
