import type { LogDay } from './log.ts'
/** 'none', a preset, or a custom pattern such as 'every:6:weeks' or 'every:2:weeks:1,4' (Mondays and Thursdays). See lib/repeat.ts. */
export type Repeat = string
/**
 * A "prior": a linked to-do that must happen some time before its parent, such as "Charge the car" 24 hours ahead.
 * 'none' has no date and only comes first. Counted in hours it has a clock time; counted in days it is for the whole day. No personId means: same as the parent.
 * place is only there when it has a location of its own.
 */
/**
 * A prior: a to-do that belongs before its parent, and counts back from it. It can do what any to-do can, but repeat.
 * deadline: it can be done any time up to that day, instead of on it. run: how many days before the deadline it starts.
 * time: only with days, as hours bring their own. categoryId: without one it goes along with its parent.
 */
export type Lead = {
  id: string; text: string; amount: number; unit: 'hours' | 'days' | 'none'; personId: string | null; place?: string
  deadline?: true; run?: number; time?: string; categoryId?: string; status?: Status; notes?: string; extras?: Extra[]; remind?: number
  /** Of a trip only, instead of remind: this many minutes before the first journey leaves, whenever that turns out to be. */
  travel?: number
}
export type Kind = 'event' | 'todo'
/** What sort of event it is; without one it is a regular event. A birthday always comes back every year, a holiday never does.
 * People see a holiday as a trip; the old name stays in the data, so that earlier versions keep working. */
export type EventType = 'birthday' | 'holiday'
export const TYPE_NAMES: Record<EventType, string> = { birthday: 'birthday', holiday: 'trip' }
/** Something to have at hand, under "Details": a text such as a booking number, or a file. The id of a file is also its name in storage. */
export type Extra = { id: string; label: string; text: string; file: { type: string; size: number } | null }
/**
 * A "posterior": a to-do or event that starts once its parent is done (a to-do ticked, an event over). 'ask' means the
 * details are picked at that moment. hours and days count from when the parent was done. No personId: same as the parent.
 * since: the day it was added, so earlier turns of a repeating event do not start it. rest: what an existing item brought along.
 */
export type Follow = {
  id: string; kind: Kind; text: string; personId: string | null; when: 'ask' | 'hours' | 'days' | 'none'; amount: number; since: string
  rest?: { notes: string; place: string; extras?: Extra[]; type?: EventType | null; categoryId: string | null; leads: Lead[]; follows: Follow[] }
}
/** Where an open to-do stands. Closed is not one of these: that is simply being ticked. Events do not use it. */
export type Status = 'open' | 'progress' | 'blocked' | 'scheduled'
export const STATUSES: { id: Status; name: string }[] = [
  { id: 'open', name: 'Open' }, { id: 'progress', name: 'In progress' }, { id: 'blocked', name: 'Blocked' }, { id: 'scheduled', name: 'Scheduled' },
]
export type Item = {
  id: string
  kind: 'event' | 'todo'
  title: string
  notes: string
  /** An address, a name or a link, as it was typed; see lib/place.ts. */
  place: string
  extras: Extra[]
  /** Minutes before, see lib/remind.ts; null for no reminder. */
  remind?: number | null
  /** Only to-dos have a category. */
  categoryId: string | null
  personId: string | null
  /** Who is the only one that can see it; without one it is for both. The server never sends it to the other one. */
  only?: string | null
  /** How to get to its location. */
  going?: Going | null
  /** The project this is in, and its place there. Birthdays, parties and trips are not in one. */
  projectId?: string | null; projectSort?: number | null
  /** The day of an event or to-do. When `deadline` is set, the day it must be finished. */
  date: string | null
  endDate: string | null
  time: string | null
  endTime: string | null
  repeat: Repeat
  leads: Lead[]
  skips: string[]
  /** The last day a repeat can fall on; without it a repeat goes on forever. */
  until?: string | null
  /** Repeating to-dos only: when ticked late, the next turn counts from the day it was done. See lib/late.ts. */
  restart?: boolean
  /** Repeating to-dos only: turns on the days of a trip are skipped. See lib/pause.ts. */
  pause?: boolean
  /** To-dos only: the date is a deadline, with possibly a day to start before it. */
  /** What comes after this, waiting inside it until it is done. */
  follows: Follow[]
  /** A posterior whose turn has come, but whose details still have to be picked: what it will be then. */
  awaiting: Kind | null
  deadline: boolean
  startDate: string | null
  status: Status
  type?: EventType | null
  /** Trips only: the travel, stays and activities. */
  plans?: Plan[]
  /** The birthday that this event celebrates. */
  partyOf?: string | null
  /** The bundle this to-do is in. Only the bundle and unbundle actions change it. */
  bundleId?: string | null
  /** Came in from the calendar of the municipality; see lib/sync.ts. */
  synced?: boolean
}
export type Tag = { id: string; name: string; color: string }
/** words, with commas in between, pick this category for a new to-do; see lib/guess.ts. */
export type Category = Tag & { words?: string }
/** key identifies what was ticked: '' (undated), 'DATE' or 'DATE|PRIOR' for a prior ('|PRIOR' when the parent has no date). */
/** The two people who live here, and the two of them together. Fixed on purpose: there is no way to add others. */
export const PEOPLE: Tag[] = [
  { id: '5e000000-0000-4000-8000-000000000001', name: 'Su', color: 'teal' },
  { id: '5e000000-0000-4000-8000-000000000002', name: 'Yoran', color: 'orange' },
  { id: '5e000000-0000-4000-8000-000000000003', name: 'Both', color: 'both' },
]
export const BOTH = PEOPLE[2].id
/** Whether something assigned to `id` belongs in the view of `who`: what is for both is in everyone's. No `who` shows everything. */
export const isFor = (id: string | null, who: string) => !who || id === who || id === BOTH
/** skipped: it is out of the way like something that was done, but nobody did it. */
export type Done = { itemId: string; key: string; at: string; skipped?: boolean }
/** How something came to be out of the way; '' while it is still open. */
export type End = '' | 'closed' | 'skipped'
/** late: added after the list was closed, so it is meant for next time. */
export type ListEntry = { id: string; text: string; checked: boolean; late: boolean }
/** A list empties once it is dealt with, like groceries. A checklist keeps its items and is unticked for the next time, like packing. */
export type ListKind = 'list' | 'checklist'
/**
 * own: someone chose the order of the items.
 * A plain list, loose or linked to an item or to one of its priors.
 * Ticking what it is linked to closes it. It stays visible until the day ends; then a list of a repeating item is
 * emptied for the next turn, and any other list is removed. A checklist is only unticked, and let go of a one-time item. Unticking before that opens it again.
 */
