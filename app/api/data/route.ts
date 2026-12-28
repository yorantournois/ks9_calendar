import { signedIn } from '../../../lib/auth.ts'
import { isDate } from '../../../lib/dates.ts'
import { q, together } from '../../../lib/db.ts'
import { nest, unnest } from '../../../lib/nest.ts'
import { STATUSES, type Item } from '../../../lib/types.ts'
import { KEEP_DAYS } from '../../../lib/wipe.ts'
import { cleanEntry, cleanItem, cleanList, cleanTag, Invalid, isId, isLeadId } from '../../../lib/validate.ts'

const ITEMS = `select id, kind, title, notes, category_id "categoryId", person_id "personId", date, end_date "endDate", time, end_time "endTime", repeat, leads, skips, deadline, start_date "startDate", status from items`
const no = (error: string, status: number) => Response.json({ error }, { status })

/** Closed lists last until the end of the day at home; see List in lib/types.ts for what happens then. */
async function endOfDay() {
  const over = `closed_at < date_trunc('day', now() at time zone 'Europe/Amsterdam') at time zone 'Europe/Amsterdam'`
  if (!(await q(`select 1 from lists where ${over} limit 1`)).rowCount) return
  const repeats = `exists (select 1 from items i where i.id = l.item_id and i.repeat <> 'none')`
  await q(`delete from list_entries e using lists l where e.list_id = l.id and l.${over} and l.kind = 'list' and e.created_at <= l.closed_at`)
  await q(`update list_entries e set checked = false from lists l where e.list_id = l.id and l.${over} and l.kind = 'checklist'`)
  await q(`delete from lists l where ${over} and l.kind = 'list' and not ${repeats} and not exists (select 1 from list_entries e where e.list_id = l.id)`)
  await q(`update lists l set closed_at = null, closed_key = null, item_id = case when ${repeats} then item_id end, lead_id = case when ${repeats} then lead_id end where ${over}`)
}

/** Deletes completed to-dos after a week and past events after a day; see lib/wipe.ts. Runs after endOfDay, so their lists are already dealt with. */
async function wipe() {
  await q(`delete from items i using done d where d.item_id = i.id and i.kind = 'todo' and i.repeat = 'none' and d.key = coalesce(i.date, '') and d.at < now() - interval '${KEEP_DAYS} days'`)
  await q(`delete from items where kind = 'event' and repeat = 'none' and coalesce(end_date, date) < to_char((now() at time zone 'Europe/Amsterdam')::date - 1, 'YYYY-MM-DD')
    and created_at < now() - interval '24 hours'`)
}

