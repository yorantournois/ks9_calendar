import { session } from '../../../lib/auth.ts'
import { q } from '../../../lib/db.ts'

const NAMES = ['reminder', 'ahead', 'home']
/** Keeps a choice with the account of whoever is signed in. The app checks what it reads, so an odd one only falls back to the usual. */
export async function POST(req: Request) {
  const me = (await session())?.person
  if (!me) return Response.json({ error: 'Sign in again.' }, { status: 401 })
  if (!req.headers.get('content-type')?.startsWith('application/json')) return Response.json({ error: 'Unknown request.' }, { status: 415 })
  const b = await req.json().catch(() => null), value = JSON.stringify(b?.value ?? null)
  if (!NAMES.includes(b?.name) || !value.startsWith('{') || value.length > 10_000) return Response.json({ error: 'Unknown setting.' }, { status: 400 })
  try { await q('insert into prefs (person_id, name, value) values ($1, $2, $3) on conflict (person_id, name) do update set value = excluded.value', [me, b.name, value]) }
  catch (e) { console.error(e); return Response.json({ error: 'The database cannot be reached. Try again in a moment.' }, { status: 503 }) }
  return Response.json({ ok: true })
}
