import { TYPE_NAMES, type EventType, type Status } from '../lib/types.ts'

/** Open: empty circle. In progress: half full. Blocked: no-entry circle. Scheduled: calendar. Closed: tick. Skipped: a jump over a dot. */
const SHAPES: Record<Status | 'closed' | 'skipped', React.ReactNode> = {
  open: <circle cx="12" cy="12" r="8.5" />,
  progress: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" /></>,
  blocked: <><circle cx="12" cy="12" r="8.5" /><path d="m6 6 12 12" /></>,
  scheduled: <path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7" />,
  skipped: <><path d="M4 14a8.500 8.500 0 0 1 15.500-3.500" /><path d="M20 5v6h-6" /><path d="M12 17.500h.01" /></>,
  closed: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12.3 2.8 2.7L16 9.5" /></>,
}
export default function StatusIcon({ status }: { status: Status | 'closed' | 'skipped' }) {
  return <svg className="sicon" viewBox="0 0 24 24" aria-hidden>{SHAPES[status]}</svg>
}
/** Behind the name of anything that repeats. It stays with the last word, so it never ends up alone on a line. */
export function Repeats() {
  return <span className="repeats">{'\u2060'}<svg viewBox="0 0 24 24" aria-hidden><path d="M4.500 11V9.500a3.500 3.500 0 0 1 3.500-3.500h11.500M16 2.500 19.500 6 16 9.500M19.500 13v1.500a3.500 3.500 0 0 1-3.500 3.500H4.500M8 21.500 4.500 18 8 14.500" /></svg><span className="vh"> repeats</span></span>
}
const TYPES: Record<EventType, React.ReactNode> = {
  birthday: <path d="M4 20h16v-8H4zM4 15.500c2.700 2 5.300 2 8 0s5.300-2 8 0M12 12V8.500M12 5.500V4" />,
  holiday: <path d="M4 8h16v11H4zM9 8V5h6v3M9 8v11M15 8v11" />,
}
/** In front of the name of a birthday (a cake) or a trip (a suitcase). */
export function TypeIcon({ type }: { type: EventType }) {
  return <><svg className="sicon typeicon" viewBox="0 0 24 24" aria-hidden>{TYPES[type]}</svg><span className="vh">{TYPE_NAMES[type]}: </span></>
}
/** In front of the name of a prior: an arrow up to a line, as it has to happen before something else. */
export const PriorIcon = () => <><svg className="sicon typeicon prioricon" viewBox="0 0 24 24" aria-hidden><path d="M3.500 12h12M10.500 6.500 16 12l-5.500 5.500M20.500 5v14" /></svg><span className="vh">prior: </span></>
/** In front of the name of a bundle: a box. */
export const BundleIcon = () => <><svg className="sicon typeicon" viewBox="0 0 24 24" aria-hidden><path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" /></svg><span className="vh">bundle: </span></>
