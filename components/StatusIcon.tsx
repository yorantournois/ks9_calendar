import type { Status } from '../lib/types.ts'

/** Open: empty circle. In progress: half full. Blocked: no-entry circle. Scheduled: calendar. Closed: tick. */
const SHAPES: Record<Status | 'closed', React.ReactNode> = {
  open: <circle cx="12" cy="12" r="8.5" />,
  progress: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" /></>,
  blocked: <><circle cx="12" cy="12" r="8.5" /><path d="m6 6 12 12" /></>,
  scheduled: <path d="M4 6h16v14H4zM4 10.5h16M8.5 3.5V7M15.5 3.5V7" />,
  closed: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12.3 2.8 2.7L16 9.5" /></>,
}
export default function StatusIcon({ status }: { status: Status | 'closed' }) {
  return <svg className="sicon" viewBox="0 0 24 24" aria-hidden>{SHAPES[status]}</svg>
}
/** Behind the name of anything that repeats. It stays with the last word, so it never ends up alone on a line. */
export function Repeats() {
  return <span className="repeats">{'\u2060'}<svg viewBox="0 0 24 24" aria-hidden><path d="M4.500 11V9.500a3.500 3.500 0 0 1 3.500-3.500h11.500M16 2.500 19.500 6 16 9.500M19.500 13v1.500a3.500 3.500 0 0 1-3.500 3.500H4.500M8 21.500 4.500 18 8 14.500" /></svg><span className="vh"> repeats</span></span>
}
