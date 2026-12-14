import { Link } from 'react-router-dom'
import { BadgeCheck, MapPin, Navigation } from 'lucide-react'
import CategoryIcon from './CategoryIcon.jsx'
import { Stars } from './Stars.jsx'
import { formatKm } from '../lib/geo.js'
import { useDB } from '../lib/store.js'

export default function ListingCard({ listing, stats, distance }) {
  const db = useDB()
  const ward = db.wards.find((w) => w.id === listing.wardId)
  const cover = listing.portfolio?.[0]?.url
  return (
    <Link to={`/listing/${listing.id}`} className="card flex gap-3 p-3 active:bg-stone-50">
      {cover ? <img src={cover} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" /> : <CategoryIcon id={listing.category} size="lg" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <h3 className="truncate font-semibold text-stone-900">{listing.name}</h3>
          {listing.verified && <BadgeCheck size={16} className="mt-0.5 shrink-0 text-teal-600" aria-label="Verified" />}
        </div>
        <p className="truncate text-sm text-stone-500">{listing.subCategory}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-600">
          {stats.reviewCount > 0 ? (
            <span className="flex items-center gap-1"><Stars value={stats.avgRating} size={12} /> {stats.avgRating.toFixed(1)} ({stats.reviewCount})</span>
          ) : <span className="text-stone-400">No reviews yet</span>}
          <span className="flex items-center gap-0.5"><MapPin size={12} />{ward?.name}</span>
          {distance != null && <span className="flex items-center gap-0.5 font-semibold text-blue-700"><Navigation size={12} />{formatKm(distance)}</span>}
          {stats.minPrice != null && <span>From KES {stats.minPrice.toLocaleString()}</span>}
          {stats.verifiedRefs > 0 && <span className="text-teal-700">{stats.verifiedRefs} verified ref{stats.verifiedRefs > 1 ? 's' : ''}</span>}
        </div>
      </div>
    </Link>
  )
}
