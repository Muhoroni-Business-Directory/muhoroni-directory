import { Link, useNavigate } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { Search, MessageCircle, Lock, MapPin, Users, Building2, Landmark, ChevronRight } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { accessFor } from '../lib/access.js'
import { CATEGORIES, PILLARS } from '../data/categories.js'
import { COUNTIES } from '../data/regions.js'
import CategoryIcon from '../components/CategoryIcon.jsx'

export default function Home() {
  const db = useDB()
  const session = useSession()
  const nav = useNavigate()
  const access = accessFor(session)
  const [q, setQ] = useState('')

  const approved = useMemo(() => db.listings.filter((l) => l.status === 'approved'), [db.listings])
  const counts = useMemo(() => {
    const c = {}
    for (const l of approved) c[l.category] = (c[l.category] || 0) + 1
    return c
  }, [approved])
  // Live mode: visitors cannot read listings, so counts come from public_stats()
  const ps = !approved.length && db.publicStats ? db.publicStats : null
  const catCount = (id) => (ps ? ps.byCategory?.[id] : counts[id]) || 0
  const nBiz = ps ? ps.businesses : approved.filter((l) => l.type === 'business').length
  const nFac = ps ? ps.facilities : approved.length - approved.filter((l) => l.type === 'business').length
  const members = db.publicStats?.members ?? db.residents.length

  const openCat = (id) => (access === 'full' ? nav(`/directory?cat=${id}`) : nav(access === 'paywall' ? '/subscribe' : '/join'))

  return (
    <div className="space-y-6">
      {session?.role === 'resident' && <p className="text-stone-600">Hello, <b>{session.name.split(' ')[0]}</b> 👋</p>}

      {access === 'full' ? (
        <form onSubmit={(e) => { e.preventDefault(); nav(`/directory?q=${encodeURIComponent(q)}`) }} className="relative">
          <Search className="absolute left-3 top-3.5 text-stone-400" size={20} />
          <input className="input pl-10" placeholder="Search plumbers, chemists, tractor hire…" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      ) : (
        <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 p-5 text-white">
          <h1 className="text-2xl font-bold">Find trusted services in Muhoroni</h1>
          <p className="mt-1 text-teal-100">Businesses, artisans, transport, clinics, schools and public offices across all 5 wards, with prices, reviews and directions.</p>
          <Link to="/join" className="btn-wa mt-4 w-full text-lg"><MessageCircle /> Join via WhatsApp Invite</Link>
          <p className="mt-2 text-center text-sm text-teal-100">Free to join. Already a member? <Link to="/login" className="underline">Sign in</Link></p>
        </section>
      )}

      <section className="grid grid-cols-3 gap-2 text-center">
        <Stat icon={Building2} n={nBiz} label="Businesses" />
        <Stat icon={Landmark} n={nFac} label="Public facilities" />
        <Stat icon={Users} n={members} label="Members" />
      </section>

      {PILLARS.map((p) => (
        <section key={p.id}>
          <h2 className="h2 mb-2">{p.name}</h2>
          <div className="grid grid-cols-2 gap-2">
            {CATEGORIES.filter((c) => c.pillar === p.id).map((c) => (
              <button key={c.id} onClick={() => openCat(c.id)} className="card flex items-center gap-2 p-3 text-left">
                <CategoryIcon id={c.id} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-tight">{c.short}</span>
                  <span className="text-xs text-stone-500">{catCount(c.id)} listed</span>
                </span>
                {access !== 'full' && <Lock size={14} className="text-stone-400" />}
              </button>
            ))}
          </div>
        </section>
      ))}

      <section className="card p-4">
        <h2 className="h2 mb-1 flex items-center gap-2"><MapPin size={18} /> Muhoroni Sub-County</h2>
        <p className="mb-3 text-sm text-stone-600">Kisumu County • 5 wards in this pilot</p>
        <ul className="divide-y divide-stone-100">
          {db.wards.map((w) => {
            const n = ps ? ps.byWard?.[w.id] || 0 : approved.filter((l) => l.wardId === w.id).length
            return (
              <li key={w.id} className="flex items-center justify-between py-2 text-sm">
                <span><b>{w.name}</b> <span className="text-stone-500">• {w.subLocations.length} sub-locations</span></span>
                <span className="text-stone-600">{n} listings</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card p-4">
        <h2 className="h2 mb-2">Coverage</h2>
        <div className="flex flex-wrap gap-2">
          {COUNTIES.map((c) => (
            <span key={c.id} className={`badge px-3 py-1 text-sm ${db.countyStatus[c.id] === 'active' ? 'bg-teal-100 text-teal-800' : 'bg-stone-100 text-stone-500'}`}>
              {c.name} {db.countyStatus[c.id] === 'active' ? '• Active (Muhoroni pilot)' : '• Coming soon'}
            </span>
          ))}
        </div>
      </section>

      {!session && (
        <section className="space-y-2 text-sm">
          <Link to="/login?as=business" className="card flex items-center justify-between p-3">Own a listed business? Sign in to update it <ChevronRight size={16} /></Link>
          <Link to="/login?as=agent" className="card flex items-center justify-between p-3">Onboarding assistant? Open Field Agent Mode <ChevronRight size={16} /></Link>
        </section>
      )}

      <footer className="pb-4 text-center text-xs text-stone-500">
        <Link to="/privacy" className="underline">Privacy Policy</Link> • Compliant with the Kenya Data Protection Act, 2019
      </footer>
    </div>
  )
}

function Stat({ icon: Icon, n, label }) {
  return (
    <div className="card p-3">
      <Icon className="mx-auto text-teal-700" size={20} />
      <div className="text-xl font-bold">{n.toLocaleString()}</div>
      <div className="text-xs text-stone-500">{label}</div>
    </div>
  )
}
