import { useMemo, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, BadgeCheck, Clock, Heart, MapPin, MessageCircle, Phone, Navigation, Star, Info, Flag } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { accessFor } from '../lib/access.js'
import { categoryById } from '../data/categories.js'
import { listingStats } from '../lib/ranking.js'
import { waLink, telLink, inquiryMessage } from '../lib/whatsapp.js'
import { toggleFavorite, addReview } from '../lib/actions.js'
import CategoryIcon from '../components/CategoryIcon.jsx'
import { Stars, StarInput } from '../components/Stars.jsx'
import { SingleMap } from '../components/MapView.jsx'
import PhotoPicker from '../components/PhotoPicker.jsx'
import ConsentBox from '../components/ConsentBox.jsx'
import Gate from './Gate.jsx'

export default function ListingDetail() {
  const { id } = useParams()
  const db = useDB()
  const session = useSession()
  const navigate = useNavigate()
  const access = accessFor(session)
  const listing = db.listings.find((l) => l.id === id)
  const reviews = useMemo(() => db.reviews.filter((r) => r.listingId === id && r.status === 'published'), [db.reviews, id])
  const [photo, setPhoto] = useState(null)

  if (access !== 'full') return <Gate paywall={access === 'paywall'} />
  if (!listing) return <p className="card p-6">Listing not found. <Link to="/directory" className="text-teal-700 underline">Back to search</Link></p>

  const stats = listingStats(listing, db.reviews)
  const ward = db.wards.find((w) => w.id === listing.wardId)
  const cat = categoryById[listing.category]
  const fav = session?.role === 'resident' && (db.favorites[session.id] || []).includes(listing.id)
  const contact = listing.whatsapp || listing.phone
  const me = session?.role === 'resident' ? db.residents.find((r) => r.id === session.id) : null
  const alreadyReviewed = me && reviews.some((r) => r.residentId === me.id)

  return (
    <div className="space-y-4">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-stone-600"><ArrowLeft size={16} /> Back</button>

      <section className="card p-4">
        <div className="flex gap-3">
          <CategoryIcon id={listing.category} size="lg" />
          <div className="min-w-0">
            <h1 className="text-xl font-bold leading-tight">{listing.name}</h1>
            <p className="text-sm text-stone-500">{listing.subCategory} • {cat?.short}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {listing.verified && <span className="badge bg-teal-100 text-teal-800"><BadgeCheck size={12} /> Verified</span>}
              {listing.type === 'facility' && <span className="badge bg-slate-200 text-slate-800">Public facility</span>}
              {listing.sample && <span className="badge bg-amber-100 text-amber-800">Sample listing</span>}
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm">
          <Stars value={stats.avgRating} /> <b>{stats.avgRating ? stats.avgRating.toFixed(1) : '–'}</b>
          <span className="text-stone-500">({stats.reviewCount} review{stats.reviewCount !== 1 && 's'})</span>
          {stats.verifiedRefs > 0 && <span className="text-teal-700">• {stats.verifiedRefs} verified client refs</span>}
        </div>
        <p className="mt-3 text-stone-700">{listing.description}</p>
        <p className="mt-2 flex items-center gap-1 text-sm text-stone-600"><MapPin size={14} /> {listing.subLocation}, {ward?.name} Ward, Muhoroni</p>
        {listing.hours && <p className="mt-1 flex items-center gap-1 text-sm text-stone-600"><Clock size={14} /> {listing.hours}</p>}

        <div className="mt-4 grid grid-cols-2 gap-2">
          {contact && <a href={waLink(contact, inquiryMessage(listing))} target="_blank" rel="noreferrer" className="btn-wa"><MessageCircle size={18} /> WhatsApp</a>}
          {listing.phone && <a href={telLink(listing.phone)} className="btn-primary"><Phone size={18} /> Call</a>}
          {listing.location && (
            <a href={`https://www.google.com/maps/dir/?api=1&destination=${listing.location.join(',')}`} target="_blank" rel="noreferrer" className="btn-ghost"><Navigation size={18} /> Directions</a>
          )}
          {session?.role === 'resident' && (
            <button onClick={() => toggleFavorite(session.id, listing.id)} className="btn-ghost">
              <Heart size={18} className={fav ? 'fill-rose-500 text-rose-500' : ''} /> {fav ? 'Saved' : 'Save'}
            </button>
          )}
        </div>
      </section>

      {listing.offerings.length > 0 && (
        <section className="card p-4">
          <h2 className="h2 mb-2">{listing.type === 'facility' ? 'Services' : 'Services & prices'}</h2>
          <ul className="divide-y divide-stone-100">
            {listing.offerings.map((o, i) => (
              <li key={i} className="flex justify-between gap-3 py-2 text-sm">
                <span>{o.name}</span>
                <span className="shrink-0 font-semibold">{o.price != null ? (o.price === 0 ? 'Free' : `KES ${o.price.toLocaleString()}${o.unit ? ' ' + o.unit : ''}`) : ''}</span>
              </li>
            ))}
          </ul>
          {listing.type === 'business' && <p className="mt-2 text-xs text-stone-500">Prices are set by the business and may change. Confirm before you buy.</p>}
        </section>
      )}

      {listing.portfolio?.length > 0 && (
        <section className="card p-4">
          <h2 className="h2 mb-2">Portfolio of work</h2>
          <div className="grid grid-cols-3 gap-2">
            {listing.portfolio.map((p, i) => (
              <button key={i} onClick={() => setPhoto(p)} className="text-left">
                <img src={p.url} alt={p.caption} className="aspect-square w-full rounded-lg object-cover" />
                {p.caption && <span className="line-clamp-2 text-xs text-stone-600">{p.caption}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      {listing.references?.some((r) => r.verified) && (
        <section className="card p-4">
          <h2 className="h2 mb-2">Verified client references</h2>
          <ul className="space-y-1 text-sm">
            {listing.references.filter((r) => r.verified).map((r) => (
              <li key={r.id} className="flex items-center gap-2"><BadgeCheck size={16} className="text-teal-600" /> {r.workDone} <span className="text-stone-500">• confirmed by directory staff</span></li>
            ))}
          </ul>
          <p className="mt-2 flex gap-1 text-xs text-stone-500"><Info size={12} className="mt-0.5" /> Client names and numbers are kept private.</p>
        </section>
      )}

      {listing.location && (
        <section>
          <SingleMap location={listing.location} />
        </section>
      )}

      <section className="card p-4">
        <h2 className="h2 mb-3">Reviews</h2>
        {me && !alreadyReviewed && <ReviewForm listing={listing} resident={me} />}
        {!me && session?.role !== 'resident' && <p className="mb-3 text-sm text-stone-500">Only resident members can post reviews.</p>}
        <ul className="space-y-4">
          {reviews.map((r) => (
            <li key={r.id} className="border-t border-stone-100 pt-3">
              <div className="flex items-center justify-between">
                <b className="text-sm">{r.residentName}</b>
                <span className="text-xs text-stone-500">{new Date(r.createdAt).toLocaleDateString('en-KE')}</span>
              </div>
              <Stars value={r.rating} />
              {r.service && <p className="text-xs text-stone-500">Service used: {r.service}</p>}
              <p className="mt-1 text-sm">{r.text}</p>
              {r.photos?.length > 0 && (
                <div className="mt-2 flex gap-2 overflow-x-auto">
                  {r.photos.map((p, i) => <img key={i} src={p.url} alt="" onClick={() => setPhoto(p)} className="h-20 w-20 shrink-0 rounded-lg object-cover" />)}
                </div>
              )}
            </li>
          ))}
          {!reviews.length && <p className="text-sm text-stone-500">No reviews yet.</p>}
        </ul>
        <p className="mt-4 flex items-center gap-1 text-xs text-stone-500"><Flag size={12} /> See something wrong? WhatsApp the directory admin to report it.</p>
      </section>

      {photo && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4" onClick={() => setPhoto(null)}>
          <img src={photo.url} alt="" className="max-h-[80vh] max-w-full rounded-lg" />
          {photo.caption && <p className="mt-2 text-white">{photo.caption}</p>}
          <p className="mt-2 text-sm text-white/70">Tap to close</p>
        </div>
      )}
    </div>
  )
}

function ReviewForm({ listing, resident }) {
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [service, setService] = useState('')
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState([])
  const [consent, setConsent] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [draftId] = useState(() => Date.now().toString(36))

  if (!open) return <button className="btn-amber mb-4 w-full" onClick={() => setOpen(true)}><Star size={18} /> Write a review</button>

  async function submit(e) {
    e.preventDefault()
    if (!rating) return setErr('Please choose 1 to 5 stars.')
    if (!consent) return setErr('Please tick the consent box.')
    setBusy(true)
    try {
      await addReview({ listingId: listing.id, resident, rating, service, text, photos })
      setOpen(false)
    } catch (e2) { setErr(e2.message) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} className="mb-4 space-y-3 rounded-xl bg-stone-50 p-3">
      <div><span className="label">Your rating</span><StarInput value={rating} onChange={setRating} /></div>
      {listing.offerings.length > 0 && (
        <div>
          <label className="label" htmlFor="svc">Which service did you use?</label>
          <select id="svc" className="input" value={service} onChange={(e) => setService(e.target.value)} required>
            <option value="">Choose…</option>
            {listing.offerings.map((o, i) => <option key={i}>{o.name}</option>)}
            <option>Other</option>
          </select>
        </div>
      )}
      <div>
        <label className="label" htmlFor="rt">Your review</label>
        <textarea id="rt" className="input" rows={3} required minLength={5} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} placeholder="What went well? What could be better?" />
      </div>
      <div><span className="label">Photos (optional, up to 6)</span><PhotoPicker photos={photos} onChange={setPhotos} folder={`reviews/${resident.id}/${draftId}`} /></div>
      <ConsentBox purpose="review" checked={consent} onChange={setConsent} label="I agree to my first name, rating, review and photos being shown publicly" />
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1" onClick={() => setOpen(false)}>Cancel</button>
        <button className="btn-primary flex-1" disabled={busy}>Post review</button>
      </div>
    </form>
  )
}
