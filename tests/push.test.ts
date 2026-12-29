import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanPhone } from '../lib/push.ts'

const keys = { p256dh: 'BNc_a-b', auth: 'x_Y-z' }
test('only the push services of browsers are taken', () => {
  for (const ok of ['https://web.push.apple.com/abc', 'https://fcm.googleapis.com/fcm/send/abc:def', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.equal(cleanPhone({ endpoint: ok, keys })?.endpoint, ok)
  for (const bad of ['http://web.push.apple.com/a', 'https://evil.com/a', 'https://push.apple.com.evil.com/a', 'https://evilpush.apple.com.nl/', 'https://notpush.apple.com/', 'https://a:b@fcm.googleapis.com/', 'https://fcm.googleapis.com:8443/', 'http://169.254.169.254/', 'x']) assert.equal(cleanPhone({ endpoint: bad, keys }), null, bad)
  assert.equal(cleanPhone({ endpoint: 'https://fcm.googleapis.com/a', keys: { p256dh: 'a b', auth: '' } }), null)
  assert.equal(cleanPhone(null), null)
})
