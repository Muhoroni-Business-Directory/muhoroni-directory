// Distance + GPS helpers (free: uses the phone's own GPS, no paid API)
export function distanceKm([lat1, lon1], [lat2, lon2]) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

export function getMyPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('This phone does not support GPS location.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([+p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6)]),
      (e) => reject(new Error(e.code === 1 ? 'Location permission was denied. Allow location in your browser settings.' : 'Could not get your location. Try again outdoors.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    )
  })
}

export const formatKm = (km) => (km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`)
