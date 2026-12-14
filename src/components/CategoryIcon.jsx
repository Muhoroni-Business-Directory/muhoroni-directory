import { Sprout, Store, Bus, UtensilsCrossed, Hammer, Banknote, HeartPulse, Landmark, Hospital, GraduationCap, ShieldCheck, Droplets, MapPin } from 'lucide-react'
import { categoryById } from '../data/categories.js'

const ICONS = { Sprout, Store, Bus, UtensilsCrossed, Hammer, Banknote, HeartPulse, Landmark, Hospital, GraduationCap, ShieldCheck, Droplets }

export default function CategoryIcon({ id, size = 'md' }) {
  const c = categoryById[id]
  const Icon = (c && ICONS[c.icon]) || MapPin
  const box = size === 'lg' ? 'h-14 w-14 rounded-2xl' : size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-11 w-11 rounded-xl'
  const ic = size === 'lg' ? 28 : size === 'sm' ? 16 : 22
  return (
    <span className={`inline-flex shrink-0 items-center justify-center text-white ${box} ${c?.color || 'bg-stone-500'}`}>
      <Icon size={ic} />
    </span>
  )
}
