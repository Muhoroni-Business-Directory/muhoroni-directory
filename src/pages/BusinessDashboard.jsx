import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Save, Eye, BadgeCheck, Clock, Plus, Trash2, CheckCircle2 } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { updateListing } from '../lib/actions.js'
import { listingStats } from '../lib/ranking.js'
import { isValidKenyanPhone } from '../lib/whatsapp.js'
import OfferingsEditor from '../components/OfferingsEditor.jsx'
import GpsField from '../components/GpsField.jsx'
import PhotoPicker from '../components/PhotoPicker.jsx'
import { Stars } from '../components/Stars.jsx'
import { makeConsent } from '../lib/consent.js'

export default function BusinessDashboard() {
  const db = useDB()
  const session = useSession()
  const listing = db.listings.find((l) => l.id === session.id)
  const [f, setF] = useState(() => listing && structuredClone(listing))
  const [saved, setSaved] = useState(false)
  const [err, setErr] = useState('')
  const [ref, setRef] = useState({ clientName: '', clientPhone: '', workDone: '', consent: false })
  if (!listing) return <p className="card p-6">Your business listing was not found.</p>

  const stats = listingStats(listing, db.reviews)
  const ward = db.wards.find((w) => w.id === listing.wardId)
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setSaved(false) }
  const patch = (k, v) => { setF({ ...f, [k]: v }); setSaved(false) }

  async function save() {
    setErr('')
    if (f.whatsapp && !isValidKenyanPhone(f.whatsapp)) return setErr('WhatsApp number does not look right.')
    await updateListing(listing.id, {
      description: f.description, hours: f.hours, whatsapp: f.whatsapp, location: f.location,
      offerings: f.offerings.filter((o) => o.name.trim()), portfolio: f.portfolio, references: f.references,
    })
    setSaved(true)
  }

  function addRef(e) {
    e.preventDefault()
    if (!isValidKenyanPhone(ref.clientPhone)) return setErr('Client phone number does not look right.')
    if (!ref.consent) return setErr('Confirm the client agreed to be contacted.')
    if (f.references.length >= 10) return setErr('Maximum 10 references.')
    patch('references', [...f.references, { id: `ref-${Date.now()}`, clientName: ref.clientName, clientPhone: ref.clientPhone, workDone: ref.workDone, verified: false, consent: makeConsent('reference') }])
    setRef({ clientName: '', clientPhone: '', workDone: '', consent: false })
    setErr('')
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="h1">{listing.name}</h1>
          <p className="text-sm text-stone-500">{listing.subCategory} • {ward?.name}</p>
        </div>
        <Link to={`/listing/${listing.id}`} className="btn-ghost btn-sm"><Eye size={16} /> View</Link>
      </div>

      <section className="grid grid-cols-3 gap-2 text-center text-sm">
        <div className="card p-2"><Stars value={stats.avgRating} size={12} /><div className="font-bold">{stats.avgRating ? stats.avgRating.toFixed(1) : '–'}</div><div className="text-xs text-stone-500">{stats.reviewCount} reviews</div></div>
        <div className="card p-2"><div className="text-xl font-bold">{stats.verifiedRefs}</div><div className="text-xs text-stone-500">verified refs</div></div>
        <div className="card p-2">
          {listing.status === 'approved' ? <BadgeCheck className="mx-auto text-teal-600" /> : <Clock className="mx-auto text-amber-500" />}
          <div className="text-xs capitalize text-stone-500">{listing.status === 'approved' ? 'Live' : 'Awaiting approval'}</div>
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="h2">Profile</h2>
        <div><label className="label">Description</label><textarea className="input" rows={3} value={f.description} onChange={set('description')} /></div>
        <div><label className="label">Opening hours</label><input className="input" value={f.hours} onChange={set('hours')} /></div>
        <div><label className="label">WhatsApp number (if different from {listing.phone})</label><input className="input" inputMode="tel" value={f.whatsapp || ''} onChange={set('whatsapp')} /></div>
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="h2">Services & prices</h2>
        <OfferingsEditor value={f.offerings} onChange={(v) => patch('offerings', v)} />
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="h2">Pin your exact location</h2>
        <GpsField value={f.location} onChange={(v) => patch('location', v)} fallbackCenter={ward?.center} />
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="h2">Portfolio of work</h2>
        <p className="text-sm text-stone-600">Show your best work. Add a caption with the service for each photo.</p>
        <PhotoPicker photos={f.portfolio} onChange={(v) => patch('portfolio', v)} folder={`portfolio/${listing.id}`} withCaptions />
      </section>

      <section className="card space-y-3 p-4">
        <h2 className="h2">Client references</h2>
        <p className="text-sm text-stone-600">Add happy clients. Our team will call them to confirm, then a <b>verified</b> badge shows on your listing. Client details are kept private.</p>
        <ul className="space-y-1 text-sm">
          {f.references.map((r) => (
            <li key={r.id} className="flex items-center justify-between rounded-lg bg-stone-50 p-2">
              <span>{r.workDone} <span className="text-stone-500">• {r.clientName}</span></span>
              <span className="flex items-center gap-2">
                {r.verified ? <span className="badge bg-teal-100 text-teal-800"><CheckCircle2 size={12} /> Verified</span> : <span className="badge bg-amber-100 text-amber-800">Pending</span>}
                {!r.verified && <button onClick={() => patch('references', f.references.filter((x) => x.id !== r.id))} className="text-stone-400" aria-label="Remove"><Trash2 size={16} /></button>}
              </span>
            </li>
          ))}
        </ul>
        <form onSubmit={addRef} className="space-y-2 rounded-xl bg-stone-50 p-3">
          <div className="grid grid-cols-2 gap-2">
            <input className="input py-2" placeholder="Client name" required value={ref.clientName} onChange={(e) => setRef({ ...ref, clientName: e.target.value })} />
            <input className="input py-2" placeholder="Client phone" inputMode="tel" required value={ref.clientPhone} onChange={(e) => setRef({ ...ref, clientPhone: e.target.value })} />
          </div>
          <input className="input py-2" placeholder="Work done (e.g. Tank installation)" required value={ref.workDone} onChange={(e) => setRef({ ...ref, workDone: e.target.value })} />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 accent-teal-700" checked={ref.consent} onChange={(e) => setRef({ ...ref, consent: e.target.checked })} /> The client agreed to be called by directory staff to confirm this job.</label>
          <button className="btn-ghost btn-sm"><Plus size={16} /> Add reference</button>
        </form>
      </section>

      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="sticky bottom-20 z-10">
        <button onClick={save} className="btn-primary w-full shadow-lg">{saved ? <><CheckCircle2 size={18} /> Saved</> : <><Save size={18} /> Save changes</>}</button>
      </div>
    </div>
  )
}
