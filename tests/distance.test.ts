import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dutch, fits, fromMaps, homeOf, locate, queries, road } from '../lib/distance.ts'
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
const hit = (lng: number, lat: number, confidence = 1) => json({ features: [{ geometry: { coordinates: [lng, lat] }, properties: { confidence } }] })

test('where a long link leads', () => {
  assert.deepEqual(fromMaps('https://www.google.com/maps/place/Caf%C3%A9+X,+Dam+1,+Amsterdam/@52.1,4.8,17z/data=!3m1!8m2!3d52.3731!4d4.8926'), { at: [4.8926, 52.3731], text: 'Café X, Dam 1, Amsterdam', near: [4.8, 52.1] })
  assert.deepEqual(fromMaps('https://maps.google.com/?q=52.5,5.1').at, [5.1, 52.5])
  assert.equal(fromMaps('https://maps.google.com/maps?q=Dam+1,+Amsterdam&ftid=x').text, 'Dam 1, Amsterdam')
  assert.equal(fromMaps('https://consent.google.com/m?continue=' + encodeURIComponent('https://www.google.com/maps/place/Dam+1/')).text, 'Dam 1')
  assert.deepEqual(fromMaps('https://evil.example/maps/place/Dam+1/@1.0,2.0'), { at: null, text: '', near: null })
})
test('the address before the name', () => {
  assert.deepEqual(queries('Café X, Dam 1, 1012 JS Amsterdam'), ['Dam 1, 1012 JS Amsterdam', 'Café X, Dam 1, 1012 JS Amsterdam', '1012 JS Amsterdam', 'Amsterdam'])
  assert.deepEqual(queries('Dam 1, Amsterdam'), ['Dam 1, Amsterdam']); assert.deepEqual(queries('IKEA Utrecht'), ['IKEA Utrecht'])
})
test('a short link, an address, and nowhere', async () => {
  const seen: string[] = [], call = (async (u: any) => { seen.push(String(u)); return String(u).startsWith('https://maps.app.goo.gl') ? new Response(null, { status: 302, headers: { location: 'https://www.google.com/maps/place/Caf%C3%A9+X,+Dam+1,+Amsterdam/data=!4m2' } }) : hit(4.9, 52.3) }) as typeof fetch
  assert.deepEqual(await locate('Dinner https://maps.app.goo.gl/abc', { key: 'k', call }), [4.9, 52.3]); assert.equal(seen.length, 2); assert.equal(new URL(seen[1]).searchParams.get('text'), 'Dam 1, Amsterdam')
  seen.length = 0; assert.equal(await locate('https://evil.example/x', { key: 'k', call: (async (u: any) => { seen.push(String(u)); return hit(0, 0) }) as typeof fetch }), null); assert.ok(seen.every(s => s.startsWith('https://api.heigit.org/')))
  assert.equal(await locate('Nowhere', { key: 'k', call: (async () => hit(1, 2, 0.3)) as typeof fetch }), null)
  await assert.rejects(locate('Dam 1', { key: 'k', call: (async () => json({}, 403)) as typeof fetch }), /^Error: search answered 403$/)
})
test('km by road', async () => {
  assert.equal(await road([1, 2], [3, 4], { key: 'k', call: (async (_: any, o: any) => { assert.deepEqual(JSON.parse(o.body).coordinates, [[1, 2], [3, 4]]); return json({ routes: [{ summary: { distance: 20345 } }] }) }) as typeof fetch }), 20.3)
  let n = 0; assert.equal(await road([1, 2], [3, 4], { key: 'k', call: (async () => (n++ ? json({ routes: [{ summary: { distance: 5000 } }] }) : json({}, 404))) as typeof fetch }), 5)
  assert.equal(homeOf([{ name: 'Vet', place: 'x' }, { name: 'Home', place: 'Street 1' }]), 'Street 1'); assert.equal(homeOf([]), '')
})
test('an address in the Netherlands is not looked up abroad', async () => {
  assert.deepEqual(dutch("''t Huis, Laan 1, 1234 AB Dorp aan de Beek'"), { digits: '1234', code: '1234 AB', town: 'Dorp aan de Beek' }); assert.equal(dutch('Dam 1, Amsterdam'), null)
  const f = (p: any) => ({ geometry: { coordinates: [5, 52] }, properties: p }), a = 'Kon. Laan 9, 1234 AB Dorp'
  assert.equal(fits(f({ country_a: 'SWE', postalcode: '1234', confidence: 1 }), a), false); assert.equal(fits(f({ country_a: 'NLD', postalcode: '9999', locality: 'Elders', confidence: 1 }), a), false)
  assert.equal(fits(f({ country_a: 'NLD', postalcode: '1234AB' }), a), true); assert.equal(fits(f({ country_a: 'NLD', locality: 'Dorp', confidence: 0.4 }), a), true)
  const seen: string[] = []
  assert.deepEqual(await locate(a, { key: 'k', call: (async (u: any) => { const q = new URL(u).searchParams; assert.equal(q.get('boundary.country'), 'NLD'); seen.push(q.get('text')!); return json({ features: seen.length < 3 ? [f({ country_a: 'NLD', locality: 'Elders' })] : [f({ country_a: 'NLD', name: 'Dorp' })] }) }) as typeof fetch }), [5, 52])
  assert.deepEqual(seen, [a, '1234 AB Dorp', 'Dorp'])
})
test('too far to be a drive', async () => { assert.equal(await road([1, 2], [3, 4], { key: 'k', call: (async () => json({ routes: [{ summary: { distance: 1356600 } }] })) as typeof fetch }), null) })
