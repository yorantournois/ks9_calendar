import { PACKING } from '../../../lib/packing.ts'
import { session } from '../../../lib/auth.ts'
import { isDate } from '../../../lib/dates.ts'
import { q, together } from '../../../lib/db.ts'
import { dueFollows, spawn, type Moment } from '../../../lib/follow.ts'
import { dayOf, moveTo, restarted } from '../../../lib/late.ts'
import { pausedBefore } from '../../../lib/pause.ts'
import { clockIn, HOME_ZONE } from '../../../lib/zones.ts'
import { nest, nestAfter, unnest, withStatus } from '../../../lib/nest.ts'
import { after } from 'next/server'
import type pg from 'pg'
import { record, wasBefore, yesterday } from '../../../lib/changes.ts'
import { someone } from '../../../lib/log.ts'
import { intoProject } from '../../../lib/intoProject.ts'
import { goAlong, hideListLog, maySee, outOfSight } from '../../../lib/private.ts'
import { planReminders } from '../../../lib/reminders.ts'
import { sweep } from '../../../lib/store.ts'
import { syncCar } from '../../../lib/carSync.ts'
import { syncPickups } from '../../../lib/sync.ts'
import { GOING, STATUSES, type Car, type Follow, type Item, type Plan } from '../../../lib/types.ts'
import { KEEP_DAYS, KEEP_TRIP } from '../../../lib/wipe.ts'
import { cleanEntry, cleanFollows, cleanItem, cleanList, cleanSpot, cleanCategory, Invalid, isId, isLeadId, cleanPlan, cleanProject, MAX_PLANS } from '../../../lib/validate.ts'

const ITEMS = `select id, kind, title, notes, category_id "categoryId", person_id "personId", date, end_date "endDate", time, end_time "endTime", repeat, leads, skips, deadline, start_date "startDate", status, follows, awaiting, place, extras, source is not null synced, type, party_of "partyOf", bundle_id "bundleId", until, remind, restart, plans, pause, seen_by "only", project_id "projectId", project_sort "projectSort", going from items`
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

/** Once a trip is over, everything on the holiday checklist is unticked for the next one. Once per trip, so ticks for that next one stay. */
async function unpack() {
  await q(`with t as (select max(coalesce(end_date, date)) d from items where kind = 'event' and type = 'holiday' and coalesce(end_date, date) < to_char(now() at time zone 'Europe/Amsterdam', 'YYYY-MM-DD')),
    s as (insert into settings (key, value) select 'unpacked', to_jsonb(d) from t where d is not null on conflict (key) do update set value = excluded.value where settings.value #>> '{}' < excluded.value #>> '{}' returning 1)
    update list_entries set checked = false where list_id = $1 and checked and exists (select 1 from s)`, [PACKING])
}

/** Writes down what was skipped because of a trip, once that day is over. */
async function skipPaused() {
  const { rows } = await q<Item>(`${ITEMS} where date is not null and ((pause and kind = 'todo' and repeat <> 'none') or (kind = 'event' and type = 'holiday'))`)
  const gone = pausedBefore(rows, rows, clockIn(HOME_ZONE, Date.now()).day)
  if (gone.length) await q('insert into done (item_id, key, skipped) select x.id, x.key, true from unnest($1::uuid[], $2::text[]) x(id, key) on conflict do nothing', [gone.map(g => g.itemId), gone.map(g => g.key)])
}

/** Deletes completed to-dos after a week past events after a day and trips after a month; see lib/wipe.ts. Runs after endOfDay, so their lists are already dealt with. */
async function wipe() {
  await q(`delete from items i using done d where d.item_id = i.id and i.kind = 'todo' and i.repeat = 'none' and i.project_id is null and d.key = coalesce(i.date, '') and d.at < now() - interval '${KEEP_DAYS} days'`)
  await q(`delete from items where kind = 'event' and repeat = 'none' and project_id is null and coalesce(end_date, date) < to_char((now() at time zone 'Europe/Amsterdam')::date - case when type = 'holiday' then ${KEEP_TRIP} else 1 end, 'YYYY-MM-DD')
    and created_at < now() - interval '24 hours'`)
}

