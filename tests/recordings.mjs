import { strict as assert } from 'node:assert'
import { chromium, webkit } from 'playwright'
import { inspectSound } from './audible.mjs'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

const base = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
try {
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
    viewport: { width: 1024, height: 768 },
    locale: 'zh-CN',
    serviceWorkers: 'block',
  })
  page.setDefaultTimeout(22000)
  const failures = []
  const urls = []
  page.on('pageerror', (error) => failures.push(error.message))
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname.includes('/audio/')) urls.push(url)
    if (url.origin !== base.origin || request.method() !== 'GET') failures.push(request.url())
  })
  await inspectSound(page)
  await page.addInitScript(() => {
    const stop = AudioBufferSourceNode.prototype.stop
    const change = AudioParam.prototype.setTargetAtTime
    window.releases = []
    window.envelopes = []
    AudioParam.prototype.setTargetAtTime = function (level, time, speed) {
      window.envelopes.push({ level, speed })
      return change.apply(this, arguments)
    }
    AudioBufferSourceNode.prototype.stop = function (time) {
      window.releases.push(time - this.context.currentTime)
      return stop.apply(this, arguments)
    }
  })
  const clear = () =>
    page.evaluate(() => {
      window.order.length = 0
    })
  const tap = (selector) => page.tap(selector)
  const checkOrder = async (ids) => {
    await page.waitForFunction((n) => window.order.length >= n, ids.length, { polling: 40 })
    const actual = await page.evaluate(() => window.order)
    assert.deepEqual(
      actual.map((x) => x.id),
      ids,
    )
    return actual
  }
  const sample = (scene) => page.selectOption('#sample-scene', scene)
  const state = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1') || '{}').progress)
  await page.goto(new URL('voice.html', base).href + '#map')
  await tap('#parent')
  await tap('[data-mode=bilingual]')
  const before = await state()
  await sample('picnic')
  if (process.env.SHOTS) {
    mkdirSync(process.env.SHOTS, { recursive: true })
    await page.screenshot({ path: join(process.env.SHOTS, 'audition.png') })
  }
  await tap('#sample')
  await checkOrder(['talk-3-0'])
  await page.waitForTimeout(130)
  await sample('bedtime')
  await page.waitForTimeout(400)
  assert(
    (await page.evaluate(() => window.releases)).some((d) => d >= 0.01 && d <= 0.06),
    'speech should taper out',
  )
  const envelopes = await page.evaluate(() => window.envelopes)
  assert(
    envelopes.some((e) => e.level > 0 && e.level < 0.5 && e.speed < 0.04),
    'duck accompaniment during speech',
  )
  assert(
    envelopes.some((e) => e.level === 0 && e.speed < 0.01),
    'fade interrupted speech',
  )
  assert(envelopes.at(-1).level === 1 && envelopes.at(-1).speed > 0.12, 'restore accompaniment gently')
  assert.equal(await page.getAttribute('#sample', 'aria-pressed'), 'false')
  await clear()
  await tap('#sample')
  const bedtime = await checkOrder(['sleep-1', 'sleep-1-zh', 'sleep-2', 'sleep-2-zh'])
  const gap = (items, i) => items[i + 1].time - items[i].time - items[i].length
  assert(gap(bedtime, 0) > 375 && gap(bedtime, 1) > 900 && gap(bedtime, 2) > 375)
  await tap('#sample')
  await sample('picnic')
  await clear()
  await tap('#sample')
  const picnic = await checkOrder([
    'talk-3-0',
    'talk-3-0-zh',
    'talk-3-0-0',
    'talk-3-0-0-zh',
    'talk-3-0-0-reply',
    'talk-3-0-0-reply-zh',
  ])
  assert(gap(picnic, 0) > 220 && gap(picnic, 0) < 900)
  assert(gap(picnic, 1) > 250)
  await tap('[data-mode=english]')
  await clear()
  await tap('#sample')
  await checkOrder(['talk-3-0', 'talk-3-0-0', 'talk-3-0-0-reply'])
  await page.waitForSelector('#sample[aria-pressed=false]')
  const finished = await page.evaluate(() => window.envelopes.at(-1))
  assert.equal(finished.level, 1, 'restore accompaniment on natural completion')
  assert.deepEqual(await state(), before)
  assert(urls.length > 0 && urls.every((u) => u.searchParams.get('v')?.length === 12))
  console.log(
    'Previewed both actors and bedtime, verified language, pauses, cancellation and unchanged progress',
  )
  for (const [width, height] of [
    [768, 1024],
    [390, 844],
    [360, 800],
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await page.locator('#sample-scene').scrollIntoViewIfNeeded()
    await page.waitForTimeout(150)
    const bounds = await page.evaluate(() => {
      const box = (el) => el.getBoundingClientRect()
      const row = box(document.querySelector('.audition'))
      const container = box(document.querySelector('.language'))
      const controls = [...document.querySelectorAll('#sample-scene,#sample')].map(box)
      return {
        inside:
          row.left >= container.left - 1 &&
          row.right <= container.right + 1 &&
          controls[1].left >= controls[0].right,
        size: Math.min(...controls.map((r) => r.height)),
      }
    })
    assert(bounds.inside && bounds.size >= 43, JSON.stringify({ width, height, bounds }))
  }
  console.log('Scene picker and playback controls fit five more touch viewports')
  await page.setViewportSize({ width: 1024, height: 768 })
  await tap('[data-mode=bilingual]')
  await tap('#close')
  await tap('#lumi')
  for (const color of ['blue', 'red', 'yellow']) {
    await page.waitForFunction(
      (c) => document.querySelector('#phrase')?.textContent.toLowerCase() === 'find ' + c + '!',
      color,
    )
    await tap('#' + color)
  }
  await page.waitForSelector('#replay')
  await page.waitForFunction(() => window.order.some((e) => e.id === 'paint'))
  const responses = await page.evaluate(() => window.order.slice(-3))
  assert.deepEqual(
    responses.map((c) => c.id),
    ['beautiful', 'castle-zh', 'paint'],
  )
  assert(gap(responses, 1) > 110, 'let the castle response finish before the next invitation')
  await clear()
  await tap('#yellow')
  const painting = await checkOrder(['paint-yellow', 'paint-yellow-zh'])
  assert(gap(painting, 0) > 200)
  await clear()
  await tap('#yellow')
  await checkOrder(['yellow', 'make-yellow-zh'])
  console.log('Bilingual feedback finishes before the next invitation, then a second tap repeats the word')
  assert.deepEqual(failures, [])
} finally {
  await browser.close()
}
