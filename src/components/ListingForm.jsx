import { useState } from 'react'
import { CATEGORIES, categoryById } from '../data/categories.js'
import { useDB } from '../lib/store.js'
import { isValidKenyanPhone } from '../lib/whatsapp.js'
import OfferingsEditor from './OfferingsEditor.jsx'
import GpsField from './GpsField.jsx'
import ConsentBox from './ConsentBox.jsx'

export const emptyListing = (type = 'business', wardId = '') => ({
  type, name: '', category: '', subCategory: '', wardId, subLocation: '', ownerName: '', phone: '', whatsapp: '',
  description: '', offerings: [{ name: '', price: null, unit: '' }], hours: 'Mon–Sat 8am–6pm', location: null, pin: '',
})

// Used by Field Agents and Admins to register a business or public facility.
export default function ListingForm({ initial, allowedWards, onSubmit, submitLabel = 'Save', extraButtons }) {
  const db = useDB()
  const [f, setF] = useState(initial)
  const [consent, setConsent] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const wards = db.wards.filter((w) => !allowedWards || allowedWards.includes(w.id))
  const ward = db.wards.find((w) => w.id === f.wardId)
  const cats = CATEGORIES.filter((c) => c.pillar === (f.type === 'facility' ? 'public' : 'business'))
  const isBiz = f.type === 'business'

  function validate() {
    if (isBiz && !isValidKenyanPhone(f.phone)) return 'Enter a valid Kenyan phone number for the business.'
    if (f.phone && !isValidKenyanPhone(f.phone)) return 'Phone number does not look right.'
    if (isBiz && !/^\d{6}$/.test(f.pin)) return 'Set a 6-digit PIN the owner will use to sign in.'
    if (isBiz && !consent) return 'The owner must agree to the consent notice.'
    return ''
  }

  function submit(e, mode) {
    e.preventDefault()
    const v = mode === 'draft' ? '' : validate()
    setErr(v)
    if (v) return
    onSubmit({ ...f, offerings: f.offerings.filter((o) => o.name.trim()) }, mode)
  }

  return (
    <form onSubmit={(e) => submit(e, 'submit')} className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200 p-1">
        {[['business', 'Business / service'], ['facility', 'Public facility']].map(([t, l]) => (
          <button type="button" key={t} onClick={() => setF({ ...f, type: t, category: '', subCategory: '' })} className={`rounded-lg py-2 text-sm ${f.type === t ? 'bg-white font-semibold shadow' : ''}`}>{l}</button>
        ))}
      </div>
      <div><label className="label">Name</label><input className="input" required value={f.name} onChange={set('name')} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">Category</label>
          <select className="input" required value={f.category} onChange={(e) => setF({ ...f, category: e.target.value, subCategory: '' })}>
            <option value="">Choose…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.short}</option>)}
          </select></div>
        <div><label className="label">Type</label>
          <select className="input" required value={f.subCategory} onChange={set('subCategory')} disabled={!f.category}>
            <option value="">Choose…</option>{(categoryById[f.category]?.sub || []).map((s) => <option key={s}>{s}</option>)}
          </select></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">Ward</label>
          <select className="input" required value={f.wardId} onChange={(e) => setF({ ...f, wardId: e.target.value, subLocation: '' })}>
            <option value="">Choose…</option>{wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select></div>
        <div><label className="label">Sub-location</label>
          <select className="input" value={f.subLocation} onChange={set('subLocation')}>
            <option value="">Choose…</option>{(ward?.subLocations || []).map((s) => <option key={s}>{s}</option>)}
          </select></div>
      </div>
      {isBiz && <div><label className="label">Owner name</label><input className="input" required value={f.ownerName} onChange={set('ownerName')} /></div>}
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">Phone {isBiz ? '' : '(optional)'}</label><input className="input" inputMode="tel" required={isBiz} value={f.phone} onChange={set('phone')} placeholder="07XX XXX XXX" /></div>
        <div><label className="label">WhatsApp (if different)</label><input className="input" inputMode="tel" value={f.whatsapp || ''} onChange={set('whatsapp')} /></div>
      </div>
      <div><label className="label">Description</label><textarea className="input" rows={2} value={f.description} onChange={set('description')} /></div>
      <div><label className="label">{isBiz ? 'Services & prices (KES)' : 'Services offered'}</label><OfferingsEditor value={f.offerings} onChange={(v) => setF({ ...f, offerings: v })} priced={isBiz} /></div>
      <div><label className="label">Opening hours</label><input className="input" value={f.hours} onChange={set('hours')} /></div>
      <div><span className="label">Exact location</span><GpsField value={f.location} onChange={(v) => setF({ ...f, location: v })} fallbackCenter={ward?.center} /></div>
      {isBiz && (
        <>
          <div><label className="label">Owner sign-in PIN (6 digits)</label><input className="input" inputMode="numeric" maxLength={6} value={f.pin} onChange={set('pin')} placeholder="Give this PIN to the owner" /></div>
          <ConsentBox purpose="business" checked={consent} onChange={setConsent} label="The business owner has read (or been read) this notice and agrees" />
        </>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2">
        {extraButtons?.(submit)}
        <button className="btn-primary flex-1">{submitLabel}</button>
      </div>
    </form>
  )
}
