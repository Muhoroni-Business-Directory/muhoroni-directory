import { useDB } from '../../lib/store.js'
import { saveSettings } from '../../lib/actions.js'
import { Banknote, AlertTriangle } from 'lucide-react'

export default function Monetization() {
  const db = useDB()
  const s = db.settings
  const n = db.residents.length
  const reached = n >= s.memberTarget
  return (
    <div className="space-y-4 text-sm">
      <section className="card space-y-3 p-4">
        <h2 className="h2 flex items-center gap-2"><Banknote size={18} /> Resident subscription</h2>
        <div className="flex items-center justify-between rounded-xl bg-stone-50 p-3">
          <div>
            <b className="text-base">Monetization switch</b>
            <p className="text-stone-500">{s.monetizationOn ? `ON: residents pay KES ${s.subscriptionPriceKES}/month` : 'OFF: directory is free for everyone'}</p>
          </div>
          <button
            role="switch" aria-checked={s.monetizationOn}
            onClick={() => {
              if (!s.monetizationOn && !window.confirm(`Turn ON paid membership? Residents without an active subscription will see the payment screen.${reached ? '' : `\n\nNote: only ${n} of ${s.memberTarget} members so far.`}`)) return
              saveSettings({ monetizationOn: !s.monetizationOn })
            }}
            className={`relative h-8 w-14 rounded-full transition ${s.monetizationOn ? 'bg-teal-600' : 'bg-stone-300'}`}>
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${s.monetizationOn ? 'left-7' : 'left-1'}`} />
          </button>
        </div>
        {!reached && <p className="flex gap-2 rounded-lg bg-amber-50 p-2 text-amber-900"><AlertTriangle size={16} className="shrink-0" /> Plan: keep it free until {s.memberTarget.toLocaleString()} members ({n.toLocaleString()} now).</p>}
        <div className="grid grid-cols-2 gap-2">
          <div><label className="label">Price (KES / month)</label><input className="input" inputMode="numeric" value={s.subscriptionPriceKES} onChange={(e) => saveSettings({ subscriptionPriceKES: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></div>
          <div><label className="label">Member target</label><input className="input" inputMode="numeric" value={s.memberTarget} onChange={(e) => saveSettings({ memberTarget: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></div>
        </div>
        <div><label className="label">Payment provider</label>
          <select className="input" value={s.paymentProvider} onChange={(e) => saveSettings({ paymentProvider: e.target.value })}>
            <option value="mpesa">M-Pesa Daraja (STK Push)</option><option value="paystack">Paystack (M-Pesa + cards)</option><option value="intasend">IntaSend (M-Pesa + cards)</option>
          </select></div>
        <div><label className="label">Payment webhook URL (give this to the provider)</label>
          <input className="input bg-stone-50" readOnly value={`${window.location.origin}${s.webhookUrl}`} /></div>
        <p className="text-xs text-stone-500">Payments need a merchant account with the chosen provider (Paybill/Till for M-Pesa). The webhook is pre-wired and marks a resident as paid for 30 days once a payment is confirmed.</p>
      </section>

      <section className="card p-4">
        <h2 className="h2 mb-2">Subscription status</h2>
        {['free', 'active', 'expired'].map((st) => (
          <div key={st} className="flex justify-between border-b border-stone-100 py-1 capitalize"><span>{st}</span><b>{db.residents.filter((r) => (r.subscription?.status || 'free') === st).length}</b></div>
        ))}
      </section>
    </div>
  )
}
