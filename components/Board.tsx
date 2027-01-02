'use client'
import { useEffect, useRef, useState } from 'react'
import { addDays, relative } from '../lib/dates.ts'
import { bundleOf, openParts } from '../lib/bundle.ts'
import { currentTurn, leadMoment, line } from '../lib/occurrences.ts'
import { isFor, STATUSES, type Data, type Item, type Lead, type Status } from '../lib/types.ts'
import { DAY, KEEP_DAYS } from '../lib/wipe.ts'
import useFilters, { passesBundle, passesPrior, Switch, type Filter } from './Filters.tsx'
import type { Draft } from './ItemSheet.tsx'
import Private from './Private.tsx'
import StatusIcon, { BundleIcon, PriorIcon, Repeats, TypeIcon } from './StatusIcon.tsx'

type Column = Status | 'closed' | 'skipped'
const over = (c: Column) => c === 'closed' || c === 'skipped'
/** key: what to tick. lead: set when the card is a prior of the item; at is its own day. */
type Card = { item: Item; lead?: Lead; start: string; at: string; key: string; col: Column; open: number; parts?: number; sort: string }
const cardId = (c: Card) => `${c.item.id}#${c.lead?.id ?? ''}`
type Drag = { card: Card; x: number; y: number; dx: number; dy: number; width: number; over: Column | null }
type Props = {
  data: Data; done: Set<string>; now: string; filter: Filter; setFilter: (f: Filter) => void
  tick: (i: Item, key: string, on: boolean, skipped?: boolean) => Promise<string | null>; setStatus: (i: Item, s: Status, leadId?: string) => Promise<string | null>
  open: (d: Draft) => void; say: (text: string) => void
}
const COLUMNS: { id: Column; name: string }[] = [...STATUSES, { id: 'closed', name: 'Closed' }, { id: 'skipped', name: 'Skipped' }]
const HOLD = 280
/** How many cards a column shows at first. */
const PEEK = 10
/** To-dos for a trip only count as near in the last month before their day. */
const NEAR = 30

