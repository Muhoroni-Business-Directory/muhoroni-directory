// Payment placeholder. When monetization is switched on, connect ONE provider:
//  - M-Pesa Daraja (STK Push)  - Paystack (M-Pesa + cards)  - IntaSend (M-Pesa + cards)
// The provider calls /api/payments/webhook after payment, which marks the resident
// subscription as active for 30 days (see api/payments/webhook.js).
export async function startPayment({ residentId, amount, provider }) {
  if (!residentId) throw new Error('Please sign in first.')
  const res = await fetch('/api/payments/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ residentId, amount, provider }),
  }).catch(() => null)
  if (!res || !res.ok) {
    return `Payments are not switched on yet (${provider}). The admin will activate this when the 1,000-member target is reached.`
  }
  const data = await res.json()
  if (data.redirectUrl) window.location.href = data.redirectUrl
  return data.message || 'Check your phone to complete the M-Pesa payment.'
}
