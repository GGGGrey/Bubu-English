// The default child journey, with remote media and the service worker blocked.
// Keep the separate free-map suites. These checks must use the actual front door.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'

const root = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const page = await browser.newPage({
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  serviceWorkers: 'block',
  reducedMotion: 'reduce',
  viewport: { width: 1024, height: 768 },
})
const errors = [],
  audio = []
page.setDefaultTimeout(24000)
page.on('pageerror', (e) => errors.push(e.message))
await page.route('**/*', (route) => {
  const request = route.request()
  const url = new URL(request.url())
  if (url.protocol === 'blob:' || url.protocol === 'data:' || request.resourceType() === 'document')
    return route.continue()
  if (url.pathname.includes('/audio/')) audio.push(url.pathname)
  return route.abort()
})
const shots = async (name) => {
  if (process.env.SHOTS)
    await page.screenshot({ path: join(process.env.SHOTS, 'kids-' + name + '.jpg'), quality: 93 })
}
const tap = (s) => page.tap(s)
const wait = (s) => page.waitForSelector(s)
const hold = (s) => page.locator(s).click({ delay: 1170 })
const next = () => wait('#play[data-guided][data-turn=choose] .pickable')
const rest = () => wait('#play[data-turn=rest] #done')
const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')).progress)
const count = (s) => page.locator(s).count()
const viewport = async (width, height) => {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(100)
}
const center = async (s) => {
  const r = await page.locator(s).boundingBox()
  assert(r, s + ' not visible')
  return [r.x + r.width / 2, r.y + r.height / 2]
}
async function checkTargets(selector, checkHits = true) {
  const issues = await page.locator(selector).evaluateAll((nodes, hits) => {
    const errors = []
    for (const n of nodes) {
      const { x, y, width, height } = n.getBoundingClientRect()
      const hit = document.elementFromPoint(x + width / 2, y + height / 2)
      if (
        x < -1 ||
        y < -1 ||
        x + width > innerWidth + 1 ||
        y + height > innerHeight + 1 ||
        (hits && !n.contains(hit))
      ) {
        errors.push([
          n.id || n.className,
          x,
          y,
          width,
          height,
          innerWidth,
          innerHeight,
          hit?.outerHTML.slice(0, 130),
        ])
      }
    }
    return errors
  }, checkHits)
  assert.deepEqual(issues, [])
}
async function returnHome() {
  await rest()
  assert.equal(await count('#play #controls button:visible'), 1)
  assert.equal(await count('#nav button:visible'), 0)
  await tap('#done')
  await wait('#start')
}
try {
  await page.goto(new URL(process.env.ENTRY || 'kids.html', root).href)
  await wait('#start')
  await page.evaluate(() => document.fonts.ready)
  for (const [w, h] of [
    [820, 1180],
    [390, 844],
    [812, 375],
    [768, 768],
    [1180, 820],
    [1024, 768],
  ]) {
    await viewport(w, h)
    assert.deepEqual(await page.locator('button:visible').evaluateAll((nodes) => nodes.map((n) => n.id)), [
      'start',
      'parent',
    ])
    await checkTargets('#start, #parent')
    const details = await page.evaluate(() => {
      const rect = (s) => document.querySelector(s).getBoundingClientRect()
      const logo = rect('.wordmark'),
        hero = rect('.duo')
      const btn = rect('#start'),
        parent = rect('#parent')
      return {
        clear:
          (logo.right < parent.left || logo.top > parent.bottom) &&
          logo.bottom <= hero.top + 8 &&
          hero.bottom <= btn.top + 4,
        hero: getComputedStyle(document.querySelector('.duo')).backgroundImage.startsWith('url('),
      }
    })
    assert(details.clear && details.hero, JSON.stringify({ w, h, ...details }))
    if (w === 1024 || w === 390) await shots('home-' + w)
  }
  await tap('#parent')
  assert.equal(await count('dialog'), 0)
  const [cx, cy] = await center('#parent')
  await page.mouse.move(cx, cy)
  await page.mouse.down()
  await page.mouse.move(cx - 50, cy)
  await page.waitForTimeout(1060)
  await page.mouse.up()
  assert.equal(await count('dialog'), 0)
  await hold('#parent')
  await wait('dialog[open]')
  assert.equal(await count('#round-choice option'), 13)
  assert.equal(await count('.song-buttons button'), 3)
  assert.equal(await page.locator('#round-choice').inputValue(), '0')
  await shots('family')
  await tap('#close')
  await tap('#start')
  await wait('#play.magic[data-guided]')
  assert.equal(await count('#mic, #sound, #parent, #chapters:visible'), 0)
  await tap('#home')
  assert.equal(await count('#start'), 0)
  // A press that began during a prompt, including a synthetic keyboard click,
  // must not count as an answer.
  await page.evaluate(() => {
    if (document.querySelector('#play').dataset.turn === 'listen') document.querySelector('#blue').click()
  })
  await next()
  assert.equal(await count('.gem:visible'), 1)
  assert.equal(await count('#blue.point-here'), 1)
  assert.equal(await count('.roofs .lit'), 0)
  await shots('first')
  await page.waitForTimeout(350)
  const [x, y] = await center('#blue')
  await page.touchscreen.tap(x, y)
  await wait('#play[data-turn=answer]')
  // Tap during the response and the next instruction.
  for (let i = 0; i < 5; i++) await page.touchscreen.tap(x, y)
  await next()
  assert.equal(await count('.gem:visible'), 2)
  assert.match(await page.locator('#phrase').innerText(), /red/i)
  await page.waitForTimeout(340)
  await shots('choice')
  const redBefore = await center('#red')
  await tap('#blue')
  await wait('#play[data-turn=answer]')
  await next()
  assert.equal(await count('.pickable'), 1)
  assert.equal(await count('#red.point-here'), 1)
  assert.deepEqual(await center('#red'), redBefore)
  await shots('retry')
  await page.touchscreen.tap(...(await center('#blue')))
  assert.equal(await page.getAttribute('#play', 'data-turn'), 'choose')
  await page.waitForTimeout(400)
  await tap('#red')
  await next()
  assert.match(await page.locator('#phrase').innerText(), /yellow/i)
  await page.touchscreen.tap(30, 320)
  await page.touchscreen.tap(35, 335)
  await wait('#yellow.point-here')
  await wait('#yellow .tap-hint')
  await shots('hint')
  await page.waitForTimeout(400)
  await tap('#yellow')
  await rest()
  await shots('done')
  await returnHome()
  await page.evaluate(() => {
    // Trigger taps as close together as a toddler double tapping, even on a slow test VM.
    const play = document.querySelector('#start')
    for (let i = 0; i < 4; i++) {
      play.dispatchEvent(new PointerEvent('pointerdown', { isPrimary: true, bubbles: true }))
      play.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
    }
  })
  assert.equal(await count('#start'), 1)
  const saved = await progress()
  assert.equal(saved.nextRound, 1)
  assert.equal(saved.wins.magic, 1)
  assert.equal(saved.counts.red.tries, 1)
  assert.equal(saved.counts.red.helped, 1)
  assert.equal(saved.counts.yellow.helped, 1)
  console.log('Clean entry, hold/cancel, speech lock, retries, hints and end-of-round tap protection OK')
  await hold('#parent')
  await tap('[data-key=sound]')
  assert.equal(await page.getAttribute('[data-key=sound]', 'aria-checked'), 'false')
  await tap('#close')
  await tap('#start')
  await next()
  await hold('#home')
  await wait('#start')
  assert.equal((await progress()).nextRound, 1)
  assert.equal((await progress()).wins.rescue, 0)
  await page.reload()
  await wait('#start')
  const routes = [
    ['rescue', 4, 1],
    ['song', 0, 11],
    ['grove', 3, 2],
    ['bakery', 4, 3],
    ['song', 0, 12],
    ['brook', 4, 4],
    ['concert', 3, 5],
    ['song', 0, 10],
    ['den', 3, 6],
    ['bakery', 4, 7],
    ['den', 3, 8],
    ['den', 4, 9],
  ]
  for (const [index, [scene, steps, n]] of routes.entries()) {
    assert.equal((await progress()).nextRound, n)
    const [width, height] = process.env.SIZE
      ? process.env.SIZE.split('x').map(Number)
      : n % 2 === 1
        ? [1024, 768]
        : [820, 1180]
    await viewport(width, height)
    await page.waitForTimeout(510)
    await tap('#start')
    await wait('#play.' + scene + '[data-guided]')
    if (scene === 'song') {
      await wait('#play[data-mode=playing]')
      assert.equal(await count('#mic, #sound'), 0)
      await page.waitForSelector('#play.settled', { timeout: 60000 })
    }
    for (let i = 0; i < steps; i++) {
      await next()
      const target = '#play[data-turn=choose] .point-here.pickable'
      await wait(target)
      assert.equal(await count(target), 1)
      assert((await count('.pickable:visible')) <= 2)
      assert.equal(await count('#mic, #chapters:visible, #sound, .steps:visible'), 0)
      await checkTargets('.pickable, #home, #bubble')
      if (scene === 'rescue') {
        const [x] = await center(target)
        assert(i % 2 === 0 ? x < width * 0.42 : x > width * 0.58)
        if (i === 1) {
          // An early repeat in Go's old position must not stop the car.
          // The free map used to brake on a timer. There is no such deadline here.
          await page.touchscreen.tap(width * 0.31, (await center('#stop'))[1])
          await page.waitForTimeout(5700)
          assert.equal(await count('#play[data-turn=choose] #stop:visible'), 1)
        }
      }
      if (i === 0 || process.env.ALL_SHOTS) await shots(n + '-' + scene + '-' + i)
      if (scene === 'bakery' && i === 0) {
        const [x, y] = await center(target)
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(x + 22, y + 7, { steps: 2 })
        await page.mouse.up()
      } else await tap(target)
      await wait('#play[data-turn=answer], #play[data-turn=listen], #play[data-turn=rest]')
    }
    await returnHome()
    const p = await progress()
    assert.equal(p.nextRound, routes[index + 1]?.[2] ?? 0)
    assert.equal(p.guidedPlays[n], 1)
    console.log('Completed', n + 1, scene, 'with', steps, 'touches')
  }
  assert.deepEqual((await progress()).guidedPlays, Array(13).fill(1))
  await hold('#parent')
  await page.selectOption('#round-choice', '3')
  await tap('#close')
  await tap('#start')
  await wait('#play.bakery[data-guided]')
  await hold('#home')
  await hold('#parent')
  await tap('#switch-mode')
  await wait('#bubu')
  await tap('#parent')
  await tap('#switch-mode')
  await wait('#start')
  assert.equal((await progress()).nextRound, 3)
  assert.deepEqual(errors, [])
  assert.deepEqual(audio, [])
  console.log('All thirteen rounds, persisted progress, manual choice, free map and offline media OK')
} catch (e) {
  console.error(
    await page.locator('#play').evaluate((el) => [el.className, el.dataset, el.innerText.slice(0, 160)]),
    errors,
  )
  await shots('failed')
  throw e
} finally {
  await browser.close()
}
