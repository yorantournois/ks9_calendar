'use client'
import { useEffect, useState } from 'react'
import { forgetAll } from './offline.ts'

export default function Login() {
  useEffect(() => { forgetAll() }, [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const password = new FormData(e.currentTarget).get('password')
    setBusy(true); setError('')
    try {
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) })
      if (r.ok) return location.reload()
      setError((await r.json()).error)
    } catch { setError('No connection. Check your internet and try again.') }
    setBusy(false)
  }
  return (
    <main className="login">
      <h1>Come on in</h1>
      <form onSubmit={submit}>
        <label htmlFor="pw">Home password</label>
        <input id="pw" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} required />
        <button type="button" className="link show" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide password' : 'Show password'}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button>
      </form>
    </main>
  )
}
