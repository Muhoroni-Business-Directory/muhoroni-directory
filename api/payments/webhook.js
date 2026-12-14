// Vercel serverless function: POST /api/payments/webhook
// PLACEHOLDER, ready to activate when the Monetization switch is turned on.
//
// What it will do once a provider is chosen:
//  1. Verify the request really came from the provider (signature / secret check).
//  2. Read the resident id + amount + payment reference.
//  3. Mark the resident subscription active for 30 days in Supabase
//     (subscriptions table) using the SERVICE ROLE key, which is set only in
//     Vercel environment variables, never in the app.
//
// Provider notes:
//  - M-Pesa Daraja STK Push: callback body is { Body: { stkCallback: { ResultCode, CallbackMetadata } } }
//  - Paystack: header 'x-paystack-signature' = HMAC-SHA512 of body with secret key; event 'charge.success'
//  - IntaSend: event with 'state' === 'COMPLETE' and 'api_ref'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (process.env.PAYMENTS_ENABLED !== 'true') {
    return res.status(503).json({ error: 'Payments are not enabled yet' })
  }
  // TODO(Phase: monetization): verify signature, then:
  // await supabaseAdmin.from('subscriptions').upsert({ resident_id, status: 'active', paid_until: addDays(now, 30), last_reference })
  return res.status(200).json({ received: true })
}
