// Kenya Data Protection Act, 2019: consent text versions and purposes.
export const CONSENT_VERSION = '1.0'

export const PURPOSES = {
  resident: 'We collect your name, WhatsApp number and ward to create your directory account, let you contact businesses, post reviews, and (only if you agree below) send you occasional directory updates on WhatsApp.',
  business: 'We collect the business name, owner name, phone, location, prices and photos to publish a public directory listing so residents can find and contact the business. The owner phone is used to sign in and is shown publicly only as the business contact number.',
  agent: 'We collect the field agent name, phone and assigned wards to manage onboarding work and credit registrations to the agent referral code.',
  review: 'Your first name, star rating, review text and photos will be shown publicly on this business listing. Do not include other people\'s faces or personal details in photos.',
  reference: 'The client agreed to be contacted by directory staff to confirm this job. Their name and phone are NOT shown publicly.',
}

export function makeConsent(purposeKey, extra = {}) {
  return { given: true, version: CONSENT_VERSION, purpose: purposeKey, at: new Date().toISOString(), ...extra }
}
