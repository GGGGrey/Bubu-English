// Run against the built static site, including project-page prefixes such as /Bubu-English/.
import { readdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { createHash } from 'node:crypto'
import { gameResource } from './resources.mjs'
import assert from 'node:assert/strict'

const target = new URL(process.env.BASE_URL || 'http://localhost:3000/')
if (!target.pathname.endsWith('/')) target.pathname += '/'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox'],
})
try {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true })
  const page = await context.newPage()
  const activity = []
  const errors = []
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  context.on('request', (r) => activity.push([r.method(), r.url()]))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push([r.status(), r.url()])
  })
  await page.goto(target.href + '#map', { waitUntil: 'networkidle' })
  await page.waitForSelector('#bubu')
  await page.waitForFunction(() => navigator.serviceWorker?.controller)
  // Activation makes the illustrated document available immediately. The worker
  // fills its speech cache in the background and reports progress in the family panel.
  await page.tap('#parent')
  await page.waitForSelector('#offline[data-ready="yes"],#offline[data-ready="hd"]', { timeout: 90000 })
  await page.tap('#close')
  const check = await page.evaluate(async () => {
    const installed = await navigator.serviceWorker.ready
    const manifestURL = document.querySelector('link[rel="manifest"]').href
    const manifest = await (await fetch(manifestURL)).json()
    const url = (path) => new URL(path, manifestURL).href
    const allKeys = (await caches.keys()).filter((key) =>
      key.startsWith('bubu-english:' + location.pathname + ':'),
    )
    const cache = await caches.open(allKeys[0])
    return {
      manifest,
      urls: [manifest.scope, manifest.start_url, manifest.id].map(url),
      icons: manifest.icons.map((icon) => url(icon.src)),
      scope: installed.scope,
      pages: (await cache.keys()).map((request) => request.url),
      keys: allKeys,
      worker: installed.active.scriptURL,
    }
  })
  assert.equal(check.scope, target.href)
  assert.equal(check.worker, target.href + 'sw.js')
  assert.deepEqual(check.urls, [target.href, target.href, target.href])
  assert.equal(check.keys.length, 1)
  assert(check.icons.every((u) => check.pages.includes(u)))
  assert(check.pages.every((url) => url.startsWith(target.href)))
  assert(!check.pages.some((url) => url.endsWith('.wasm') || url.includes('/voice/')))
  assert(!activity.some(([, url]) => url.endsWith('.wasm') || url.includes('/voice/')))
  assert(check.pages.includes(target.href + 'index.html'))
  assert(check.pages.includes(target.href + 'audio/blue-zh.mp3'))
  const tracks = JSON.parse(readFileSync(new URL('../src/tracks.json', import.meta.url)))
  for (const group of new Set(Object.values(tracks).map((v) => v[0])))
    assert(check.pages.includes(target.href + 'audio/' + group + '.data'))
  assert(!check.pages.includes(target.href + 'lite.html'))
  assert(!check.pages.some((url) => url.endsWith('.webp') && !url.endsWith('/map.webp')))
  const shell = await page.evaluate(async () => {
    const css = document.querySelector('style').textContent
    return {
      css: Array.from(
        css.matchAll(/url\((?:["']?)([^"'()]+)(?:["']?)\)/g),
        ([, path]) => path.split(';')[0],
      ),
      scripts: document.querySelectorAll('script[src], link[rel="stylesheet"]').length,
    }
  })
  assert.equal(shell.scripts, 0)
  assert(shell.css.every((url) => url.startsWith('data:')))
  assert.equal(
    shell.css.filter((url) => url.startsWith('data:image/')).length,
    readdirSync(new URL('../public/art', import.meta.url)).filter((path) => path.endsWith('.webp')).length,
  )
  assert(shell.css.includes('data:font/woff2'))
  console.log(
    'App paths, manifest, icons, CSS and',
    check.pages.length,
    'offline assets verified. No speech model at launch.',
  )
  await context.setOffline(true)
  await page.goto(target.href + '?from=ipad#map', { waitUntil: 'domcontentloaded' })
  await page.tap('#lumi')
  await page.waitForSelector('#blue')
  const sound = await page.evaluate(async () => {
    const audio = new AudioContext()
    const result = await fetch('./audio/blue-zh.mp3')
    const clip = await audio.decodeAudioData(await result.arrayBuffer())
    await audio.close()
    return clip.duration
  })
  assert(sound > 0.5)
  assert(await page.evaluate(() => document.fonts.check('600 20px "Fredoka Variable"')))
  await page.tap('#blue')
  await page.waitForSelector('#roof-blue.lit')
  await page.tap('#home')
  await page.tap('#bubu')
  await page.tap('#go')
  await page.waitForSelector('#play.driving')
  await page.goto(target.href + 'play.html#map', { waitUntil: 'domcontentloaded' })
  await page.tap('#shelf')
  await page.tap('[data-book="0"]')
  await page.waitForSelector('#spread')
  const [pack, from, to] = tracks['duck-1']
  const hash = createHash('sha256')
    .update(readFileSync(new URL('../public/audio/' + pack + '.data', import.meta.url)))
    .digest('base64')
  const seconds = await page.evaluate(
    async ([pack, from, to, hash]) => {
      const audio = new AudioContext()
      const file = './audio/' + pack + '.data?v=' + encodeURIComponent(hash.slice(0, 12))
      const raw = await (await fetch(file, { integrity: 'sha256-' + hash })).arrayBuffer()
      const clip = await audio.decodeAudioData(raw.slice(from, to))
      await audio.close()
      return clip.duration
    },
    [pack, from, to, hash],
  )
  assert(seconds > 0.65)
  await page.tap('#home')
  await page.tap('#strawberry')
  await page.waitForSelector('.toy-apple')
  await page.tap('.piece:has(.toy-apple)')
  await page.waitForSelector('.toppings .toy-apple')
  assert(activity.every(([method, url]) => method === 'GET' && gameResource(url, target)))
  assert.deepEqual(errors, [])
  console.log('Offline launch with query string, audio decode, magic and rescue OK')
} finally {
  await browser.close()
}
