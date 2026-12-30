import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { PEOPLE } from './types.ts'

export const COOKIE = 'ks9_home'
export const password = () => process.env.HOUSE_PASSWORD ?? ''
const sign = (what: string) => createHmac('sha256', password()).update(what).digest('hex')
const WHO = PEOPLE.slice(0, 2).map(p => p.id)
/**
 * Says who signed in. Su and Yoran share one password, so it only shows who somebody says they are; it keeps nobody
 * out of anything. Tied to the password, so changing that signs every phone out. Without a person it is the kind from
 * before there were accounts: still good, but the app asks who it is.
 */
export const token = (person: string | null) => (person ? `${WHO.indexOf(person)}.${sign(`ks9-home-v2:${person}`)}` : sign('ks9-home-v1'))
export function same(a: string, b: string) {
  const h = (s: string) => createHmac('sha256', 'compare').update(s).digest()
  return timingSafeEqual(h(a), h(b))
}
/** Who is signed in on this phone, or null when nobody is. */
export async function session(): Promise<{ person: string | null } | null> {
  const c = (await cookies()).get(COOKIE)?.value
  if (!password() || !c) return null
  const person = [...WHO, null].find(p => same(c, token(p)))
  return person === undefined ? null : { person }
}
export const signedIn = async () => !!(await session())
export async function signIn(person: string | null) {
  (await cookies()).set(COOKIE, token(person), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
}
export const signOut = async () => { (await cookies()).delete(COOKIE) }
