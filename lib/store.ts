import { del, get, list, put } from '@vercel/blob'
import { q } from './db.ts'

/** Files live in a private Vercel Blob store, never in the database. An item only holds the id of its files. */
export const hasStore = () => !!(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN)
const DIR = 'files/'
export const putFile = (id: string, body: Buffer, contentType: string) => put(DIR + id, body, { access: 'private', contentType, addRandomSuffix: false })
export const getFile = (id: string) => get(DIR + id, { access: 'private' })
async function everything() {
  const all: { pathname: string; size: number; uploadedAt: Date }[] = []
  let cursor: string | undefined
  do { const r = await list({ prefix: DIR, cursor }); all.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined } while (cursor)
  return all
}
export const totalSize = async () => (await everything()).reduce((n, b) => n + b.size, 0)
/** The files that nothing points to any more. A new file is left alone for two days: its form may still be open. */
export const unused = (files: { pathname: string; uploadedAt: Date }[], inUse: string, now: number) =>
  files.filter(f => !inUse.includes(f.pathname.slice(DIR.length)) && now - f.uploadedAt.getTime() > 2 * 864e5).map(f => f.pathname)

/** Once a day: deletes files whose item is gone, however it went (deleted, wiped after a week, or the file was taken off). */
export async function sweep() {
  if (!hasStore()) return
  const today = `swept-${new Date().toISOString().slice(0, 10)}`
  if (!(await q('insert into meta values ($1) on conflict do nothing', [today])).rowCount) return
  await q(`delete from meta where key like 'swept-%' and key < $1`, [today])
  const files = await everything()
  if (!files.length) return
  // Asked for after the files, so whatever was saved in between counts. follows holds the details of items that still wait their turn, leads those of priors, plans the tickets of a trip.
  const { rows } = await q<{ t: string }>(`select extras::text || follows::text || leads::text || plans::text t from items where extras <> '[]' or follows <> '[]' or leads <> '[]' or plans <> '[]'`)
  const gone = unused(files, rows.map(r => r.t).join(' '), Date.now())
  if (gone.length) await del(gone)
}
