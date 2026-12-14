// Offline drafts for Field Agent Mode. Saved in the phone's browser storage, so work
// is not lost when the rural network drops. Uploaded with "Sync" when back online.
const key = (agentId) => `muhoroni-agent-drafts-${agentId}`

export function loadDrafts(agentId) {
  try { return JSON.parse(localStorage.getItem(key(agentId))) || [] } catch { return [] }
}

export function saveDrafts(agentId, drafts) {
  localStorage.setItem(key(agentId), JSON.stringify(drafts))
}
