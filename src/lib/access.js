// Who can see the full directory?
import { getState } from './store.js'

export function accessFor(session) {
  if (!session) return 'visitor'
  if (session.role !== 'resident') return 'full'
  const s = getState()
  const me = s.residents.find((r) => r.id === session.id)
  if (!me) return 'visitor'
  if (s.settings.monetizationOn) {
    const sub = me.subscription || {}
    const paid = sub.status === 'active' && sub.paidUntil && new Date(sub.paidUntil) > new Date()
    if (!paid) return 'paywall'
  }
  return 'full'
}
