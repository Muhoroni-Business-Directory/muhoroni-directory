import { Link } from 'react-router-dom'
import { Lock, MessageCircle } from 'lucide-react'

export default function Gate({ paywall }) {
  if (paywall) {
    return (
      <div className="card p-6 text-center">
        <Lock className="mx-auto text-amber-500" size={36} />
        <h1 className="h1 mt-2">Membership renewal needed</h1>
        <p className="mt-1 text-stone-600">Keep full access to the directory for a small monthly fee.</p>
        <Link to="/subscribe" className="btn-amber mt-4 w-full">See subscription options</Link>
      </div>
    )
  }
  return (
    <div className="card p-6 text-center">
      <Lock className="mx-auto text-teal-700" size={36} />
      <h1 className="h1 mt-2">Members only</h1>
      <p className="mt-1 text-stone-600">Join free with a WhatsApp invite to search listings, see prices, call or WhatsApp businesses and read reviews.</p>
      <Link to="/join" className="btn-wa mt-4 w-full"><MessageCircle /> Join via WhatsApp Invite</Link>
      <Link to="/login" className="btn-ghost mt-2 w-full">I already have an account</Link>
    </div>
  )
}
