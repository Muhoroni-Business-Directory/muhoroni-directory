// Compress photos ON THE PHONE before upload, to save rural data bundles.
import imageCompression from 'browser-image-compression'

export const MAX_PHOTOS = 6

export async function compressImage(file) {
  const compressed = await imageCompression(file, {
    maxSizeMB: 0.25, // ~250 KB max per photo
    maxWidthOrHeight: 1280,
    useWebWorker: false, // no CDN download needed: works offline
    initialQuality: 0.75,
    fileType: 'image/jpeg',
  })
  return compressed
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = reject
    r.readAsDataURL(file)
  })
}
