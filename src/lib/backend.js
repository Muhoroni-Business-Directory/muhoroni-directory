// Backend switch.
// No Supabase keys  -> DEMO MODE: data lives on this device only (great for testing).
// Supabase keys set -> LIVE MODE: data is loaded from and saved to Supabase.
//
// Sign-in uses phone + 6-digit PIN with no SMS cost: every phone gets a free anonymous
// Supabase session, and a correct PIN links that session to the directory account
// (see pin_login() in supabase/schema.sql). Row-Level Security decides what each role can see.
import { createClient } from '@supabase/supabase-js'
import { get } from 'idb-keyval'
import { initStore, getState } from './store.js'
import { setSession } from './session.js'
import { buildSeed } from '../data/seed.js'
import { toIntl } from './whatsapp.js'

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
export const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
export const isLive = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

export const supabase = isLive ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } }) : null

// ---------- row <-> app object mapping ----------
const listingFromRow = (r) => ({
  id: r.id, type: r.type, name: r.name, category: r.category, subCategory: r.sub_category,
  countyId: r.county_id, subCountyId: r.sub_county_id, wardId: r.ward_id, subLocation: r.sub_location || '',
  description: r.description || '', offerings: r.offerings || [], hours: r.hours || '', phone: r.phone || '',
  whatsapp: r.whatsapp, location: r.lat != null && r.lng != null ? [r.lat, r.lng] : null, ownerName: r.owner_name || '',
  status: r.status, verified: r.verified, portfolio: r.portfolio || [], references: [], createdBy: r.created_by,
  createdAt: r.created_at, updatedAt: r.updated_at, sample: r.sample, consent: r.consent,
})
const listingToRow = (l) => ({
  id: l.id, type: l.type, name: l.name, category: l.category, sub_category: l.subCategory,
  county_id: l.countyId || 'kisumu', sub_county_id: l.subCountyId || 'muhoroni', ward_id: l.wardId || null,
  sub_location: l.subLocation || '', description: l.description || '', offerings: l.offerings || [], hours: l.hours || '',
  phone: l.phone ? toIntl(l.phone) : '', whatsapp: l.whatsapp ? toIntl(l.whatsapp) : null,
  lat: l.location?.[0] ?? null, lng: l.location?.[1] ?? null, owner_name: l.ownerName || '',
  status: l.status, verified: l.verified, portfolio: l.portfolio || [], created_by: l.createdBy, consent: l.consent || null,
})
const refFromRow = (r) => ({ id: r.id, clientName: r.client_name || '', clientPhone: r.client_phone || '', workDone: r.work_done, verified: r.verified })
const reviewFromRow = (r) => ({
  id: r.id, listingId: r.listing_id, residentId: r.resident_id, residentName: r.resident_name, rating: r.rating,
  service: r.service || '', text: r.text, photos: r.photos || [], status: r.status, moderated: r.moderated,
  createdAt: r.created_at, sample: r.sample,
})
const residentFromRow = (r) => ({
  id: r.id, name: r.name, phone: r.phone, wardId: r.ward_id, subLocation: r.sub_location || '', ref: r.ref,
  consent: r.consent, subscription: { status: r.subscription_status, paidUntil: r.paid_until }, createdAt: r.created_at,
})
const agentFromRow = (r) => ({ id: r.id, code: r.code, name: r.name, phone: r.phone || '', wardIds: r.ward_ids || [], active: r.active })
const wardFromRow = (r) => ({ id: r.id, name: r.name, subCountyId: r.sub_county_id, center: [r.center_lat, r.center_lng], subLocations: r.sub_locations || [] })

function check({ data, error }) {
  if (error) throw new Error(friendly(error.message))
  return data
}
function friendly(m) {
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'No internet connection. Please try again when you have network.'
  if (/row-level security/i.test(m)) return 'You are not allowed to do that.'
  if (/Anonymous sign-ins are disabled/i.test(m)) return 'Setup step missing: switch on "Allow anonymous sign-ins" in Supabase.'
  return m
}

