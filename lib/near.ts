/** From how many minutes before its time something counts as soon. */
const SOON = 60
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const long = (n: number) => { const h = Math.floor(n / 60); return n < 60 ? `${n} min` : n < 180 && n % 60 >= 30 ? `${h}.5 h` : `${h} h` }

/** Something of today: almost time, or for what can be ticked, past its time. null when there is nothing to say. */
export function nearness(time: string, clock: string, todo: boolean): { kind: 'soon' | 'late'; text: string } | null {
  const left = minutes(time) - minutes(clock)
  if (left < 0) return todo ? { kind: 'late', text: `${long(-left)} late` } : null
  return left > SOON ? null : { kind: 'soon', text: left ? `in ${long(left)}` : 'now' }
}