async function all() {
  await endOfDay()
  await wipe()
  const [items, categories, people, done, lists] = await Promise.all([
    q(`${ITEMS} order by created_at, id`),
    q('select id, name, color from categories order by created_at, id'),
    q('select id, name, color from people order by created_at, id'),
    q('select item_id "itemId", key, at from done order by at desc'),
    q(`select l.id, l.name, l.kind, l.item_id "itemId", l.lead_id "leadId", l.closed_key "closedKey", coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'text', e.text, 'checked', e.checked, 'late', coalesce(e.created_at > l.closed_at, false)) order by e.created_at, e.id)
      from list_entries e where e.list_id = l.id), '[]') entries from lists l order by l.created_at, l.id`),
  ])
  return Response.json({ items: items.rows, categories: categories.rows, people: people.rows, done: done.rows, lists: lists.rows }, { headers: { 'Cache-Control': 'no-store' } })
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

export const POST = (req: Request) => guarded(async () => {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return no('Unknown request.', 415)
  const b = await req.json().catch(() => null)
  switch (b?.action) {
    case 'save': {
      const i = cleanItem(b.item)
      const vals = [i.id, i.kind, i.title, i.notes, i.categoryId, i.personId, i.date, i.endDate, i.time, i.endTime, i.repeat, JSON.stringify(i.leads), JSON.stringify(i.skips), i.deadline, i.startDate, i.status]
      if (b.isNew) await q(`insert into items (id, kind, title, notes, category_id, person_id, date, end_date, time, end_time, repeat, leads, skips, deadline, start_date, status)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) on conflict (id) do nothing`, vals)
      else {
        const old = (await q('select date, repeat from items where id = $1', [i.id])).rows[0]
        const r = await q(`update items set kind=$2, title=$3, notes=$4, category_id=$5, person_id=$6, date=$7, end_date=$8, time=$9, end_time=$10, repeat=$11, leads=$12, skips=$13, deadline=$14, start_date=$15, status=$16 where id=$1`, vals)
        if (!r.rowCount) return no('Someone just removed that. The list is now up to date.', 409)
        // A list whose prior was removed stays, without a link.
        await q('update lists set item_id = null, lead_id = null, closed_key = null, closed_at = null where item_id = $1 and lead_id is not null and lead_id <> all($2::text[])', [i.id, i.leads.map(l => l.id)])
        // Giving a one-time item another date, or none, keeps the priors that were already ticked.
        if (old && old.date !== i.date && old.repeat === 'none' && i.repeat === 'none') {
          await q(`update lists set closed_key = $3 || substr(closed_key, length($2::text) + 1) where item_id = $1 and closed_key like $2 || '|%'`, [i.id, old.date ?? '', i.date ?? ''])
          await q(`with moved as (delete from done where item_id = $1 and key like $2 || '|%' returning key, at)
            insert into done (item_id, key, at) select $1, $3 || substr(key, length($2::text) + 1), at from moved on conflict do nothing`, [i.id, old.date ?? '', i.date ?? ''])
        }
      }
      break
    }
    case 'nest': {
      if (!isId(b.id) || !isId(b.parentId) || !(b.start === '' || isDate(b.start))) throw new Invalid('Unknown item.')
      const found = await together(async c => {
        const { rows } = await c.query<Item>(`${ITEMS} where id = any($1::uuid[]) order by id for update`, [[b.id, b.parentId]])
        const todo = rows.find(i => i.id === b.id), into = rows.find(i => i.id === b.parentId)
        if (!todo || !into) return false
        const ticks = await c.query<{ key: string }>('select key from done where item_id = $1', [b.id])
        const r = nest(todo, into, into.date ? b.start : '', new Set(ticks.rows.map(d => `${b.id}#${d.key}`)), () => crypto.randomUUID().slice(0, 8))
        const parent = cleanItem(r.parent)
        await c.query('update items set leads = $2, notes = $3 where id = $1', [parent.id, JSON.stringify(parent.leads), parent.notes])
        for (const [from, to] of Object.entries(r.ids))
          await c.query(`update lists set item_id = $2, lead_id = $3 where item_id = $1 and coalesce(lead_id, '') = $4 and closed_at is null`, [b.id, parent.id, to, from])
        await c.query('delete from items where id = $1', [b.id])
        return true
      })
      if (!found) return no('Someone just removed that. The list is now up to date.', 409)
      break
    }
    case 'unnest': {
      if (!isId(b.parentId) || !isLeadId(b.leadId) || !(b.start === '' || isDate(b.start))) throw new Invalid('Unknown prior.')
      const found = await together(async c => {
        const { rows } = await c.query<Item>(`${ITEMS} where id = $1 for update`, [b.parentId])
        if (!rows[0]) return false
        const r = unnest(rows[0], b.leadId, rows[0].date ? b.start : '', crypto.randomUUID()), t = cleanItem(r.todo)
        await c.query('insert into items (id, kind, title, category_id, person_id, date, time) values ($1, $2, $3, $4, $5, $6, $7)', [t.id, t.kind, t.title, t.categoryId, t.personId, t.date, t.time])
        await c.query('update items set leads = $2 where id = $1', [b.parentId, JSON.stringify(r.parent.leads)])
        await c.query('update lists set item_id = $3, lead_id = null, closed_key = null, closed_at = null where item_id = $1 and lead_id = $2', [b.parentId, b.leadId, t.id])
        return true
      })
      if (!found) return no('Someone just removed that. The list is now up to date.', 409)
      break
    }
    case 'delete':
      if (!isId(b.id)) throw new Invalid('Unknown item.')
      await q('delete from items where id = $1', [b.id])
      break
    case 'tick': {
      const [d, lead] = String(b.key).split('|')
      if (!isId(b.id) || !(b.key === '' || (isDate(d) && lead === undefined) || ((d === '' || isDate(d)) && isLeadId(lead)))) throw new Invalid('Unknown item.')
      if (b.done) {
        const r = await q('insert into done (item_id, key) values ($1, $2) on conflict do nothing', [b.id, b.key])
        // The next turn of a repeating to-do starts afresh.
        if (r.rowCount && lead === undefined) await q(`update items set status = 'open' where id = $1 and repeat <> 'none'`, [b.id])
        if (r.rowCount) await q('update lists set closed_key = $2, closed_at = clock_timestamp() where item_id = $1 and closed_at is null and ($3::text is null or lead_id = $3)', [b.id, b.key, lead ?? null])
      } else {
        await q('delete from done where item_id = $1 and key = $2', [b.id, b.key])
        await q('update lists set closed_key = null, closed_at = null where item_id = $1 and closed_key = $2', [b.id, b.key])
      }
      break
    }
    case 'status':
      if (!isId(b.id) || !STATUSES.some(s => s.id === b.status)) throw new Invalid('Unknown status.')
      await q(`update items set status = $2 where id = $1 and kind = 'todo'`, [b.id, b.status])
      break
    case 'saveCategory': {
      const t = cleanTag(b.tag)
      if (b.isNew) await q('insert into categories (id, name, color) values ($1, $2, $3) on conflict (id) do nothing', [t.id, t.name, t.color])
      else await q('update categories set name = $2, color = $3 where id = $1', [t.id, t.name, t.color])
      break
    }
    case 'deleteCategory':
      if (!isId(b.id)) throw new Invalid('Unknown category.')
      await q('delete from categories where id = $1', [b.id])
      break
    case 'saveList': {
      const l = cleanList(b.list)
      if (b.isNew) await q('insert into lists (id, name, item_id, lead_id, kind) values ($1, $2, $3, $4, $5) on conflict (id) do nothing', [l.id, l.name, l.itemId, l.leadId, l.kind])
      // Linking to something else opens a closed list again.
      else await q(`update lists set name = $2, item_id = $3, lead_id = $4, kind = $5,
        closed_key = case when item_id is not distinct from $3 and lead_id is not distinct from $4 then closed_key end,
        closed_at = case when item_id is not distinct from $3 and lead_id is not distinct from $4 then closed_at end where id = $1`, [l.id, l.name, l.itemId, l.leadId, l.kind])
      break
    }
    case 'deleteList':
      if (!isId(b.id)) throw new Invalid('Unknown list.')
      await q('delete from lists where id = $1', [b.id])
      break
    case 'addEntry': {
      const e = cleanEntry(b.entry)
      if (!isId(b.listId)) throw new Invalid('Unknown list.')
      await q('insert into list_entries (id, list_id, text) values ($1, $2, $3) on conflict (id) do nothing', [e.id, b.listId, e.text])
      break
    }
    case 'checkEntry':
      if (!isId(b.id)) throw new Invalid('Unknown list item.')
      await q('update list_entries set checked = $2 where id = $1', [b.id, b.checked === true])
      break
    case 'uncheckAll':
      if (!isId(b.id)) throw new Invalid('Unknown list.')
      await q('update list_entries set checked = false where list_id = $1', [b.id])
      break
    case 'deleteEntries':
      if (!Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown list item.')
      await q('delete from list_entries where id = any($1::uuid[])', [b.ids])
      break
    default: throw new Invalid('Unknown request.')
  }
  return all()
})
