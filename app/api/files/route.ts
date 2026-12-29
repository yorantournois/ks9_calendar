import { signedIn } from '../../../lib/auth.ts'
import { MAX_FILE, MAX_TOTAL, sniff, TYPES } from '../../../lib/files.ts'
import { getFile, hasStore, putFile, totalSize } from '../../../lib/store.ts'
import { isId } from '../../../lib/validate.ts'

const no = (error: string, status: number) => Response.json({ error }, { status })
const idOf = (req: Request) => new URL(req.url).searchParams.get('id')

async function guarded(req: Request, run: (id: string) => Promise<Response>) {
  if (!(await signedIn())) return no('Sign in again.', 401)
  if (!hasStore()) return no('File storage is not switched on yet. Texts and codes do work.', 503)
  const id = idOf(req)
  if (!isId(id)) return no('Unknown file.', 400)
  try { return await run(id) } catch (e) {
    console.error(e)
    return no('The file storage cannot be reached. Try again in a moment.', 503)
  }
}
export const GET = (req: Request) => guarded(req, async id => {
  const f = await getFile(id)
  if (!f || f.statusCode !== 200) return no('This file is no longer there.', 404)
  const type = TYPES.includes(f.blob.contentType) ? f.blob.contentType : 'application/octet-stream'
  return new Response(f.stream, { headers: { 'Content-Type': type, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' } })
})
export const POST = (req: Request) => guarded(req, async id => {
  // A type that forms cannot send, so another site cannot post here.
  if (!TYPES.includes(req.headers.get('content-type') ?? '')) return no('Only photos, screenshots and PDFs can be added.', 415)
  if (Number(req.headers.get('content-length')) > MAX_FILE) return no('This file is too big. The most is 4 MB.', 413)
  const body = Buffer.from(await req.arrayBuffer())
  if (body.length > MAX_FILE) return no('This file is too big. The most is 4 MB.', 413)
  const type = sniff(body)
  if (!type) return no('Only photos, screenshots and PDFs can be added.', 415)
  if ((await totalSize()) + body.length > MAX_TOTAL) return no('The file storage is full. Remove some files first.', 507)
  await putFile(id, body, type)
  return Response.json({ type, size: body.length })
})
