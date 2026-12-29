import assert from 'node:assert/strict'
import { test } from 'node:test'
import { place } from '../lib/place.ts'

test('a location becomes a label and a safe link', () => {
  assert.equal(place('  '), null)
  assert.deepEqual(place('Dam 1, Amsterdam'), { label: 'Dam 1, Amsterdam', url: 'https://www.google.com/maps/search/?api=1&query=Dam%201%2C%20Amsterdam' })
  assert.deepEqual(place('IKEA Utrecht https://maps.app.goo.gl/abc123'), { label: 'IKEA Utrecht', url: 'https://maps.app.goo.gl/abc123' })
  assert.equal(place('https://maps.app.goo.gl/abc123')?.label, 'Google Maps')
  assert.equal(place('https://www.google.com/maps/place/Caf%C3%A9+de+Zwart/@52.3,4.8,17z')?.label, 'Café de Zwart')
  assert.equal(place('https://www.restaurant.nl/route')?.label, 'restaurant.nl')
  assert.ok(place('javascript:alert(1)')!.url.startsWith('https://www.google.com/maps/'))
})
