import { PEOPLE, type Item } from './types.ts'

/** One day on which the municipality collects something. key says which, because the ids in the feed change with every download. */
export type Pickup = { key: string; date: string; what: string }

/** Reads the days out of an iCalendar file. Only whole days with a name count; anything else in it is skipped. */
export function parsePickups(ics: string): Pickup[] {
  const found = new Map<string, Pickup>()
  // Long lines are continued on the next one, after a space.
  for (const block of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1)) {
    const own = block.split('BEGIN:VALARM')[0]
    const day = own.match(/^DTSTART[^:\r\n]*:(\d{4})(\d\d)(\d\d)/m), name = own.match(/^SUMMARY[^:\r\n]*:(.*)$/m)
    const what = name?.[1].replace(/\\n/gi, ' ').replace(/\\(.)/g, '$1').trim().slice(0, 120)
    if (!day || !what) continue
    const date = day.slice(1).join('-')
    found.set(`${date} ${what}`, { key: `${date} ${what}`, date, what })
  }
  return [...found.values()].sort((a, b) => a.key.localeCompare(b.key))
}
const NAMES: [RegExp, string][] = [
  [/^gf/i, 'food and garden waste'], [/papier/i, 'paper and cardboard'], [/rest.*pmd/i, 'rest and plastic'], [/kerstbo/i, 'Christmas trees'],
  [/pmd|plastic/i, 'plastic'], [/rest/i, 'rest waste'],
]
/** An external event on the day itself, with a prior for Yoran to take it outside: 4 hours before the day starts, so at 20:00. */
export function pickupItem(p: Pickup, id: string): Item {
  const what = NAMES.find(([r]) => r.test(p.what))?.[1] ?? p.what
  return {
    id, kind: 'event', title: `Waste collection: ${what}`, notes: '', place: '', extras: [], categoryId: null, personId: null, date: p.date, endDate: null, time: null, endTime: null, repeat: 'none',
    leads: [{ id: 'out', text: `Take out the trash: ${what}`, amount: 4, unit: 'hours', personId: PEOPLE[1].id }], skips: [], follows: [], awaiting: null, deadline: false, startDate: null, status: 'open', synced: true,
  }
}
