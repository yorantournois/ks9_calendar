import { COLORS } from './validate.ts'
import { PACKING, PACKING_ITEMS, PACKING_NAME } from './packing.ts'
import pg from 'pg'
import { PEOPLE } from './types.ts'

const url = () => process.env.DATABASE_URL || process.env.POSTGRES_URL || ''
export const hasDatabase = () => !!url()

const g = globalThis as unknown as { ks9Pool?: pg.Pool; ks9Ready?: Promise<void> }

const schema = `
create table if not exists categories (id uuid primary key default gen_random_uuid(), name text not null, color text not null, created_at timestamptz not null default clock_timestamp());
create table if not exists people (id uuid primary key default gen_random_uuid(), name text not null, color text not null, created_at timestamptz not null default clock_timestamp());
create table if not exists items (
  id uuid primary key, kind text not null check (kind in ('event','todo')), title text not null, notes text not null default '',
  category_id uuid references categories on delete set null, person_id uuid references people on delete set null,
  date text, end_date text, time text, end_time text, repeat text not null default 'none',
  leads jsonb not null default '[]', skips jsonb not null default '[]', created_at timestamptz not null default now());
create table if not exists done (item_id uuid not null references items on delete cascade, key text not null, at timestamptz not null default now(), primary key (item_id, key));
create table if not exists lists (id uuid primary key, name text not null, item_id uuid references items on delete set null, lead_id text,
  closed_key text, closed_at timestamptz, created_at timestamptz not null default clock_timestamp());
create table if not exists list_entries (id uuid primary key, list_id uuid not null references lists on delete cascade, text text not null,
  checked boolean not null default false, created_at timestamptz not null default clock_timestamp());
create table if not exists login_attempts (ip text not null, at timestamptz not null default now());
create table if not exists meta (key text primary key);
`
async function setup(pool: pg.Pool) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select pg_advisory_xact_lock(909)')
    await c.query(schema)
    const first = await c.query(`insert into meta values ('seeded') on conflict do nothing`)
    if (first.rowCount) await c.query(`insert into categories (name, color) values ('House', 'blue')`)
    // Once: go to the two fixed people (keeping what was already theirs) and drop two starter categories.
    const v2 = await c.query(`insert into meta values ('fixed-people') on conflict do nothing`)
    if (v2.rowCount) {
      for (const p of PEOPLE) {
        await c.query('insert into people (id, name, color) values ($1, $2, $3)', [p.id, p.name, p.color])
        await c.query('update items set person_id = $1 where person_id in (select id from people where lower(trim(name)) = lower($2))', [p.id, p.name])
      }
      await c.query('delete from people where id <> all($1::uuid[])', [PEOPLE.map(p => p.id)])
      await c.query(`delete from categories where name in ('Groceries', 'Birthdays')`)
    }
    // Once: event reminders ({ days, text }) become priors. Their id is the number of days, so ticks stay valid.
    const v3 = await c.query(`insert into meta values ('priors') on conflict do nothing`)
    if (v3.rowCount) await c.query(`update items set leads = (select jsonb_agg(jsonb_build_object(
      'id', l->>'days', 'text', l->>'text', 'amount', (l->>'days')::int, 'unit', 'days', 'personId', null)) from jsonb_array_elements(leads) l)
      where jsonb_array_length(leads) > 0 and leads->0->'days' is not null`)
    // Once: events stop having categories, and the colours of events and people are no longer used for categories.
    const v4 = await c.query(`insert into meta values ('events-apart') on conflict do nothing`)
    if (v4.rowCount) {
      await c.query(`update items set category_id = null where kind = 'event'`)
      await c.query(`delete from categories where name = 'Events'`)
      await c.query(`update categories set color = case color when 'red' then 'purple' when 'orange' then 'sand' when 'teal' then 'lime' else 'green' end where color in ('red', 'orange', 'teal', 'grey')`)
    }
    // Once: lists can be checklists.
    const v5 = await c.query(`insert into meta values ('checklists') on conflict do nothing`)
    if (v5.rowCount) await c.query(`alter table lists add column if not exists kind text not null default 'list'`)
    // Once: start, deadline and status for to-dos. Only added columns, so the previous version (v0) keeps working on this database.
    const v6 = await c.query(`insert into meta values ('v1') on conflict do nothing`)
    if (v6.rowCount) await c.query(`alter table items add column if not exists start_date text,
      add column if not exists deadline boolean not null default false, add column if not exists status text not null default 'open'`)
    // Once: posteriors. born says which tick of which parent made an item, until someone edits it. Again only added columns.
    const v7 = await c.query(`insert into meta values ('posteriors') on conflict do nothing`)
    if (v7.rowCount) await c.query(`alter table items add column if not exists follows jsonb not null default '[]',
      add column if not exists awaiting text, add column if not exists born text`)
    // Once: locations.
    const v8 = await c.query(`insert into meta values ('places') on conflict do nothing`)
    if (v8.rowCount) await c.query(`alter table items add column if not exists place text not null default ''`)
    // Once: details, such as booking numbers. Files themselves are not in the database; see lib/store.ts.
    const v9 = await c.query(`insert into meta values ('extras') on conflict do nothing`)
    if (v9.rowCount) await c.query(`alter table items add column if not exists extras jsonb not null default '[]'`)
    // Once: which day of the municipality's calendar an item came from.
    const v10 = await c.query(`insert into meta values ('source') on conflict do nothing`)
    if (v10.rowCount) await c.query(`alter table items add column if not exists source text`)
    // Once: taking out the trash moves from 16:00 to 20:00, except where someone already picked another moment.
    const v11 = await c.query(`insert into meta values ('trash-at-20') on conflict do nothing`)
    if (v11.rowCount) await c.query(`update items set leads = (select jsonb_agg(case when l->>'id' = 'out' and l->>'unit' = 'hours' and l->>'amount' = '8' then l || '{"amount":4}' else l end order by n)
      from jsonb_array_elements(leads) with ordinality x(l, n)) where source is not null and leads <> '[]'`)
    // Once: birthdays and holidays. Events that were named as a birthday become one; a party for it stays a regular event.
    const v12 = await c.query(`insert into meta values ('event-types') on conflict do nothing`)
    if (v12.rowCount) {
      await c.query(`alter table items add column if not exists type text, add column if not exists party_of uuid references items on delete set null`)
      await c.query(`update items set type = 'birthday', repeat = 'yearly', end_date = null, skips = '[]' where kind = 'event' and source is null and title ~* 'verjaardag' and title !~* 'verjaardag(s)?[- ]?(feest|borrel|etentje|diner)'`)
    }
    // Once: things can be for both.
    const v13 = await c.query(`insert into meta values ('both') on conflict do nothing`)
    if (v13.rowCount) await c.query('insert into people (id, name, color) values ($1, $2, $3) on conflict (id) do nothing', [PEOPLE[2].id, PEOPLE[2].name, PEOPLE[2].color])
    // Once: words that pick a category.
    const v14 = await c.query(`insert into meta values ('words') on conflict do nothing`)
    if (v14.rowCount) await c.query(`alter table categories add column if not exists words text not null default ''`)
    // Once: bundles.
    const v15 = await c.query(`insert into meta values ('bundles') on conflict do nothing`)
    if (v15.rowCount) await c.query(`alter table items add column if not exists bundle_id uuid references items on delete set null`)
    // Once: repeats that end.
    const v16 = await c.query(`insert into meta values ('until') on conflict do nothing`)
    if (v16.rowCount) await c.query(`alter table items add column if not exists until text`)
    // Once: the plans of a trip.
    const v17 = await c.query(`insert into meta values ('plans') on conflict do nothing`)
    if (v17.rowCount) await c.query(`alter table items add column if not exists plans jsonb not null default '[]'`)
    // Once: reminders, and whose phone it is.
    const v18 = await c.query(`insert into meta values ('remind') on conflict do nothing`)
    if (v18.rowCount) await c.query('alter table items add column if not exists remind int')
    await c.query('create table if not exists reminders (key text primary key, at timestamptz not null, sent_at timestamptz)')
    // Once: repeats that start again when done late. was says from which first date to which other one a tick moved it, for undo.
    const v19 = await c.query(`insert into meta values ('restart') on conflict do nothing`)
    if (v19.rowCount) {
      await c.query('alter table items add column if not exists restart boolean not null default false')
      await c.query('alter table done add column if not exists was text')
    }
    // Once: the checklist for every trip. Deleting it is fine, it does not come back.
    const v20 = await c.query(`insert into meta values ('packing') on conflict do nothing`)
    if (v20.rowCount) {
      await c.query(`insert into lists (id, name, kind) values ($1, $2, 'checklist') on conflict (id) do nothing`, [PACKING, PACKING_NAME])
      await c.query(`insert into list_entries (id, list_id, text, created_at) select gen_random_uuid(), $1, t, clock_timestamp() + n * interval '1 millisecond' from unnest($2::text[]) with ordinality x(t, n)`, [PACKING, PACKING_ITEMS])
    }
    // Once: skipped as something else than done, and repeats that are skipped during a trip.
    const v21 = await c.query(`insert into meta values ('skipped') on conflict do nothing`)
    if (v21.rowCount) {
      await c.query('alter table done add column if not exists skipped boolean not null default false')
      await c.query('alter table items add column if not exists pause boolean not null default false')
    }
    // Once: green is for trips now, so categories that had it get a colour nobody uses yet.
    const v22 = await c.query(`insert into meta values ('tripgreen') on conflict do nothing`)
    if (v22.rowCount) {
      const { rows } = await c.query<{ id: string; color: string }>('select id, color from categories order by created_at, id')
      for (const t of rows.filter(x => x.color === 'green')) {
        t.color = COLORS.find(k => !rows.some(x => x.color === k)) ?? 'brown'
        await c.query('update categories set color = $2 where id = $1', [t.id, t.color])
      }
    }
    // Once: your own order in a list. Without one, an entry comes after the others.
    const v23 = await c.query(`insert into meta values ('listorder') on conflict do nothing`)
    if (v23.rowCount) await c.query('alter table list_entries add column if not exists sort int')
    // Once: the lists themselves in your own order.
    const v24 = await c.query(`insert into meta values ('listsorder') on conflict do nothing`)
    if (v24.rowCount) await c.query('alter table lists add column if not exists sort int')
    // Once: what repeats starts as scheduled instead of open.
    const v25 = await c.query(`insert into meta values ('repeatscheduled') on conflict do nothing`)
    if (v25.rowCount) await c.query(`update items set status = 'scheduled' where kind = 'todo' and repeat <> 'none' and status = 'open'`)
    // Who did what, for the overview of yesterday; see lib/log.ts.
    await c.query(`create table if not exists log (what text not null, item_id uuid not null, key text not null default '', kind text not null, title text not null, sub text not null default '',
      who uuid, day text, time text, by uuid, at timestamptz not null default now(), primary key (what, item_id, key))`)
    // Once: the days of the municipality were called pick-ups. A name somebody gave one stays.
    const v26 = await c.query(`insert into meta values ('wastename') on conflict do nothing`)
    if (v26.rowCount) await c.query(`update items set title = 'Waste collection: ' || substr(title, 10) where source is not null and title like 'Pick-up: %'`)
    // Once: things that only one of you can see.
    const v27 = await c.query(`insert into meta values ('seenby') on conflict do nothing`)
    if (v27.rowCount) for (const t of ['items', 'lists', 'log']) await c.query(`alter table ${t} add column if not exists seen_by uuid`)
    // Once: projects.
    const v28 = await c.query(`insert into meta values ('projects') on conflict do nothing`)
    if (v28.rowCount) {
      await c.query(`create table if not exists projects (id uuid primary key, name text not null, category_id uuid references categories on delete set null, sort int, until text, finished_at timestamptz, created_at timestamptz not null default clock_timestamp())`)
      await c.query('alter table items add column if not exists project_id uuid references projects on delete set null, add column if not exists project_sort int')
    }
    // Once: how to get to a location.
    const v29 = await c.query(`insert into meta values ('going') on conflict do nothing`)
    if (v29.rowCount) await c.query('alter table items add column if not exists going text')
    // What Su and Yoran each like, see components/prefs.ts.
    await c.query(`create table if not exists prefs (person_id uuid not null references people on delete cascade, name text not null, value jsonb not null, primary key (person_id, name))`)
    // Notifications: the phones that want them, and the keys to send them with.
    await c.query(`create table if not exists settings (key text primary key, value jsonb not null)`)
    await c.query(`create table if not exists phones (endpoint text primary key, p256dh text not null, auth text not null, created_at timestamptz not null default now())`)
    await c.query('alter table phones add column if not exists person_id uuid references people on delete set null')
    await c.query(`create table if not exists places (id uuid primary key, name text not null, place text not null default '')`)
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
async function ready() {
  if (!g.ks9Pool) {
    g.ks9Pool = new pg.Pool({ connectionString: url(), max: 3, idleTimeoutMillis: 10_000 })
    g.ks9Pool.on('error', e => console.error('database connection lost', e.message))
  }
  g.ks9Ready ??= setup(g.ks9Pool).catch(e => { g.ks9Ready = undefined; throw e })
  await g.ks9Ready
  return g.ks9Pool
}
export async function q<T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, args: unknown[] = []) {
  return (await ready()).query<T>(sql, args)
}
/** Runs several steps that must all happen, or none of them. */
export async function together<T>(run: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await (await ready()).connect()
  try {
    await c.query('begin')
    const r = await run(c)
    await c.query('commit')
    return r
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
