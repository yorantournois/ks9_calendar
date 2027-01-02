import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readCar, toCar } from '../lib/pleos.ts'
const at = '2027-01-02T16:20:00Z', B = { charge: { stateOfCharge: 63 }, timestamp: at }, P = { distanceToEmpties: [{ type: 'ICE', value: '9' }, { type: 'EV', value: '241', unit: 'km' }], batteries: [{ type: 'main', remainRatio: 62 }], timestamp: at }
const server = (answers: Record<string, [number, unknown]>, seen: any[] = []) => (async (url: any, o: any) => { const k = String(url).split('/').at(-1)!; seen.push([o.method, String(url), o.headers, o.body]); const [s, b] = answers[k]; return new Response(JSON.stringify(b), { status: s }) }) as typeof fetch
const ok = { 'personal-token': [200, { data: { accessToken: 'T' } }], consent: [200, { data: { vehicles: [{ vin: 'VIN1' }] } }], batteries: [200, { data: B }], powertrains: [200, { data: P }] } as Record<string, [number, unknown]>

test('reads the battery and how far it goes', async () => {
  const seen: any[] = []
  assert.deepEqual(await readCar('a', 'b', server(ok, seen)), { percent: 63, range: 241, at: '2027-01-02T16:20:00.000Z' })
  assert.deepEqual(seen.map(s => s[0]), ['POST', 'GET', 'GET', 'GET']); assert.equal(seen[1][2].Authorization, 'Bearer T'); assert.ok(seen.every(s => s[2].Brand === 'kia'))
})
test('the other battery field, miles, and something missing', () => {
  assert.equal(toCar({ timestamp: at }, P)?.percent, 62)
  assert.equal(toCar(B, { distanceToEmpties: [{ type: 'EV', value: 100, unit: 'mile' }] })?.range, 161)
  for (const [b, p] of [[B, {}], [null, null], [{ charge: B.charge }, { ...P, timestamp: 'x' }]]) assert.equal(toCar(b, p), null)
})
test('says what went wrong, without the number of the car', async () => {
  await assert.rejects(readCar('a', 'b', server({ ...ok, 'personal-token': [400, { meta: { code: 40001 } }] })), /personal-token answered 400 \(40001\)/)
  await assert.rejects(readCar('a', 'b', server({ ...ok, consent: [200, { data: { vehicles: [] } }] })), /no car behind it/)
  await assert.rejects(readCar('a', 'b', server({ ...ok, batteries: [403, { error: { code: 403 } }] })), (e: Error) => e.message === 'batteries answered 403 (403)')
  await assert.rejects(readCar('a', 'b', server({ ...ok, powertrains: [200, { data: {} }] })), (e: Error) => /left something out: .*"soc":63/.test(e.message) && !e.message.includes('VIN1'))
})
test('codes with spaces, or in each other’s place', async () => {
  const tries: any[] = [], pick = (good: string) => (async (url: any, o: any) => { if (!String(url).endsWith('personal-token')) return server(ok)(url, o); const b = JSON.parse(o.body); tries.push(b); return new Response(JSON.stringify(b.clientId === good ? { data: { accessToken: 'T' } } : { error: { code: 4002, details: [{ field: 'clientId', issue: 'secret stuff' }] } }), { status: b.clientId === good ? 200 : 400 }) }) as typeof fetch
  assert.equal((await readCar(' "id"\n', 'sec\u200Bret ', pick('id'))).percent, 63); assert.deepEqual(tries, [{ clientId: 'id', clientSecret: 'secret' }])
  assert.equal((await readCar('secret', 'id', pick('id'))).percent, 63)
  await assert.rejects(readCar('abc', 'de***', pick('id')), (e: Error) => e.message === 'personal-token answered 400 (4002) about clientId; the id has 3 characters, the secret 5 characters, partly hidden')
})
test('a car that leaves out its range, or calls it invalid', () => {
  const bad = { distanceToEmpties: [{ type: 'invalid', value: 'invalid', unit: 'invalid' }], timestamp: at }, b = (batteryCapacity: unknown) => ({ charge: { stateOfCharge: 50, batteryCapacity }, timestamp: at })
  assert.deepEqual(toCar(b(64000), bad), { percent: 50, range: 178, at: '2027-01-02T16:20:00.000Z', guess: true })
  assert.equal(toCar(b(39.2), { timestamp: at })?.range, 109); assert.equal(toCar(b(0), bad), null); assert.equal(toCar(b(null), bad), null)
  assert.equal(toCar(b(64000), { distanceToEmpties: [{ type: 'invalid', value: '180', unit: 'km' }] })?.range, 180)
  assert.equal(toCar({ charge: { stateOfCharge: null }, timestamp: at }, P)?.percent, 62)
})
