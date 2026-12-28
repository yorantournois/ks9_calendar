'use client'
import { useEffect, useRef } from 'react'

/** Sheets can be stacked: React passes the close of an inner one on to the outer, which must then stay open. */
export default function Sheet({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; if (!d.open) { d.showModal(); d.querySelector<HTMLElement>('[data-focus]')?.focus() } }, [])
  return (
    <dialog ref={ref} onClose={e => { if (e.target === ref.current) close() }} aria-label={title} onClick={e => { if (e.target === ref.current) ref.current.close() }}>
      <div className="sheet">
        <header><h2>{title}</h2><button className="link" type="button" onClick={() => ref.current!.close()}>Close</button></header>
        {children}
      </div>
    </dialog>
  )
}
