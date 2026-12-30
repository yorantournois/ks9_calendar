'use client'
import { useEffect, useRef, useState } from 'react'

const HOLD = 280
type Drag = { id: string; y: number; from: number; to: number; ids: string[]; height: number }

/**
 * Hold a line and move it to change the order: after a short hold on a phone, straight away with a mouse.
 * Lines only move among those with the same data-group, inside the element that gets `box`.
 */
export default function useSort(save: (ids: string[]) => void) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const live = useRef<Drag | null>(null), stop = useRef(() => {}), el = useRef<HTMLElement | null>(null), dropped = useRef(false)
  const drop = useRef(save)
  drop.current = save
  // Keeps the page still under a line. This has to be in place before the touch starts, or iPhones ignore it.
  const still = useRef((e: TouchEvent) => { if (live.current && e.cancelable) e.preventDefault() })
  // Letting go is not a tap: it should not tick or open the line.
  const quiet = useRef((e: Event) => { if (dropped.current) { e.preventDefault(); e.stopPropagation() } })
  const box = useRef((n: HTMLElement | null) => {
    el.current?.removeEventListener('touchmove', still.current); el.current?.removeEventListener('click', quiet.current, true)
    el.current = n
    n?.addEventListener('touchmove', still.current, { passive: false }); n?.addEventListener('click', quiet.current, true)
  })
  useEffect(() => () => stop.current(), [])

  function grab(e: React.PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0 || !e.isPrimary || (e.target as Element).closest('.quick')) return
    stop.current()
    dropped.current = false
    const row = e.currentTarget, touch = e.pointerType !== 'mouse', from = { x: e.clientX, y: e.clientY }
    let y = e.clientY, frame = 0, top = 0, rows: { id: string; top: number; bottom: number }[] = [], n = 0
    const pane = row.closest<HTMLElement>('dialog') ?? document.documentElement
    const show = (d: Drag | null) => { live.current = d; setDrag(d) }
    const place = () => {
      const me = rows[n], height = me.bottom - me.top
      const by = Math.max(rows[0].top - me.top, Math.min(rows.at(-1)!.bottom - me.bottom, y - from.y + pane.scrollTop - top))
      // A line makes room once more than half of it is covered.
      const to = by < 0 ? rows.findIndex(r => me.top + by < (r.top + r.bottom) / 2) : rows.findLastIndex(r => me.bottom + by > (r.top + r.bottom) / 2)
      show({ id, y: by, from: n, to, ids: rows.map(r => r.id), height: height + rows[1].top - rows[0].bottom })
    }
    const begin = () => {
      if (live.current || !row.isConnected) return
      top = pane.scrollTop
      rows = [...row.parentElement!.querySelectorAll<HTMLElement>(':scope > [data-sort]')].filter(r => r.dataset.group === row.dataset.group)
        .map(r => { const b = r.getBoundingClientRect(); return { id: r.dataset.sort!, top: b.top, bottom: b.bottom } })
      n = rows.findIndex(r => r.id === id)
      if (n < 0 || rows.length < 2) return
      navigator.vibrate?.(12)
      place()
      // Near the top or bottom a long list slides along.
      const bar = pane.tagName === 'DIALOG' ? innerHeight : document.querySelector('nav')?.getBoundingClientRect().top ?? innerHeight, floor = bar > innerHeight / 2 ? bar : innerHeight
      const slide = () => {
        if (!live.current) return
        const b = pane.getBoundingClientRect(), high = Math.max(b.top, 0), low = Math.min(b.bottom, floor), edge = 64, before = pane.scrollTop
        const gone = before - top
        // Only as far as there are lines to pass.
        if (y < high + edge && rows[0].top - gone < high + edge) pane.scrollTop -= 8
        else if (y > low - edge && rows.at(-1)!.bottom - gone > low - edge) pane.scrollTop += 8
        if (pane.scrollTop !== before) place()
        frame = requestAnimationFrame(slide)
      }
      frame = requestAnimationFrame(slide)
    }
    const timer = touch ? setTimeout(begin, HOLD) : undefined
    const moved = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      y = ev.clientY
      if (live.current) return place()
      if (Math.hypot(ev.clientX - from.x, y - from.y) < (touch ? 10 : 5)) return
      // On a phone, moving before the hold is over is scrolling.
      if (touch) end(); else begin()
    }
    const end = () => {
      clearTimeout(timer); cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', moved); window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', end); window.removeEventListener('keydown', escape, true)
      if (live.current) show(null)
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return
      const d = live.current
      if (d) { dropped.current = true; setTimeout(() => { dropped.current = false }, 50) }
      end()
      if (!d || d.to === d.from) return
      const ids = [...d.ids]
      ids.splice(d.to, 0, ...ids.splice(d.from, 1))
      drop.current(ids)
    }
    // Escape puts the line back, and leaves the sheet open.
    const escape = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && live.current) { ev.preventDefault(); ev.stopPropagation(); end() } }
    window.addEventListener('pointermove', moved); window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', end); window.addEventListener('keydown', escape, true)
    stop.current = end
  }
  /** What a line needs to be movable. */
  const line = (id: string, group: string) => {
    const at = drag ? drag.ids.indexOf(id) : -1
    const by = !drag || at < 0 ? 0 : id === drag.id ? drag.y : at > drag.from && at <= drag.to ? -drag.height : at < drag.from && at >= drag.to ? drag.height : 0
    return {
      'data-sort': id, 'data-group': group, 'data-held': drag?.id === id || undefined,
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => grab(e, id),
      onContextMenu: (e: React.MouseEvent) => { if (live.current) e.preventDefault() },
      onDragStart: (e: React.DragEvent) => e.preventDefault(),
      style: by ? { transform: `translateY(${by}px)` } : undefined,
    }
  }
  return { box: box.current, line, moving: drag !== null }
}