export type List = { id: string; name: string; kind: ListKind; itemId: string | null; leadId: string | null; closedKey: string | null; entries: ListEntry[]; own?: boolean; only?: string | null }
/** A favourite place, to pick as a location. place is an address or a link, or empty when the name alone finds it. */
export type Spot = { id: string; name: string; place: string }
export type Going = 'car' | 'taxi' | 'train' | 'other'
export const GOING: { id: Going; name: string }[] = [{ id: 'car', name: 'Car' }, { id: 'taxi', name: 'Taxi' }, { id: 'train', name: 'Train' }, { id: 'other', name: 'Other' }]
/** The car, as it last told how it is: how full the battery is and how many km that is good for. */
export type Car = { percent: number; range: number; at: string; /** The range is worked out, as the car did not say. */ guess?: boolean }
/** Something with many steps, always for both of you. Its to-dos are to-dos like any other; what is added to it gets its category. */
export type Project = { id: string; name: string; categoryId: string | null; /** The day it should be ready. */ until?: string | null; /** When it was finished and put away. */ finished?: string | null }
/** noIdeas: beginnings of names, in small letters, that should not be suggested as a project. */
export type Data = { car?: Car; /** How many km it is to an item, one way. */ drives?: Record<string, number>; noIdeas?: string[]; projects?: Project[]; places: Spot[]; items: Item[]; categories: Category[]; people: Tag[]; done: Done[]; lists: List[]; yesterday?: LogDay; me?: string | null; prefs?: Record<string, unknown> }

/** 'other' is for papers, like the insurance: it belongs to the whole trip, so its date means nothing. */
export type PlanKind = 'travel' | 'stay' | 'activity' | 'other'
/**
 * Part of a trip. Every time is what the clock shows in its own zone: a flight leaves in one and can land in another.
 * endDate is the arrival or the check-out, when that is not on the first day. No personId means everyone on the trip.
 */
export type Plan = {
  id: string; kind: PlanKind; title: string; date: string; time: string | null; zone: string
  endDate: string | null; endTime: string | null; endZone: string
  place: string; toPlace: string; notes: string; personId: string | null; extras: Extra[]
  /** Travel only. */
  leg?: Leg | null
  /** The gap it was made for, as the plans on both sides of it; see lib/route.ts. */
  step?: string
  /** Something you might do, not decided yet: its dates mean nothing until it is locked in. */
  idea?: true
}
export const LEG_KINDS = ['flight', 'train', 'taxi', 'shuttle', 'car', 'bus', 'ferry', 'walk', 'other'] as const
/** Door to door: no number, gate or seat, and nothing to connect to. */
export const isRide = (by?: Leg['by']) => by === 'taxi' || by === 'shuttle' || by === 'car' || by === 'walk'
/** from and to are airport codes for a flight, else names of stations or places. spot is the gate or platform. checkIn is on the clock where you leave. */
export type Leg = { by: typeof LEG_KINDS[number]; number: string; from: string; to: string; checkIn: string | null; terminal: string; spot: string; toTerminal: string; seat: string }
