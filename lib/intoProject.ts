import type pg from 'pg'
import { goAlong, maySee } from './private.ts'

/** The same as putIn in projects.ts, in the database. A project that is gone, or that the one who asks may not see, is no project. */
export async function intoProject(c: pg.PoolClient, ids: string[], projectId: string | null, me: string | null) {
  const p = projectId ? (await c.query<{ id: string; only: string | null; category: string | null }>(`select id, seen_by "only", category_id category from projects where id = $1 and ${maySee('projects', 2)}`, [projectId, me])).rows[0] : undefined
  await c.query(`update items set project_sort = case when project_id is not distinct from $2::uuid then project_sort end, project_id = $2::uuid, category_id = coalesce(category_id, case when kind = 'todo' then $3::uuid end) where id = any($1::uuid[]) and (kind = 'todo' or (type is null and source is null and party_of is null))`, [ids, p?.id ?? null, p?.category ?? null])
  if (p?.only) await hide(c, ids, p.only)
}
/** Makes to-dos only for one person, with everything that hangs on them. */
export async function hide(c: pg.PoolClient, ids: string[], only: string) {
  const { rows } = await c.query<{ id: string }>('update items set seen_by = $2, person_id = $2 where id = any($1::uuid[]) and seen_by is distinct from $2::uuid returning id', [ids, only])
  for (const r of rows) await goAlong(c, r.id, only)
}
