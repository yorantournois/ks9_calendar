import { PEOPLE } from '../lib/types.ts'

/** In the row of people to choose from: nobody else gets to see it. */
export const ONLY = 'only'
/**
 * Whether two things can be offered to go together: both for both of you, or both only for you. Something private is not
 * named where the other one could be looking along, and something shared would disappear for the other one.
 */
export const alike = (a: { only?: string | null }, b: { only?: string | null }) => (a.only ?? null) === (b.only ?? null)
/** The one who cannot see what is private to `me`. */
export const other = (me?: string | null) => PEOPLE.slice(0, 2).find(p => p.id !== me)?.name ?? 'The other one'
export const Lock = ({ label }: { label?: string }) => <svg className="lock" viewBox="0 0 24 24" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3" /></svg>
/** Where the name of a person would be. */
export default function Private() { return <span className="who only"><Lock />Only me</span> }