/** The to-dos in columns by status. Drag a card to change its status: straight away with a mouse, after a short hold on a phone. */
export default function Board({ data, done, now, filter, setFilter, tick, setStatus, open, say }: Props) {
  const filters = useFilters({ data, filter, set: setFilter, on: 'board' })
  const { who } = filter
  const fits = (i: Item) => i.kind === 'todo' && passesBundle(filter, i, data, done) && (isFor(i.personId, who) || openParts(data.items, done, i.id).some(p => isFor(p.personId, who)))
  const fitsPrior = (i: Item, l: Lead) => passesPrior(filter, i, l, data) && isFor(l.personId ?? i.personId, who)
  const cards: Card[] = [
    // A prior has a card of its own, like any to-do. Of the external events only the coming week, since there can be many.
    ...data.items.filter(i => !i.synced || i.date! <= addDays(now, 7)).flatMap((item): Card[] => {
      const l = line(item, done, now)
      if (!l) return []
      const own = fits(item) && !bundleOf(data.items, done, item) && !(filter.repeatToday && item.repeat !== 'none' && l.start > now)
      return [
        ...(own ? [{ item, start: l.start, at: l.start, key: l.start, col: item.status, open: l.priors.length, parts: openParts(data.items, done, item.id).length, sort: l.sort }] : []),
        ...l.priors.filter(e => fitsPrior(item, e.lead!) && !(filter.repeatToday && item.repeat !== 'none' && e.day > now))
          .map(e => ({ item, lead: e.lead!, start: e.start, at: e.day, key: e.key, col: e.lead!.status ?? 'open', open: 0, sort: e.day || '9999' })),
      ]
    }).sort((a, b) => a.sort.localeCompare(b.sort)),
    // Closed shows one-time to-dos of the past week; a repeating one simply moves on to its next turn.
    ...data.done.filter(d => Date.parse(d.at) > Date.now() - KEEP_DAYS * DAY).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).flatMap((d): Card[] => {
      const item = data.items.find(i => i.id === d.itemId), [start, leadId] = d.key.split('|')
      if (!item || item.repeat !== 'none' || start !== (item.date ?? '')) return []
      const lead = item.leads.find(l => l.id === leadId), card = { item, start, key: d.key, col: d.skipped ? 'skipped' as const : 'closed' as const, open: 0, sort: '' }
      if (leadId) return lead && fitsPrior(item, lead) ? [{ ...card, lead, at: leadMoment(start, item.time, lead).day }] : []
      return fits(item) && !data.items.some(b => b.id === item.bundleId) ? [{ ...card, at: start }] : []
    }),
  ]

  const far = (c: Card) => !!c.lead && c.item.type === 'holiday' && !over(c.col) && c.at > addDays(now, NEAR)
  const [full, setFull] = useState<Column[]>([])
  /** What was moved here stays in sight, also when it belongs further down. */
  const [kept, setKept] = useState<string[]>([])

  async function move(card: Card, to: Column) {
    if (card.col === to) return
    setKept(k => [...k, cardId(card)])
    if (over(to)) {
      const next = card.lead || card.item.repeat === 'none' ? null : currentTurn(card.item, new Set([...done, `${card.item.id}#${card.start}`]), now)
      if (!(await tick(card.item, card.key, true, to === 'skipped')) && next) say(`${to === 'skipped' ? 'Skipped' : 'Done for now'}. Next time: ${relative(next, now)}.`)
      return
    }
    const failed = (card.lead ? card.lead.status ?? 'open' : card.item.status) === to ? null : await setStatus(card.item, to as Status, card.lead?.id)
    if (!failed && over(card.col)) await tick(card.item, card.key, false)
  }

  const board = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const live = useRef<Drag | null>(null)
  const dropped = useRef(false)
  const stop = useRef(() => {})
  const drop = useRef(move)
  drop.current = move
  useEffect(() => {
    // Keeps the page still under a dragged card. This has to be in place before the touch starts, or iPhones ignore it.
    const still = (e: TouchEvent) => { if (live.current && e.cancelable) e.preventDefault() }
    const el = board.current!
    el.addEventListener('touchmove', still, { passive: false })
    return () => { el.removeEventListener('touchmove', still); stop.current() }
  }, [])

  function grab(e: React.PointerEvent<HTMLElement>, card: Card) {
    if (e.button !== 0 || !e.isPrimary) return
    stop.current()
    dropped.current = false
    const box = e.currentTarget.getBoundingClientRect(), touch = e.pointerType !== 'mouse'
    const from = { x: e.clientX, y: e.clientY }, at = { ...from }
    let frame = 0
    const show = (d: Drag | null) => { live.current = d; setDrag(d) }
    const place = () => {
      const col = document.elementsFromPoint(at.x, at.y).map(n => n.closest<HTMLElement>('[data-col]')).find(Boolean)
      show({ card, x: at.x, y: at.y, dx: from.x - box.left, dy: from.y - box.top, width: box.width, over: (col?.dataset.col as Column) ?? null })
    }
    const begin = () => {
      if (live.current) return
      navigator.vibrate?.(12)
      place()
      // Near the left or right edge the board slides along, so every column can be reached.
      const slide = () => {
        const b = board.current
        if (!live.current || !b) return
        const r = b.getBoundingClientRect(), edge = 56, before = b.scrollLeft
        if (at.x < r.left + edge) b.scrollLeft -= 9
        else if (at.x > r.right - edge) b.scrollLeft += 9
        if (b.scrollLeft !== before) place()
        frame = requestAnimationFrame(slide)
      }
      frame = requestAnimationFrame(slide)
    }
    const timer = touch ? setTimeout(begin, HOLD) : undefined
    const moved = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      at.x = ev.clientX; at.y = ev.clientY
      if (live.current) return place()
      if (Math.hypot(at.x - from.x, at.y - from.y) < (touch ? 10 : 5)) return
      // On a phone, moving before the hold is over is scrolling.
      if (touch) end(); else begin()
    }
    const end = () => {
      clearTimeout(timer); cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', moved); window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end); window.removeEventListener('keydown', escape)
      if (live.current) show(null)
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const d = live.current
      if (d) { dropped.current = true; setTimeout(() => { dropped.current = false }, 50) }
      end()
      if (d?.over) drop.current(d.card, d.over)
    }
    const escape = (ev: KeyboardEvent) => { if (ev.key === 'Escape') end() }
    window.addEventListener('pointermove', moved); window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end); window.addEventListener('keydown', escape)
    stop.current = end
  }

  return (
    <main className="wide">
      <header className="month"><h1>Board</h1>{filters.button}</header>
      <Switch label="Show to-dos of" value={who} options={[['', 'All'], ...data.people.map(x => [x.id, x.name] as [string, string])]} onPick={w => setFilter({ ...filter, who: w })} />
      {filters.panel}
      <div className="board" ref={board} data-dragging={!!drag}>
        {COLUMNS.map(c => {
          const mine = cards.filter(x => x.col === c.id), list = [...mine.filter(x => !far(x)), ...mine.filter(far)]
          // One more than the rest would take the place of the button.
          const all = full.includes(c.id) || list.length <= PEEK + 1, seen = all ? list : list.filter((x, i) => i < PEEK || kept.includes(cardId(x)))
          return (
            <section key={c.id} className="col" data-col={c.id} data-over={!!drag && drag.over === c.id && drag.card.col !== c.id} aria-label={c.name}>
              <h2><StatusIcon status={c.id} />{c.name} <span>{list.length}</span></h2>
              {seen.map(x => (
                <button key={x.item.id + x.key} className="card" data-held={drag?.card.item.id === x.item.id && drag.card.key === x.key} onPointerDown={e => grab(e, x)} onContextMenu={e => e.preventDefault()}
                  onClick={() => { if (!dropped.current) open({ item: x.item, isNew: false, start: x.start, priorId: x.lead?.id }) }}><Face card={x} data={data} now={now} /></button>
              ))}
              {seen.length < list.length ? <button className="chip new more" onClick={() => setFull([...full, c.id])}>Show {list.length - seen.length} more</button>
                : full.includes(c.id) && list.length > PEEK + 1 && <button className="chip new more" onClick={() => setFull(full.filter(x => x !== c.id))}>Show fewer</button>}
              {!list.length && <p className="empty">{over(c.id) ? `${c.name} to-dos stay here for a week.` : 'Drag a to-do here.'}</p>}
            </section>
          )
        })}
      </div>
      <p className="empty hintline">Hold a card and drag it to another column, or tap it to change its status.</p>
      {drag && <div className="card ghost" aria-hidden style={{ width: drag.width, left: drag.x - drag.dx, top: drag.y - drag.dy }}><Face card={drag.card} data={data} now={now} />{drag.over && drag.over !== drag.card.col && <span className="goal"><StatusIcon status={drag.over} />Move to {COLUMNS.find(c => c.id === drag.over)!.name}</span>}</div>}
    </main>
  )
}

