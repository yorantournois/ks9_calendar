import { fmt } from '../lib/dates.ts'
import { VERSIONS } from '../lib/version.ts'
import Sheet from './Sheet.tsx'

/** What was added in each version, newest first. */
export default function Versions({ close }: { close: () => void }) {
  return <Sheet title="What is new" close={close}>
    <ol className="versions">{VERSIONS.map(({ v, at, added }) => <li key={v}>
      <h3>v{v}<time dateTime={at}>{fmt(at.slice(0, 10), { day: 'numeric', month: 'short', year: 'numeric' })}, {at.slice(11)}</time></h3>
      <ul>{added.map(a => <li key={a}>{a}</li>)}</ul>
    </li>)}</ol>
  </Sheet>
}
