import { chromium, webkit } from 'playwright'
import { createServer } from 'node:http'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { extname, resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { inspectSound } from './audible.mjs'
// Use the real published release as a fixture, without storing an extra copy in the repo.
if (!process.env.PREVIOUS_DIST) throw new Error('Set PREVIOUS_DIST to a previous published site root')
const baseline = resolve(process.env.PREVIOUS_DIST)
const tablet = existsSync(join(baseline, 'ipad.html'))
const next = resolve(process.env.BUILD_DIR || 'dist')
const unchangedTablet =
  tablet && readFileSync(join(baseline, 'ipad.html')).equals(readFileSync(join(next, 'ipad.html')))
const prefix = '/Bubu-English/'
let dir = baseline,
  allowUpdate = false
const inputs = new Set(
  [baseline, next].flatMap((root) =>
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name)),
  ),
)
const got = []
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost')
  if (!url.pathname.startsWith(prefix)) return res.writeHead(404).end()
  const path = url.pathname.slice(prefix.length) || 'index.html'
  // Simulate the iPad report with no audio downloads at all after switching versions.
  if (tablet && dir === next && path.startsWith('audio/')) return res.writeHead(503).end()
  // A worker-only update must keep the hash-verified tablet page available,
  // even if neither link can deliver the large document a second time.
  if (unchangedTablet && dir === next && ['kids.html', 'sing.html', 'ipad.html'].includes(path))
    return res.writeHead(503).end()
  const root = path === 'sw.js' && !allowUpdate ? baseline : dir
  const src = join(root, path)
  if (!inputs.has(src)) return res.writeHead(404).end()
  try {
    const data = readFileSync(src)
    got.push([root, path, url.search])
    const types = {
      '.html': 'text/html;charset=utf-8',
      '.js': 'text/javascript',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.mp3': 'audio/mpeg',
      '.data': 'application/octet-stream',
      '.webmanifest': 'application/manifest+json',
    }
    return res
      .writeHead(200, {
        'Content-Type': types[extname(path)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'Content-Length': data.length,
      })
      .end(data)
  } catch {
    return res.writeHead(404).end()
  }
})
await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
const host = 'http://127.0.0.1:' + server.address().port + prefix
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
try {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1024, height: 768 },
    reducedMotion: 'reduce',
    locale: 'zh-CN',
  })
  const page = await context.newPage()
  await inspectSound(page)
  await page.addInitScript(() => {
    window.trackHashes = []
    const decode = AudioContext.prototype.decodeAudioData
    AudioContext.prototype.decodeAudioData = async function (bytes) {
      const hash = await crypto.subtle.digest('SHA-256', bytes.slice(0))
      window.trackHashes.push(btoa(String.fromCharCode(...new Uint8Array(hash))))
      return decode.call(this, bytes)
    }
  })
  const signature = (data) => createHash('sha256').update(data).digest('base64')
  const [pack, start, end] = JSON.parse(readFileSync(new URL('../src/tracks.json', import.meta.url)))[
    'talk-3-0'
  ]
  const expectedAudio = signature(readFileSync(next + '/audio/' + pack + '.data').subarray(start, end))
  page.setDefaultTimeout(50000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const release = JSON.parse(
    readFileSync(next + '/sw.js', 'utf8')
      .split('\n')[0]
      .split(' = ')[1],
  )
  const expected = release.version
  const openFamily = async () => {
    if (await page.locator('#start').count()) await page.locator('#parent').click({ delay: 1150 })
    else await page.tap('#parent')
  }
  await page.goto(host + (tablet ? 'ipad.html' : ''), { waitUntil: 'domcontentloaded' })
  await page.waitForFunction(() => navigator.serviceWorker?.controller)
  await openFamily()
  await page.waitForSelector('#offline[data-ready=yes]')
  assert.equal(await page.locator('#sample-scene').count(), tablet ? 1 : 0)
  const previous = await page.evaluate(async () => {
    const pref = JSON.parse(localStorage.getItem('bubu.family.v1') || '{}')
    pref.sound = true
    pref.music = false
    pref.language = 'bilingual'
    pref.progress = {
      wins: { magic: 2, rescue: 4 },
      last: 'rescue',
      counts: { blue: { heard: 7, helped: 1 } },
      discoveries: ['rabbit', 'dog'],
      books: [1, 2, 0],
      trails: [[1, 1, 0, 0]],
    }
    localStorage.setItem('bubu.family.v1', JSON.stringify(pref))
    await caches.open('different-app:cache')
    return (await caches.keys()).find((k) => k.startsWith('bubu-english:'))
  })
  console.log(
    'Installed',
    unchangedTablet ? 'unchanged tablet document' : tablet ? 'tablet' : 'v2.0',
    previous,
  )
  const old = await context.newPage()
  await old.goto(host + 'play.html', { waitUntil: 'domcontentloaded' })
  await old.evaluate(async () => {
    const res = await fetch('./art/dream.webp')
    await res.arrayBuffer()
    if (!(await caches.match('./art/dream.webp'))) throw Error('Old illustration cache missing')
  })
  dir = next
  await page.goto(host + (tablet ? 'sing.html' : 'voice.html#map'))
  await openFamily()
  await page.waitForSelector('#sample-scene')
  assert.equal(await page.locator('[data-sing]').count(), 3, 'Song entry is never a cached 2.2 page')
  assert.equal(await page.locator('[name=language]:checked').inputValue(), 'bilingual')
  await page.selectOption('#sample-scene', 'picnic')
  await page.tap('#sample')
  await page.waitForFunction((hash) => window.trackHashes.includes(hash), expectedAudio)
  if (!tablet) {
    await page.waitForFunction(() => window.order[0]?.id === 'talk-3-0')
    assert(got.some(([d, f, v]) => d === next && f === 'audio/talk-3-0.mp3' && v.startsWith('?v=')))
  }
  assert((await page.evaluate(() => caches.keys())).includes(previous))
  console.log('A tab controlled by the previous worker decoded the new recording.')
  await page.tap('#close')
  if (!tablet) {
    // Simulate a missing old pack with a valid new edition on the server.
    // The 2.0 tab must not play the wrong character from the middle of a new MP3.
    const dropped = await old.evaluate(
      async (name) => (await caches.open(name)).delete('./audio/river.data'),
      previous,
    )
    assert(dropped, 'the v2.0 fixture did not cache the river pack')
    // A request can reach the new worker while it is still copying the old cache.
    await old.evaluate(() => {
      navigator.serviceWorker.addEventListener(
        'controllerchange',
        () => {
          window.legacy = fetch('./audio/talk1.data').then(async (response) => {
            const data = await response.arrayBuffer()
            const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
            return { status: response.status, hash: btoa(String.fromCharCode(...hash)) }
          })
        },
        { once: true },
      )
    })
  }
  allowUpdate = true
  await page.evaluate(async () => {
    window.initialController = navigator.serviceWorker.controller
    await (await navigator.serviceWorker.getRegistration()).update()
  })
  await page.waitForFunction(
    () =>
      navigator.serviceWorker.controller !== window.initialController &&
      navigator.serviceWorker.controller?.state === 'activated',
  )
  const names = await page.evaluate(() => caches.keys())
  assert(
    names.includes('different-app:cache') &&
      !names.includes(previous) &&
      names.some((k) => k.endsWith(expected)),
    names.join(', '),
  )
  await openFamily()
  await page.waitForSelector('#offline[data-ready=yes]')
  const status = await page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')))
  assert.deepEqual(status.progress.wins, { rescue: 4, magic: 2 })
  assert.equal(status.progress.counts.blue.heard, 7)
  assert.equal(status.progress.books[1], 2)
  assert.equal(status.progress.trails[0][1], 1)
  assert.equal(status.music, false)
  console.log('Migrated to', expected, 'language, sound and progress preserved')
  if (tablet) {
    await page.waitForFunction(async () => !!(await caches.match('./ipad.html')))
  } else {
    const previousBytes = signature(readFileSync(join(baseline, 'audio/talk1.data')))
    await old.waitForFunction(() => !!window.legacy)
    assert.deepEqual(await old.evaluate(() => window.legacy), { status: 200, hash: previousBytes })
    const testOldTab = await old.evaluate(async () => {
      const checksum = async (res) =>
        btoa(
          String.fromCharCode(
            ...new Uint8Array(await crypto.subtle.digest('SHA-256', await res.arrayBuffer())),
          ),
        )
      return [
        await checksum(await fetch('./audio/talk1.data')),
        await checksum(await caches.match('./art/dream.webp')),
      ]
    })
    assert.deepEqual(testOldTab, [previousBytes, signature(readFileSync(next + '/art/dream.webp'))])
    console.log('v2.0 tab still received its own pack and verified HD illustration was reused.')
    const skipped = await old.evaluate(async () => (await fetch('./audio/river.data')).status)
    assert.equal(skipped, 409, 'unversioned requests from old tabs must not receive new byte ranges')
    assert(
      await old.evaluate(async () => !!(await caches.match('./audio/river.data'))),
      'new pack should still be cached',
    )
    console.log('Missing legacy pack skipped without affecting its replacement.')
  }
  if (existsSync(join(baseline, 'sing.html'))) {
    const label = page.locator('.release-id')
    if ((await label.textContent()) !== 'v' + release.edition) {
      // A family already inside the old document should be offered a
      // deliberate reload, without interrupting a song or losing the route.
      await page.waitForSelector('#install-update:visible')
      await Promise.all([page.waitForEvent('domcontentloaded'), page.tap('#install-update')])
      await page.waitForSelector('.recital #start')
      await openFamily()
      assert.equal(await label.textContent(), 'v' + release.edition)
      assert.equal(await page.locator('#install-update').isVisible(), false)
      assert.equal(await page.locator('[name=language]:checked').inputValue(), 'bilingual')
      console.log('Reload prompt applied the new edition in-place at the song URL')
    }
  }
  await old.close()
  await context.setOffline(true)
  const routes = tablet
    ? ['?old-home', 'voice.html', 'ipad.html', 'kids.html', 'sing.html']
    : ['#map', 'play.html#map', 'voice.html#map']
  for (const route of routes) {
    const res = await page.goto(host + route, { waitUntil: 'domcontentloaded' })
    assert(res.fromServiceWorker())
    if (tablet) {
      await page.waitForSelector('#start')
      assert.equal(await page.locator('#audio-sleep-1\\.mp3').count(), 1)
    }
    await openFamily()
    await page.selectOption('#sample-scene', 'picnic')
    await page.tap('#sample')
    if (!tablet) await page.waitForFunction(() => window.order[0]?.id === 'talk-3-0')
    await page.waitForFunction((hash) => window.trackHashes.includes(hash), expectedAudio)
  }
  assert.deepEqual(errors, [])
  console.log('New audio verified by hash online and offline at all', routes.length, 'URLs')
} finally {
  await browser.close()
  server.close()
}
