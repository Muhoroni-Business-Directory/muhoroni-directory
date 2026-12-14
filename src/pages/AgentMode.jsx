import { useEffect, useMemo, useState } from 'react'
import { Copy, Share2, Building2, UserPlus, FileClock, ListChecks, RefreshCw, Trash2, WifiOff, CheckCircle2, Save } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { createListing, registerResident } from '../lib/actions.js'
import { inviteLink, inviteMessage, waShare, waLink, isValidKenyanPhone } from '../lib/whatsapp.js'
import { loadDrafts, saveDrafts } from '../lib/drafts.js'
import ListingForm, { emptyListing } from '../components/ListingForm.jsx'
import ConsentBox from '../components/ConsentBox.jsx'
import { useOnline } from '../components/Layout.jsx'

const TABS = [['listing', 'Business / Facility', Building2], ['resident', 'Resident', UserPlus], ['drafts', 'Drafts', FileClock], ['mine', 'My entries', ListChecks]]

export default function AgentMode() {
  const db = useDB()
  const session = useSession()
  const online = useOnline()
  const agent = db.agents.find((a) => a.id === session.id)
  const [tab, setTab] = useState('listing')
  const [drafts, setDraftsState] = useState(() => loadDrafts(session.id))
  const [toast, setToast] = useState('')
  const [formKey, setFormKey] = useState(0)
  const [copied, setCopied] = useState(false)
  const setDrafts = (d) => { setDraftsState(d); saveDrafts(session.id, d) }

  const mine = useMemo(() => ({
    listings: db.listings.filter((l) => l.createdBy === agent?.code),
    residents: db.residents.filter((r) => r.ref === agent?.code),
  }), [db, agent])

  useEffect(() => {
    if (online && drafts.some((d) => d.queued)) syncAll() // auto-upload when signal returns
  }, [online]) // eslint-disable-line

  if (!agent) return <p className="card p-6">Agent account not found.</p>
  const wards = db.wards.filter((w) => agent.wardIds.includes(w.id))
  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 3500) }

  async function upload(d) {
    if (d.kind === 'listing') await createListing(d.data, agent.code)
    else await registerResident({ ...d.data, ref: agent.code, capturedBy: agent.code }, { signInAfter: false })
  }

  async function syncAll() {
    const left = []
    let ok = 0
    for (const d of loadDrafts(session.id)) {
      if (!d.queued) { left.push(d); continue }
      try { await upload(d); ok++ } catch (e) { left.push({ ...d, error: e.message }) }
    }
    setDrafts(left)
    if (ok) flash(`${ok} saved entr${ok === 1 ? 'y' : 'ies'} uploaded.`)
  }

  async function submitEntry(kind, data, mode) {
    const draft = { id: `d-${Date.now()}`, kind, data, savedAt: new Date().toISOString(), queued: mode !== 'draft' }
    if (mode === 'draft' || !navigator.onLine) {
      setDrafts([draft, ...drafts])
      flash(mode === 'draft' ? 'Draft saved on this phone.' : 'No network: saved on this phone. It will upload automatically when you are back online.')
    } else {
      try { await upload(draft); flash(kind === 'listing' ? 'Listing sent for admin approval ✔' : 'Resident registered ✔') }
      catch (e) { flash(e.message); return false }
    }
    setFormKey((k) => k + 1)
    return true
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-teal-800 p-4 text-white">
        <p className="text-sm opacity-80">Field Agent Mode</p>
        <h1 className="text-xl font-bold">{agent.name}</h1>
        <p className="text-sm">Code <b>{agent.code}</b> • Wards: {wards.map((w) => w.name).join(', ')}</p>
        <div className="mt-3 rounded-xl bg-white/10 p-2 text-xs break-all">{inviteLink(agent.code)}</div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button className="btn bg-white/20 py-2 text-sm" onClick={() => { navigator.clipboard?.writeText(inviteLink(agent.code)); setCopied(true) }}><Copy size={16} /> {copied ? 'Copied' : 'Copy link'}</button>
          <a className="btn-wa py-2 text-sm" target="_blank" rel="noreferrer" href={waShare(inviteMessage(agent.code))}><Share2 size={16} /> Share on WhatsApp</a>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          <div><b className="text-lg">{mine.residents.length}</b><br />residents</div>
          <div><b className="text-lg">{mine.listings.length}</b><br />listings</div>
          <div><b className="text-lg">{drafts.length}</b><br />on phone</div>
        </div>
      </section>

      {!online && <p className="flex items-center gap-2 rounded-xl bg-amber-100 p-3 text-sm text-amber-900"><WifiOff size={16} /> You are offline. Keep working: entries are saved on this phone and upload when the network returns.</p>}
      {toast && <p className="flex items-center gap-2 rounded-xl bg-teal-100 p-3 text-sm text-teal-900"><CheckCircle2 size={16} /> {toast}</p>}

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map(([id, l, Icon]) => (
          <button key={id} className={`chip ${tab === id ? 'chip-on' : ''}`} onClick={() => setTab(id)}><Icon size={14} /> {l}{id === 'drafts' && drafts.length ? ` (${drafts.length})` : ''}</button>
        ))}
      </div>

      {tab === 'listing' && (
        <section className="card p-4">
          <h2 className="h2 mb-3">Register a business or public facility</h2>
          <ListingForm key={formKey} initial={emptyListing('business', wards[0]?.id)} allowedWards={agent.wardIds}
            submitLabel="Submit" onSubmit={(data, mode) => submitEntry('listing', data, mode)}
            extraButtons={(submit) => <button type="button" className="btn-ghost flex-1" onClick={(e) => submit(e, 'draft')}><Save size={16} /> Save draft</button>} />
        </section>
      )}

      {tab === 'resident' && <ResidentCapture wards={wards} agent={agent} onSubmit={(data) => submitEntry('resident', data, 'submit')} />}

      {tab === 'drafts' && (
        <section className="space-y-2">
          <button className="btn-primary w-full" disabled={!online || !drafts.length} onClick={async () => { setDrafts(drafts.map((d) => ({ ...d, queued: true }))); await syncAll() }}><RefreshCw size={18} /> Upload all now</button>
          {drafts.map((d) => (
            <div key={d.id} className="card flex items-center justify-between p-3 text-sm">
              <div>
                <b>{d.data.name || '(no name)'}</b> <span className="text-stone-500">• {d.kind === 'listing' ? d.data.type : 'resident'}</span>
                <p className="text-xs text-stone-500">Saved {new Date(d.savedAt).toLocaleString('en-KE')} • {d.queued ? 'waiting for network' : 'draft'}</p>
                {d.error && <p className="text-xs text-red-600">{d.error}</p>}
              </div>
              <button className="text-stone-400" onClick={() => setDrafts(drafts.filter((x) => x.id !== d.id))} aria-label="Delete"><Trash2 size={18} /></button>
            </div>
          ))}
          {!drafts.length && <p className="card p-6 text-center text-stone-500">No drafts on this phone.</p>}
        </section>
      )}

      {tab === 'mine' && (
        <section className="space-y-2 text-sm">
          <h2 className="h2">Listings I registered</h2>
          {mine.listings.map((l) => (
            <div key={l.id} className="card flex justify-between p-3"><span>{l.name}</span><span className={`badge ${l.status === 'approved' ? 'bg-teal-100 text-teal-800' : l.status === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{l.status}</span></div>
          ))}
          <h2 className="h2 pt-2">Residents who joined with my code</h2>
          <p className="card p-3">{mine.residents.length} residents</p>
        </section>
      )}
    </div>
  )
}

function ResidentCapture({ wards, agent, onSubmit }) {
  const [f, setF] = useState({ name: '', phone: '', wardId: wards[0]?.id || '', subLocation: '' })
  const [consent, setConsent] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)
  const ward = wards.find((w) => w.id === f.wardId)

  async function submit(e) {
    e.preventDefault()
    if (!isValidKenyanPhone(f.phone)) return setErr('Enter a valid Kenyan WhatsApp number.')
    if (!consent) return setErr('The resident must agree to the consent notice.')
    const pin = String(Math.floor(100000 + Math.random() * 900000))
    const ok = await onSubmit({ ...f, pin, marketingOptIn: false })
    if (ok) setDone({ ...f, pin })
  }

  if (done) {
    const msg = `Welcome to the Muhoroni Directory, ${done.name.split(' ')[0]}! Sign in at ${window.location.origin}/login with your number ${done.phone} and PIN ${done.pin}.`
    return (
      <section className="card space-y-3 p-4 text-center">
        <CheckCircle2 className="mx-auto text-teal-600" size={40} />
        <p><b>{done.name}</b> is registered. Their sign-in PIN is <b className="text-xl">{done.pin}</b></p>
        <a className="btn-wa w-full" target="_blank" rel="noreferrer" href={waLink(done.phone, msg)}><Share2 size={16} /> Send PIN to resident on WhatsApp</a>
        <button className="btn-ghost w-full" onClick={() => { setDone(null); setF({ name: '', phone: '', wardId: wards[0]?.id || '', subLocation: '' }); setConsent(false) }}><UserPlus size={16} /> Register another resident</button>
      </section>
    )
  }

  return (
    <form onSubmit={submit} className="card space-y-3 p-4">
      <h2 className="h2">Register a resident</h2>
      <p className="text-sm text-stone-600">Read the notice below to the resident before saving.</p>
      <div><label className="label">Full name</label><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
      <div><label className="label">WhatsApp number</label><input className="input" inputMode="tel" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">Ward</label><select className="input" value={f.wardId} onChange={(e) => setF({ ...f, wardId: e.target.value, subLocation: '' })}>{wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
        <div><label className="label">Sub-location</label><select className="input" value={f.subLocation} onChange={(e) => setF({ ...f, subLocation: e.target.value })}><option value="">—</option>{ward?.subLocations.map((s) => <option key={s}>{s}</option>)}</select></div>
      </div>
      <ConsentBox purpose="resident" checked={consent} onChange={setConsent} label="The resident has heard this notice and agrees" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn-primary w-full"><UserPlus size={18} /> Register resident ({agent.code})</button>
    </form>
  )
}
