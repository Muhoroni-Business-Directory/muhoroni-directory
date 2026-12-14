// Builds supabase/seed.sql from the same placeholder data the demo uses.
// Usage: node scripts/make-seed-sql.mjs ADMIN_PIN AGENT_PIN BUSINESS_PIN
import { writeFileSync } from 'node:fs'
import { buildSeed } from '../src/data/seed.js'

const [adminPin, agentPin, bizPin] = process.argv.slice(2)
if (![adminPin, agentPin, bizPin].every((p) => /^\d{6}$/.test(p || ''))) throw new Error('Give three 6-digit PINs')
const s = buildSeed()
const q = (v) => (v == null ? 'null' : `'${String(v).replace(/'/g, "''")}'`)
const j = (v) => `${q(JSON.stringify(v))}::jsonb`
const arr = (a) => `array[${a.map(q).join(',')}]::text[]`
const intl = (p) => (p ? '254' + p.replace(/\D/g, '').replace(/^0/, '') : '')
const out = ['-- Muhoroni PLACEHOLDER seed data (all businesses and people are fictional; sample = true)', 'begin;']

s.wards.forEach((w, i) => out.push(
  `insert into public.wards (id, name, center_lat, center_lng, sub_locations, sort) values (${q(w.id)}, ${q(w.name)}, ${w.center[0]}, ${w.center[1]}, ${arr(w.subLocations)}, ${i}) on conflict (id) do update set name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng, sub_locations = excluded.sub_locations;`))

for (const l of s.listings) {
  out.push(`insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values (${[
    q(l.id), q(l.type), q(l.name), q(l.category), q(l.subCategory), q(l.wardId), q(l.subLocation), q(l.description), j(l.offerings), q(l.hours), q(intl(l.phone)), l.location[0], l.location[1], q(l.ownerName), q(l.status), l.verified, q(l.createdBy), 'true', q(l.createdAt),
  ].join(', ')}) on conflict (id) do nothing;`)
  for (const r of l.references) {
    out.push(`insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values (${q(r.id)}, ${q(l.id)}, ${q(r.clientName)}, ${q(intl(r.clientPhone))}, ${q(r.workDone)}, ${r.verified}) on conflict (id) do nothing;`)
  }
}
for (const r of s.reviews) {
  out.push(`insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values (${[
    q(r.id), q(r.listingId), 'null', q(r.residentName), r.rating, q(r.service), q(r.text), q(r.status), r.moderated, 'true', q(r.createdAt),
  ].join(', ')}) on conflict (id) do nothing;`)
}

// Test accounts for Phase 3 (delete or change PINs before launch)
out.push(`insert into public.agents (id, code, name, phone, ward_ids, sample) values ('ag-test', 'AG-TEST01', 'Test Field Agent (sample)', '254700000999', ${arr(s.wards.map((w) => w.id))}, true) on conflict (id) do nothing;`)
const cred = (role, id, pin) => `insert into public.credentials (role, account_id, pin_hash) values ('${role}', '${id}', extensions.crypt('${pin}', extensions.gen_salt('bf'))) on conflict (role, account_id) do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;`
out.push(cred('admin', 'admin', adminPin), cred('agent', 'ag-test', agentPin), cred('business', 'b-001', bizPin))
out.push('commit;')
writeFileSync('supabase/seed.sql', out.join('\n') + '\n')
console.log('seed.sql lines', out.length)
