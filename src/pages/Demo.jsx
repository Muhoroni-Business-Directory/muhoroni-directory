import { useNavigate, Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { useDB, resetDemoData } from '../lib/store.js'
import { setSession } from '../lib/session.js'
import { isLive } from '../lib/backend.js'

// Demo-mode helper: one tap to try each role with placeholder accounts.
export default function Demo() {
  const db = useDB()
  const nav = useNavigate()
  if (isLive) return <p className="card p-6">Demo tools are switched off on the live app.</p>
  const biz = db.listings.find((l) => l.type === 'business')
  const res = db.residents[0]
  const as = (s, to) => { setSession(s); nav(to) }

  const rows = [
    ['Visitor (not signed in)', 'See the public overview and join prompt', () => as(null, '/')],
    ['Resident', `${res?.name} • phone ${res?.phone} • PIN: any resident you register`, () => as({ role: 'resident', id: res.id, name: res.name }, '/directory')],
    ['Business owner', `${biz?.name} • phone ${biz?.phone} • PIN 123456`, () => as({ role: 'business', id: biz.id, name: biz.name }, '/business')],
    ...db.agents.map((a) => [`Field agent ${a.code}`, `${a.name} • PIN ${a.pin}`, () => as({ role: 'agent', id: a.id, name: a.name }, '/agent')]),
    ['Super Admin', `PIN ${db.settings.adminPin}`, () => as({ role: 'admin', id: 'admin', name: 'Super Admin' }, '/admin')],
  ]

  return (
    <div className="space-y-4">
      <h1 className="h1">Demo mode</h1>
      <p className="text-stone-600">This copy of the app uses <b>placeholder data stored only on this phone</b>. Tap a role to try it. Nothing here is real.</p>
      <div className="space-y-2">
        {rows.map(([t, d, fn]) => (
          <button key={t} onClick={fn} className="card block w-full p-3 text-left">
            <b>{t}</b><br /><span className="text-sm text-stone-500">{d}</span>
          </button>
        ))}
      </div>
      <button className="btn-ghost w-full" onClick={async () => { await resetDemoData(); setSession(null); nav('/') }}><RefreshCw size={18} /> Reset all demo data</button>
      <p className="text-center text-sm"><Link to="/join?ref=AG-MIW01" className="text-teal-700 underline">Try a WhatsApp invite link (code AG-MIW01)</Link></p>
    </div>
  )
}
