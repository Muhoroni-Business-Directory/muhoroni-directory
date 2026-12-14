// Multi-parameter search & ranking for the directory
import { distanceKm } from './geo.js'

export function listingStats(listing, reviews) {
  const rs = reviews.filter((r) => r.listingId === listing.id && r.status === 'published')
  const avg = rs.length ? rs.reduce((a, r) => a + r.rating, 0) / rs.length : 0
  const prices = listing.offerings.map((o) => o.price).filter((p) => p > 0)
  return {
    reviewCount: rs.length,
    avgRating: avg,
    offeringCount: listing.offerings.length,
    minPrice: prices.length ? Math.min(...prices) : null,
    verifiedRefs: (listing.references || []).filter((r) => r.verified).length,
  }
}

export const SORTS = [
  { id: 'best', label: 'Best match' },
  { id: 'near', label: 'Near me' },
  { id: 'rating', label: 'Top rated' },
  { id: 'offerings', label: 'Most services' },
  { id: 'price', label: 'Lowest price' },
  { id: 'refs', label: 'Most verified references' },
]

export function rankListings(items, sort, myPos) {
  const withDist = items.map((it) => ({
    ...it,
    distance: myPos && it.listing.location ? distanceKm(myPos, it.listing.location) : null,
  }))
  const by = {
    near: (a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9),
    rating: (a, b) => b.stats.avgRating - a.stats.avgRating || b.stats.reviewCount - a.stats.reviewCount,
    offerings: (a, b) => b.stats.offeringCount - a.stats.offeringCount,
    price: (a, b) => (a.stats.minPrice ?? 1e12) - (b.stats.minPrice ?? 1e12),
    refs: (a, b) => b.stats.verifiedRefs - a.stats.verifiedRefs,
    best: (a, b) => score(b) - score(a),
  }
  return withDist.sort(by[sort] || by.best)
}

// Blended score: rating (with review-count confidence), references, verification, closeness
function score({ listing, stats, distance }) {
  const conf = Math.min(1, stats.reviewCount / 5)
  let s = stats.avgRating * conf * 2 + stats.verifiedRefs * 0.6 + (listing.verified ? 1.5 : 0)
  s += Math.min(stats.offeringCount, 6) * 0.15
  if (distance != null) s += Math.max(0, 3 - distance / 3)
  return s
}
