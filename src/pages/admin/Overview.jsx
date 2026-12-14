import { Users, Target, Building2, MessageSquare, Clock } from 'lucide-react'
import { useDB } from '../../lib/store.js'

export default function Overview({ goTo }) {
  const db = useDB()
  const target = db.settings.memberTarget
  const n = db.residents.length
  const pct = Math.min(100, (n / target) * 100)
  const today = new Date().toISOString().slice(0, 10)
  const week = Date.now() - 7 * 864e5
  const joinedToday = db.residents.filter((r) => r.createdAt.slice(0, 10) === today).length
  const joinedWeek = db.residents.filter((r) => new Date(r.createdAt) > week).length
  const pending = db.listings.filter((l) => l.status === 'pending').length
  const unmod = db.reviews.filter((r) => !r.moderated).length

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-teal-700 to-teal-900 p-5 text-white">
        <p className="flex items-center gap-2 text-sm opacity-80"><Target size={16} /> Membership target</p>
        <p className="mt-1 text-5xl font-black tabular-nums">{n.toLocaleString()}<span className="text-2xl font-semibold opacity-70"> / {target.toLocaleString()}</span></p>
        <div className="mt-3 h-4 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} /></div>
        <p className="mt-2 text-sm">{pct.toFixed(1)}% • {Math.max(0, target - n).toLocaleString()} to go • +{joinedToday} today • +{joinedWeek} this week</p>
        {n >= target && !db.settings.monetizationOn && (
          <button onClick={() => goTo('money')} className="btn-amber mt-3 w-full">🎉 Target reached: review the monetization switch</button>
        )}
      </section>

      <section className="grid grid-cols-2 gap-2">
        <Tile icon={Building2} n={db.listings.filter((l) => l.status === 'approved').length} label="Live listings" />
        <Tile icon={Clock} n={pending} label="Listings to approve" onClick={() => goTo('listings')} hot={pending > 0} />
        <Tile icon={MessageSquare} n={db.reviews.length} label="Reviews" />
        <Tile icon={MessageSquare} n={unmod} label="Reviews to check" onClick={() => goTo('reviews')} hot={unmod > 0} />
      </section>

      <section className="card p-4">
        <h2 className="h2 mb-2 flex items-center gap-2"><Users size={18} /> Members by ward</h2>
        {db.wards.map((w) => {
          const c = db.residents.filter((r) => r.wardId === w.id).length
          return (
            <div key={w.id} className="mb-2">
              <div className="flex justify-between text-sm"><span>{w.name}</span><b>{c}</b></div>
              <div className="h-2 rounded-full bg-stone-100"><div className="h-full rounded-full bg-teal-600" style={{ width: `${n ? (c / n) * 100 : 0}%` }} /></div>
            </div>
          )
        })}
      </section>

      <section className="card p-4">
        <h2 className="h2 mb-2">Onboarding assistant leaderboard</h2>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-stone-500"><th>Agent</th><th className="text-right">Residents</th><th className="text-right">Listings</th></tr></thead>
          <tbody>
            {[...db.agents].map((a) => ({ a, r: db.residents.filter((x) => x.ref === a.code).length, l: db.listings.filter((x) => x.createdBy === a.code).length }))
              .sort((x, y) => y.r - x.r)
              .map(({ a, r, l }) => (
                <tr key={a.id} className="border-t border-stone-100"><td className="py-1.5">{a.name} <span className="text-stone-400">{a.code}</span></td><td className="text-right font-semibold">{r}</td><td className="text-right">{l}</td></tr>
              ))}
            <tr className="border-t border-stone-100 text-stone-500"><td className="py-1.5">Joined without a code</td><td className="text-right">{db.residents.filter((x) => x.ref === 'direct').length}</td><td /></tr>
          </tbody>
        </table>
      </section>
    </div>
  )
}

function Tile({ icon: Icon, n, label, onClick, hot }) {
  return (
    <button onClick={onClick} className={`card p-3 text-left ${hot ? 'ring-2 ring-amber-400' : ''}`}>
      <Icon size={18} className="text-teal-700" />
      <div className="text-2xl font-bold">{n}</div>
      <div className="text-xs text-stone-500">{label}</div>
    </button>
  )
}
