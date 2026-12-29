import assert from 'node:assert/strict'
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { generateRequestDetails, generateVAPIDKeys } from 'web-push'

const ece = createRequire(import.meta.url)('http_ece')
test('a phone can open the message, and the sender is signed', () => {
  const phone = createECDH('prime256v1'); phone.generateKeys()
  const auth = randomBytes(16), v = generateVAPIDKeys()
  const r = generateRequestDetails({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: phone.getPublicKey('base64url'), auth: auth.toString('base64url') } }, JSON.stringify({ title: 'Hoi', body: 'é' }), { vapidDetails: { subject: 'https://example.com', ...v }, TTL: 3600, urgency: 'high' })
  assert.deepEqual(JSON.parse(ece.decrypt(r.body, { version: 'aes128gcm', privateKey: phone, authSecret: auth }).toString()), { title: 'Hoi', body: 'é' })
  assert.equal(Number(r.headers.TTL), 3600); assert.equal(r.headers.Urgency, 'high')
  const [, jwt, k] = /t=([^,]+),\s*k=(.+)/.exec(String(r.headers.Authorization))!, [h, p, s] = jwt.split('.')
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString())
  assert.equal(claims.aud, 'https://web.push.apple.com'); assert.equal(k, v.publicKey)
  // Apple refuses anything longer than a day.
  assert.ok(claims.exp - Date.now() / 1000 <= 86_400)
  const raw = Buffer.from(k, 'base64url'), key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } })
  assert.ok(verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')))
})
