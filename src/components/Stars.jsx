import { Star } from 'lucide-react'

export function Stars({ value = 0, size = 14 }) {
  return (
    <span className="inline-flex items-center" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={size} className={i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-stone-300'} />
      ))}
    </span>
  )
}

export function StarInput({ value, onChange }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <button type="button" key={i} onClick={() => onChange(i)} aria-label={`${i} star${i > 1 ? 's' : ''}`} className="p-1">
          <Star size={34} className={i <= value ? 'fill-amber-400 text-amber-400' : 'text-stone-300'} />
        </button>
      ))}
    </div>
  )
}
