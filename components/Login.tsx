'use client'
import { useEffect, useState } from 'react'
import { PEOPLE } from '../lib/types.ts'
import { forgetAll } from './offline.ts'
import { again, whoseBefore } from './phone.ts'

const WHO = PEOPLE.slice(0, 2)
/** known: signed in from before there were accounts, so only the name is missing. */
export default function Login({ known = false }: { known?: boolean }) {
  const [who, setWho] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  async function open(person: string, password?: string) {
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ person, password }) })
      if (r.ok) return again.run()
      setError((await r.json()).error)
    } catch { setError('No connection. Check your internet and try again.') }
    setBusy(false)
  }
  // Somebody who already said whose phone this is does not have to say it again.
  useEffect(() => { if (!known) { forgetAll(); return } const w = whoseBefore(); if (w && WHO.some(p => p.id === w)) { setWho(w); open(w) } }, [known])
  const pick = (id: string) => { setWho(id); setError(''); if (known) open(id) }
  return (
    <main className="login">
      <h1>{known ? 'Who are you?' : 'Come on in'}</h1>
      <form onSubmit={e => { e.preventDefault(); if (!who) return setError('Choose who you are first.'); open(who, String(new FormData(e.currentTarget).get('password') ?? '')) }}>
        <div className="accounts" role="group" aria-label="Who are you?">{WHO.map(p => <button key={p.id} type="button" className={`account c-${p.color}`} aria-pressed={who === p.id} disabled={busy} onClick={() => pick(p.id)}><i aria-hidden>{p.name[0]}</i>{p.name}</button>)}</div>
        {!known && <>
          <input className="vh" name="username" autoComplete="username" value={WHO.find(p => p.id === who)?.name ?? ''} readOnly tabIndex={-1} aria-hidden />
          <label htmlFor="pw">Home password</label>
          <input id="pw" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
          <button type="button" className="link show" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide password' : 'Show password'}</button>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        {!known && <button className="primary" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button>}
      </form>
    </main>
  )
}
