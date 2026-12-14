import { Link, useNavigate } from 'react-router-dom'
import { LogOut, Shield, Trash2, Share2, CreditCard, Download } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { deleteMyAccount, logout } from '../lib/actions.js'
import { waShare, inviteMessage } from '../lib/whatsapp.js'

export default function Me() {
  const db = useDB()
  const session = useSession()
  const nav = useNavigate()
  if (!session) return <p className="card p-6">You are not signed in. <Link to="/login" className="text-teal-700 underline">Sign in</Link></p>
  const me = session.role === 'resident' ? db.residents.find((r) => r.id === session.id) : null
  const ward = me && db.wards.find((w) => w.id === me.wardId)

  function exportMine() {
    const data = { profile: { ...me, pin: undefined }, reviews: db.reviews.filter((r) => r.residentId === me.id), favorites: db.favorites[me.id] || [] }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = 'my-muhoroni-directory-data.json'
    a.click()
  }

  async function del() {
    if (!window.confirm('Delete your account, reviews and saved list permanently?')) return
    await deleteMyAccount(me.id)
    nav('/')
  }

  return (
    <div className="space-y-4">
      <h1 className="h1">My account</h1>
      <section className="card p-4 text-sm">
        <p className="text-lg font-semibold">{session.name}</p>
        <p className="capitalize text-stone-500">{session.role === 'agent' ? 'Field onboarding assistant' : session.role}</p>
        {me && (
          <>
            <p className="mt-2">WhatsApp: {me.phone}</p>
            <p>Ward: {ward?.name}{me.subLocation && `, ${me.subLocation}`}</p>
            <p>Member since {new Date(me.createdAt).toLocaleDateString('en-KE')}</p>
            <p className="mt-2 flex items-center gap-1"><CreditCard size={14} /> Membership: <b className="capitalize">{db.settings.monetizationOn ? me.subscription?.status : 'Free (pilot)'}</b></p>
          </>
        )}
      </section>

      {me && (
        <a className="btn-wa w-full" target="_blank" rel="noreferrer" href={waShare(inviteMessage(me.ref || 'direct'))}>
          <Share2 size={18} /> Invite friends on WhatsApp
        </a>
      )}

      {me && (
        <section className="card space-y-2 p-4">
          <h2 className="h2 flex items-center gap-2"><Shield size={18} /> My data rights</h2>
          <p className="text-sm text-stone-600">Under the Kenya Data Protection Act, 2019 you can see, correct or delete your data at any time.</p>
          <button onClick={exportMine} className="btn-ghost btn-sm w-full"><Download size={16} /> Download my data</button>
          <button onClick={del} className="btn-danger btn-sm w-full"><Trash2 size={16} /> Delete my account</button>
          <Link to="/privacy" className="block text-center text-sm text-teal-700 underline">Read the Privacy Policy</Link>
        </section>
      )}

      <button onClick={async () => { await logout(); nav('/') }} className="btn-ghost w-full"><LogOut size={18} /> Sign out</button>
    </div>
  )
}
