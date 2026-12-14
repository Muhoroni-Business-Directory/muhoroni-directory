// Administrative hierarchy: County -> Sub-County -> Ward -> Sub-Location / Village.
// Only Muhoroni Sub-County is active for the pilot. The other counties are visible
// as "Coming soon" and can be switched on from the Admin > Regions screen.
//
// NOTE: Ward names follow the official Muhoroni wards. Sub-location / village names
// and all coordinates are PLACEHOLDERS for the pilot: verify them on the ground and
// correct them in Admin > Regions before launch.

export const COUNTIES = [
  {
    id: 'kisumu',
    name: 'Kisumu',
    status: 'active',
    subCounties: [
      { id: 'muhoroni', name: 'Muhoroni', status: 'active', center: [-0.1557, 35.1973] },
      { id: 'kisumu-central', name: 'Kisumu Central', status: 'coming_soon' },
      { id: 'kisumu-east', name: 'Kisumu East', status: 'coming_soon' },
      { id: 'kisumu-west', name: 'Kisumu West', status: 'coming_soon' },
      { id: 'seme', name: 'Seme', status: 'coming_soon' },
      { id: 'nyando', name: 'Nyando', status: 'coming_soon' },
      { id: 'nyakach', name: 'Nyakach', status: 'coming_soon' },
    ],
  },
  {
    id: 'siaya',
    name: 'Siaya',
    status: 'coming_soon',
    subCounties: ['Alego Usonga', 'Bondo', 'Gem', 'Rarieda', 'Ugenya', 'Ugunja'].map((n) => ({
      id: slug(n), name: n, status: 'coming_soon',
    })),
  },
  {
    id: 'migori',
    name: 'Migori',
    status: 'coming_soon',
    subCounties: ['Awendo', 'Kuria East', 'Kuria West', 'Nyatike', 'Rongo', 'Suna East', 'Suna West', 'Uriri'].map((n) => ({
      id: slug(n), name: n, status: 'coming_soon',
    })),
  },
  {
    id: 'homa-bay',
    name: 'Homa Bay',
    status: 'coming_soon',
    subCounties: ['Homa Bay Town', 'Kabondo Kasipul', 'Karachuonyo', 'Kasipul', 'Mbita', 'Ndhiwa', 'Rangwe', 'Suba'].map((n) => ({
      id: slug(n), name: n, status: 'coming_soon',
    })),
  },
]

// Muhoroni wards with approximate centre points (placeholder coordinates).
export const WARDS = [
  {
    id: 'miwani', name: 'Miwani', subCountyId: 'muhoroni', center: [-0.0745, 35.0790],
    subLocations: ['Miwani Town', 'Kibigori', 'Miwani East (placeholder)', 'Miwani West (placeholder)'],
  },
  {
    id: 'ombeyi', name: 'Ombeyi', subCountyId: 'muhoroni', center: [-0.1640, 35.0420],
    subLocations: ['Ombeyi Centre', 'Ombeyi North (placeholder)', 'Ombeyi South (placeholder)'],
  },
  {
    id: 'masogo-nyangoma', name: "Masogo/Nyang'oma", subCountyId: 'muhoroni', center: [-0.2210, 35.1290],
    subLocations: ['Masogo', "Nyang'oma", 'Masogo East (placeholder)'],
  },
  {
    id: 'chemelil', name: 'Chemelil', subCountyId: 'muhoroni', center: [-0.0865, 35.1460],
    subLocations: ['Chemelil Town', 'Chemelil Estate (placeholder)', 'Kopere (placeholder)'],
  },
  {
    id: 'muhoroni-koru', name: 'Muhoroni/Koru', subCountyId: 'muhoroni', center: [-0.1557, 35.1973],
    subLocations: ['Muhoroni Town', 'Koru', 'Fort Ternan (placeholder)', 'Tamu (placeholder)'],
  },
]

export const MUHORONI_CENTER = [-0.1450, 35.1350]

export function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}
