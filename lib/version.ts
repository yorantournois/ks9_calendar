/**
 * Every shipment, newest first, with the time it went live (Dutch time). The first one is the version at the bottom of
 * Home; tapping that shows this list. With each push to main, add one on top and raise the last number. The first number
 * only goes up (and the last one back to 0) when Yoran calls it a new version; that one also gets its own branch.
 */
export const VERSIONS: { v: string; at: string; added: string[] }[] = [
  { v: '3.0', at: '2026-12-30T09:53', added: ['Trips, with a tab of their own: a timeline, with all the tickets behind each line', 'Travel, stays and activities, each with their own time zone', 'A question mark in the timeline for what is still open: how to get to the airport or the hotel, how to get home, where to sleep', 'Show only flights, trains, taxis and so on under Travel', 'Pick the days of a stay, flight or activity in a calendar that shows what else is on the trip', 'Pick your own dates for the to-dos before a trip while adding it', 'A Holiday checklist that goes with every trip, and is unticked by itself after one', 'The timeline shows where you are now during a trip, with how long until the next thing', 'Shuttle or pickup as a way to travel, with a to-do to send them your flight number', 'Ideas: places to stay and things to do that you are not sure of yet; lock one in and it moves to the timeline', 'One page of notes, links and files per trip, under Ideas', 'Other: papers for the whole trip, like the insurance', 'Before you go: a new trip starts with the usual to-dos, from research to a final check, with checklists and a reminder before you leave', 'The app opens without internet, with the tickets and documents of your coming trips', 'A trip stays for 30 days after it, with its files', 'The bar at the bottom scrolls sideways'] },
  { v: '2.10', at: '2026-12-30T09:51', added: ['Repeating to-dos can count from the day you do them, so being late does not shorten the time to the next one'] },
  { v: '2.9', at: '2026-12-29T21:44', added: ['Search everything, at the top of Home', 'Priors can do what to-dos can: a deadline, start and time, category, status, details and notes', 'Priors have their own cards on the Board', 'Upcoming deadlines on Home include those of priors', 'Reminders: one per event, to-do or prior, so many minutes, hours or days before', 'Settings, at the top of Home: notifications for this phone, whose phone it is, and your usual reminder'] },
  { v: '2.8', at: '2026-12-29T20:13', added: ['Holiday is now called Trip', 'The Paste link button is gone, as it did not work on phones; paste a link into the location itself'] },
  { v: '2.7', at: '2026-12-29T17:50', added: ['Skip one time of something that repeats, from that to-do or event itself', 'Repeats go on forever, or until a date you choose'] },
  { v: '2.6', at: '2026-12-29T17:06', added: ['Tap the version number to see what was added, per version'] },
  { v: '2.5', at: '2026-12-29T16:52', added: ['Bundles: do several to-dos as one task and tick them off together', 'New to-dos get a category by themselves, from a built-in word list and your own words', 'A button to sort the to-dos without a category', 'Version number at the bottom of Home'] },
  { v: '2.4', at: '2026-12-29T16:22', added: ['Assign things to both of you, also in the filters'] },
  { v: '2.3', at: '2026-12-29T15:45', added: ['Turn an event into a to-do, or the other way around'] },
  { v: '2.2', at: '2026-12-29T15:39', added: ['Done things disappear from Home and the Calendar, with an Undo button', 'Edit items in a list', 'Remove items from a list instead of ticking them'] },
  { v: '2.1', at: '2026-12-29T12:02', added: ['Birthdays: every year, with a separate day for the celebration', 'Holidays as their own kind of event', 'Take out the trash moved to 20:00 the evening before'] },
  { v: '2.0', at: '2026-12-29T10:51', added: ['Trash pick-up days from the municipality, synced every night', 'Take out the trash as a prior for every pick-up', 'A symbol for everything that repeats', 'Favourite places in a popup', 'Details save with just one field filled in'] },
  { v: '1.2', at: '2026-12-29T10:11', added: ['Details: booking numbers, codes, photos and PDFs', 'Favourite places', 'Locations on priors'] },
  { v: '1.1', at: '2026-12-29T10:04', added: ['Locations that open in Google Maps', 'Clearer selected tab'] },
  { v: '1.0', at: '2026-12-29T09:49', added: ['Posteriors: what comes after a to-do or event, also in a chain', 'Link lists while adding something new'] },
  { v: '0.1', at: '2026-12-29T08:15', added: ['Start dates and deadlines', 'Statuses, with symbols', 'The Board tab'] },
  { v: '0.0', at: '2026-12-28T22:52', added: ['Home, Calendar and To-do, shared with one password', 'Categories and filters, with a Home filter per phone', 'Priors, with or without a date', 'Repeating, in any pattern, and skipping dates', 'Lists and checklists', 'Upcoming events, and Completed for 7 days'] },
]
export const VERSION = VERSIONS[0].v
