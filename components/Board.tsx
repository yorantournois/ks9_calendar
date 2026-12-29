'use client'
import { useEffect, useRef, useState } from 'react'
import { relative } from '../lib/dates.ts'
import { bundleOf, openParts } from '../lib/bundle.ts'
import { currentTurn, line } from '../lib/occurrences.ts'
import { isFor, STATUSES, type Data, type Item, type Status } from '../lib/types.ts'
import { DAY, KEEP_DAYS } from '../lib/wipe.ts'
import useFilters, { passesBundle, Switch, type Filter } from './Filters.tsx'
import type { Draft } from './ItemSheet.tsx'
import StatusIcon, { BundleIcon, Repeats } from './StatusIcon.tsx'

type Column = Status | 'closed'
type Card = { item: Item; start: string; col: Column; open: number; parts?: number; sort: string }
type Drag = { card: Card; x: number; y: number; dx: number; dy: number; width: number; over: Column | null }
type Props = {
  data: Data; done: Set<string>; now: string; filter: Filter; setFilter: (f: Filter) => void
  tick: (i: Item, key: string, on: boolean) => Promise<string | null>; setStatus: (i: Item, s: Status) => Promise<string | null>
  open: (d: Draft) => void; say: (text: string) => void
}
const COLUMNS: { id: Column; name: string }[] = [...STATUSES, { id: 'closed', name: 'Closed' }]
const HOLD = 280

/** The to-dos in columns by status. Drag a card to change its status: straight away with a mouse, after a short hold on a phone. */
export default function Board({ data, done, now, filter, setFilter, tick, setStatus, open, say }: Props) {
  const filters = useFilters({ data, filter, set: setFilter, on: 'board' })
  const { who } = filter
  const fits = (i: Item) => i.kind === 'todo' && passesBundle(filter, i, data, done) && (isFor(i.personId, who) || openParts(data.items, done, i.id).some(p => isFor(p.personId, who)))
  const cards: Card[] = [
    ...data.items.filter(i => fits(i) && !bundleOf(data.items, done, i)).flatMap(item => {
      const l = line(item, done, now)
      if (!l || (filter.repeatToday && item.repeat !== 'none' && l.start > now)) return []
      return [{ item, start: l.start, col: item.status, open: l.priors.length, parts: openParts(data.items, done, item.id).length, sort: l.sort }]
    }).sort((a, b) => a.sort.localeCompare(b.sort)),
    // Closed shows one-time to-dos of the past week; a repeating one simply moves on to its next turn.
    ...data.done.filter(d => Date.parse(d.at) > Date.now() - KEEP_DAYS * DAY).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).flatMap(d => {
      const item = data.items.find(i => i.id === d.itemId)
      return item && item.repeat === 'none' && d.key === (item.date ?? '') && fits(item) && !data.items.some(b => b.id === item.bundleId) ? [{ item, start: d.key, col: 'closed' as const, open: 0, sort: '' }] : []
    }),
  ]

  async function move(card: Card, to: Column) {
    if (card.col === to) return
    if (to === 'closed') {
      const next = card.item.repeat === 'none' ? null : currentTurn(card.item, new Set([...done, `${card.item.id}#${card.start}`]), now)
      if (!(await tick(card.item, card.start, true)) && next) say(`Done for now. Next time: ${relative(next, now)}.`)
      return
    }
    const failed = card.item.status === to ? null : await setStatus(card.item, to)
    if (!failed && card.col === 'closed') await tick(card.item, card.start, false)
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
          const list = cards.filter(x => x.col === c.id)
          return (
            <section key={c.id} className="col" data-col={c.id} data-over={!!drag && drag.over === c.id && drag.card.col !== c.id} aria-label={c.name}>
              <h2><StatusIcon status={c.id} />{c.name} <span>{list.length}</span></h2>
              {list.map(x => (
                <button key={x.item.id + x.start} className="card" data-held={drag?.card.item.id === x.item.id} onPointerDown={e => grab(e, x)} onContextMenu={e => e.preventDefault()}
                  onClick={() => { if (!dropped.current) open({ item: x.item, isNew: false, start: x.start }) }}><Face card={x} data={data} now={now} /></button>
              ))}
              {!list.length && <p className="empty">{c.id === 'closed' ? 'Closed to-dos stay here for a week.' : 'Drag a to-do here.'}</p>}
            </section>
          )
        })}
      </div>
      <p className="empty hintline">Hold a card and drag it to another column, or tap it to change its status.</p>
      {drag && <div className="card ghost" aria-hidden style={{ width: drag.width, left: drag.x - drag.dx, top: drag.y - drag.dy }}><Face card={drag.card} data={data} now={now} />{drag.over && drag.over !== drag.card.col && <span className="goal"><StatusIcon status={drag.over} />Move to {COLUMNS.find(c => c.id === drag.over)!.name}</span>}</div>}
    </main>
  )
}

function Face({ card: { item, start, col, open, parts = 0 }, data, now }: { card: Card; data: Data; now: string }) {
  const cat = data.categories.find(c => c.id === item.categoryId), person = data.people.find(p => p.id === item.personId)
  return <>
    <span className="title" data-closed={col === 'closed'}>{parts > 0 && <BundleIcon />}{item.title}{item.repeat !== 'none' && <Repeats />}</span>
    {(cat || person || start || open > 0 || parts > 0) && <span className="facts">
      {start && <span className={item.deadline ? 'due' : ''} data-late={col !== 'closed' && start < now}>{item.deadline ? `Deadline ${relative(start, now)}` : relative(start, now)}</span>}
      {parts > 0 && <span>{parts === 1 ? '1 to-do' : `${parts} to-dos`} in it</span>}
      {open > 0 && <span>{open === 1 ? '1 prior first' : `${open} priors first`}</span>}
      {cat && <span className={`c-${cat.color}`}><i aria-hidden />{cat.name}</span>}
      {person && <span className={`who c-${person.color}`}>{person.name}</span>}
    </span>}
  </>
}
