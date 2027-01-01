import type pg from 'pg'
import { q } from './db.ts'
import { isId } from './validate.ts'

/** For in a query: whether the one who asks ($n) may know about this. Somebody whose name is not known yet only gets what is for both. */
export const maySee = (table: string, n: number) => `(${table}.seen_by is null or ${table}.seen_by = $${n}::uuid)`

/** Whether a change is about something that only the other one can see. To whoever asks, it simply does not exist. */
export async function outOfSight(b: any, me: string | null): Promise<boolean> {
  const ids = [b.id, b.parentId, b.tripId, b.listId, b.item?.id, b.list?.id, b.entry?.id, ...(Array.isArray(b.ids) ? b.ids : [])].filter(isId)
  if (!ids.length) return false
  return !!(await q(`select 1 from items i where i.id = any($1::uuid[]) and not ${maySee('i', 2)}
    union all select 1 from lists l where l.id = any($1::uuid[]) and not ${maySee('l', 2)}
    union all select 1 from list_entries e join lists l on l.id = e.list_id where e.id = any($1::uuid[]) and not ${maySee('l', 2)} limit 1`, [ids, me])).rowCount
}
/**
 * After who can see something changed: what hangs on it goes along. Its lists become private with it, but do not become
 * visible with it, as nobody asked for that. What was written down about it for the overview of yesterday goes along too.
 */
export async function goAlong(c: pg.PoolClient, id: string, only: string | null) {
  await c.query('update items set seen_by = $2 where bundle_id = $1', [id, only])
  // A project is for both, so what becomes private leaves it.
  if (only) await c.query('update items set project_id = null, project_sort = null where (id = $1 or bundle_id = $1) and project_id is not null', [id])
  await c.query('update items i set bundle_id = null from items p where i.id = $1 and p.id = i.bundle_id and p.seen_by is distinct from i.seen_by', [id])
  const lists = only ? (await c.query<{ id: string }>('update lists set seen_by = $2 where item_id = $1 and seen_by is null returning id', [id, only])).rows.map(l => l.id) : []
  await c.query('update log set seen_by = $2 where item_id = $1', [id, only])
  for (const l of lists) await hideListLog(c, l, only)
}
export const hideListLog = (c: Pick<pg.PoolClient, 'query'>, id: string, only: string | null) =>
  c.query('update log set seen_by = $2 where item_id = $1 or item_id in (select id from list_entries where list_id = $1)', [id, only])
