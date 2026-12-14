// WhatsApp + phone helpers. Kenyan numbers are stored as 07XXXXXXXX / 01XXXXXXXX
export function toIntl(phone) {
  const d = String(phone || '').replace(/\D/g, '')
  if (d.startsWith('254')) return d
  if (d.startsWith('0')) return '254' + d.slice(1)
  if (d.length === 9) return '254' + d
  return d
}

export function isValidKenyanPhone(phone) {
  return /^254(7|1)\d{8}$/.test(toIntl(phone))
}

export function waLink(phone, text) {
  return `https://wa.me/${toIntl(phone)}?text=${encodeURIComponent(text)}`
}

export function waShare(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

export function telLink(phone) {
  return `tel:+${toIntl(phone)}`
}

export function inquiryMessage(listing) {
  return `Hello ${listing.name}, I found you on the Muhoroni Directory app. I would like to ask about your services.`
}

export function inviteLink(code) {
  return `${window.location.origin}/join?ref=${encodeURIComponent(code)}`
}

export function inviteMessage(code) {
  return `Join the Muhoroni Directory: find trusted local businesses, services and public offices near you. Free to join: ${inviteLink(code)}`
}
