'use client'
import { useState } from 'react'
import { fmt } from '../lib/dates.ts'
import { leadMoment } from '../lib/occurrences.ts'
import type { Data, Item } from '../lib/types.ts'
import type { Send } from './App.tsx'
import Sheet from './Sheet.tsx'

/** An event that comes from a calendar outside the app. Its name and day follow that calendar, so there is no form for it. */
export default function ExternalSheet({ item, data, send, close, openPrior }: { item: Item; data: Data; send: Send; close: () => void; openPrior: (id: string) => void }) {
  const [sure, setSure] = useState(false)
  const [error, setError] = useState('')
  return <Sheet title={item.title} close={close}>
    <div className="details">
      <div><p className="value" data-long>{fmt(item.date!, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        <p className="explain">Comes from the waste calendar of the municipality. If they change the day, it changes here too.</p></div>
      {item.leads.map(l => {
        const at = leadMoment(item.date!, item.time, l), who = data.people.find(p => p.id === l.personId)
        return <button key={l.id} type="button" className="parentlink c-grey" onClick={() => openPrior(l.id)}>
          <i aria-hidden /><span>First <b>{l.text}</b><small>{[at.day && fmt(at.day, { weekday: 'short', day: 'numeric', month: 'short' }), at.time, who?.name].filter(Boolean).join(' ')}</small></span><em>Edit</em>
        </button>
      })}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="danger"><button type="button" className="link red" onClick={async () => { if (!sure) return setSure(true); const e = await send({ action: 'delete', id: item.id }); if (e) setError(e); else close() }}>{sure ? 'Yes, remove this one' : 'Remove this one'}</button></div>
    </div>
  </Sheet>
}
