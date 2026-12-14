// Photo storage. Demo mode keeps the compressed photo inside the device database.
// Live mode (Phase 2) uploads to the Supabase Storage bucket and returns a public URL.
import { backend } from './backend.js'

export async function uploadPhoto(file, folder, dataUrl) {
  if (backend.uploadPhoto) return backend.uploadPhoto(file, folder)
  return dataUrl
}

export async function deletePhoto(url) {
  if (backend.deletePhoto) await backend.deletePhoto(url).catch(() => {})
}
