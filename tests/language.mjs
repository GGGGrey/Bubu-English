// Confirm the actual Web Audio playback order. A downloaded or decoded file is not proof it played.
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const base = process.env.BASE_URL || 'http://localhost:3000'
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
try {
  const errors = []
  const page = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    locale: 'zh-CN',
  })
  page.setDefaultTimeout(10000)
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  await page.addInitScript(() => {
    const ids = new WeakMap()
    const decode = AudioContext.prototype.decodeAudioData
    const bytes = Response.prototype.arrayBuffer
    const start = AudioBufferSourceNode.prototype.start
    window.order = []
    Response.prototype.arrayBuffer = async function () {
      const data = await bytes.call(this)
      if (this.url.includes('/audio/')) ids.set(data, this.url.split('/').pop().replace('.mp3', ''))
      return data
    }
    AudioContext.prototype.decodeAudioData = async function (data) {
      const result = await decode.call(this, data)
      ids.set(result, ids.get(data))
      return result
    }
    AudioBufferSourceNode.prototype.start = function (...args) {
      const id = ids.get(this.buffer)
      if (id) window.order.push({ id, time: performance.now(), length: this.buffer.duration * 1000 })
      return start.apply(this, args)
    }
  })
  const tap = async (s) => {
    if (!process.env.WEBKIT) return page.tap(s)
    // Hit the screen directly to avoid WebKit's long actionability wait on floating artwork.
    const target = page.locator(s)
    await target.waitFor({ state: 'visible' })
    const { x, y, width, height } = await target.boundingBox()
    await page.touchscreen.tap(x + width / 2, y + height / 2)
    await page.waitForTimeout(140)
  }
  const order = () => page.evaluate(() => window.order.map((it) => it.id))
  const clear = () =>
    page.evaluate(() => {
      window.order.length = 0
    })
  const expect = async (...ids) => {
    await page.waitForFunction((n) => window.order.length >= n, ids.length, { polling: 50 })
    assert.deepEqual(await order(), ids)
  }
  const prefs = () => page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')))
  const shot = async (name) => {
    if (shots) await page.screenshot({ path: join(shots, name + '.jpg'), quality: 91 })
  }
  await page.goto(base, { waitUntil: 'networkidle' })
  await tap('#parent')
  assert.equal(await page.locator('input[name="language"]:checked').inputValue(), 'adaptive')
  await tap('#sample')
  await expect('find-blue', 'blue-zh', 'blue')
  const [en, zh] = await page.evaluate(() => window.order)
  const gap = zh.time - en.time - en.length
  assert(gap > 2290 && gap < 3580, 'Adaptive wait measured ' + gap)
  console.log('English → ' + Math.round(gap) + 'ms → Chinese → English')
  await tap('#close')
  await clear()
  await tap('#lumi')
  await expect('find-blue')
  await page.waitForTimeout(1000)
  if (process.env.WEBKIT) {
    // On WebKit, switching from touchscreen to mouse can defer the first pointer event by several seconds.
    await tap('#blue')
  } else {
    const gem = await page.locator('#blue').boundingBox()
    await page.mouse.move(gem.x + gem.width * 0.5, gem.y + gem.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(460, 315, { steps: 3 })
    await page.waitForTimeout(3200)
    assert.deepEqual(await order(), ['find-blue'])
    await page.mouse.up()
  }
  await expect('find-blue', 'blue', 'find-red')
  await page.waitForTimeout(1100)
  assert(!(await order()).some((c) => c.endsWith('-zh')))
  assert.equal((await prefs()).progress.counts.blue.tapped, 1)
  await tap('#home')
  await clear()
  await tap('#water')
  await expect('water', 'water-zh')
  await clear()
  await tap('#water')
  await expect('water')
  await page.waitForTimeout(1550)
  assert.deepEqual(await order(), ['water'])
  console.log('Tap and navigation cancel delayed audio. Map explanations fade on repeat.')
  await tap('#parent')
  await tap('[data-mode=bilingual]')
  await clear()
  await tap('#sample')
  await expect('find-blue', 'blue-zh', 'blue')
  const [en2, zh2] = await page.evaluate(() => window.order)
  assert(zh2.time - en2.time - en2.length < 1200)
  await tap('#close')
  await clear()
  await tap('#bubu')
  await expect('go', 'go-story-zh', 'go')
  await tap('#go')
  await expect('go', 'go-story-zh', 'go', 'go', 'stop', 'stop-zh')
  assert.equal((await prefs()).progress.counts.go.helped, 1)
  await tap('#home')
  await clear()
  await tap('#lumi')
  await expect('find-blue', 'blue-zh', 'blue')
  await tap('#blue')
  await expect('find-blue', 'blue-zh', 'blue', 'blue', 'find-red')
  assert.equal((await prefs()).progress.counts.blue.helped, 1)
  await tap('#home')
  await tap('#parent')
  await clear()
  await tap('#play-along')
  await expect('ready', 'ready-zh', 'go', 'go-zh')
  await tap('#play-along')
  assert.equal(await page.getAttribute('#play-along', 'aria-pressed'), 'false')
  const names = new Set()
  for (let i = 0; i < 4; i++) {
    names.add(await page.innerText('#activity'))
    await tap('#another')
  }
  assert.equal(names.size, 4)
  await tap('#another')
  await tap('#play-along')
  await shot('paired')
  await tap('#close')
  await clear()
  await page.waitForTimeout(3900)
  assert.deepEqual(await order(), [])
  console.log('Bilingual rescue and magic, help counts, four family activities and stop control OK')
  await tap('#parent')
  await tap('[data-mode=english]')
  await tap('#sample')
  await expect('find-blue')
  await page.waitForTimeout(1500)
  assert.deepEqual(await order(), ['find-blue'])
  await tap('[data-key=sound]')
  assert(await page.isDisabled('#sample'))
  assert(await page.isDisabled('#play-along'))
  await tap('[data-key=sound]')
  await tap('#close')
  await clear()
  await tap('#strawberry')
  await expect('strawberry')
  await page.waitForTimeout(1900)
  await tap('#bubu')
  await expect('strawberry', 'go', 'go')
  assert(!(await order()).some((w) => w.endsWith('-zh')))
  await tap('#home')
  await tap('#parent')
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [844, 390],
    [768, 1024],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(140)
    const fits = await page.evaluate(() => {
      const scroll = document.querySelector('dialog .scroll')
      const last = document.querySelector('[data-mode=english]').getBoundingClientRect()
      const box = document.querySelector('dialog').getBoundingClientRect()
      return (
        scroll.scrollWidth <= scroll.clientWidth + 1 &&
        last.right <= box.right &&
        box.left >= -1 &&
        box.top >= -1 &&
        box.right <= innerWidth + 1 &&
        box.bottom <= innerHeight + 1
      )
    })
    await shot('parent-' + width)
    assert(fits, 'Overflow at ' + width)
  }
  await tap('#close')
  console.log('English-only cues, mute and five screen sizes OK')
  for (const chinese of [false, true]) {
    await page.evaluate(
      (chinese) =>
        localStorage.setItem(
          'bubu.family.v1',
          JSON.stringify({
            chinese,
            music: false,
            progress: {
              wins: { magic: 3, rescue: '<img src=x>' },
              counts: { red: { tapped: 2 } },
              discoveries: ['dog', 'dog', 'other'],
            },
          }),
        ),
      chinese,
    )
    await page.reload({ waitUntil: 'networkidle' })
    await tap('#parent')
    assert.equal(await page.locator('input:checked').inputValue(), chinese ? 'adaptive' : 'english')
    await tap('[data-key=music]')
    const stored = await prefs()
    assert.equal(stored.progress.wins.magic, 3)
    assert.equal(stored.progress.wins.rescue, 0)
    assert.equal(stored.progress.counts.red.tapped, 2)
    assert.deepEqual(stored.progress.discoveries, ['dog'])
    assert.equal(stored.music, true)
    await tap('#close')
  }
  console.log('v1 settings migration and storage validation OK')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
