// Generates the PWA / app-store icons from one SVG design. Run: node scripts/make-icons.mjs
import sharp from 'sharp'
import { mkdirSync, writeFileSync } from 'node:fs'

const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${pad ? 0 : 96}" fill="#0f766e"/>
  <g transform="translate(256 256) scale(${pad ? 0.72 : 0.9}) translate(-256 -256)">
    <circle cx="256" cy="226" r="132" fill="#fef3c7"/>
    <path d="M256 120c-58 0-104 46-104 104 0 78 104 186 104 186s104-108 104-186c0-58-46-104-104-104z" fill="#f59e0b"/>
    <circle cx="256" cy="222" r="40" fill="#0f766e"/>
    <path d="M86 392c56-30 112-30 170 0s114 30 170 0" stroke="#fef3c7" stroke-width="22" fill="none" stroke-linecap="round"/>
  </g>
</svg>`

mkdirSync('public/icons', { recursive: true })
writeFileSync('public/icons/icon.svg', svg(false))
const out = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
  ['apple-touch-icon.png', 180, true],
  ['icon-1024.png', 1024, true], // for App Store / Play Store listings later
]
for (const [name, size, pad] of out) {
  await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(`public/icons/${name}`)
}
console.log('icons done')
