import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs'
import { readFileSync } from 'node:fs'
const B = process.env.APP_URL || 'http://localhost:4173'
const [ADMIN, AGENT, BIZ] = (process.env.TEST_PINS || '').split(' ') // "ADMIN AGENT BUSINESS"
const rnd = String(Math.floor(Math.random() * 1e8)).padStart(8, '0')
const PHONE = '07' + rnd, PHONE2 = '01' + rnd.split('').reverse().join('')
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, geolocation: { latitude: -0.156, longitude: 35.197 }, permissions: ['geolocation'] })
ctx.setDefaultTimeout(20000)
const page = await ctx.newPage(); page.on('requestfailed', r => !/openstreetmap/.test(r.url()) && console.log('RF', r.method(), r.url().slice(0,140), r.failure()?.errorText)); page.on('response', r => r.status() >= 400 && /supabase/.test(r.url()) && r.text().then(t => console.log('HTTP', r.status(), r.url().slice(0,120), t.slice(0,200))).catch(()=>{}))
const errors = []
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message))
page.on('console', (m) => { if (m.type() === 'error' && !/tile|openstreetmap|Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()) })
const shot = (n) => page.screenshot({ path: `/tmp/e2e/live-${n}.png` })
const go = (p) => page.goto(B + p, { waitUntil: 'domcontentloaded' })
let fails = 0
const step = async (name, fn) => { try { await fn(); console.log('PASS', name) } catch (e) { fails++; console.log('FAIL', name, e.message.split('\n')[0]); await shot('fail-' + name.replace(/\W+/g, '_')).catch(() => {}) } }
const signOut = async () => { await go('/me'); const b = page.getByRole('button', { name: 'Sign out' }); if (await b.count()) { await b.click(); await page.waitForURL(B + '/') } }
const login = async (as, id, pin) => { await go('/login?as=' + as); if (id) await page.fill('#id', id); await page.fill('#pin', pin); await page.getByRole('button', { name: 'Sign in' }).click() }
const img = readFileSync('/root/muhoroni/app/public/icons/icon-512.png')

