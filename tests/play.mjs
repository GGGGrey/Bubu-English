import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const portable = process.argv.includes('--portable')
const base = portable
  ? 'http://localhost/Bubu-English-offline.html'
  : process.env.BASE_URL || 'http://localhost:3000'
const out = process.env.SHOTS
if (out) mkdirSync(out, { recursive: true })
const wk = process.env.WEBKIT
const browser = wk
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
let page
try {
  page = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  if (portable) {
    // Supply only the HTML document to the isolated, offline browser.
    await page.route(base, (route) =>
      route.fulfill({
        path: fileURLToPath(new URL('../Bubu-English-offline.html', import.meta.url)),
        contentType: 'text/html; charset=utf-8',
      }),
    )
    await page.context().setOffline(true)
    await page.addInitScript(() => {
      window.audible = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...a) {
        if (this.buffer?.duration) window.audible.push(this.buffer.duration)
        return start.apply(this, a)
      }
    })
  }
  page.setDefaultTimeout(wk ? 15000 : 7500)
  const errors = []
  const requests = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('request', (r) => requests.push(r.url()))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  const tap = async (s) => {
    if (!wk) return page.tap(s, { timeout: 7000 })
    const target = page.locator(s)
    await target.waitFor({ state: 'visible' })
    await target.scrollIntoViewIfNeeded({ timeout: 2500 }).catch(() => {})
    const { x, y, width, height } = await target.boundingBox()
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await page.waitForTimeout(160)
  }
  const pause = (ms) => page.waitForTimeout(ms)
  const shown = async (s) => page.locator(s).first().waitFor({ state: 'visible' })
  const stats = async () => page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')))
  const snap = async (name) => {
    if (out) await page.screenshot({ path: join(out, name + '.jpg'), quality: 92 })
  }
  const label = async (s) => {
    const target = page.locator('#' + s + ' .map-label')
    const box = await target.boundingBox()
    assert(box)
    await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.72)
  }
  await page.goto(base + '#map', { waitUntil: 'networkidle' })
  await shown('#rescue')
  await snap('map')
  await tap('#sound')
  assert.equal((await stats()).sound, false)
  await tap('#sound')
  for (const s of ['strawberry', 'dog', 'sing', 'water', 'rabbit']) {
    const place = await page.getAttribute('#' + s, 'data-place')
    await tap('#' + s)
    await shown('#play.' + place + ' #phrase')
    await tap('#home')
  }
  await tap('#helloThere')
  await shown('.peek.show')
  await snap('discover')
  assert.equal((await stats()).progress.discoveries.length, 5)
  await tap('#parent')
  await shown('dialog')
  await snap('parent')
  await tap('[data-mode=english]')
  await tap('#close')
  console.log('Map, sound, five discoveries, preferences OK')
  await label('magic')
  await shown('#blue')
  await tap('#mic')
  if (await page.locator('dialog').isVisible()) await tap('#without')
  await tap('#red')
  await pause(300)
  await snap('red')
  assert.equal((await stats()).progress.counts.blue.tries, 1)
  await pause(2500)
  await shown('#blue.hint')
  await snap('hint')
  await tap('#blue')
  await pause(500)
  await snap('magic')
  await shown('#roof-blue.lit')
  await pause(720)
  const el = page.locator('#red')
  const b = await el.boundingBox()
  await page.mouse.move(b.x + b.width * 0.4, b.y + b.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(569, 212, { steps: 10 })
  await page.mouse.up()
  await shown('#roof-red.lit')
  await pause(740)
  await tap('#yellow')
  await shown('#replay')
  await pause(650)
  await snap('castle-finished')
  assert.equal((await stats()).progress.wins.magic, 1)
  assert.equal((await stats()).progress.counts.blue.helped, 1)
  await tap('#red')
  await shown('#play[data-paint=red]')
  assert.equal(await page.textContent('#phrase'), 'Red like an apple!')
  await pause(350)
  await tap('#red')
  assert.equal(await page.textContent('#phrase'), 'Red!')
  await pause(1040)
  await tap('#yellow')
  await shown('#play[data-paint=yellow]')
  assert.equal(await page.textContent('#phrase'), 'Yellow like the sun!')
  assert.equal(await page.locator('.roofs path[style*="fill"]').count(), 6)
  assert.equal((await stats()).progress.wins.magic, 1)
  await tap('#replay')
  await shown('#blue')
  assert.equal(await page.locator('#play[data-paint]').count(), 0)
  assert.equal(await page.locator('#phrase [class*="ink-"]').count(), 0)
  await tap('#home')
  await label('rescue')
  await shown('#go')
  await tap('#jeep')
  await pause(250)
  await tap('#stop')
  assert(!(await page.locator('#play.driving').count()))
  console.log('Wrong choice, hint, drag, color game, replay, early stop OK')
  await tap('#go')
  await shown('#phrase .ink-red')
  await pause(300)
  await snap('stop')
  await tap('#stop')
  await shown('#play.riding')
  await pause(1000)
  await snap('passenger')
  await tap('#go')
  assert.equal(await page.textContent('#phrase'), 'Off we go!')
  await tap('#bubble')
  await shown('#phrase .ink-red')
  await tap('#stop')
  assert.equal(await page.textContent('#phrase'), 'We stopped!')
  await shown('#replay')
  await pause(650)
  await snap('rescue-finished')
  assert.equal((await stats()).progress.wins.rescue, 1)
  await tap('#next')
  await shown('#blue')
  await tap('#home')
  await page.reload({ waitUntil: 'networkidle' })
  await shown('#parent')
  await snap('map-badges')
  assert.equal(await page.locator('.badge').count(), 2)
  assert.equal((await stats()).language, 'english')
  console.log('Pickup, reunion, next, persistence OK')
  await tap('#parent')
  await tap('#delete')
  await tap('#keep')
  await tap('#delete')
  await tap('#clear')
  await pause(250)
  assert.equal(new URL(page.url()).hash, '#map', 'Clearing progress must preserve a direct map link')
  assert.equal((await stats()).progress.wins.rescue, 0)
  assert.equal((await stats()).progress.discoveries.length, 0)
  await tap('#lumi')
  await shown('#blue')
  await tap('#home')
  await tap('#bubu')
  await shown('#jeep')
  await page.setViewportSize({ width: 390, height: 844 })
  await tap('#home')
  await label('magic')
  await shown('#blue')
  await tap('#blue')
  await shown('#high-blue.lit')
  await tap('#home')
  assert(!requests.some((s) => s.endsWith('.wasm') || s.includes('/voice/english.')))
  await label('rescue')
  await tap('#go')
  await page.waitForSelector('#play.riding', { timeout: 15000 })
  await tap('#home')
  console.log('Reset, both character shortcuts, portrait, no microphone download, auto pickup OK')
  if (portable) {
    assert(requests.every((url) => url === base || url.startsWith('data:')))
    assert(await page.evaluate(() => window.audible.length > 0))
    console.log('Single file works offline with audio and no remote requests')
  } else if (!wk) {
    await page.evaluate(() => navigator.serviceWorker.ready)
    await page.context().setOffline(true)
    await page.reload({ waitUntil: 'networkidle' })
    await tap('#bubu')
    await shown('#go')
    await tap('#go')
    await shown('#play.driving')
    console.log('Offline reload and play OK')
  }
  assert.deepEqual(errors, [])
} catch (e) {
  if (page && out) await page.screenshot({ path: join(out, 'error.jpg') }).catch(() => {})
  throw e
} finally {
  await browser.close()
}
