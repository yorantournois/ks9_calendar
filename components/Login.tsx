'use client'
import { useState } from 'react'

export default function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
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
      <div className="plate big" aria-hidden>9</div>
      <h1>Come on in</h1>
      <form onSubmit={submit}>
        <label htmlFor="pw">Home password</label>
        <input id="pw" name="password" type="password" autoComplete="current-password" required />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Opening…' : 'Open'}</button>
      </form>
    </main>
  )
}
