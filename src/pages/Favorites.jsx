import { Link } from 'react-router-dom'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { listingStats } from '../lib/ranking.js'
import ListingCard from '../components/ListingCard.jsx'

export default function Favorites() {
  const db = useDB()
  const session = useSession()
  const ids = db.favorites[session.id] || []
  const items = db.listings.filter((l) => ids.includes(l.id))
  return (
    <div className="space-y-3">
      <h1 className="h1">Saved</h1>
      {items.map((l) => <ListingCard key={l.id} listing={l} stats={listingStats(l, db.reviews)} />)}
      {!items.length && <p className="card p-6 text-center text-stone-500">Nothing saved yet. Tap <b>Save</b> on any listing. <Link to="/directory" className="text-teal-700 underline">Browse</Link></p>}
    </div>
  )
}
