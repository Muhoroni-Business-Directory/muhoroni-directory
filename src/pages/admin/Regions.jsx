import { useState } from 'react'
import { ChevronDown, ChevronRight, Plus, Pencil, Trash2 } from 'lucide-react'
import { useDB } from '../../lib/store.js'
import { COUNTIES } from '../../data/regions.js'
import { setCountyStatus, addSubLocation, renameSubLocation } from '../../lib/actions.js'

// Administrative & political unit mapper: County -> Sub-County -> Ward -> Sub-location
export default function Regions() {
  const db = useDB()
  const [open, setOpen] = useState({ kisumu: true, muhoroni: true })
  const toggle = (k) => setOpen({ ...open, [k]: !open[k] })

  return (
    <div className="space-y-2 text-sm">
      <p className="text-stone-600">Tap to expand. Switch a county on when its rollout starts. Sub-locations marked "placeholder" should be checked on the ground.</p>
      {COUNTIES.map((c) => {
        const status = db.countyStatus[c.id]
        return (
          <div key={c.id} className="card p-3">
            <div className="flex items-center justify-between">
              <button onClick={() => toggle(c.id)} className="flex items-center gap-1 font-bold">{open[c.id] ? <ChevronDown size={16} /> : <ChevronRight size={16} />} {c.name} County</button>
              <select className={`rounded-lg px-2 py-1 text-xs font-semibold ${status === 'active' ? 'bg-teal-100 text-teal-800' : 'bg-stone-100 text-stone-600'}`}
                value={status} onChange={(e) => setCountyStatus(c.id, e.target.value)}>
                <option value="active">Active</option><option value="coming_soon">Coming soon</option>
              </select>
            </div>
            {open[c.id] && (
              <ul className="mt-2 space-y-1 pl-4">
                {c.subCounties.map((sc) => (
                  <li key={sc.id}>
                    {sc.id === 'muhoroni' ? (
                      <>
                        <button onClick={() => toggle('muhoroni')} className="flex items-center gap-1 font-semibold text-teal-800">{open.muhoroni ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {sc.name} Sub-County <span className="badge bg-teal-100 text-teal-800">Pilot</span></button>
                        {open.muhoroni && <div className="mt-2 space-y-2">{db.wards.map((w) => <WardBox key={w.id} ward={w} agents={db.agents.filter((a) => a.wardIds.includes(w.id))} />)}</div>}
                      </>
                    ) : (
                      <span className="text-stone-500">{sc.name} <span className="text-xs">(coming soon)</span></span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

function WardBox({ ward, agents }) {
  const [name, setName] = useState('')
  return (
    <div className="rounded-xl bg-stone-50 p-3">
      <div className="flex justify-between"><b>{ward.name} Ward</b><span className="text-xs text-stone-500">{agents.length ? `Agents: ${agents.map((a) => a.code).join(', ')}` : 'No agent assigned'}</span></div>
      <ul className="mt-1 space-y-1">
        {ward.subLocations.map((s, i) => (
          <li key={i} className="flex items-center justify-between">
            <span>• {s}</span>
            <span className="flex gap-2 text-stone-400">
              <button onClick={() => { const n = window.prompt('Rename sub-location', s); if (n) renameSubLocation(ward.id, i, n) }} aria-label="Rename"><Pencil size={14} /></button>
              <button onClick={() => window.confirm(`Remove ${s}?`) && renameSubLocation(ward.id, i, '')} aria-label="Remove"><Trash2 size={14} /></button>
            </span>
          </li>
        ))}
      </ul>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { addSubLocation(ward.id, name); setName('') } }}>
        <input className="input py-1.5 text-sm" placeholder="Add sub-location / village" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-ghost btn-sm"><Plus size={14} /></button>
      </form>
    </div>
  )
}
