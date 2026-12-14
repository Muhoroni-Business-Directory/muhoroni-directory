// Who is signed in on this phone. Roles: resident | business | agent | admin
import { useSyncExternalStore } from 'react'

const KEY = 'muhoroni-session'
const listeners = new Set()
let session = read()

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null }
}

export function setSession(s) {
  session = s
  if (s) localStorage.setItem(KEY, JSON.stringify(s))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}

export const signOut = () => setSession(null)

export function useSession() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, () => session)
}

export function getSession() {
  return session
}
