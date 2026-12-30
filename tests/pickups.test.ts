import assert from 'node:assert/strict'
import { test } from 'node:test'
import { leadMoment } from '../lib/occurrences.ts'
import { parsePickups, pickupItem } from '../lib/pickups.ts'
import { cleanItem } from '../lib/validate.ts'

const ev = (day: string, name: string) => `BEGIN:VEVENT\r\nUID:${Math.random()}\r\nDTSTART;VALUE=DATE:${day}\r\nSUMMARY:${name}\r\nBEGIN:VALARM\r\nDESCRIPTION:x\r\nSUMMARY:no\r\nEND:VALARM\r\nEND:VEVENT\r\n`
test('reads the pick-up days, in order and once', () => {
  const p = parsePickups('BEGIN:VCALENDAR\r\n' + ev('20270119', 'Papier en\r\n  karton') + ev('20270108', 'GFE+T (etensresten\\, tuin)') + ev('20270108', 'GFE+T (etensresten\\, tuin)') + 'BEGIN:VEVENT\r\nSUMMARY:no day\r\nEND:VEVENT\r\nEND:VCALENDAR')
  assert.deepEqual(p.map(x => [x.date, x.what]), [['2027-01-08', 'GFE+T (etensresten, tuin)'], ['2027-01-19', 'Papier en karton']])
  assert.deepEqual(parsePickups('<html>'), [])
})
test('becomes an event with a prior 4 hours before that day starts', () => {
  const id = '00000000-0000-4000-8000-000000000001', of = (what: string) => cleanItem(pickupItem({ key: '', date: '2027-01-08', what }, id))
  assert.equal(of('Rest+pmd: samen in een kliko').title, 'Waste collection: rest and plastic')
  assert.equal(of('GFE+T (x)').leads[0].text, 'Take out the trash: food and garden waste')
  assert.equal(of('Glas').title, 'Waste collection: Glas')
  assert.deepEqual(leadMoment('2027-01-08', null, of('Glas').leads[0]), { day: '2027-01-07', time: '20:00' })
})
