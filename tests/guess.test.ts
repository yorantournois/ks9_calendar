import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates, guess, teach } from '../lib/guess.ts'
import { cleanCategory } from '../lib/validate.ts'

const c = (id: string, words: string) => ({ id, name: id, color: 'blue', words })
const cats = [c('cleaning', 'stofzuigen, stofzuiger, dweilen'), c('returns', 'Retour, terug sturen'), c('cooking', 'prep, sticky toffee'), c('errands', 'kopen')]
const pick = (t: string) => guess(t, cats)?.id ?? null
test('own words decide, and a return stays a return', () => {
  assert.equal(pick('retour stofzuiger'), 'returns')
  assert.equal(pick('Stofzuigen boven'), 'cleaning')
  assert.equal(pick('prep sticky toffee'), 'cooking')
  assert.equal(pick('Lamp kopen'), 'errands')
  assert.equal(pick('Schoenen terug sturen'), 'returns')
})
const by = (...names: string[]) => { const cs = names.map(n => ({ id: n, name: n, color: 'blue' })); return (t: string) => guess(t, cs)?.id ?? null }
test('knows a lot without any words of its own', () => {
  const p = by('Cleaning', 'Errands', 'Orders/returns', 'Cooking', 'House', 'Garden', 'Admin')
  const want: Record<string, string[]> = {
    Cooking: ['meal prep', 'Meal prep voor maandag', 'prep sticky toffee', 'Lasagne maken', 'tomatensoep maken', 'Deeg kneden', 'dinner with sauce', 'Avondeten koken'],
    Cleaning: ['stofzuigen boven', 'Badkamer schoonmaken', 'clean the oven', 'Ramen lappen', 'WC poetsen', 'vaatwasser uitruimen', 'was opvouwen'],
    Errands: ['stofzuiger kopen', 'melk halen', 'buy light bulbs', 'Ingredients for dinner kopen', 'naar de Gamma', 'cadeau kopen', 'Boodschappen doen', 'kookboek kopen'],
    'Orders/returns': ['retour stofzuiger', 'Zalando schoenen terugsturen', 'return shoes', 'pakketje ophalen', 'pannen retour', 'Nieuwe lamp bestellen'],
    House: ['Lamp ophangen', 'kraan repareren', 'paint the guest room', 'Loodgieter bellen', 'spouwmuurisolatie regelen'],
    Garden: ['heg snoeien', 'Gras maaien', 'prune the roses'],
    Admin: ['Belastingaangifte doen', 'factuur betalen', 'pay the gym invoice', 'verzekering opzeggen'],
  }
  for (const [id, titles] of Object.entries(want)) for (const t of titles) assert.equal(p(t), id, t)
  for (const t of ['prep', 'Bellen', 'xyz', 'prep the meeting']) assert.equal(p(t), null, t)
})
test('a theme without a category goes to one that is close, or to none', () => {
  assert.equal(by('Huishouden')('ramen lappen'), 'Huishouden')
  assert.equal(by('Huis')('heg snoeien'), 'Huis')
  assert.equal(by('Errands')('retour schoenen'), 'Errands')
  assert.equal(by('Work')('ramen lappen'), null)
  assert.equal(by('Returns', 'Errands')('brokken bestellen voor hond'), 'Errands')
  assert.equal(guess('pakketje ophalen', [{ id: 'a', name: 'Pets', color: 'blue', words: 'pakketje' }])?.id, 'a')
})
test('says what it was based on', () => assert.deepEqual(guess('Meal prep zondag', [{ id: 'c', name: 'Koken', color: 'blue' }])?.words, ['meal prep']))
test('only whole words count, whatever the capitals and accents', () => {
  assert.equal(pick('Preparaten bekijken'), null)
  assert.equal(pick('RETOUR: schoenen'), 'returns')
  assert.equal(guess('Creme halen', [c('x', 'crème')])?.id, 'x')
  assert.equal(guess('iets', [c('x', ' , ')]), null)
})
test('a word can be taught, and points to one category', () => {
  assert.deepEqual(candidates('Prep de sticky toffee 2'), ['prep', 'sticky', 'toffee'])
  const changed = teach('stofzuiger', 'errands', cats)
  assert.deepEqual(changed.map(x => [x.id, x.words]), [['cleaning', 'stofzuigen, dweilen'], ['errands', 'kopen, stofzuiger']])
  assert.deepEqual(teach('kopen', 'errands', cats), [])
  assert.equal(cleanCategory({ id: '00000000-0000-4000-8000-000000000001', name: 'x', words: ' a,, b\na ' }).words, 'a, b')
})
