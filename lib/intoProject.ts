import type pg from 'pg'

/** The same as putIn in projects.ts, in the database. What only one of you can see does not go in, as a project is for both. */
export async function intoProject(c: pg.PoolClient, ids: string[], projectId: string | null) {
  const p = projectId ? (await c.query<{ id: string; category: string | null }>('select id, category_id category from projects where id = $1', [projectId])).rows[0] : undefined
  await c.query(`update items set project_sort = case when project_id is not distinct from $2::uuid then project_sort end, project_id = $2::uuid, category_id = coalesce(category_id, case when kind = 'todo' then $3::uuid end)
    where id = any($1::uuid[]) and seen_by is null and (kind = 'todo' or (type is null and source is null and party_of is null))`, [ids, p?.id ?? null, p?.category ?? null])
}
