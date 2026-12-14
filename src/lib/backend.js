// Backend switch.
// No Supabase keys  -> DEMO MODE: data lives on this device only (great for testing).
// Supabase keys set -> LIVE MODE: Phase 2 plugs the Supabase adapter in here.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || ''
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || ''
export const isLive = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

// In demo mode every method is absent, so actions.js only updates the local store.
export const backend = {}
export const loadLive = null // set by the Supabase adapter in Phase 2
