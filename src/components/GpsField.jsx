import { useState } from 'react'
import { Crosshair, Loader2 } from 'lucide-react'
import { getMyPosition } from '../lib/geo.js'
import { LocationPicker } from './MapView.jsx'

export default function GpsField({ value, onChange, fallbackCenter }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function useGps() {
    setBusy(true); setErr('')
    try { onChange(await getMyPosition()) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="space-y-2">
      <button type="button" className="btn-ghost btn-sm w-full" onClick={useGps} disabled={busy}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Crosshair size={16} />} Use my current GPS location
      </button>
      <LocationPicker value={value} onChange={onChange} fallbackCenter={fallbackCenter} />
      <p className="text-xs text-stone-500">{value ? `Pinned at ${value[0]}, ${value[1]}. Drag the pin or tap the map to adjust.` : 'Tap the map to drop a pin at the exact spot.'}</p>
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  )
}
