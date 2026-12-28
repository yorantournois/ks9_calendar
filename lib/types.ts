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
export type Done = { itemId: string; key: string; at: string }
export type Data = { items: Item[]; categories: Tag[]; people: Tag[]; done: Done[] }
