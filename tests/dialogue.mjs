import { chromium, webkit } from 'playwright'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { inspectSound } from './audible.mjs'
const base = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const lines = JSON.parse(readFileSync(new URL('../src/lines.json', import.meta.url)))
const offsets = JSON.parse(readFileSync(new URL('../src/tracks.json', import.meta.url)))
const groups = {}
for (const [key, [en, zh, group]] of Object.entries(lines)) {
  assert(en && zh)
  for (const id of [key, key + '-zh']) {
    const [name, start, end] = offsets[id]
    assert.equal(name, group)
    const list = (groups[group] ??= [])
    assert.equal(start, list.length ? list.at(-1)[2] : 0)
    assert(end - start > 1200)
    list.push([id, start, end])
  }
}
assert.equal(Object.keys(lines).length * 2, Object.keys(offsets).length)
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const page = await browser.newPage({
  viewport: { width: 1024, height: 768 },
  isMobile: true,
  hasTouch: true,
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
})
const errors = []
page.setDefaultTimeout(17000)
page.on('pageerror', (e) => errors.push(e.message))
const reset = () => page.evaluate(() => (window.order.length = 0))
const order = async (...expected) => {
  await page.waitForFunction((n) => window.order.length >= n, expected.length)
  const heard = await page.evaluate(() => window.order)
  assert.deepEqual(
    heard.map((it) => it.id),
    expected,
  )
  return heard
}
const tap = async (s, beginListening = false) => {
  const el = page.locator(s).first()
  await el.waitFor({ state: 'visible' })
  // Bound the sample to the actual choice. A slow topic announcement can start
  // while Playwright measures the button, before the child's tap reaches the app.
  if (beginListening)
    await el.evaluate((button) =>
      button.addEventListener(
        'click',
        () => {
          window.order.length = 0
        },
        { capture: true, once: true },
      ),
    )
  const { x, y, width, height } = await el.boundingBox()
  await page.touchscreen.tap(x + width * 0.5, y + height * 0.5)
  await page.waitForTimeout(process.env.WEBKIT ? 170 : 90)
}
try {
  await inspectSound(page)
  await page.goto(new URL('play.html', base).href + '#map', { waitUntil: 'domcontentloaded' })
  const assets = new URL('../public/audio/', import.meta.url)
  const files = readdirSync(assets).filter((file) => file.endsWith('.mp3') || file.endsWith('.data'))
  const hashes = Object.fromEntries(
    files.map((file) => [
      file,
      createHash('sha256')
        .update(readFileSync(new URL(file, assets)))
        .digest('base64'),
    ]),
  )
  const single = files.filter((file) => file.endsWith('.mp3')).length
  const results = await page.evaluate(
    async ({ groups, hashes }) => {
      const decoder = new OfflineAudioContext(1, 1024, 24000)
      let count = 0,
        total = 0
      const bad = []
      async function inspect(key, bytes) {
        const clip = await decoder.decodeAudioData(bytes)
        const channel = clip.getChannelData(0)
        let power = 0,
          peak = 0,
          edge = 0
        const margin = Math.round(clip.sampleRate * 0.012)
        for (let i = 0; i < channel.length; i++) {
          const sample = channel[i]
          power += sample * sample
          peak = Math.max(peak, Math.abs(sample))
          if (i < margin || i >= channel.length - margin) edge = Math.max(edge, Math.abs(sample))
        }
        // Detect clipped peaks, missing release or lead-in, and corrupt or silent MP3s.
        if (
          clip.duration < 0.22 ||
          !Number.isFinite(power) ||
          power / channel.length < 0.00002 ||
          peak > 0.99 ||
          edge > 0.05
        )
          bad.push({ key, power, peak, edge })
        total += clip.duration
        count++
      }
      for (const [file, hash] of Object.entries(hashes)) {
        const r = await fetch('./audio/' + file + '?v=' + encodeURIComponent(hash.slice(0, 12)), {
          integrity: 'sha256-' + hash,
        })
        if (!r.ok) throw new Error('Missing ' + file)
        const data = await r.arrayBuffer()
        if (file.endsWith('.mp3')) {
          await inspect(file, data)
          continue
        }
        const parts = groups[file.slice(0, -5)]
        if (data.byteLength !== parts.at(-1)[2]) bad.push(file + ' pack length')
        for (const [key, start, end] of parts) await inspect(key, data.slice(start, end))
      }
      return { count, bad, total }
    },
    { groups, hashes },
  )
  assert.deepEqual(results.bad, [])
  assert.equal(results.count, Object.keys(offsets).length + single)
  console.log(
    results.count,
    'EN/ZH clips verified with hashes, decoded and checked for audible signal,',
    Math.round(results.total),
    'seconds',
  )
  await tap('#journey')
  await tap('[data-trip="3"]')
  await tap('[data-step="3"]', true)
  await order('talk-3-0', 'talk-3-0-zh')
  await tap('[data-answer="0"]', true)
  const demo = await order('talk-3-0-0', 'talk-3-0-0-zh', 'try-it', 'try-it-zh', 'talk-3-0-0-reply')
  const gap = demo[4].time - demo[3].time - demo[3].length
  assert(gap > 2800 && gap < 4600)
  console.log('Question, model response, spoken invitation and reply with a', Math.round(gap), 'ms turn')
  await tap('#chosen', true)
  const repeated = await order('talk-3-0-0', 'talk-3-0-0-zh', 'talk-3-0-0-reply')
  const space = repeated[2].time - repeated[1].time - repeated[1].length
  assert(space > 3000 && space < 4600, 'replay should leave room to speak without a second invitation')
  await tap('#talk-next')
  await tap('[data-answer="1"]')
  await tap('#home')
  await reset()
  await page.waitForTimeout(3520)
  assert.deepEqual(await page.evaluate(() => window.order), [])
  await tap('#shelf')
  await tap('[data-book="0"]')
  await tap('#auto', true)
  await order('duck-1', 'duck-1-zh', 'duck-2', 'duck-2-zh', 'duck-3')
  await page.waitForSelector('.story-choice')
  await page.waitForTimeout(3200)
  assert.equal(await page.getAttribute('#play', 'data-page'), '2')
  await tap('[data-toy=choice0]', true)
  await order('duck-4a', 'duck-4a-zh', 'duck-5', 'duck-5-zh')
  await tap('#home')
  await tap('#shelf')
  await tap('[data-book="0"]', true)
  await order('duck-1')
  await page.waitForTimeout(2550)
  assert.deepEqual(await page.evaluate(() => window.order.map((c) => c.id)), ['duck-1'])
  console.log('Autoplay waits for a choice, honors the branch and reduces translation on a repeat reading')
  await tap('#home')
  await page.evaluate(() => {
    const key = 'bubu.family.v1',
      data = JSON.parse(localStorage.getItem(key))
    data.progress.chapters.grove = [1, 0, 0]
    data.progress.album = {
      rabbit: { earned: true, independent: 6 },
      apple: { earned: true, independent: 7 },
      bell: { earned: true, independent: 4 },
      teddy: { earned: true, assisted: 2, misses: 1 },
    }
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await tap('#shelf')
  await tap('[data-tab="1"]')
  await tap('[data-lesson=grove-0]', true)
  await page.waitForFunction(() => window.order.length >= 1)
  const id = await page.evaluate(() => window.order[0].id)
  assert.match(id, /^again-q-(cat|rabbit|duck)$/)
  assert.equal(await page.innerText('#phrase'), lines[id][0])
  await tap('#chapters')
  await tap('[data-tab="2"]')
  await tap('#review', true)
  await order('w-teddy')
  await tap('#chapters')
  await tap('[data-lesson=concert-2]')
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await page.waitForSelector('#dance-toggle .i-play')
  await page.waitForTimeout(5350)
  assert.equal(await page.getAttribute('#beat', 'data-move'), 'clap')
  await tap('#dance-toggle')
  await page.waitForSelector('#beat[data-move=hop]')
  await tap('#home')
  await tap('#shelf')
  await tap('[data-book="1"]')
  await tap('#auto')
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  assert.equal(await page.getAttribute('#auto', 'aria-pressed'), 'false')
  await page.waitForTimeout(4000)
  assert.equal(await page.getAttribute('#play', 'data-page'), '0')
  console.log('Alternate prompts on replay, focused review and background pauses OK')
  assert.deepEqual(errors, [])
} catch (error) {
  console.log('Last audio', await page.evaluate(() => window.order?.slice(-7)), errors)
  throw error
} finally {
  await browser.close()
}
