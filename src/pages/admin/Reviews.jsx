import { useState } from 'react'
import { Check, EyeOff, Eye, X } from 'lucide-react'
import { useDB } from '../../lib/store.js'
import { setReviewStatus, removeReviewPhoto } from '../../lib/actions.js'
import { Stars } from '../../components/Stars.jsx'

export default function Reviews() {
  const db = useDB()
  const [filter, setFilter] = useState('new')
  const rows = db.reviews.filter((r) => filter === 'all' || (filter === 'new' ? !r.moderated : filter === 'hidden' ? r.status === 'hidden' : r.photos?.length))
  const name = (id) => db.listings.find((l) => l.id === id)?.name || '?'
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        {[['new', 'To check'], ['photos', 'With photos'], ['hidden', 'Hidden'], ['all', 'All']].map(([id, l]) => (
          <button key={id} className={`chip ${filter === id ? 'chip-on' : ''}`} onClick={() => setFilter(id)}>{l}</button>
        ))}
      </div>
      <p className="text-sm text-stone-500">{rows.length} review(s)</p>
      {rows.slice(0, 100).map((r) => (
        <div key={r.id} className={`card p-3 text-sm ${r.status === 'hidden' ? 'opacity-60' : ''}`}>
          <div className="flex justify-between"><b>{name(r.listingId)}</b><Stars value={r.rating} size={12} /></div>
          <p className="text-stone-500">{r.residentName} • {r.service} • {new Date(r.createdAt).toLocaleDateString('en-KE')}</p>
          <p className="mt-1">{r.text}</p>
          {r.photos?.length > 0 && (
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {r.photos.map((p, i) => (
                <div key={i} className="relative shrink-0">
                  <img src={p.url} alt="" className="h-20 w-20 rounded object-cover" />
                  <button className="absolute right-0 top-0 rounded-full bg-black/60 p-0.5 text-white" onClick={() => removeReviewPhoto(r.id, i)} aria-label="Remove photo"><X size={12} /></button>
                </div>
              ))}
            </div>
          )}
          <div className="mt-2 flex gap-2">
            {!r.moderated && <button className="btn-primary btn-sm" onClick={() => setReviewStatus(r.id, 'published')}><Check size={14} /> OK</button>}
            {r.status === 'published'
              ? <button className="btn-ghost btn-sm" onClick={() => setReviewStatus(r.id, 'hidden')}><EyeOff size={14} /> Hide</button>
              : <button className="btn-ghost btn-sm" onClick={() => setReviewStatus(r.id, 'published')}><Eye size={14} /> Show</button>}
          </div>
        </div>
      ))}
    </div>
  )
}