await step('visitor sees public counts only', async () => {
  await go('/'); await page.getByText('Join via WhatsApp Invite').first().waitFor()
  await page.getByText('Businesses', { exact: true }).waitFor()
  const t = await page.locator('main').innerText(); if (!/\b50\b/.test(t)) throw new Error('business count missing')
  await go('/directory'); await page.getByText('Members only').waitFor()
})
await step('resident joins via invite', async () => {
  await go('/join?ref=AG-TEST01'); await page.getByText('invited by').waitFor()
  await page.fill('#n', 'Live Test Resident'); await page.fill('#p', PHONE); await page.selectOption('#w', 'chemelil')
  await page.fill('#pin', '246810'); await page.fill('#pin2', '246810'); await page.locator('input[type=checkbox]').first().check()
  await page.getByRole('button', { name: 'Join now' }).click(); await page.getByText('Hello,').waitFor(); await shot('resident-home')
})
await step('resident search, near me', async () => {
  await go('/directory?cat=construction'); await page.getByText(/\d+ results?/).waitFor()
  await page.getByRole('button', { name: 'Near me' }).click(); await page.getByText(/\d+(\.\d)? km/).first().waitFor()
})
await step('resident review with photos + favorite', async () => {
  await go('/listing/b-031'); await page.getByText('Services & prices').waitFor()
  await page.getByRole('button', { name: 'Save' }).click(); await page.getByRole('button', { name: 'Saved' }).waitFor()
  await page.getByRole('button', { name: 'Write a review' }).click()
  await page.getByRole('button', { name: '5 stars' }).click(); await page.selectOption('#svc', { index: 1 }); await page.fill('#rt', 'Live test review, please ignore.')
  await page.locator('input[type=file]').setInputFiles([0, 1].map((i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: img })))
  await page.waitForFunction(() => document.querySelectorAll('form img').length === 2, null, { timeout: 30000 })
  const src = await page.locator('form img').first().getAttribute('src'); if (!src.includes('supabase.co/storage')) throw new Error('photo not in storage: ' + src.slice(0, 60))
  await page.locator('form input[type=checkbox]').check(); await page.getByRole('button', { name: 'Post review' }).click()
  await page.getByRole('button', { name: 'Post review' }).waitFor({ state: 'detached' }); await page.getByText('Live test review').first().waitFor()
  console.log(' .. visible'); await page.reload({ waitUntil: 'domcontentloaded' }); await page.getByText('Services & prices').waitFor(); await page.waitForTimeout(3000); { const t = await page.locator('main').innerText(); console.log('URL', page.url(), 'REV:', t.slice(t.lastIndexOf('Reviews'), t.lastIndexOf('Reviews') + 300).replace(/\n+/g, ' | ')) } await page.getByText('Live test review').first().waitFor(); await shot('review')
  console.log(' .. after reload')
  await go('/favorites'); await page.getByText('Koru Plumbing Works').waitFor()
})
await step('business self-edit', async () => {
  await signOut(); await login('business', '0700000100', BIZ)
  await page.getByText('Pin your exact location').waitFor()
  await page.getByRole('button', { name: 'Use my current GPS location' }).click(); await page.getByText('Pinned at').waitFor()
  await page.locator('input[type=file]').setInputFiles([{ name: 'w.png', mimeType: 'image/png', buffer: img }])
  await page.waitForFunction(() => [...document.querySelectorAll('img')].some((i) => i.src.includes('/portfolio/')), null, { timeout: 30000 })
  await page.getByRole('button', { name: 'Save changes' }).click(); await page.getByRole('button', { name: 'Saved' }).waitFor()
  await page.reload({ waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => [...document.querySelectorAll('img')].some((i) => i.src.includes('/portfolio/')))
  await shot('business')
})
await step('agent registers business + resident', async () => {
  await signOut(); await login('agent', 'AG-TEST01', AGENT); await page.getByText('Field Agent Mode').waitFor()
  const f = page.locator('form')
  await f.locator('input').nth(0).fill('Live Test Welding (delete me)')
  await f.locator('select').nth(0).selectOption('construction'); await f.locator('select').nth(1).selectOption('Welders')
  await f.locator('input').nth(1).fill('Owner Test'); await f.locator('input').nth(2).fill(PHONE2)
  await page.locator('input[placeholder="Give this PIN to the owner"]').fill('135790'); await f.locator('input[type=checkbox]').check()
  await page.getByRole('button', { name: 'Submit' }).click(); await page.getByText('sent for admin approval').waitFor()
  await page.getByRole('button', { name: /^Resident$/ }).click()
  await page.locator('form input').nth(0).fill('Live Field Person'); await page.locator('form input').nth(1).fill('0799' + rnd.slice(0, 6))
  await page.locator('form input[type=checkbox]').check(); await page.getByRole('button', { name: /Register resident/ }).click()
  await page.getByText('Their sign-in PIN is').waitFor(); await shot('agent')
})
await step('admin counter, approve, monetization paywall', async () => {
  await signOut(); await login('admin', null, ADMIN); await page.getByText('Membership target').waitFor(); await shot('admin')
  await page.getByRole('button', { name: /^Listings/ }).click(); await page.getByText('Live Test Welding').waitFor()
  await page.getByRole('button', { name: 'Approve' }).first().click(); await page.waitForTimeout(1500)
  await page.getByRole('button', { name: /Monetization/ }).click()
  page.once('dialog', (d) => d.accept()); await page.getByRole('switch').click(); await page.getByText('ON: residents pay').waitFor(); await page.waitForTimeout(1000)
  await signOut(); await login('resident', PHONE, '246810'); await page.waitForURL(B + '/')
  await go('/directory'); await page.getByText('Membership renewal needed').waitFor()
  await signOut(); await login('admin', null, ADMIN); await page.getByText('Membership target').waitFor()
  await page.getByRole('button', { name: /Monetization/ }).click(); await page.getByRole('switch').click(); await page.getByText('OFF: directory').waitFor(); await page.waitForTimeout(1000)
})
await step('wrong PIN rejected', async () => {
  await signOut(); await login('resident', PHONE, '000000'); await page.getByText('not correct').waitFor()
})
await step('cleanup test data (admin)', async () => {
  await login('admin', null, ADMIN); await page.getByText('Membership target').waitFor()
  await page.getByRole('button', { name: /^Members/ }).click()
  for (const n of ['Live Test Resident', 'Live Field Person']) {
    await page.fill('input[placeholder="Search name or phone"]', n); page.once('dialog', (d) => d.accept())
    await page.getByTitle('Erase (data subject request)').first().click(); await page.waitForTimeout(1500)
  }
  await page.getByRole('button', { name: /^Listings/ }).click(); await page.getByRole('button', { name: 'All' }).click()
  await page.fill('input[placeholder="Search listings"]', 'Live Test Welding'); await page.getByText('Live Test Welding').click()
  page.once('dialog', (d) => d.accept()); await page.locator('.btn-danger').first().click(); await page.waitForTimeout(1500)
  await signOut()
})
console.log('FAILS', fails, 'ERRORS:', errors.length ? errors.join('\n') : 'none')
await browser.close()
