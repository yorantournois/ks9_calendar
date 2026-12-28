import App from '../components/App.tsx'
import Login from '../components/Login.tsx'
import { password, signedIn } from '../lib/auth.ts'
import { hasDatabase } from '../lib/db.ts'

export const dynamic = 'force-dynamic'

export default async function Page() {
  const missing = [!hasDatabase() && 'a database (DATABASE_URL)', !password() && 'a password (HOUSE_PASSWORD)'].filter(Boolean)
  if (missing.length) return (
    <main className="login"><div className="plate big">9</div><h1>Almost there</h1>
      <p>Add {missing.join(' and ')} to this project in Vercel, then redeploy.</p></main>
  )
  return (await signedIn()) ? <App /> : <Login />
}
