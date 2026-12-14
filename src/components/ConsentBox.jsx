import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { PURPOSES } from '../lib/consent.js'

// Kenya DPA 2019: purpose notice + explicit, unticked-by-default consent checkbox
export default function ConsentBox({ purpose, checked, onChange, label }) {
  return (
    <div className="rounded-xl bg-teal-50 p-3 ring-1 ring-teal-200">
      <p className="mb-2 flex items-start gap-2 text-sm text-teal-900">
        <ShieldCheck size={18} className="mt-0.5 shrink-0" />
        <span><b>Why we collect this:</b> {PURPOSES[purpose]}</span>
      </p>
      <label className="flex items-start gap-3 text-sm font-medium text-stone-800">
        <input type="checkbox" required className="mt-0.5 h-5 w-5 accent-teal-700" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span>
          {label || 'I agree to the collection and use of this information for the purpose above'}, as described in the{' '}
          <Link to="/privacy" className="text-teal-700 underline" target="_blank">Privacy Policy</Link>
          {' '}(Kenya Data Protection Act, 2019). I can ask for it to be corrected or deleted at any time.
        </span>
      </label>
    </div>
  )
}