async function fetchAll(table, cols = '*') {
  const out = []
  for (let from = 0; ; from += 1000) {
    const rows = check(await supabase.from(table).select(cols).range(from, from + 999))
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

async function ensureSession() {
  const { data } = await supabase.auth.getSession()
  if (!data.session) check(await supabase.auth.signInAnonymously())
}

// ---------- loading ----------
async function fetchLive() {
  await ensureSession()
  const who = check(await supabase.rpc('whoami'))
  setSession(who || null)
  const role = who?.role
  const staffOrOwner = role === 'admin' || role === 'business'
  const [settingsRow, wards, listings, reviews, residents, agents, favorites, refs, stats] = await Promise.all([
    supabase.from('settings').select('*').eq('id', 1).single().then(check),
    supabase.from('wards').select('*').order('sort').then(check),
    fetchAll('listings'),
    fetchAll('reviews'),
    role ? fetchAll('residents') : [],
    role === 'admin' ? fetchAll('agents') : fetchAll('agents_public'),
    role === 'resident' ? fetchAll('favorites') : [],
    staffOrOwner ? fetchAll('listing_references') : fetchAll('public_references'),
    supabase.rpc('public_stats').then(check),
  ])
  const ls = listings.map(listingFromRow)
  const byId = Object.fromEntries(ls.map((l) => [l.id, l]))
  for (const r of refs) byId[r.listing_id]?.references.push(refFromRow(r))
  const favs = {}
  for (const f of favorites) (favs[f.resident_id] ||= []).push(f.listing_id)
  return {
    version: 'live',
    listings: ls,
    reviews: reviews.map(reviewFromRow).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    agents: agents.map(agentFromRow),
    residents: residents.map(residentFromRow),
    favorites: favs,
    wards: wards.length ? wards.map(wardFromRow) : buildSeed().wards,
    countyStatus: settingsRow.county_status,
    publicStats: stats,
    settings: {
      memberTarget: settingsRow.member_target,
      monetizationOn: settingsRow.monetization_on,
      subscriptionPriceKES: settingsRow.subscription_price_kes,
      paymentProvider: settingsRow.payment_provider,
      webhookUrl: settingsRow.webhook_url,
    },
  }
}

// Used at start-up: live data, or the last copy saved on this phone when offline.
export const loadLive = isLive ? async () => {
  try {
    return await fetchLive()
  } catch (e) {
    const cached = await get('muhoroni-db').catch(() => null)
    if (cached?.version === 'live') return { ...cached, offline: true }
    throw e
  }
} : null

export const refresh = () => (isLive ? initStore(loadLive) : Promise.resolve())

// ---------- writes (called by lib/actions.js) ----------
async function syncReferences(listing) {
  const role = check(await supabase.rpc('whoami'))?.role
  if (role !== 'admin' && role !== 'business') return
  const existing = check(await supabase.from('listing_references').select('id').eq('listing_id', listing.id)).map((r) => r.id)
  const keep = (listing.references || []).map((r) => r.id)
  const gone = existing.filter((id) => !keep.includes(id))
  if (gone.length) check(await supabase.from('listing_references').delete().in('id', gone))
  if (keep.length) {
    check(await supabase.from('listing_references').upsert(listing.references.map((r) => ({
      id: r.id, listing_id: listing.id, client_name: r.clientName, client_phone: toIntl(r.clientPhone),
      work_done: r.workDone, verified: r.verified, verified_at: r.verifiedAt || null, consent: r.consent || null,
    }))))
  }
}

export const backend = !isLive ? {} : {
  async signIn(role, ident, pin) {
    await ensureSession()
    const who = check(await supabase.rpc('pin_login', { p_role: role, p_ident: ident, p_pin: pin }))
    await refresh()
    return who
  },
  async signOut() {
    await supabase.auth.signOut().catch(() => {})
    await refresh()
  },
  async registerResident(resident, { byAgent } = {}) {
    await ensureSession()
    const { pin, ...p } = resident
    check(await supabase.rpc('register_resident', { p: { ...p, phone: toIntl(p.phone) }, p_pin: pin, p_by_agent: !!byAgent }))
  },
  afterRegister: () => refresh(),
  async upsertListing(listing, isNew) {
    const row = listingToRow(listing)
    if (isNew) check(await supabase.from('listings').insert(row))
    else check(await supabase.from('listings').update(row).eq('id', listing.id))
    if (listing.pin) check(await supabase.rpc('set_pin', { p_role: 'business', p_account: listing.id, p_pin: listing.pin }))
    if (!isNew) await syncReferences(listing)
  },
  async deleteListing(id) { check(await supabase.from('listings').delete().eq('id', id)) },
  async addReview(r) {
    check(await supabase.from('reviews').insert({
      id: r.id, listing_id: r.listingId, resident_id: r.residentId, resident_name: r.residentName, rating: r.rating,
      service: r.service, text: r.text, photos: r.photos, consent: r.consent,
    }))
  },
  async updateReview(r) { check(await supabase.from('reviews').update({ status: r.status, moderated: r.moderated, photos: r.photos }).eq('id', r.id)) },
  async toggleFavorite(residentId, listingId) {
    const on = (getState().favorites[residentId] || []).includes(listingId)
    if (on) check(await supabase.from('favorites').upsert({ resident_id: residentId, listing_id: listingId }))
    else check(await supabase.from('favorites').delete().match({ resident_id: residentId, listing_id: listingId }))
  },
  async deleteResident(id) { check(await supabase.rpc('delete_resident', { p_id: id })) },
  async upsertAgent(a) {
    check(await supabase.from('agents').upsert({ id: a.id, code: a.code, name: a.name, phone: toIntl(a.phone), ward_ids: a.wardIds, active: a.active }))
    if (a.pin) check(await supabase.rpc('set_pin', { p_role: 'agent', p_account: a.id, p_pin: a.pin }))
  },
  async saveSettings(state) {
    const s = state.settings
    check(await supabase.from('settings').update({
      member_target: s.memberTarget, monetization_on: s.monetizationOn, subscription_price_kes: s.subscriptionPriceKES,
      payment_provider: s.paymentProvider, county_status: state.countyStatus, updated_at: new Date().toISOString(),
    }).eq('id', 1))
  },
  async saveWard(w) { check(await supabase.from('wards').update({ sub_locations: w.subLocations }).eq('id', w.id)) },
  async uploadPhoto(file, folder) {
    const path = `${folder}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`
    check(await supabase.storage.from('photos').upload(path, file, { contentType: 'image/jpeg', upsert: false }))
    return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl
  },
  async deletePhoto(url) {
    const marker = '/object/public/photos/'
    const i = url.indexOf(marker)
    if (i < 0) return
    await supabase.storage.from('photos').remove([decodeURIComponent(url.slice(i + marker.length))])
  },
}
