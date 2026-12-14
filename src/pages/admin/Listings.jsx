import { useMemo, useState } from 'react'
import { Check, X, BadgeCheck, Trash2, Plus, ChevronDown, ChevronUp, Phone } from 'lucide-react'
import { useDB } from '../../lib/store.js'
import { updateListing, deleteListing, createListing } from '../../lib/actions.js'
import { categoryById } from '../../data/categories.js'
import { telLink } from '../../lib/whatsapp.js'
import ListingForm, { emptyListing } from '../../components/ListingForm.jsx'

export default function Listings() {
  const db = useDB()
  const [status, setStatus] = useState('pending')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState(null)

  const rows = useMemo(() => db.listings
    .filter((l) => status === 'all' || l.status === status || (status === 'refs' && l.references?.some((r) => !r.verified)))
    .filter((l) => !q || l.name.toLowerCase().includes(q.toLowerCase())), [db.listings, status, q])

  return (
    <div className="space-y-3">
      <button className="btn-primary w-full" onClick={() => setAdding(!adding)}><Plus size={18} /> Add listing</button>
      {adding && (
        <div className="card p-4">
          <ListingForm initial={emptyListing()} submitLabel="Publish" onSubmit={async (d) => { await createListing(d, 'admin'); setAdding(false) }} />
        </div>
      )}
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {[['pending', 'To approve'], ['refs', 'References to verify'], ['approved', 'Live'], ['rejected', 'Rejected'], ['all', 'All']].map(([id, l]) => (
          <button key={id} className={`chip ${status === id ? 'chip-on' : ''}`} onClick={() => setStatus(id)}>{l}</button>
        ))}
      </div>
      <input className="input" placeholder="Search listings" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="text-sm text-stone-500">{rows.length} listing(s)</p>

      {rows.map((l) => (
        <div key={l.id} className="card p-3 text-sm">
          <div className="flex items-start justify-between gap-2">
            <button className="min-w-0 text-left" onClick={() => setOpen(open === l.id ? null : l.id)}>
              <b>{l.name}</b> {l.verified && <BadgeCheck size={14} className="inline text-teal-600" />}
              <p className="text-stone-500">{categoryById[l.category]?.short} • {db.wards.find((w) => w.id === l.wardId)?.name} • by {l.createdBy}</p>
            </button>
            {open === l.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {l.status !== 'approved' && <button className="btn-primary btn-sm" onClick={() => updateListing(l.id, { status: 'approved' })}><Check size={14} /> Approve</button>}
            {l.status !== 'rejected' && <button className="btn-ghost btn-sm" onClick={() => updateListing(l.id, { status: 'rejected' })}><X size={14} /> Reject</button>}
            <button className="btn-ghost btn-sm" onClick={() => updateListing(l.id, { verified: !l.verified })}><BadgeCheck size={14} /> {l.verified ? 'Unverify' : 'Mark verified'}</button>
          </div>
          {open === l.id && <EditPanel l={l} onClose={() => setOpen(null)} />}
        </div>
      ))}
    </div>
  )
}

function EditPanel({ l, onClose }) {
  const [f, setF] = useState({ name: l.name, description: l.description, hours: l.hours, phone: l.phone, pin: l.pin || '' })
  const setRef = (id, verified) => updateListing(l.id, { references: l.references.map((r) => (r.id === id ? { ...r, verified, verifiedAt: new Date().toISOString() } : r)) })
  return (
    <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
      <input className="input py-2" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <textarea className="input py-2" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <input className="input py-2" placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input className="input py-2" placeholder="Hours" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} />
      </div>
      {l.type === 'business' && <input className="input py-2" placeholder="Owner PIN (reset)" value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value })} />}
      <p>Owner: {l.ownerName || '—'} • {l.offerings.length} services • {l.portfolio?.length || 0}/6 photos</p>
      {l.portfolio?.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {l.portfolio.map((p, i) => (
            <div key={i} className="relative shrink-0">
              <img src={p.url} alt="" className="h-16 w-16 rounded object-cover" />
              <button className="absolute right-0 top-0 rounded-full bg-black/60 p-0.5 text-white" onClick={() => updateListing(l.id, { portfolio: l.portfolio.filter((_, k) => k !== i) })} aria-label="Remove photo"><X size={12} /></button>
            </div>
          ))}
        </div>
      )}
      {l.references?.length > 0 && (
        <div className="rounded-lg bg-stone-50 p-2">
          <b>Client references</b> <span className="text-stone-500">(call to confirm, then verify)</span>
          {l.references.map((r) => (
            <div key={r.id} className="mt-1 flex items-center justify-between gap-2">
              <span>{r.workDone} • {r.clientName} <a className="text-teal-700" href={telLink(r.clientPhone)}><Phone size={12} className="inline" /> {r.clientPhone}</a></span>
              <button className={`badge ${r.verified ? 'bg-teal-100 text-teal-800' : 'bg-amber-100 text-amber-800'}`} onClick={() => setRef(r.id, !r.verified)}>{r.verified ? '✔ Verified' : 'Verify'}</button>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button className="btn-primary btn-sm flex-1" onClick={async () => { await updateListing(l.id, f); onClose() }}>Save</button>
        <button className="btn-danger btn-sm" onClick={() => window.confirm(`Delete ${l.name}?`) && deleteListing(l.id)}><Trash2 size={14} /></button>
      </div>
    </div>
  )
}
