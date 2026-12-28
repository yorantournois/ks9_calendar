export type Repeat = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'
/** A step to do some days before an event, such as "Buy a present" 7 days ahead. */
export type Lead = { days: number; text: string }
export type Item = {
  id: string
  kind: 'event' | 'todo'
  title: string
  notes: string
  categoryId: string | null
  personId: string | null
  date: string | null
  endDate: string | null
  time: string | null
  endTime: string | null
  repeat: Repeat
  leads: Lead[]
  skips: string[]
}
export type Tag = { id: string; name: string; color: string }
/** key identifies what was ticked: '' (undated), 'DATE' or 'DATE|DAYS' for a lead-up step. */
/** The two people who live here. Fixed on purpose: there is no way to add others. */
export const PEOPLE: Tag[] = [
  { id: '5e000000-0000-4000-8000-000000000001', name: 'Su', color: 'teal' },
  { id: '5e000000-0000-4000-8000-000000000002', name: 'Yoran', color: 'orange' },
]
export type Done = { itemId: string; key: string; at: string }
export type Data = { items: Item[]; categories: Tag[]; people: Tag[]; done: Done[] }
