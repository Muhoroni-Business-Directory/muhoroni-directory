// Central data store.
// The whole directory is small (hundreds of listings), so the app keeps one in-memory
// copy that screens read instantly. In DEMO MODE it is saved on the device (IndexedDB).
// In LIVE MODE (Supabase keys present) the same copy is loaded from and written
// through to Supabase by lib/backend.js. Screens never talk to the database directly.

import { useSyncExternalStore } from 'react'
import { get, set } from 'idb-keyval'
import { buildSeed } from '../data/seed.js'

const KEY = 'muhoroni-db'
let state = null
const listeners = new Set()

export async function initStore(loader) {
  if (loader) {
    state = await loader()
    set(KEY, state).catch(() => {}) // keep a copy on the phone for offline use
  } else {
    const saved = await get(KEY).catch(() => null)
    const fresh = buildSeed()
    state = saved && saved.version === fresh.version ? saved : fresh
    if (!saved || saved.version !== fresh.version) await set(KEY, state)
  }
  emit()
}

function emit() {
  for (const l of listeners) l()
}

export function getState() {
  return state
}

// Writes are saved straight away (in order) so nothing is lost if the app is closed.
let saving = Promise.resolve()
export function update(mutator) {
  const next = structuredClone(state)
  mutator(next)
  state = next
  emit()
  const snapshot = state
  saving = saving.then(() => set(KEY, snapshot)).catch(console.error)
  return state
}

export const flushSaves = () => saving

// Returns the whole state object (a new object after every change).
export function useDB() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

export async function resetDemoData() {
  state = buildSeed()
  await set(KEY, state)
  emit()
}

export const uid = (p) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
