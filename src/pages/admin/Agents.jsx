import { useState } from 'react'
import { Plus, Pencil } from 'lucide-react'
import { useDB } from '../../lib/store.js'
import { saveAgent } from '../../lib/actions.js'
import { inviteLink, isValidKenyanPhone } from '../../lib/whatsapp.js'

const blank = { name: '', phone: '', code: '', pin: '', wardIds: [], active: true }

export default function Agents() {
  const db = useDB()
  const [edit, setEdit] = useState(null)
  return (
    <div className="space-y-3 text-sm">
      <button className="btn-primary w-full" onClick={() => setEdit({ ...blank, code: `AG-${String(db.agents.length + 1).padStart(3, '0')}` })}><Plus size={18} /> Add onboarding assistant</button>
      {edit && <AgentForm agent={edit} wards={db.wards} onDone={() => setEdit(null)} taken={db.agents.filter((a) => a.id !== edit.id).map((a) => a.code.toLowerCase())} />}
      {db.agents.map((a) => (
        <div key={a.id} className={`card p-3 ${a.active ? '' : 'opacity-60'}`}>
          <div className="flex justify-between"><b>{a.name}</b><button onClick={() => setEdit(a)} className="text-stone-500"><Pencil size={16} /></button></div>
          <p className="text-stone-500">{a.code} • {a.phone} • {a.active ? 'Active' : 'Disabled'}</p>
          <p>Zones: {a.wardIds.map((id) => db.wards.find((w) => w.id === id)?.name).join(', ') || '—'}</p>
          <p>Residents: <b>{db.residents.filter((r) => r.ref === a.code).length}</b> • Listings: <b>{db.listings.filter((l) => l.createdBy === a.code).length}</b></p>
          <p className="mt-1 break-all text-xs text-teal-700">{inviteLink(a.code)}</p>
        </div>
      ))}
    </div>
  )
}

function AgentForm({ agent, wards, onDone, taken }) {
  const [f, setF] = useState({ ...agent, pin: '' })
  const [err, setErr] = useState('')
  async function submit(e) {
    e.preventDefault()
    if (!isValidKenyanPhone(f.phone)) return setErr('Phone number does not look right.')
    if ((!f.id || f.pin) && !/^\d{6}$/.test(f.pin || '')) return setErr('PIN must be exactly 6 numbers.')
    if (taken.includes(f.code.toLowerCase())) return setErr('That code is already used.')
    await saveAgent({ ...f, pin: f.pin || agent.pin })
    onDone()
  }
  const toggleWard = (id) => setF({ ...f, wardIds: f.wardIds.includes(id) ? f.wardIds.filter((x) => x !== id) : [...f.wardIds, id] })
  return (
    <form onSubmit={submit} className="card space-y-2 p-3">
      <input className="input py-2" placeholder="Full name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <input className="input py-2" placeholder="Phone" required value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input className="input py-2" placeholder="Code" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, '') })} />
        <input className="input py-2" placeholder={f.id ? "New PIN (optional)" : "6-digit PIN"} required={!f.id} value={f.pin || ''} onChange={(e) => setF({ ...f, pin: e.target.value })} />
      </div>
      <p className="font-semibold">Assigned zones (wards)</p>
      <div className="flex flex-wrap gap-2">
        {wards.map((w) => <button type="button" key={w.id} className={`chip ${f.wardIds.includes(w.id) ? 'chip-on' : ''}`} onClick={() => toggleWard(w.id)}>{w.name}</button>)}
      </div>
      <label className="flex items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-teal-700" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
      {err && <p className="text-red-600">{err}</p>}
      <div className="flex gap-2"><button type="button" className="btn-ghost btn-sm flex-1" onClick={onDone}>Cancel</button><button className="btn-primary btn-sm flex-1">Save</button></div>
    </form>
  )
}