function Face({ card: { item, lead, start, at, col, open, parts = 0 }, data, now }: { card: Card; data: Data; now: string }) {
  const cat = data.categories.find(c => c.id === (lead?.categoryId ?? item.categoryId)), person = data.people.find(p => p.id === (lead?.personId ?? item.personId))
  const deadline = lead ? lead.deadline : item.deadline
  return <>
    <span className="title" data-closed={col === 'closed'}>{lead && <PriorIcon />}{parts > 0 && <BundleIcon />}{item.type === 'holiday' && <span className="c-trip"><TypeIcon type="holiday" /></span>}{lead ? lead.text || `Get ready for ${item.title}` : item.title}{item.repeat !== 'none' && <Repeats />}</span>
    {(cat || person || at || lead || open > 0 || parts > 0) && <span className="facts">
      {at && <span className={deadline ? 'due' : ''} data-late={!over(col) && at < now}>{deadline ? `Deadline ${relative(at, now)}` : relative(at, now)}</span>}
      {lead && <span>For {item.title}{start && item.kind === 'event' && `, ${relative(start, now)}`}</span>}
      {parts > 0 && <span>{parts === 1 ? '1 to-do' : `${parts} to-dos`} in it</span>}
      {open > 0 && <span>{open === 1 ? '1 prior first' : `${open} priors first`}</span>}
      {cat && <span className={`c-${cat.color}`}><i aria-hidden />{cat.name}</span>}
      {item.only ? <Private /> : person && <span className={`who c-${person.color}`}>{person.name}</span>}
    </span>}
  </>
}
