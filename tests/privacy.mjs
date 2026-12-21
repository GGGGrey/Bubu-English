// Exercise the microphone lifecycle with Chromium's artificial input only.
import { chromium } from 'playwright'
import { gameResource } from './resources.mjs'
import assert from 'node:assert/strict'
const base = process.env.BASE_URL || 'http://localhost:3000'
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
})
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 720 },
    hasTouch: true,
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  const errors = [],
    requests = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('request', (r) => requests.push({ method: r.method(), url: r.url() }))
  await page.addInitScript(() => {
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    window.tracks = []
    window.deny = false
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (window.deny) throw new DOMException('No mic', 'NotAllowedError')
      const stream = await gum(constraints)
      window.tracks.push(...stream.getAudioTracks())
      return stream
    }
  })
  const tap = (s) => page.tap(s)
  const correct = async () => {
    const text = await page.locator('.equation').innerText()
    const n = text
      .match(/\d+/g)
      .map(Number)
      .reduce((a, b) => a + b)
    await page.fill('#sum', '0')
    await tap('#parent-gate button')
    assert(await page.isVisible('#sum'))
    assert((await page.innerText('#explain')).includes('再试'))
    await page.fill('#sum', String(n))
    await tap('#parent-gate button')
  }
  const states = () => page.evaluate(() => window.tracks.map((t) => t.readyState))
  await page.goto(base + '#map', { waitUntil: 'networkidle' })
  await tap('#bubu')
  await tap('#mic')
  await tap('#without')
  assert(!(await page.isVisible('dialog')))
  assert.deepEqual(await states(), [])
  assert(!requests.some((r) => r.url.includes('/voice/') || r.url.includes('.wasm')))
  await tap('#mic')
  await page.evaluate(() => {
    window.deny = true
  })
  await correct()
  await page.waitForSelector('#notice.show', { timeout: 40000 })
  assert((await page.innerText('#notice')).includes('没有麦克风权限'))
  await tap('#go')
  assert(await page.isVisible('.driving'))
  await tap('#stop')
  await page.evaluate(() => {
    window.deny = false
  })
  console.log('Parent gate, skip, no model before consent, browser denial and touch fallback OK')
  const start = async () => {
    await tap('#mic')
    await page.waitForSelector('#mic.listening', { timeout: 30000 })
    assert.equal((await states()).at(-1), 'live')
  }
  await start()
  await tap('#mic')
  assert.deepEqual(await states(), ['ended'])
  await start()
  await tap('#home')
  assert.deepEqual(await states(), ['ended', 'ended'])
  await tap('#lumi')
  await start()
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  assert.deepEqual(await states(), ['ended', 'ended', 'ended'])
  await tap('#mic')
  assert(await page.isVisible('#sum'))
  console.log('Manual stop, scene change, vocabulary switch, page hide and renewed consent OK')
  await correct()
  await page.waitForSelector('#mic.listening')
  await page.waitForFunction(() => window.tracks.at(-1).readyState === 'ended', null, { timeout: 33500 })
  assert(!(await page.isVisible('#mic.listening')))
  assert(requests.every((r) => r.method === 'GET' && gameResource(r.url, base)))
  assert.deepEqual(errors, [])
  console.log('Automatic 30-second cutoff and local processing OK')
} finally {
  await browser.close()
}
