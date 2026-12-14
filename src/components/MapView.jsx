import { MapContainer, TileLayer, CircleMarker, Popup, Marker, useMapEvents, useMap } from 'react-leaflet'
import L from 'leaflet'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { MUHORONI_CENTER } from '../data/regions.js'

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#f59e0b;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.4)"></div>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
})

function FitTo({ center, zoom }) {
  const map = useMap()
  useEffect(() => { if (center) map.setView(center, zoom ?? map.getZoom()) }, [center?.[0], center?.[1]]) // eslint-disable-line
  return null
}

export function ListingsMap({ items, myPos, height = 420 }) {
  return (
    <MapContainer center={myPos || MUHORONI_CENTER} zoom={11} style={{ height }} className="z-0 rounded-2xl">
      <TileLayer url={OSM} attribution={ATTR} />
      {myPos && <CircleMarker center={myPos} radius={9} pathOptions={{ color: '#fff', fillColor: '#2563eb', fillOpacity: 1, weight: 3 }}><Popup>You are here</Popup></CircleMarker>}
      {items.filter((i) => i.listing.location).map(({ listing }) => (
        <CircleMarker key={listing.id} center={listing.location} radius={8}
          pathOptions={{ color: '#fff', weight: 2, fillOpacity: 0.95, fillColor: listing.type === 'facility' ? '#334155' : '#0f766e' }}>
          <Popup>
            <b>{listing.name}</b><br />{listing.subCategory}<br />
            <Link to={`/listing/${listing.id}`}>Open details →</Link>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}

export function SingleMap({ location, height = 200 }) {
  if (!location) return null
  return (
    <MapContainer center={location} zoom={15} style={{ height }} className="z-0 rounded-2xl" scrollWheelZoom={false}>
      <TileLayer url={OSM} attribution={ATTR} />
      <Marker position={location} icon={pinIcon} />
    </MapContainer>
  )
}

function ClickToSet({ onPick }) {
  useMapEvents({ click: (e) => onPick([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]) })
  return null
}

export function LocationPicker({ value, onChange, fallbackCenter, height = 260 }) {
  return (
    <MapContainer center={value || fallbackCenter || MUHORONI_CENTER} zoom={value ? 16 : 13} style={{ height }} className="z-0 rounded-2xl">
      <TileLayer url={OSM} attribution={ATTR} />
      <ClickToSet onPick={onChange} />
      <FitTo center={value} />
      {value && (
        <Marker position={value} icon={pinIcon} draggable
          eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange([+p.lat.toFixed(6), +p.lng.toFixed(6)]) } }} />
      )}
    </MapContainer>
  )
}
