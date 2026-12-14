import { Plus, Trash2 } from 'lucide-react'

export default function OfferingsEditor({ value, onChange, priced = true }) {
  const set = (i, k, v) => onChange(value.map((o, j) => (j === i ? { ...o, [k]: v } : o)))
  return (
    <div className="space-y-2">
      {value.map((o, i) => (
        <div key={i} className="flex flex-wrap gap-2 rounded-xl bg-stone-50 p-2">
          <input className="input w-full py-2" placeholder={priced ? 'Service / product' : 'Service'} value={o.name} onChange={(e) => set(i, 'name', e.target.value)} />
          {priced && <input className="input flex-1 py-2" inputMode="numeric" placeholder="KES" value={o.price ?? ''} onChange={(e) => set(i, 'price', e.target.value === '' ? null : Number(e.target.value.replace(/\D/g, '')))} />}
          {priced && <input className="input flex-1 py-2" placeholder="per… (e.g. per acre)" value={o.unit || ''} onChange={(e) => set(i, 'unit', e.target.value)} />}
          <button type="button" className="text-stone-400" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 size={18} /></button>
        </div>
      ))}
      <button type="button" className="btn-ghost btn-sm" onClick={() => onChange([...value, { name: '', price: null, unit: '' }])}><Plus size={16} /> Add service</button>
    </div>
  )
}