/** Turns a posterior into an item of its own and hands it the lists that were waiting with it. A repeating parent keeps those, and gives a copy. */
async function start(c: pg.PoolClient, parent: Item, f: Follow, at: Moment, id: string, born: string | null) {
  const i = spawn(parent, f, at, id)
  const made = await c.query(`insert into items (id, kind, title, notes, category_id, person_id, date, time, leads, follows, awaiting, born, place, extras, type, seen_by)
    values ($1,$2,$3,$4,(select id from categories where id = $5),$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) on conflict (id) do nothing`,
    [i.id, i.kind, i.title, i.notes, i.categoryId, i.personId, i.date, i.time, JSON.stringify(i.leads), JSON.stringify(i.follows), i.awaiting, born, i.place, JSON.stringify(i.extras), i.type, i.only ?? null])
  if (!made.rowCount) return
  if (i.projectId) await c.query('update items set project_id = $2 where id = $1', [i.id, i.projectId])
  if (parent.repeat === 'none' || !born) return void await c.query('update lists set item_id = $3, lead_id = null where item_id = $1 and lead_id = $2', [parent.id, f.id, i.id])
  const { rows } = await c.query('select id, name, kind, seen_by from lists where item_id = $1 and lead_id = $2', [parent.id, f.id])
  for (const l of rows) {
    const copy = crypto.randomUUID()
    await c.query('insert into lists (id, name, kind, item_id, seen_by) values ($1, $2, $3, $4, $5)', [copy, l.name, l.kind, i.id, l.seen_by])
    await c.query('insert into list_entries (id, list_id, text, created_at, sort) select gen_random_uuid(), $2, text, created_at, sort from list_entries where list_id = $1', [l.id, copy])
  }
}
/** Starts the posteriors of events that are over. */
async function follow() {
  const { rows } = await q<Item>(`${ITEMS} where kind = 'event' and follows <> '[]'`)
  if (!rows.length) return
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const ticks = await q<{ item_id: string; key: string }>('select item_id, key from done where item_id = any($1::uuid[])', [rows.map(i => i.id)])
  const done = new Set(ticks.rows.map(d => `${d.item_id}#${d.key}`))
  for (const item of rows) for (const due of dueFollows(item, done, day)) await together(async c => {
    // Only the first of two phones that look at the same time gets to start it.
    const first = await c.query('insert into done (item_id, key) values ($1, $2) on conflict do nothing', [item.id, due.key])
    if (first.rowCount) await start(c, item, due.follow, due.at, crypto.randomUUID(), `${item.id}#${due.key}`)
  })
}

