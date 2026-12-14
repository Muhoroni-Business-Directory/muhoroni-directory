import { useRef, useState } from 'react'
import { Camera, X, Loader2 } from 'lucide-react'
import { compressImage, fileToDataUrl, MAX_PHOTOS } from '../lib/images.js'
import { uploadPhoto, deletePhoto } from '../lib/photos.js'

// photos: [{ url, caption? }]. Enforces MAX_PHOTOS and compresses on the phone first.
export default function PhotoPicker({ photos, onChange, folder = 'misc', withCaptions = false, max = MAX_PHOTOS }) {
  const ref = useRef()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const left = max - photos.length

  async function onFiles(e) {
    const files = [...e.target.files]
    e.target.value = ''
    setMsg('')
    if (files.length > left) setMsg(`Only ${max} photos allowed. ${files.length - left} photo(s) were not added.`)
    setBusy(true)
    try {
      const added = []
      for (const f of files.slice(0, left)) {
        const small = await compressImage(f)
        const url = await uploadPhoto(small, folder, await fileToDataUrl(small))
        added.push({ url, caption: '' })
      }
      onChange([...photos, ...added])
    } catch (err) {
      setMsg('Could not add photo: ' + err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((p, i) => (
          <div key={i} className="relative">
            <img src={p.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
            <button type="button" onClick={() => { deletePhoto(p.url); onChange(photos.filter((_, k) => k !== i)) }} className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white" aria-label="Remove photo"><X size={14} /></button>
            {withCaptions && (
              <input className="mt-1 w-full rounded border border-stone-300 px-1 py-1 text-xs" placeholder="Caption / service" value={p.caption}
                onChange={(e) => onChange(photos.map((x, k) => (k === i ? { ...x, caption: e.target.value } : x)))} />
            )}
          </div>
        ))}
        {left > 0 && (
          <button type="button" onClick={() => ref.current.click()} disabled={busy}
            className="flex aspect-square flex-col items-center justify-center rounded-lg border-2 border-dashed border-stone-300 text-stone-500">
            {busy ? <Loader2 className="animate-spin" /> : <Camera />}
            <span className="mt-1 text-xs">{busy ? 'Shrinking…' : `Add (${left} left)`}</span>
          </button>
        )}
      </div>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={onFiles} />
      <p className="mt-1 text-xs text-stone-500">Max {max} photos. Photos are shrunk on your phone to save data.</p>
      {msg && <p className="mt-1 text-sm text-red-600">{msg}</p>}
    </div>
  )
}
