import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candidates, guess, teach } from '../lib/guess.ts'
import { cleanCategory } from '../lib/validate.ts'

const c = (id: string, words: string) => ({ id, name: id, color: 'blue', words })
const cats = [c('cleaning', 'stofzuigen, stofzuiger, dweilen'), c('returns', 'Retour, terug sturen'), c('cooking', 'prep, sticky toffee'), c('errands', 'kopen')]
const pick = (t: string) => guess(t, cats)?.id ?? null
test('the first word in the name decides', () => {
  assert.equal(pick('retour stofzuiger'), 'returns')
  assert.equal(pick('Stofzuigen boven'), 'cleaning')
  assert.equal(pick('prep sticky toffee'), 'cooking')
  assert.equal(pick('Lamp kopen'), 'errands')
  assert.equal(pick('Schoenen terug sturen'), 'returns')
})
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
