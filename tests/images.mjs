// Reproduce a stalled or broken image on a phone inside a constrained in-app browser.
import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gameResource } from './resources.mjs'

const root = new URL(process.env.BASE_URL || 'http://localhost:3000/')
if (!root.pathname.endsWith('/')) root.pathname += '/'
const phone = { width: 471, height: 812 }
const ipad = { width: 1024, height: 768 }
const out = process.env.SHOTS
if (out) mkdirSync(out, { recursive: true })
const engine = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const errors = []
const options = {
  viewport: phone,
  serviceWorkers: 'block',
  hasTouch: true,
  isMobile: true,
  locale: 'zh-CN',
}
async function open() {
  const page = await engine.newPage(options)
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.method() !== 'GET' || !gameResource(r.url(), root)) errors.push(r.url().slice(0, 120))
  })
  return page
}
async function picture(page, selector, mode, name) {
  await page.waitForFunction(
    ([selector, mode]) => {
      const node = document.querySelector(selector)
      const prefix = mode === 'HD' ? 'blob:' : 'data:image/'
      return node && getComputedStyle(node).backgroundImage.includes(prefix)
    },
    [selector, mode],
  )
  const info = await page
    .locator(selector)
    .first()
    .evaluate(async (el) => {
      const url = /^url\(["']?(.*?)["']?\)$/.exec(getComputedStyle(el).backgroundImage)[1]
      const image = new Image()
      image.src = url
      await image.decode()
      return [image.naturalWidth, image.naturalHeight]
    })
  assert(Math.min(...info) >= 220, selector + ' should be a visible illustration')
  assert.equal(Math.max(...info) > 1000, mode === 'HD', selector + ' wrong resolution ' + info)
  if (name && out) await page.screenshot({ path: join(out, name + '.png') })
  return info
}
try {
  const slow = await open()
  const images = []
  let release
  const wait = new Promise((resolve) => {
    release = resolve
  })
  await slow.route('**/art/*.webp', async (route) => {
    images.push(new URL(route.request().url()).pathname.split('/').pop())
    if (images.length === 1) {
      await wait
      return route.fulfill({ status: 200, contentType: 'image/webp', body: 'partial download' })
    }
    return route.continue()
  })
  await slow.goto(root.href + '#map', { waitUntil: 'domcontentloaded' })
  await slow.waitForSelector('#magic')
  const [w, h] = await picture(slow, '.world', 'inline', 'phone-stalled')
  assert(w < h)
  await slow.waitForTimeout(850)
  assert.deepEqual(images, ['tall.webp'])
  release()
  await slow.waitForTimeout(400)
  await picture(slow, '#play.map', 'inline')
  await picture(slow, '.world', 'HD', 'phone-recovered')
  assert.deepEqual(images, ['tall.webp', 'tall.webp'])
  await slow.setViewportSize(ipad)
  const [wide, high] = await picture(slow, '.world', 'HD', 'tablet-recovered')
  assert(wide > high)
  assert.deepEqual(images, ['tall.webp', 'tall.webp', 'map.webp'])
  await slow.close()
  console.log(
    'Portrait map renders during a stalled transfer, rejects invalid data, retries and rotates to HD OK',
  )

  const blocked = await open()
  const failed = []
  await blocked.route('**/*', (route) => {
    if (route.request().resourceType() === 'document') return route.continue()
    failed.push(new URL(route.request().url()).pathname.split('/').pop())
    return route.abort('failed')
  })
  await blocked.goto(root.href + '#map')
  await picture(blocked, '.world', 'inline')
  await blocked.tap('#magic')
  await picture(blocked, '.castle-art', 'inline', 'magic-portrait')
  await blocked.tap('#blue')
  await blocked.waitForSelector('#high-blue.lit')
  await blocked.setViewportSize(ipad)
  await picture(blocked, '.castle-art', 'inline', 'magic-landscape')
  await blocked.tap('#home')
  await picture(blocked, '.world', 'inline', 'map-landscape')
  await blocked.tap('#rescue')
  for (const selector of ['#valley', '.jeep-art', '.wheel.front i', '#chick']) {
    await picture(blocked, selector, 'inline')
  }
  await blocked.tap('#go')
  await blocked.waitForSelector('#play.driving')
  await picture(blocked, '#valley', 'inline', 'rescue-landscape')
  await blocked.setViewportSize(phone)
  await picture(blocked, '.jeep-art', 'inline', 'rescue-portrait')
  await blocked.tap('#home')
  await picture(blocked, '.world', 'inline')
  for (const key of ['rabbit', 'sing', 'water', 'dog', 'strawberry']) {
    await blocked.tap('#' + key)
    await picture(blocked, '.illustration', 'inline', 'offline-' + key)
    if (key !== 'dog') await picture(blocked, '#stage .toy', 'inline')
    await blocked.tap('#home')
  }
  await blocked.tap('#shelf')
  await picture(blocked, '.cover', 'inline')
  await blocked.tap('[data-book="0"]')
  await picture(blocked, '.paper-art', 'inline')
  await blocked.tap('#forward')
  await blocked.tap('#forward')
  await blocked.tap('[data-toy="choice0"]')
  await blocked.waitForSelector('[data-page="3"]')
  assert(failed.includes('tall.webp') && failed.includes('jeep.webp'))
  assert(!failed.some((file) => file.endsWith('.js') || file.endsWith('.css') || file.endsWith('.woff2')))
  await blocked.close()
  console.log(
    'Only the HTML arrived. Both maps, both castles, snow, jeep, wheels, penguin and touch controls OK',
  )

  const lite = await open()
  const requests = []
  await lite.route('**/*', (route) => {
    requests.push(route.request().url())
    return route.request().resourceType() === 'document' ? route.continue() : route.abort()
  })
  await lite.addInitScript(() => {
    window.sounds = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer) window.sounds.push(this.buffer.duration)
      return start.apply(this, args)
    }
  })
  const alternate = new URL('lite.html', root).href
  await lite.goto(alternate + '#map')
  await picture(lite, '.world', 'inline')
  await lite.context().setOffline(true)
  await lite.tap('#magic')
  await picture(lite, '.castle-art', 'inline')
  await lite.waitForFunction(() => window.sounds.length > 0)
  await lite.tap('#home')
  await lite.tap('#bubu')
  await picture(lite, '.jeep-art', 'inline')
  await lite.tap('#mic')
  assert.equal(await lite.locator('dialog').count(), 0)
  await lite.tap('#go')
  await lite.waitForSelector('#play.driving')
  await lite.tap('#home')
  await lite.tap('#rabbit')
  await picture(lite, '.illustration', 'inline')
  await lite.evaluate(() => (window.sounds.length = 0))
  await lite.tap('#bubble')
  await lite.waitForFunction(() => window.sounds.length > 0)
  await lite.tap('[data-animal=rabbit]')
  await lite.waitForSelector('.met')
  await lite.tap('#chapters')
  await lite.tap('[data-tab="0"]')
  await lite.tap('[data-book="2"]')
  await picture(lite, '.paper-art', 'inline')
  assert.deepEqual(requests, [alternate])
  assert.deepEqual(errors, [])
  console.log(
    'Backup loads in a single request with old and new scenes, a picture book, tap controls and offline audio OK',
  )
} finally {
  await engine.close()
}
