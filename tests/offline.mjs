// A private fixture serves this build with partial and stalled transfers. Test a
// real worker, including iPad-sized WebKit and the same /Bubu-English/ prefix.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'
import { chromium, webkit } from 'playwright'

const dir = resolve(process.env.BUILD_DIR || 'dist')
const base = '/Bubu-English/'
const files = new Set(
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name)),
)
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.data': 'application/octet-stream',
  '.webmanifest': 'application/manifest+json',
}
const requests = []
let broken = true,
  brokenArt = true,
  hold,
  unblock
const stalled = new Promise((done) => (unblock = done))
const inFlight = new Promise((done) => (hold = done))
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local').pathname
  if (!url.startsWith(base)) return res.writeHead(404).end()
  const path = url.slice(base.length) || 'index.html'
  const file = join(dir, path)
  if (!files.has(file)) return res.writeHead(404).end()
  requests.push(path)
  // Drop one transfer, but keep a different file corrupt through the retry.
  if (path === 'audio/album.data' && requests.filter((name) => name === path).length === 1)
    return res.writeHead(503).end()
  let data = readFileSync(file)
  if (path === 'audio/home.data' && broken) {
    hold()
    await stalled
    // Same size and content type as a successful delivery.
    data = data.fill(0)
  }
  if (path === 'art/dream.webp' && brokenArt) data = Buffer.from('cut off')
  res.writeHead(200, {
    'Content-Type': types[extname(path)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    'Content-Length': data.length,
  })
  res.end(data)
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const target = 'http://127.0.0.1:' + server.address().port + base
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const context = await browser.newContext({
  hasTouch: true,
  isMobile: true,
  locale: 'zh-CN',
  viewport: { width: 1024, height: 768 },
})
const page = await context.newPage()
page.setDefaultTimeout(25000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const cached = async (path) => page.evaluate(async (url) => !!(await caches.match(url)), target + path)
const ready = (mode) => page.waitForSelector('#offline[data-ready="' + mode + '"]')
const action = page.locator('#offline button')
const count = (path) => requests.filter((item) => item === path).length
async function snap(name) {
  if (!process.env.SHOTS) return
  await page.locator('#offline').scrollIntoViewIfNeeded()
  await page.screenshot({ path: join(process.env.SHOTS, 'cache-' + name + '.jpg'), quality: 91 })
}
try {
  await page.goto(target + 'play.html#map', { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => navigator.serviceWorker?.controller)
  await page.tap('#parent')
  const failureTimer = setTimeout(() => unblock(), 22000)
  try {
    await Promise.race([inFlight, page.waitForTimeout(18000)])
    assert(count('audio/home.data') > 0)
    assert(await cached('index.html'))
    assert(!(await cached('audio/home.data')))
    await ready('no')
    await page.waitForSelector('#offline progress')
    assert(await action.isHidden())
    await snap('loading')
  } finally {
    clearTimeout(failureTimer)
    unblock()
  }
  await action.waitFor({ state: 'visible' })
  assert.equal(await action.innerText(), '继续下载')
  assert(!(await cached('audio/home.data')))
  assert.equal(count('art/dream.webp'), 0)
  assert(!requests.some((path) => path.endsWith('.wasm') || path.startsWith('voice/')))
  const retained = count('audio/album.data')
  assert.equal(retained, 2, 'only the interrupted pack should need a second transfer')
  assert.equal(count('audio/home.data'), 2, 'a corrupt reply must stop after one retry')
  assert.equal(count('audio/river.data'), 1, 'a good pack must not be reloaded')
  assert(await cached('audio/album.data'))
  broken = false
  await action.tap()
  await ready('yes')
  assert.equal(count('audio/album.data'), retained)
  assert.equal(count('audio/home.data'), 3)
  assert(await cached('audio/home.data'))
  await snap('ready')
  console.log(
    'One 503 recovered automatically. A persistently corrupt pack was rejected and only that pack resumed.',
  )
  await action.tap()
  const hdCount = readdirSync(join(dir, 'art')).filter((name) => name.endsWith('.webp')).length
  await page.waitForFunction(
    (expected) =>
      document.querySelector('#offline p').textContent.includes(expected) &&
      !document.querySelector('#offline button').hidden,
    hdCount - 1 + ' / ' + hdCount,
  )
  assert.equal(count('art/dream.webp'), 2)
  assert(!(await cached('art/dream.webp')))
  assert(await cached('art/tall.webp'))
  const maps = count('art/tall.webp')
  brokenArt = false
  await action.tap()
  await ready('hd')
  assert(await cached('art/dream.webp'))
  assert.equal(count('art/tall.webp'), maps)
  assert(!requests.some((path) => path.endsWith('.wasm') || path.startsWith('voice/')))
  await snap('hd')
  await context.setOffline(true)
  await page.goto(target + '#map', { waitUntil: 'domcontentloaded' })
  await page.setViewportSize({ width: 393, height: 677 })
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('.world')).backgroundImage.includes('blob:'),
  )
  await page.tap('#parent')
  await ready('hd')
  await snap('phone')
  await page.tap('#close')
  await page.tap('#shelf')
  await page.tap('[data-book="2"]')
  await page.tap('#forward')
  await page.tap('#forward')
  await page.tap('[data-toy="choice1"]')
  await page.tap('#forward')
  await page.waitForFunction(() =>
    getComputedStyle(document.querySelector('.paper-art')).backgroundImage.includes('blob:'),
  )
  assert.deepEqual(errors, [])
  console.log(
    'Full offline pack, interrupted HD recovery, portrait map and bedtime story with no network OK',
  )
} catch (e) {
  console.error(await page.locator('#offline').allTextContents(), errors, requests.length)
  throw e
} finally {
  unblock()
  server.close()
  await browser.close()
}
