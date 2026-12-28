import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const COOKIE = 'ks9_home'
export const password = () => (process.env.HOUSE_PASSWORD ?? '').trim()
/** Tied to the password, so changing the password signs every phone out. */
export const token = () => createHmac('sha256', password()).update('ks9-home-v1').digest('hex')
export function same(a: string, b: string) {
  const h = (s: string) => createHmac('sha256', 'compare').update(s).digest()
  return timingSafeEqual(h(a), h(b))
}
export async function signedIn() {
  const c = (await cookies()).get(COOKIE)?.value
  return !!password() && !!c && same(c, token())
}
