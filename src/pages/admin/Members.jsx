import { useState } from 'react'
import { Download, Trash2 } from 'lucide-react'
import { useDB } from '../../lib/store.js'
import { deleteResident } from '../../lib/actions.js'

export default function Members() {
  const db = useDB()
  const [q, setQ] = useState('')
  const [ward, setWard] = useState('')
  const rows = db.residents
    .filter((r) => !ward || r.wardId === ward)
    .filter((r) => !q || `${r.name} ${r.phone}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  function exportCsv() {
    const head = ['name', 'phone', 'ward', 'sub_location', 'referral', 'joined', 'consent_version', 'whatsapp_news_opt_in']
    const lines = rows.map((r) => [r.name, r.phone, db.wards.find((w) => w.id === r.wardId)?.name, r.subLocation, r.ref, r.createdAt, r.consent?.version, r.consent?.marketingOptIn ? 'yes' : 'no'])
    const csv = [head, ...lines].map((l) => l.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'members.csv'
    a.click()
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-2 gap-2">
        <input className="input py-2" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input py-2" value={ward} onChange={(e) => setWard(e.target.value)}><option value="">All wards</option>{db.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
      </div>
      <div className="flex items-center justify-between"><span>{rows.length} member(s)</span><button className="btn-ghost btn-sm" onClick={exportCsv}><Download size={14} /> Export CSV</button></div>
      <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">Personal data. Export only when needed, store securely, and delete exports after use (Kenya DPA 2019).</p>
      {rows.slice(0, 200).map((r) => (
        <div key={r.id} className="card flex items-center justify-between p-3">
          <div>
            <b>{r.name}</b> <span className="text-stone-500">{r.phone}</span>
            <p className="text-xs text-stone-500">{db.wards.find((w) => w.id === r.wardId)?.name} • ref {r.ref} • joined {new Date(r.createdAt).toLocaleDateString('en-KE')} • consent v{r.consent?.version}</p>
          </div>
          <button className="text-stone-400" title="Erase (data subject request)" onClick={() => window.confirm(`Permanently erase ${r.name} and their reviews?`) && deleteResident(r.id)}><Trash2 size={16} /></button>
        </div>
      ))}
    </div>
  )
}
