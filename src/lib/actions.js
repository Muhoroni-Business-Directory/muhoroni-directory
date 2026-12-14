// Every change to the data goes through these functions.
// They update the in-memory store; lib/backend.js mirrors writes to Supabase in live mode.
import { update, getState, uid } from './store.js'
import { setSession } from './session.js'
import { toIntl } from './whatsapp.js'
import { makeConsent } from './consent.js'
import { backend } from './backend.js'

const samePhone = (a, b) => toIntl(a) === toIntl(b)

// ---------- Residents ----------
export async function registerResident({ name, phone, wardId, subLocation, pin, ref, marketingOptIn, capturedBy }, { signInAfter = true } = {}) {
  const s = getState()
  if (s.residents.some((r) => samePhone(r.phone, phone))) {
    throw new Error('This WhatsApp number is already registered. Use "Sign in" instead.')
  }
  const resident = {
    id: uid('res'),
    name: name.trim(),
    phone: phone.trim(),
    wardId,
    subLocation: subLocation || '',
    ref: ref || 'direct',
    pin,
    consent: makeConsent('resident', { marketingOptIn: !!marketingOptIn, capturedBy: capturedBy || 'self' }),
    subscription: { status: 'free', paidUntil: null },
    createdAt: new Date().toISOString(),
  }
  await backend.registerResident?.(resident, { byAgent: !signInAfter })
  update((d) => { d.residents.push(resident) })
  if (signInAfter) {
    if (backend.afterRegister) await backend.afterRegister() // live: reload with member access
    else setSession({ role: 'resident', id: resident.id, name: resident.name })
  }
  return resident
}

export async function signIn(role, idOrPhone, pin) {
  if (backend.signIn) return backend.signIn(role, idOrPhone, pin)
  const s = getState()
  let found
  if (role === 'resident') found = s.residents.find((r) => samePhone(r.phone, idOrPhone) && r.pin === pin)
  if (role === 'business') found = s.listings.find((l) => l.type === 'business' && samePhone(l.phone, idOrPhone) && l.pin === pin)
  if (role === 'agent') found = s.agents.find((a) => a.active && (a.code.toLowerCase() === idOrPhone.trim().toLowerCase() || samePhone(a.phone, idOrPhone)) && a.pin === pin)
  if (role === 'admin') found = pin === s.settings.adminPin ? { id: 'admin', name: 'Super Admin' } : null
  if (!found) throw new Error('Phone number or PIN is not correct.')
  const sess = { role, id: found.id, name: found.name }
  setSession(sess)
  return sess
}

export function toggleFavorite(residentId, listingId) {
  update((d) => {
    const list = d.favorites[residentId] || []
    d.favorites[residentId] = list.includes(listingId) ? list.filter((x) => x !== listingId) : [...list, listingId]
  })
  backend.toggleFavorite?.(residentId, listingId)
}

export async function addReview({ listingId, resident, rating, service, text, photos }) {
  if (photos.length > 6) throw new Error('Maximum 6 photos per review.')
  const review = {
    id: uid('r'),
    listingId,
    residentId: resident.id,
    residentName: resident.name.split(' ')[0],
    rating,
    service,
    text: text.trim(),
    photos,
    status: 'published',
    moderated: false,
    consent: makeConsent('review'),
    createdAt: new Date().toISOString(),
  }
  await backend.addReview?.(review)
  update((d) => { d.reviews.unshift(review) })
}

export async function deleteMyAccount(residentId) {
  await backend.deleteResident?.(residentId)
  update((d) => {
    d.residents = d.residents.filter((r) => r.id !== residentId)
    d.reviews = d.reviews.filter((r) => r.residentId !== residentId)
    delete d.favorites[residentId]
  })
  setSession(null)
  await backend.signOut?.()
}

export async function logout() {
  setSession(null)
  await backend.signOut?.()
}

// ---------- Listings (businesses & facilities) ----------
export async function createListing(data, createdBy) {
  const listing = {
    id: uid(data.type === 'facility' ? 'f' : 'b'),
    type: data.type,
    name: data.name.trim(),
    category: data.category,
    subCategory: data.subCategory,
    countyId: 'kisumu',
    subCountyId: 'muhoroni',
    wardId: data.wardId,
    subLocation: data.subLocation || '',
    description: data.description || '',
    offerings: data.offerings || [],
    hours: data.hours || '',
    phone: data.phone || '',
    whatsapp: data.whatsapp || null,
    location: data.location || null,
    ownerName: data.ownerName || '',
    status: createdBy === 'admin' ? 'approved' : 'pending',
    verified: false,
    references: [],
    portfolio: [],
    createdBy,
    createdAt: new Date().toISOString(),
    pin: data.pin || null,
    consent: data.type === 'business' ? makeConsent('business', { capturedBy: createdBy }) : null,
  }
  await backend.upsertListing?.(listing, true)
  update((d) => { d.listings.unshift(listing) })
  return listing
}

export async function updateListing(id, patch) {
  let updated
  update((d) => {
    const l = d.listings.find((x) => x.id === id)
    Object.assign(l, patch, { updatedAt: new Date().toISOString() })
    updated = l
  })
  await backend.upsertListing?.(updated, false)
}

export const deleteListing = async (id) => {
  await backend.deleteListing?.(id)
  update((d) => { d.listings = d.listings.filter((l) => l.id !== id) })
}

// ---------- Moderation ----------
export async function setReviewStatus(id, status) {
  let r
  update((d) => { r = d.reviews.find((x) => x.id === id); r.status = status; r.moderated = true })
  await backend.updateReview?.(r)
}

export async function removeReviewPhoto(id, idx) {
  let r
  update((d) => { r = d.reviews.find((x) => x.id === id); r.photos.splice(idx, 1) })
  await backend.updateReview?.(r)
}

// ---------- Agents ----------
export async function saveAgent(agent) {
  const a = agent.id ? agent : { ...agent, id: uid('ag'), active: true }
  await backend.upsertAgent?.(a)
  update((d) => {
    const i = d.agents.findIndex((x) => x.id === a.id)
    if (i >= 0) d.agents[i] = a
    else d.agents.push(a)
  })
}

// ---------- Regions ----------
export async function setCountyStatus(countyId, status) {
  update((d) => { d.countyStatus[countyId] = status })
  await backend.saveSettings?.(getState())
}

export async function addSubLocation(wardId, name) {
  update((d) => { d.wards.find((w) => w.id === wardId).subLocations.push(name.trim()) })
  await backend.saveWard?.(getState().wards.find((w) => w.id === wardId))
}

export async function renameSubLocation(wardId, idx, name) {
  update((d) => {
    const w = d.wards.find((x) => x.id === wardId)
    if (name) w.subLocations[idx] = name.trim()
    else w.subLocations.splice(idx, 1)
  })
  await backend.saveWard?.(getState().wards.find((w) => w.id === wardId))
}

// ---------- Settings / monetization ----------
export async function saveSettings(patch) {
  update((d) => { Object.assign(d.settings, patch) })
  await backend.saveSettings?.(getState())
}

export async function deleteResident(id) {
  await backend.deleteResident?.(id)
  update((d) => {
    d.residents = d.residents.filter((r) => r.id !== id)
    d.reviews = d.reviews.filter((r) => r.residentId !== id)
    delete d.favorites[id]
  })
}
