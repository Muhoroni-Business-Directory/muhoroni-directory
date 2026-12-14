import { Smartphone, CreditCard, Check } from 'lucide-react'
import { useDB } from '../lib/store.js'
import { useSession } from '../lib/session.js'
import { startPayment } from '../lib/payments.js'
import { useState } from 'react'

export default function Paywall() {
  const db = useDB()
  const session = useSession()
  const [msg, setMsg] = useState('')
  const price = db.settings.subscriptionPriceKES

  async function pay() {
    setMsg('')
    try { setMsg(await startPayment({ residentId: session?.id, amount: price, provider: db.settings.paymentProvider })) }
    catch (e) { setMsg(e.message) }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 p-5 text-stone-900">
        <h1 className="text-2xl font-bold">Directory membership</h1>
        <p className="mt-1 text-4xl font-black">KES {price}<span className="text-lg font-semibold">/month</span></p>
        <ul className="mt-3 space-y-1 text-sm">
          {['Search all businesses & public offices', 'Prices, reviews & verified references', 'One-tap WhatsApp & call', 'Near-me map & directions'].map((t) => (
            <li key={t} className="flex items-center gap-2"><Check size={16} /> {t}</li>
          ))}
        </ul>
      </div>
      {!db.settings.monetizationOn && <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">Membership is currently <b>FREE</b> during the pilot. This screen will be used once the community reaches {db.settings.memberTarget.toLocaleString()} members.</p>}
      <button className="btn-wa w-full text-lg" onClick={pay} disabled={!session}><Smartphone /> Pay with M-Pesa</button>
      <button className="btn-ghost w-full" onClick={pay} disabled={!session}><CreditCard size={18} /> Pay by card</button>
      {msg && <p className="card p-3 text-sm">{msg}</p>}
    </div>
  )
}
