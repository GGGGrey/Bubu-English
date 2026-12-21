// The compass is optional. A family can follow a trail, leave it, or skip to a conversation.
import assert from 'node:assert/strict'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { gameResource } from './resources.mjs'

const base = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const wk = !!process.env.WEBKIT
const output = process.env.SHOTS
if (output) mkdirSync(output, { recursive: true })
const lines = JSON.parse(readFileSync(new URL('../src/lines.json', import.meta.url)))
const launch = wk
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const [width, height] = (process.env.SIZE || (wk ? '393x677' : '1024x768')).split('x').map(Number)
const page = await launch.newPage({
  viewport: { width, height },
  locale: 'zh-CN',
  hasTouch: true,
  isMobile: true,
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
})
page.setDefaultTimeout(11500)
const errors = []
page.on('request', (r) => {
  if (r.method() !== 'GET' || !gameResource(r.url(), base) || r.url().includes('/voice/'))
    errors.push(r.url().slice(0, 130))
})
page.on('response', (r) => {
  if (r.status() >= 400) errors.push([r.status(), r.url()])
})
page.on('pageerror', (e) => errors.push(e.message))
const visible = (s) => page.locator(s).first().waitFor({ state: 'visible' })
async function tap(s) {
  const l = page.locator(s).first()
  await l.waitFor({ state: 'visible' })
  const { x, y, width, height } = await l.boundingBox()
  const px = x + width / 2,
    py = y + height / 2
  const top = await l.evaluate(
    (el, [x, y]) => {
      const a = document.elementFromPoint(x, y)
      return el.contains(a) ? '' : a?.outerHTML.slice(0, 96) || 'offscreen'
    },
    [px, py],
  )
  assert(!top, s + ' covered by ' + top)
  await page.touchscreen.tap(px, py)
  await page.waitForTimeout(wk ? 160 : 65)
}
async function snap(name) {
  if (!output) return
  await page.waitForTimeout(200)
  await page.screenshot({ path: join(output, name + '.jpg'), quality: 90 })
}
const stats = () => page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')).progress)
const topic = (k) => '[data-trip="' + k + '"]'
const stop = (k) => '[data-step="' + k + '"]'
const phase = (v) => visible('[data-phase="' + v + '"]')
const statement = async (id) => {
  const actual = await page.innerText('#dialogue span')
  assert.equal(actual, lines[id][0])
}
const cue = (k) =>
  page.waitForFunction((v) => document.querySelector('#phrase')?.innerText === v, lines[k][0])
try {
  await page.goto(new URL(process.env.ENTRY || 'play.html', base).href + '#map', {
    waitUntil: 'domcontentloaded',
  })
  await tap('#sound')
  await tap('#journey')
  await visible(topic(0) + '[aria-pressed=true]')
  await tap('#earlier-trip')
  await visible(topic(6) + '[aria-pressed=true]')
  await tap('#later-trip')
  await tap('#play-trip')
  for (const animal of ['rabbit', 'cat', 'duck']) {
    await cue('q-' + animal)
    await tap('[data-animal="' + animal + '"]')
  }
  await visible('#play.completed')
  assert.deepEqual((await stats()).trails[0], [1, 0, 0, 0])
  await tap('#next')
  await visible('#play.grove[data-part="1"]')
  await tap('#home')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await tap('#journey')
  await visible(stop(1) + '.recommended')
  await tap('#play-trip')
  await visible('#play.grove[data-part="1"]')
  await tap('#chapters')
  await visible('#play.path')
  await tap(topic(1))
  await tap(stop(0))
  await tap('#forward')
  await tap('#forward')
  await tap('[data-toy="choice0"]')
  await tap('#forward')
  await tap('#forward')
  await visible('#play.brook[data-part="0"]')
  await tap('#chapters')
  assert.deepEqual((await stats()).trails[1], [1, 0, 0, 0])
  await tap(topic(2))
  await tap(stop(0))
  for (const name of ['blue', 'red', 'yellow']) {
    await tap('#' + name)
    await visible((width <= height ? '#high-' : '#roof-') + name + '.lit')
    await page.waitForTimeout(1475)
  }
  await visible('#play.completed')
  await tap('#next')
  await visible('#play.brook[data-part="1"]')
  await tap('#chapters')
  assert.deepEqual((await stats()).trails[2], [1, 0, 0, 0])
  await tap(topic(3))
  await tap(stop(2))
  await visible('#play.review')
  assert.deepEqual(
    (await page.locator('.review-card').evaluateAll((els) => els.map((e) => e.dataset.toy))).sort(),
    ['apple', 'banana', 'strawberry'],
  )
  await tap('#chapters')
  console.log('Trail wrap, game progress, resume, story, legacy magic and themed review passed')
  const starts = ['grove', 'story', 'magic', 'bakery', 'story', 'concert', 'den']
  for (let n = 0; n < 7; n++) {
    await tap(topic(n))
    await visible(topic(n) + '[aria-pressed=true]')
    assert.equal(await page.innerText('#topic strong'), lines['topic-' + n][0])
    await snap('path' + n)
    await tap(stop(0))
    await visible('#play.' + starts[n])
    await tap('#home')
    await tap('#journey')
    await visible(topic(n) + '[aria-pressed=true]')
    await tap(stop(3))
    for (const turn of [0, 1]) {
      const q = 'talk-' + n + '-' + turn
      await phase('ask')
      await statement(q)
      await snap(q)
      for (const choice of [0, 1]) {
        const id = q + '-' + choice
        await tap('[data-answer="' + choice + '"]')
        await phase('model')
        await statement(id)
        if (!choice) {
          await tap('#pick-again')
          await statement(q)
        } else {
          await phase('echo')
          await statement(id)
          if (n === 0 && turn === 0) {
            await phase('reply')
            await statement(id + '-reply')
            await tap('#chosen')
            await phase('model')
            await statement(id)
            await phase('echo')
          }
          await tap('#talk-next')
        }
      }
    }
    await phase('done')
    await statement('talk-' + n + '-bye')
    await snap('end' + n)
    assert.equal((await stats()).trails[n][3], 1)
    await tap('#next-trip')
    await visible('#play.path')
    console.log('Conversation', n + 1, 'two questions, four choices OK')
  }
  await tap('#home')
  await tap('#parent')
  await visible('.path-list')
  assert.equal(await page.locator('.path-list b').count(), 7)
  await tap('#close')
  await page.evaluate(() => {
    const key = 'bubu.family.v1'
    const data = JSON.parse(localStorage.getItem(key))
    data.progress.trails[4] = [1, 1, 1, 0]
    data.progress.lastTrail = 4
    localStorage.setItem(key, JSON.stringify(data))
  })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await tap('#journey')
  await visible(stop(3) + '.recommended')
  await tap('#play-trip')
  for (const _ of [0, 1]) {
    await tap('[data-answer="0"]')
    await phase('echo')
    await tap('#talk-next')
  }
  await phase('done')
  await statement('trip-done')
  await tap('#next-trip')
  await visible(topic(5) + '[aria-pressed=true]')
  await tap('#home')
  assert.deepEqual((await stats()).trails[4], [1, 1, 1, 1])
  assert.deepEqual(errors, [])
  console.log('Complete trail, new suggestion and no microphone passed', width, height)
} catch (e) {
  console.log(
    'Last UI',
    await page.locator('#play').getAttribute('class'),
    await page.locator('#phrase').allInnerTexts(),
    errors,
  )
  await snap('failure')
  throw e
} finally {
  await launch.close()
}
