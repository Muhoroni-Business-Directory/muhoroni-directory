// Two pillars: private businesses & services, and public facilities & infrastructure.
// `icon` is a lucide-react icon name (see components/CategoryIcon.jsx).

export const PILLARS = [
  { id: 'business', name: 'Local Businesses & Services' },
  { id: 'public', name: 'Public Administration, Facilities & Infrastructure' },
]

export const CATEGORIES = [
  {
    id: 'agri', pillar: 'business', name: 'Agribusiness & Sugar/Rice Milling Support', short: 'Agribusiness',
    icon: 'Sprout', color: 'bg-lime-600',
    sub: ['Agro-vets', 'Tractor/plough hire', 'Cane transport', 'Input suppliers', 'Rice milling'],
  },
  {
    id: 'retail', pillar: 'business', name: 'Retail, Wholesale & General Trade', short: 'Retail & Trade',
    icon: 'Store', color: 'bg-orange-600',
    sub: ['Supermarkets', 'Hardware stores', 'Boutiques/tailors', 'Electronics', 'Wholesale'],
  },
  {
    id: 'transport', pillar: 'business', name: 'Transport & Logistics', short: 'Transport',
    icon: 'Bus', color: 'bg-sky-600',
    sub: ['Boda boda stages', 'Matatu SACCOs', 'Cargo trucks', 'Garages/mechanics'],
  },
  {
    id: 'hospitality', pillar: 'business', name: 'Hospitality, Food & Events', short: 'Food & Events',
    icon: 'UtensilsCrossed', color: 'bg-rose-600',
    sub: ['Hotels & lodges', 'Local eateries', 'Outside catering', 'Tents/chairs/PA hire'],
  },
  {
    id: 'construction', pillar: 'business', name: 'Construction, Artisans & Home Services', short: 'Artisans',
    icon: 'Hammer', color: 'bg-amber-700',
    sub: ['Plumbers', 'Electricians', 'Masons', 'Welders', 'Solar technicians'],
  },
  {
    id: 'finance', pillar: 'business', name: 'Financial, Legal & Professional Services', short: 'Finance & Pro',
    icon: 'Banknote', color: 'bg-emerald-700',
    sub: ['SACCOs', 'M-Pesa/bank agents', 'Cyber cafes', 'Accountants', 'Legal services'],
  },
  {
    id: 'health-private', pillar: 'business', name: 'Private Health & Personal Care', short: 'Health & Care',
    icon: 'HeartPulse', color: 'bg-pink-600',
    sub: ['Private clinics', 'Chemists/pharmacies', 'Salons', 'Barbershops'],
  },
  {
    id: 'admin', pillar: 'public', name: 'National & County Administration', short: 'Administration',
    icon: 'Landmark', color: 'bg-slate-700',
    sub: ['DCC office', "Chiefs/Assistant Chiefs' camps", 'Ward Admin offices'],
  },
  {
    id: 'health-public', pillar: 'public', name: 'Public Healthcare', short: 'Public Health',
    icon: 'Hospital', color: 'bg-red-700',
    sub: ['Hospitals', 'Health centres', 'Dispensaries'],
  },
  {
    id: 'education', pillar: 'public', name: 'Education & Vocational Training', short: 'Education',
    icon: 'GraduationCap', color: 'bg-indigo-600',
    sub: ['Primary schools', 'Secondary schools', 'Polytechnics/TVETs'],
  },
  {
    id: 'security', pillar: 'public', name: 'Security & Justice', short: 'Security',
    icon: 'ShieldCheck', color: 'bg-blue-800',
    sub: ['Police stations', 'Patrol bases', 'Law courts'],
  },
  {
    id: 'utilities', pillar: 'public', name: 'Public Infrastructure & Utilities', short: 'Utilities',
    icon: 'Droplets', color: 'bg-cyan-700',
    sub: ['Water kiosks/supply', 'Public markets', 'Cattle dips', 'Huduma/public service desks', 'Kenya Power offices'],
  },
]

export const categoryById = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]))
