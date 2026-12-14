// Vercel serverless function: POST /api/payments/checkout
// PLACEHOLDER: starts a payment with the chosen provider once monetization is enabled.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  if (process.env.PAYMENTS_ENABLED !== 'true') {
    return res.status(503).json({ error: 'Payments are not enabled yet' })
  }
  // TODO(Phase: monetization): call M-Pesa STK Push / Paystack / IntaSend here and
  // return { message } or { redirectUrl }.
  return res.status(501).json({ error: 'Provider not configured' })
}
