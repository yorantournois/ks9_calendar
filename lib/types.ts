export type Repeat = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'yearly'
/**
 * A "prior": a linked to-do that must happen some time before its parent, such as "Charge the car" 24 hours ahead.
 * Counted in hours it has a clock time; counted in days it is for the whole day. No personId means: same as the parent.
 */
export type Lead = { id: string; text: string; amount: number; unit: 'hours' | 'days'; personId: string | null }
export type Item = {
  id: string
  kind: 'event' | 'todo'
  title: string
  notes: string
  /** Only to-dos have a category. */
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
/** key identifies what was ticked: '' (undated), 'DATE' or 'DATE|PRIOR' for a prior. */
/** The two people who live here. Fixed on purpose: there is no way to add others. */
export const PEOPLE: Tag[] = [
  { id: '5e000000-0000-4000-8000-000000000001', name: 'Su', color: 'teal' },
  { id: '5e000000-0000-4000-8000-000000000002', name: 'Yoran', color: 'orange' },
]
export type Done = { itemId: string; key: string; at: string }
export type Data = { items: Item[]; categories: Tag[]; people: Tag[]; done: Done[] }
