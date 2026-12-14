import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { List, Map as MapIcon, Navigation, Search, X, Loader2 } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { accessFor } from '../lib/access.js'
import { CATEGORIES, categoryById } from '../data/categories.js'
import { listingStats, rankListings, SORTS } from '../lib/ranking.js'
import { getMyPosition } from '../lib/geo.js'
import ListingCard from '../components/ListingCard.jsx'
import { ListingsMap } from '../components/MapView.jsx'
import Gate from './Gate.jsx'

export default function Directory() {
  const db = useDB()
  const session = useSession()
  const access = accessFor(session)
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState('list')
  const [myPos, setMyPos] = useState(null)
  const [gpsBusy, setGpsBusy] = useState(false)
  const [gpsErr, setGpsErr] = useState('')

  const q = params.get('q') || ''
  const cat = params.get('cat') || ''
  const sub = params.get('sub') || ''
  const ward = params.get('ward') || ''
  const sort = params.get('sort') || 'best'
  const setP = (k, v) => {
    const n = new URLSearchParams(params)
    if (v) n.set(k, v); else n.delete(k)
    if (k === 'cat') n.delete('sub')
    setParams(n, { replace: true })
  }

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const items = db.listings
      .filter((l) => l.status === 'approved')
      .filter((l) => !cat || l.category === cat)
      .filter((l) => !sub || l.subCategory === sub)
      .filter((l) => !ward || l.wardId === ward)
      .filter((l) => !needle || [l.name, l.subCategory, l.description, l.subLocation, ...l.offerings.map((o) => o.name)].join(' ').toLowerCase().includes(needle))
      .map((listing) => ({ listing, stats: listingStats(listing, db.reviews) }))
    return rankListings(items, sort, myPos)
  }, [db, q, cat, sub, ward, sort, myPos])

  async function chooseSort(id) {
    if (id === 'near' && !myPos) {
      setGpsBusy(true); setGpsErr('')
      try { setMyPos(await getMyPosition()) } catch (e) { setGpsErr(e.message); setGpsBusy(false); return }
      setGpsBusy(false)
    }
    setP('sort', id === 'best' ? '' : id)
  }

  if (access !== 'full') return <Gate paywall={access === 'paywall'} />

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-3.5 text-stone-400" size={20} />
        <input className="input pl-10 pr-10" placeholder="Search name, service or place" value={q} onChange={(e) => setP('q', e.target.value)} />
        {q && <button className="absolute right-3 top-3.5 text-stone-400" onClick={() => setP('q', '')} aria-label="Clear"><X size={20} /></button>}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <select className="input py-2" value={cat} onChange={(e) => setP('cat', e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          <optgroup label="Businesses & Services">
            {CATEGORIES.filter((c) => c.pillar === 'business').map((c) => <option key={c.id} value={c.id}>{c.short}</option>)}
          </optgroup>
          <optgroup label="Public Facilities">
            {CATEGORIES.filter((c) => c.pillar === 'public').map((c) => <option key={c.id} value={c.id}>{c.short}</option>)}
          </optgroup>
        </select>
        <select className="input py-2" value={ward} onChange={(e) => setP('ward', e.target.value)} aria-label="Ward">
          <option value="">All wards</option>
          {db.wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
      </div>

      {cat && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          <button className={`chip ${!sub ? 'chip-on' : ''}`} onClick={() => setP('sub', '')}>All</button>
          {categoryById[cat].sub.map((s) => (
            <button key={s} className={`chip ${sub === s ? 'chip-on' : ''}`} onClick={() => setP('sub', s)}>{s}</button>
          ))}
        </div>
      )}

      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Sort by</p>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          {SORTS.map((s) => (
            <button key={s.id} className={`chip ${sort === s.id ? 'chip-on' : ''}`} onClick={() => chooseSort(s.id)}>
              {s.id === 'near' && (gpsBusy ? <Loader2 size={14} className="animate-spin" /> : <Navigation size={14} />)}{s.label}
            </button>
          ))}
        </div>
        {gpsErr && <p className="mt-1 text-sm text-red-600">{gpsErr}</p>}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-stone-600"><b>{results.length}</b> result{results.length !== 1 && 's'}</p>
        <div className="flex rounded-lg bg-stone-200 p-0.5">
          <button onClick={() => setView('list')} className={`flex items-center gap-1 rounded-md px-3 py-1 text-sm ${view === 'list' ? 'bg-white shadow' : ''}`}><List size={16} /> List</button>
          <button onClick={() => setView('map')} className={`flex items-center gap-1 rounded-md px-3 py-1 text-sm ${view === 'map' ? 'bg-white shadow' : ''}`}><MapIcon size={16} /> Map</button>
        </div>
      </div>

      {view === 'map' ? (
        <ListingsMap items={results} myPos={myPos} height={480} />
      ) : (
        <div className="space-y-2">
          {results.map((r) => <ListingCard key={r.listing.id} {...r} />)}
          {!results.length && <p className="card p-6 text-center text-stone-500">Nothing found. Try another word, category or ward.</p>}
        </div>
      )}
    </div>
  )
}
