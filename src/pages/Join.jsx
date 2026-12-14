import { useState } from 'react'
import { useSearchParams, useNavigate, Link } from 'react-router-dom'
import { MessageCircle, UserPlus } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { registerResident } from '../lib/actions.js'
import { isValidKenyanPhone } from '../lib/whatsapp.js'
import ConsentBox from '../components/ConsentBox.jsx'

export default function Join() {
  const db = useDB()
  const [params] = useSearchParams()
  const ref = params.get('ref') || ''
  const agent = db.agents.find((a) => a.code.toLowerCase() === ref.toLowerCase())
  const nav = useNavigate()
  const [f, setF] = useState({ name: '', phone: '', wardId: agent?.wardIds?.[0] || '', subLocation: '', pin: '', pin2: '' })
  const [consent, setConsent] = useState(false)
  const [optIn, setOptIn] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const ward = db.wards.find((w) => w.id === f.wardId)

  async function submit(e) {
    e.preventDefault()
    setErr('')
    if (!isValidKenyanPhone(f.phone)) return setErr('Enter a valid Kenyan WhatsApp number, e.g. 0712 345 678.')
    if (!/^\d{6}$/.test(f.pin)) return setErr('Your PIN must be exactly 6 numbers.')
    if (f.pin !== f.pin2) return setErr('The two PINs do not match.')
    if (!consent) return setErr('Please tick the consent box to continue.')
    setBusy(true)
    try {
      await registerResident({ ...f, ref: agent ? agent.code : ref || 'direct', marketingOptIn: optIn })
      nav('/?welcome=1')
    } catch (e2) { setErr(e2.message) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#25D366]/10 p-4 ring-1 ring-[#25D366]/40">
        <h1 className="h1 flex items-center gap-2"><MessageCircle className="text-[#25D366]" /> Join the directory</h1>
        <p className="mt-1 text-stone-700">Free membership for residents of Muhoroni Sub-County.</p>
        {agent ? <p className="mt-2 text-sm">You were invited by <b>{agent.name}</b> (code {agent.code}).</p>
          : ref ? <p className="mt-2 text-sm">Invite code: <b>{ref}</b></p> : null}
      </div>

      <form onSubmit={submit} className="card space-y-3 p-4">
        <div><label className="label" htmlFor="n">Full name</label><input id="n" className="input" required minLength={2} autoComplete="name" value={f.name} onChange={set('name')} /></div>
        <div><label className="label" htmlFor="p">WhatsApp phone number</label><input id="p" className="input" required inputMode="tel" autoComplete="tel" placeholder="07XX XXX XXX" value={f.phone} onChange={set('phone')} /></div>
        <div>
          <label className="label" htmlFor="w">Your ward</label>
          <select id="w" className="input" required value={f.wardId} onChange={(e) => setF({ ...f, wardId: e.target.value, subLocation: '' })}>
            <option value="">Choose your ward…</option>
            {db.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        {ward && (
          <div>
            <label className="label" htmlFor="sl">Sub-location / village (optional)</label>
            <select id="sl" className="input" value={f.subLocation} onChange={set('subLocation')}>
              <option value="">Prefer not to say</option>
              {ward.subLocations.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label" htmlFor="pin">Create 6-digit PIN</label><input id="pin" className="input" type="password" inputMode="numeric" maxLength={6} required value={f.pin} onChange={set('pin')} /></div>
          <div><label className="label" htmlFor="pin2">Repeat PIN</label><input id="pin2" className="input" type="password" inputMode="numeric" maxLength={6} required value={f.pin2} onChange={set('pin2')} /></div>
        </div>
        <p className="-mt-1 text-xs text-stone-500">You will use your phone number and this PIN to sign in on another phone.</p>

        <ConsentBox purpose="resident" checked={consent} onChange={setConsent} />
        <label className="flex items-start gap-3 text-sm text-stone-700">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-teal-700" checked={optIn} onChange={(e) => setOptIn(e.target.checked)} />
          <span>Optional: send me occasional directory news on WhatsApp. I can stop this any time.</span>
        </label>

        {err && <p className="text-sm text-red-600">{err}</p>}
        <button className="btn-primary w-full text-lg" disabled={busy}><UserPlus /> Join now</button>
        <p className="text-center text-sm">Already joined? <Link to="/login" className="text-teal-700 underline">Sign in</Link></p>
      </form>
    </div>
  )
}
