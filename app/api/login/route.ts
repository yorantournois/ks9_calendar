import { headers } from 'next/headers'
import { password, same, session, signIn, signOut } from '../../../lib/auth.ts'
import { q } from '../../../lib/db.ts'
import { someone } from '../../../lib/log.ts'

export async function POST(req: Request) {
  if (!password()) return Response.json({ error: 'HOUSE_PASSWORD is not set in Vercel.' }, { status: 503 })
  const body = await req.json().catch(() => null), person = someone(body?.person)
  // Signed in before there were accounts: then only the name was still missing.
  if (person && body.password === undefined) {
    const s = await session()
    if (!s || (s.person && s.person !== person)) return Response.json({ error: 'Type the home password.' }, { status: 401 })
    await signIn(person)
    return Response.json({ ok: true })
  }
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0].trim() ?? 'local'
  try {
    await q(`delete from login_attempts where at < now() - interval '15 minutes'`)
    // Count first, then check, so parallel guesses cannot slip past the limit.
    await q('insert into login_attempts (ip) values ($1)', [ip])
    const { rows } = await q<{ n: number }>('select count(*)::int n from login_attempts where ip = $1', [ip])
    if (rows[0].n > 10) return Response.json({ error: 'Too many tries. Wait 15 minutes, then try again.' }, { status: 429 })
    if (typeof body?.password !== 'string' || !same(body.password, password()))
      return Response.json({ error: 'That password is not right.' }, { status: 401 })
    await q('delete from login_attempts where ip = $1', [ip])
  } catch (e) {
    console.error(e)
    return Response.json({ error: 'The database cannot be reached. Check it in Vercel under Storage.' }, { status: 503 })
  }
  await signIn(person)
  return Response.json({ ok: true })
}
/** Signs this phone out. */
export async function DELETE() {
  await signOut()
  return Response.json({ ok: true })
}
