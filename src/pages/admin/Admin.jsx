import { useState } from 'react'
import { LayoutDashboard, Building2, MessageSquare, Map, Users, UserCog, Banknote } from 'lucide-react'
import Overview from './Overview.jsx'
import Listings from './Listings.jsx'
import Reviews from './Reviews.jsx'
import Regions from './Regions.jsx'
import Agents from './Agents.jsx'
import Members from './Members.jsx'
import Monetization from './Monetization.jsx'
import { useDB } from '../../lib/store.js'

const TABS = [
  ['overview', 'Overview', LayoutDashboard, Overview],
  ['listings', 'Listings', Building2, Listings],
  ['reviews', 'Reviews', MessageSquare, Reviews],
  ['regions', 'Regions', Map, Regions],
  ['agents', 'Agents', UserCog, Agents],
  ['members', 'Members', Users, Members],
  ['money', 'Monetization', Banknote, Monetization],
]

export default function Admin() {
  const [tab, setTab] = useState('overview')
  const db = useDB()
  const pending = db.listings.filter((l) => l.status === 'pending').length
  const unmod = db.reviews.filter((r) => !r.moderated).length
  const Cur = TABS.find((t) => t[0] === tab)[3]
  return (
    <div className="space-y-4">
      <h1 className="h1">Super Admin Command Center</h1>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {TABS.map(([id, l, Icon]) => (
          <button key={id} className={`chip ${tab === id ? 'chip-on' : ''}`} onClick={() => setTab(id)}>
            <Icon size={14} /> {l}
            {id === 'listings' && pending > 0 && <span className="badge bg-amber-400 text-stone-900">{pending}</span>}
            {id === 'reviews' && unmod > 0 && <span className="badge bg-amber-400 text-stone-900">{unmod}</span>}
          </button>
        ))}
      </div>
      <Cur goTo={setTab} />
    </div>
  )
}
