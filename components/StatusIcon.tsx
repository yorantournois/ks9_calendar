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