async function all(me: string | null) {
  await endOfDay()
  await unpack()
  await follow()
  await skipPaused()
  await wipe()
  const [items, categories, people, done, lists, places, log, prefs, projects, noIdeas, car, drives] = await Promise.all([
    q(`${ITEMS} where ${maySee('items', 1)} order by created_at, id`, [me]),
    q('select id, name, color, words from categories order by created_at, id'),
    q('select id, name, color from people order by created_at, id'),
    q(`select d.item_id "itemId", d.key, d.at, d.skipped from done d join items i on i.id = d.item_id where ${maySee('i', 1)} order by d.at desc`, [me]),
    q(`select l.id, l.name, l.kind, l.item_id "itemId", l.lead_id "leadId", l.closed_key "closedKey", coalesce((select jsonb_agg(jsonb_build_object(
      'id', e.id, 'text', e.text, 'checked', e.checked, 'late', coalesce(e.created_at > l.closed_at, false)) order by e.sort nulls last, e.created_at, e.id)
      from list_entries e where e.list_id = l.id), '[]') entries, exists (select 1 from list_entries e where e.list_id = l.id and e.sort is not null) own, l.seen_by "only" from lists l where ${maySee('l', 1)} order by l.sort nulls last, l.kind = 'checklist', l.created_at, l.id`, [me]),
    q('select id, name, place from places order by name, id'),
    yesterday(),
    q<{ name: string; value: unknown }>('select name, value from prefs where person_id = $1', [me]),
    q(`select id, name, category_id "categoryId", until, finished_at finished from projects order by sort nulls last, created_at, id`),
    q<{ value: string[] }>(`select value from settings where key = 'no-ideas'`),
    q<{ value: Car | null }>(`select value->'car' "value" from settings where key = 'car'`),
    q<{ value: Record<string, number> }>(`select value from settings where key = 'drives'`),
  ])
  return Response.json({ items: items.rows, categories: categories.rows, people: people.rows, done: done.rows, lists: lists.rows, places: places.rows, projects: projects.rows, noIdeas: noIdeas.rows[0]?.value ?? [], yesterday: log, me, ...(car.rows[0]?.value && { car: car.rows[0].value, drives: drives.rows[0]?.value ?? {} }), prefs: Object.fromEntries(prefs.rows.map(p => [p.name, p.value])) }, { headers: { 'Cache-Control': 'no-store' } })
}
async function guarded(run: (me: string | null) => Promise<Response>) {
  const s = await session()
  if (!s) return no('Sign in again.', 401)
  try { return await run(s.person) } catch (e) {
    if (e instanceof Invalid) return no(e.message, 400)
    if ((e as { code?: string }).code === '23503') return no('Someone just removed that. The list is now up to date.', 409)
    console.error(e)
    return no('The database cannot be reached. Try again in a moment.', 503)
  }
}
/** Now, on the clock of the phone that asks. */
function moment(v: any): Moment {
  if (!isDate(v?.day)) throw new Invalid('Unknown day.')
  return { day: v.day, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(v.time) ? v.time : null }
}
const askCar = () => syncCar().catch(e => console.error('car not read:', e instanceof Error ? e.message : 'unknown'))
let planned = 0
const remindLater = () => planReminders().catch(e => console.error('reminders not planned', e))
export const GET = () => guarded(async me => {
  // After the answer, so nobody waits for it.
  after(() => sweep().catch(e => console.error('files not cleaned up', e)))
  after(() => syncPickups().catch(e => console.error('pick-up days not synced', e)))
  after(askCar)
  // The night does this too; now and then in between, in case that was missed.
  if (Date.now() - planned > 36e5) { planned = Date.now(); after(remindLater) }
  return all(me)
})

