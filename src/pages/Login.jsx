import { useState } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { signIn } from '../lib/actions.js'
import { isLive } from '../lib/backend.js'

const ROLES = [
  { id: 'resident', label: 'Resident', idLabel: 'WhatsApp phone number', home: '/' },
  { id: 'business', label: 'Business', idLabel: 'Business phone number', home: '/business' },
  { id: 'agent', label: 'Field Agent', idLabel: 'Agent code or phone', home: '/agent' },
  { id: 'admin', label: 'Admin', idLabel: 'Admin email', home: '/admin' },
]

export default function Login() {
  const [params] = useSearchParams()
  const [role, setRole] = useState(ROLES.find((r) => r.id === params.get('as'))?.id || 'resident')
  const [ident, setIdent] = useState('')
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  const r = ROLES.find((x) => x.id === role)
  const adminNeedsId = role === 'admin' && isLive

  async function submit(e) {
    e.preventDefault()
    setErr(''); setBusy(true)
    try {
      await signIn(role, ident, pin)
      nav(r.home)
    } catch (e2) { setErr(e2.message) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <h1 className="h1">Sign in</h1>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-stone-200 p-1">
        {ROLES.map((x) => (
          <button key={x.id} onClick={() => { setRole(x.id); setErr('') }} className={`rounded-lg py-2 text-sm ${role === x.id ? 'bg-white font-semibold shadow' : ''}`}>{x.label}</button>
        ))}
      </div>
      <form onSubmit={submit} className="card space-y-3 p-4">
        {(role !== 'admin' || adminNeedsId) && (
          <div><label className="label" htmlFor="id">{r.idLabel}</label><input id="id" className="input" required value={ident} onChange={(e) => setIdent(e.target.value)} /></div>
        )}
        <div><label className="label" htmlFor="pin">{role === 'admin' && isLive ? 'Password' : 'PIN'}</label>
          <input id="pin" className="input" type="password" inputMode={role === 'admin' && isLive ? 'text' : 'numeric'} required value={pin} onChange={(e) => setPin(e.target.value)} /></div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}><LogIn size={18} /> Sign in</button>
        {role === 'resident' && <p className="text-center text-sm">New here? <Link to="/join" className="text-teal-700 underline">Join free</Link></p>}
        {role === 'business' && <p className="text-center text-sm text-stone-500">Your business is registered by an onboarding assistant, who gives you your PIN.</p>}
        {!isLive && <p className="rounded-lg bg-amber-50 p-2 text-center text-xs text-amber-800">Demo mode: see <Link to="/demo" className="underline">demo accounts</Link> to try each role.</p>}
      </form>
    </div>
  )
}
