import assert from 'node:assert/strict'
import { test } from 'node:test'
import { place, spotText, toSpot } from '../lib/place.ts'

test('a location becomes a label and a safe link', () => {
  assert.equal(place('  '), null)
  assert.deepEqual(place('Dam 1, Amsterdam'), { label: 'Dam 1, Amsterdam', url: 'https://www.google.com/maps/search/?api=1&query=Dam%201%2C%20Amsterdam' })
  assert.deepEqual(place('IKEA Utrecht https://maps.app.goo.gl/abc123'), { label: 'IKEA Utrecht', url: 'https://maps.app.goo.gl/abc123' })
  assert.equal(place('https://maps.app.goo.gl/abc123')?.label, '')
  assert.equal(place('https://www.google.com/maps/place/Caf%C3%A9+de+Zwart/@52.3,4.8,17z')?.label, 'Café de Zwart')
  assert.equal(place('https://www.restaurant.nl/route')?.label, 'restaurant.nl')
  assert.ok(place('javascript:alert(1)')!.url.startsWith('https://www.google.com/maps/'))
})

test('a favourite fills in its name with the address or link', () => {
  assert.equal(spotText({ name: 'Vet', place: 'Kerkstraat 3, Utrecht' }), 'Vet, Kerkstraat 3, Utrecht')
  assert.equal(place(spotText({ name: 'Vet', place: 'https://maps.app.goo.gl/x' }))?.label, 'Vet')
  assert.equal(spotText({ name: 'IKEA', place: '' }), 'IKEA')
})
test('a location splits into a name and an address', () => {
  assert.deepEqual(toSpot('Vet, Kerkstraat 3, Utrecht'), { name: 'Vet', place: 'Kerkstraat 3, Utrecht' })
  assert.deepEqual(toSpot('Kerkstraat 3, Utrecht'), { name: '', place: 'Kerkstraat 3, Utrecht' })
  assert.deepEqual(toSpot('Vet https://maps.app.goo.gl/x'), { name: 'Vet', place: 'https://maps.app.goo.gl/x' })
  assert.deepEqual(toSpot('https://maps.app.goo.gl/x'), { name: '', place: 'https://maps.app.goo.gl/x' })
  assert.deepEqual(toSpot('IKEA'), { name: 'IKEA', place: '' })
})