export const POST = (req: Request) => guarded(async me => {
  if (!req.headers.get('content-type')?.startsWith('application/json')) return no('Unknown request.', 415)
  const b = await req.json().catch(() => null)
  // The log is an extra: whatever goes wrong with it, the change itself goes on.
  const was = b ? await wasBefore(b).catch(e => { console.error('log not read', e); return {} }) : {}
  if (b && await outOfSight(b, me)) return no('Someone just removed that. The list is now up to date.', 409)
  switch (b?.action) {
    case 'save': {
      const i = cleanItem(b.item), only = b.item.only ? me : null
      // Nobody else can do what nobody else can see.
      if (only) i.personId = only
      const vals = [i.id, i.kind, i.title, i.notes, i.categoryId, i.personId, i.date, i.endDate, i.time, i.endTime, i.repeat, JSON.stringify(i.leads), JSON.stringify(i.skips), i.deadline, i.startDate, i.status, b.item.follows === undefined ? null : JSON.stringify(i.follows), i.awaiting, b.item.place === undefined ? null : i.place, b.item.extras === undefined ? null : JSON.stringify(i.extras), i.type, i.partyOf, i.until, i.remind ?? null, i.restart, i.pause]
      if (b.isNew) await q(`insert into items (id, kind, title, notes, category_id, person_id, date, end_date, time, end_time, repeat, leads, skips, deadline, start_date, status, follows, awaiting, place, extras, type, party_of, until, remind, restart, pause, seen_by)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,coalesce($17::jsonb, '[]'),$18,coalesce($19::text, ''), coalesce($20::jsonb, '[]'), $21, (select id from items where id = $22), $23, $24, $25, $26, $27) on conflict (id) do nothing`, [...vals, only])
      else {
        const old = (await q('select date, repeat, seen_by from items where id = $1', [i.id])).rows[0]
        const r = await q(`update items set kind=$2, title=$3, notes=$4, category_id=$5, person_id=$6, date=$7, end_date=$8, time=$9, end_time=$10, repeat=$11, leads=$12, skips=$13, deadline=$14, start_date=$15, status=$16, follows=coalesce($17::jsonb, follows), awaiting=$18, place=coalesce($19::text, place), extras=coalesce($20::jsonb, extras),
          type=case when $27 then $21 else type end, party_of=case when $27 then (select p.id from items p where p.id = $22) else party_of end, until=case when $28 or $11 = 'none' then $23 else until end, remind=case when $29 or $7::text is null then $24 else remind end, restart=case when $30 or $11 = 'none' or $2 = 'event' then $25 else restart end, pause=case when $31 or $11 = 'none' or $2 = 'event' then $26 else pause end, seen_by=case when $32 then $33::uuid else seen_by end, born=null where id=$1`, [...vals, b.item.type !== undefined, b.item.until !== undefined, b.item.remind !== undefined, b.item.restart !== undefined, b.item.pause !== undefined, b.item.only !== undefined, only])
        if (!r.rowCount) return no('Someone just removed that. The list is now up to date.', 409)
        if (b.item.type !== undefined && i.type !== 'birthday') await q('update items set party_of = null where party_of = $1', [i.id])
        if (b.item.only !== undefined && old && old.seen_by !== only) await together(c => goAlong(c, i.id, only))
        // Only one-time to-dos can be bundled.
        if (i.kind !== 'todo' || i.repeat !== 'none') await q('update items set bundle_id = null where id = $1 or bundle_id = $1', [i.id])
        // A list whose prior was removed stays, without a link.
        await q('update lists set item_id = null, lead_id = null, closed_key = null, closed_at = null where item_id = $1 and lead_id is not null and lead_id <> all($2::text[])', [i.id, [...i.leads, ...i.follows].map(l => l.id)])
        if (i.kind === 'event' && (i.type || i.partyOf)) await q('update items set project_id = null, project_sort = null where id = $1 and project_id is not null', [i.id])
        // Giving a one-time item another date, or none, keeps the priors that were already ticked.
        if (old && old.date !== i.date && old.repeat === 'none' && i.repeat === 'none') {
          await q(`update lists set closed_key = $3 || substr(closed_key, length($2::text) + 1) where item_id = $1 and closed_key like $2 || '|%'`, [i.id, old.date ?? '', i.date ?? ''])
          await q(`with moved as (delete from done where item_id = $1 and key like $2 || '|%' returning key, at)
            insert into done (item_id, key, at) select $1, $3 || substr(key, length($2::text) + 1), at from moved on conflict do nothing`, [i.id, old.date ?? '', i.date ?? ''])
        }
      }
      // An app from before this does not know it, and then it stays. Without a location there is no way to get there.
      if (b.item.going !== undefined || !i.place) await q('update items set going = $2 where id = $1 and going is distinct from $2', [i.id, i.place && GOING.some(g => g.id === b.item.going) ? b.item.going : null])
      if (b.item.projectId !== undefined) await together(c => intoProject(c, [i.id], isId(b.item.projectId) ? b.item.projectId : null))
      break
    }
    case 'saveProject':
    case 'makeProject': {
      const p = cleanProject(b.project), make = b.action === 'makeProject'
      const names = new Map<string, string>(make && Array.isArray(b.items) ? b.items.slice(0, 200).filter((x: any) => isId(x?.id) && typeof x.title === 'string' && x.title.trim()).map((x: any) => [x.id, x.title.trim().slice(0, 200)]) : [])
      if (await outOfSight({ ids: [...names.keys()] }, me)) return no('Someone just removed that. The list is now up to date.', 409)
      const found = await together(async c => {
        if (b.isNew || make) await c.query('insert into projects (id, name, category_id) values ($1, $2, (select id from categories where id = $3)) on conflict (id) do nothing', [p.id, p.name, p.categoryId])
        else {
          const r = await c.query('update projects set name = $2, category_id = (select id from categories where id = $3), until = $4, finished_at = case when $5 then coalesce(finished_at, now()) end where id = $1', [p.id, p.name, p.categoryId, p.until, p.finished])
          if (!r.rowCount) return false
        }
        await intoProject(c, [...names.keys()], p.id)
        for (const [id, title] of names) await c.query(`update items set title = $2 where id = $1 and kind = 'todo'`, [id, title])
        return true
      })
      if (!found) return no('Someone just removed that project. The list is now up to date.', 409)
      break
    }
    case 'idea': {
      const name = typeof b.name === 'string' ? b.name.trim().toLowerCase().slice(0, 40) : ''
      if (!name) throw new Invalid('Unknown suggestion.')
      await q(`insert into settings (key, value) values ('no-ideas', case when $2 then '[]'::jsonb else jsonb_build_array($1::text) end)
        on conflict (key) do update set value = (settings.value - $1::text) || case when $2 then '[]'::jsonb else jsonb_build_array($1::text) end`, [name, b.on === true])
      break
    }
    case 'deleteProject':
      if (!isId(b.id)) throw new Invalid('Unknown project.')
      await q('delete from projects where id = $1', [b.id])
      break
    case 'toProject':
      if (!isId(b.projectId) || !Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown to-do.')
      await together(c => intoProject(c, b.ids, b.projectId))
      break
    case 'sortProjects':
    case 'sortInProject':
      if (!Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown project.')
      if (b.action === 'sortProjects') await q('update projects p set sort = x.n from unnest($1::uuid[]) with ordinality x(id, n) where p.id = x.id', [b.ids])
      else await q('update items i set project_sort = x.n from unnest($1::uuid[]) with ordinality x(id, n) where i.id = x.id and i.project_id is not null', [b.ids])
      break
    case 'bundle': {
      const ids = Array.isArray(b.ids) ? b.ids.filter(isId).slice(0, 100) : []
      if (!isId(b.id) || !ids.length) throw new Invalid('Choose what to bundle first.')
      const found = await together(async c => {
        const { rows } = await c.query(`select 1 from items where id = $1 and kind = 'todo' and repeat = 'none' and bundle_id is null for update`, [b.id])
        if (!rows.length) return false
        if ((await c.query('select 1 from items i, items p where p.id = $1 and i.id = any($2::uuid[]) and i.seen_by is distinct from p.seen_by limit 1', [b.id, ids])).rowCount) throw new Invalid('Some of these only you can see. Bundle those apart.')
        await c.query(`update items i set bundle_id = $1 where id = any($2::uuid[]) and id <> $1 and kind = 'todo' and repeat = 'none' and awaiting is null
          and not exists (select 1 from items p where p.bundle_id = i.id)`, [b.id, ids])
        return true
      })
      if (!found) return no('Someone just removed that. The list is now up to date.', 409)
      break
    }
    case 'skip': {
      if (!isId(b.id) || !isDate(b.date)) throw new Invalid('Unknown date.')
      const r = await q(`update items set skips = case when $3 then (skips - $2::text) || to_jsonb($2::text) else skips - $2::text end where id = $1 and repeat <> 'none'`, [b.id, b.date, b.on === true])
      if (!r.rowCount) return no('Someone just removed that. The list is now up to date.', 409)
      break
    }
    case 'savePlan':
    case 'deletePlan': {
      if (!isId(b.tripId) || (b.action === 'deletePlan' && !isLeadId(b.planId))) throw new Invalid('Unknown trip.')
      const plan = b.action === 'savePlan' ? cleanPlan(b.plan) : null
      const found = await together(async c => {
        const { rows } = await c.query<{ plans: Plan[] }>(`select plans from items where id = $1 and kind = 'event' for update`, [b.tripId])
        if (!rows.length) return false
        const rest = rows[0].plans.filter(p => p.id !== (plan?.id ?? b.planId))
        if (plan && rest.length >= MAX_PLANS) throw new Invalid(`A trip has room for ${MAX_PLANS} plans at most.`)
        await c.query('update items set plans = $2 where id = $1', [b.tripId, JSON.stringify(plan ? [...rest, plan] : rest)])
        return true
      })
      if (!found) return no('Someone just removed that trip. The list is now up to date.', 409)
      break
    }
    case 'unbundle':
      if (!Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown to-do.')
      await q('update items set bundle_id = null where id = any($1::uuid[])', [b.ids])
      break
    case 'nest': {
      if (!isId(b.id) || !isId(b.parentId) || !(b.start === '' || isDate(b.start))) throw new Invalid('Unknown item.')
      const found = await together(async c => {
        const { rows } = await c.query<Item>(`${ITEMS} where id = any($1::uuid[]) order by id for update`, [[b.id, b.parentId]])
        const todo = rows.find(i => i.id === b.id), into = rows.find(i => i.id === b.parentId)
        if (!todo || !into) return false
        const ticks = await c.query<{ key: string }>('select key from done where item_id = $1', [b.id])
        const r = nest(todo, into, into.date ? b.start : '', new Set(ticks.rows.map(d => `${b.id}#${d.key}`)), () => crypto.randomUUID().slice(0, 8))
        const parent = cleanItem(r.parent)
        await c.query('update items set leads = $2 where id = $1', [parent.id, JSON.stringify(parent.leads)])
        for (const [from, to] of Object.entries(r.ids))
          await c.query(`update lists set item_id = $2, lead_id = $3 where item_id = $1 and coalesce(lead_id, '') = $4 and closed_at is null`, [b.id, parent.id, to, from])
        await c.query('delete from items where id = $1', [b.id])
        return true
      })
      if (!found) return no('Someone just removed that. The list is now up to date.', 409)
      break
    }
    case 'nestAfter': {
      if (!isId(b.id) || !isId(b.parentId) || !isDate(b.since)) throw new Invalid('Unknown item.')
      const found = await together(async c => {
        const { rows } = await c.query<Item>(`${ITEMS} where id = any($1::uuid[]) order by id for update`, [[b.id, b.parentId]])
        const item = rows.find(i => i.id === b.id), into = rows.find(i => i.id === b.parentId)
        if (!item || !into) return false
        const ticks = await c.query<{ key: string }>('select key from done where item_id = $1', [b.id])
        const r = nestAfter(item, into, b.since, new Set(ticks.rows.map(d => `${b.id}#${d.key}`)), crypto.randomUUID().slice(0, 8))
        await c.query('update items set follows = $2 where id = $1', [into.id, JSON.stringify(cleanFollows(r.parent.follows))])
        await c.query('update lists set item_id = $2, lead_id = $3 where item_id = $1 and closed_at is null', [b.id, into.id, r.follow.id])
        await c.query('delete from items where id = $1', [b.id])
        return true
      })
      if (!found) return no('Someone just removed that. The list is now up to date.', 409)
      break
    }
    case 'startNow': {
      if (!isId(b.parentId) || !isLeadId(b.followId) || !isId(b.id)) throw new Invalid('Unknown posterior.')
      const at = moment(b.at)
      const found = await together(async c => {
        const { rows } = await c.query<Item>(`${ITEMS} where id = $1 for update`, [b.parentId])
        const f = rows[0]?.follows.find(x => x.id === b.followId)
        if (!f) return false
        await start(c, rows[0], f, at, b.id, null)
        await c.query('update items set follows = $2 where id = $1', [b.parentId, JSON.stringify(rows[0].follows.filter(x => x.id !== f.id))])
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
        await c.query('insert into items (id, kind, title, category_id, person_id, date, time, place, notes, extras, deadline, start_date, status, remind, seen_by) values ($1, $2, $3, (select id from categories where id = $4), $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)', [t.id, t.kind, t.title, t.categoryId, t.personId, t.date, t.time, t.place, t.notes, JSON.stringify(t.extras), t.deadline, t.startDate, t.status, t.remind, rows[0].only ?? null])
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
      // Skipped is out of the way as well, but nothing follows from it: no posteriors, no new schedule, and its lists stay as they are.
      const skipped = b.done && b.skipped === true
      const at = b.done && !skipped && lead === undefined && b.made ? moment(b.at) : null
      await together(async c => {
        const { rows: [item] } = await c.query<Item>(`${ITEMS} where id = $1 for update`, [b.id])
        if (!item) return
        if (b.done) {
          const r = await c.query('insert into done (item_id, key, skipped) values ($1, $2, $3) on conflict do nothing', [b.id, b.key, skipped])
          if (!r.rowCount) return
          // Done late, and set to count from then: the schedule starts again.
          const again = lead === undefined && !skipped ? restarted(item, d, dayOf(b.at?.day, clockIn(HOME_ZONE, Date.now()).day)) : null
          if (again) {
            await c.query('update items set date = $2, start_date = $3 where id = $1', [b.id, again.date, again.startDate])
            await c.query('update done set was = $3 where item_id = $1 and key = $2', [b.id, b.key, `${item.date}>${again.date}`])
          }
          // The next turn of a repeating to-do starts afresh: planned, see usualStatus.
          if (lead === undefined) await c.query(`update items set status = 'scheduled' where id = $1 and repeat <> 'none'`, [b.id])
          else if (item.repeat !== 'none' && item.leads.some(l => l.id === lead && l.status)) await c.query('update items set leads = $2 where id = $1', [b.id, JSON.stringify(withStatus(item.leads, lead, 'open'))])
          if (skipped) return
          await c.query('update lists set closed_key = $2, closed_at = clock_timestamp() where item_id = $1 and closed_at is null and ($3::text is null or lead_id = $3) and coalesce(lead_id, \'\') <> all($4::text[])', [b.id, b.key, lead ?? null, item.follows.map(f => f.id)])
          if (at && item.kind === 'todo') for (const f of item.follows) await start(c, item, f, at, isId(b.made[f.id]) ? b.made[f.id] : crypto.randomUUID(), `${b.id}#${b.key}#${f.id}`)
          return
        }
        const { rows: [gone] } = await c.query<{ was: string | null }>('delete from done where item_id = $1 and key = $2 returning was', [b.id, b.key])
        // The old schedule comes back, unless it was changed again since.
        const [from, to] = gone?.was?.split('>') ?? []
        if (from && to === item.date) { const m = moveTo(item, from); await c.query('update items set date = $2, start_date = $3 where id = $1', [b.id, m.date, m.startDate]) }
        await c.query('update lists set closed_key = null, closed_at = null where item_id = $1 and closed_key = $2', [b.id, b.key])
        if (lead !== undefined) return
        // Unticked by accident: what it started goes back to waiting, unless someone already worked on it.
        const { rows } = await c.query<{ id: string; born: string }>(`select id, born from items i where starts_with(born, $1) and not exists (select 1 from done d where d.item_id = i.id)`, [`${b.id}#${b.key}#`])
        for (const x of rows) {
          if (item.repeat === 'none') await c.query('update lists set item_id = $2, lead_id = $3 where item_id = $1', [x.id, b.id, x.born.split('#')[2]])
          else await c.query('delete from lists where item_id = $1', [x.id])
          await c.query('delete from items where id = $1', [x.id])
        }
      })
      break
    }
    case 'status':
      if (!isId(b.id) || !STATUSES.some(s => s.id === b.status)) throw new Invalid('Unknown status.')
      if (b.leadId === undefined) await q(`update items set status = $2 where id = $1 and kind = 'todo'`, [b.id, b.status])
      else await together(async c => {
        const { rows: [item] } = await c.query<Item>(`${ITEMS} where id = $1 for update`, [b.id])
        if (item) await c.query('update items set leads = $2 where id = $1', [b.id, JSON.stringify(withStatus(item.leads, b.leadId, b.status))])
      })
      break
    case 'saveCategory': {
      const t = cleanCategory(b.tag)
      if (b.isNew) await q('insert into categories (id, name, color, words) values ($1, $2, $3, $4) on conflict (id) do nothing', [t.id, t.name, t.color, t.words])
      else await q('update categories set name = $2, color = $3, words = coalesce($4, words) where id = $1', [t.id, t.name, t.color, b.tag.words === undefined ? null : t.words])
      break
    }
    case 'deleteCategory':
      if (!isId(b.id)) throw new Invalid('Unknown category.')
      await q('delete from categories where id = $1', [b.id])
      break
    case 'saveList': {
      const l = cleanList(b.list)
      // A list of something private is private as well, and stays that when the two are taken apart.
      const on = l.itemId ? (await q<{ only: string | null }>('select seen_by "only" from items where id = $1', [l.itemId])).rows[0]?.only ?? null : null
      if (on && on !== me) return no('Someone just removed that. The list is now up to date.', 409)
      const only = on ?? (b.list.only ? me : null), told = !!on || b.list.only !== undefined
      if (b.isNew) await q('insert into lists (id, name, item_id, lead_id, kind, seen_by) values ($1, $2, $3, $4, $5, $6) on conflict (id) do nothing', [l.id, l.name, l.itemId, l.leadId, l.kind, only])
      // One by one, so that they keep their order.
      if (b.isNew && Array.isArray(b.entries)) for (const e of b.entries.slice(0, 50).map(cleanEntry)) await q('insert into list_entries (id, list_id, text, created_at) values ($1, $2, $3, clock_timestamp()) on conflict (id) do nothing', [e.id, l.id, e.text])
      // Linking to something else opens a closed list again.
      if (!b.isNew) await q(`update lists set name = $2, item_id = $3, lead_id = $4, kind = $5,
        closed_key = case when item_id is not distinct from $3 and lead_id is not distinct from $4 then closed_key end,
        closed_at = case when item_id is not distinct from $3 and lead_id is not distinct from $4 then closed_at end, seen_by = case when $6 then $7::uuid else seen_by end where id = $1`, [l.id, l.name, l.itemId, l.leadId, l.kind, told, only])
      if (!b.isNew && told) await hideListLog({ query: q } as any, l.id, only)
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
    case 'editEntry': {
      const e = cleanEntry(b.entry)
      await q('update list_entries set text = $2 where id = $1', [e.id, e.text])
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
    case 'sortLists':
      if (!Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown list.')
      await q('update lists l set sort = x.n from unnest($1::uuid[]) with ordinality x(id, n) where l.id = x.id', [b.ids])
      break
    case 'sortEntries':
      if (!isId(b.listId) || !Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown list item.')
      await q('update list_entries e set sort = x.n from unnest($2::uuid[]) with ordinality x(id, n) where e.id = x.id and e.list_id = $1', [b.listId, b.ids])
      break
    case 'deleteEntries':
      if (!Array.isArray(b.ids) || !b.ids.every(isId)) throw new Invalid('Unknown list item.')
      await q('delete from list_entries where id = any($1::uuid[])', [b.ids])
      break
    case 'savePlace': {
      const p = cleanSpot(b.place)
      if (b.isNew) await q('insert into places (id, name, place) values ($1, $2, $3) on conflict (id) do nothing', [p.id, p.name, p.place])
      else await q('update places set name = $2, place = $3 where id = $1', [p.id, p.name, p.place])
      break
    }
    case 'deletePlace':
      if (!isId(b.id)) throw new Invalid('Unknown place.')
      await q('delete from places where id = $1', [b.id])
      break
    default: throw new Invalid('Unknown request.')
  }
  await record(b, was, me ?? someone(b.by)).catch(e => console.error('log not written', e))
  after(remindLater)
  after(askCar)
  return all(me)
})
