import { signedIn } from '../../../lib/auth.ts'
import { isDate } from '../../../lib/dates.ts'
import { q } from '../../../lib/db.ts'
import { cleanItem, cleanTag, Invalid, isId } from '../../../lib/validate.ts'

const no = (error: string, status: number) => Response.json({ error }, { status })

async function all() {
  const [items, categories, people, done] = await Promise.all([
    q(`select id, kind, title, notes, category_id "categoryId", person_id "personId", date, end_date "endDate", time, end_time "endTime", repeat, leads, skips from items order by created_at, id`),
    q('select id, name, color from categories order by created_at, id'),
    q('select id, name, color from people order by created_at, id'),
    q('select item_id "itemId", key, at from done order by at desc'),
  ])
  return Response.json({ items: items.rows, categories: categories.rows, people: people.rows, done: done.rows }, { headers: { 'Cache-Control': 'no-store' } })
}
async function guarded(run: () => Promise<Response>) {
  if (!(await signedIn())) return no('Sign in again.', 401)
  try { return await run() } catch (e) {
    if (e instanceof Invalid) return no(e.message, 400)
    if ((e as { code?: string }).code === '23503') return no('Someone just removed that. The list is now up to date.', 409)
    console.error(e)
    return no('The database cannot be reached. Try again in a moment.', 503)
  }
}
export const GET = () => guarded(all)

const tables = { category: 'categories', person: 'people' } as const

export const POST = (req: Request) => guarded(async () => {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return no('Unknown request.', 415)
  const b = await req.json().catch(() => null)
  switch (b?.action) {
    case 'save': {
      const i = cleanItem(b.item)
      const vals = [i.id, i.kind, i.title, i.notes, i.categoryId, i.personId, i.date, i.endDate, i.time, i.endTime, i.repeat, JSON.stringify(i.leads), JSON.stringify(i.skips)]
      if (b.isNew) await q(`insert into items (id, kind, title, notes, category_id, person_id, date, end_date, time, end_time, repeat, leads, skips)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) on conflict (id) do nothing`, vals)
      else {
        const r = await q(`update items set kind=$2, title=$3, notes=$4, category_id=$5, person_id=$6, date=$7, end_date=$8, time=$9, end_time=$10, repeat=$11, leads=$12, skips=$13 where id=$1`, vals)
        if (!r.rowCount) return no('Someone just removed that. The list is now up to date.', 409)
      }
      break
    }
    case 'delete':
      if (!isId(b.id)) throw new Invalid('Unknown item.')
      await q('delete from items where id = $1', [b.id])
      break
    case 'tick': {
      const [d, lead] = String(b.key).split('|')
      if (!isId(b.id) || !(b.key === '' || (isDate(d) && (lead === undefined || /^\d{1,3}$/.test(lead))))) throw new Invalid('Unknown item.')
      if (b.done) await q('insert into done (item_id, key) values ($1, $2) on conflict do nothing', [b.id, b.key])
      else await q('delete from done where item_id = $1 and key = $2', [b.id, b.key])
      break
    }
    case 'saveTag': {
      const table = tables[b.type as keyof typeof tables]
      if (!Object.hasOwn(tables, b.type)) throw new Invalid('Unknown request.')
      const t = cleanTag(b.tag)
      if (t.id) await q(`update ${table} set name = $2, color = $3 where id = $1`, [t.id, t.name, t.color])
      else await q(`insert into ${table} (name, color) values ($1, $2)`, [t.name, t.color])
      break
    }
    case 'deleteTag':
      if (!Object.hasOwn(tables, b.type) || !isId(b.id)) throw new Invalid('Unknown request.')
      await q(`delete from ${tables[b.type as keyof typeof tables]} where id = $1`, [b.id])
      break
    default: throw new Invalid('Unknown request.')
  }
  return all()
})
