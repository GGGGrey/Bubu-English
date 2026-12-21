// Check the center of each major control after rotations and with no extra requests.
import { chromium, webkit } from 'playwright'
import { strict as assert } from 'node:assert'
const base = new URL(process.env.BASE_URL || 'http://localhost:3000/')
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
})
const errors = []
page.on('pageerror', (err) => errors.push(err.message))
await page.route('**/*', (route) =>
  route.request().resourceType() === 'document' ? route.continue() : route.abort(),
)
try {
  await page.goto(new URL('play.html', base).href + '#map')
  await page.waitForSelector('#journey')
  await page.evaluate(() => document.fonts.ready)
  await page.click('#sound')
  const sizes = (
    process.env.SIZES ||
    '320x568,393x677,430x932,568x320,844x390,768x1024,1024x768,1024x1024,1180x820,1366x1024,1440x900,1920x1080'
  ).split(',')
  let total = 0
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number)
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(100)
    const result = await page.evaluate(async () => {
      const find = (s) => document.querySelector(s)
      const tap = (s) => find(s).click()
      const issues = []
      let count = 0
      const check = (context, selectors) => {
        // Synchronous navigation followed by one style/layout flush. Filter controls with display:none.
        const area = find('#app').getBoundingClientRect()
        for (const el of document.querySelectorAll(selectors + ', #nav button')) {
          const b = el.getBoundingClientRect()
          if (!b.width || !b.height || el.disabled || getComputedStyle(el).visibility === 'hidden') continue
          count++
          const label = el.id || el.getAttribute('aria-label') || el.textContent.slice(0, 22)
          const point = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          if (!el.contains(point) && !point?.contains(el))
            issues.push([context, label, 'covered by ' + (point?.id || point?.className || 'edge')])
          if (
            b.left < area.left - 1 ||
            b.right > area.right + 1 ||
            b.top < area.top - 1 ||
            b.bottom > area.bottom + 1
          ) {
            issues.push([
              context,
              label,
              'clipped',
              Math.round(b.x),
              Math.round(b.y),
              Math.round(b.right),
              Math.round(b.bottom),
            ])
          }
          if (
            el.matches('.chapter-line button,#topic,#dialogue,#read-line,.sticker-label,.bubble') &&
            el.scrollWidth > el.clientWidth + 3
          )
            issues.push([context, label, 'text overflow', el.scrollWidth - el.clientWidth])
        }
      }
      check('map', '.map-label,#bubu,#lumi,#journey,#shelf')
      tap('#journey')
      for (let i = 0; i < 7; i++) {
        tap('[data-trip="' + i + '"]')
        check('trip' + i, '.waypoint,.way-label,#topic,.strip button,.go-row button')
      }
      tap('[data-step="3"]')
      check('talk', '#dialogue,#back-to-trip,[data-answer]')
      tap('#home')
      tap('#shelf')
      check('library', '.bookcase header button,.books button')
      for (let i = 0; i < 3; i++) {
        tap('button[data-book="' + i + '"]')
        check('story' + i, '#spread button')
        tap('#forward')
        tap('#forward')
        check('choice' + i, '#spread button')
        tap('[data-toy=choice0]')
        tap('#forward')
        check('end' + i, '#spread button')
        tap('#close-book')
      }
      tap('[data-tab="2"]')
      check('album', '.sticker,.pages button,#review')
      tap('#review')
      check('review', '.review-card,#bubble,#chapters')
      tap('#chapters')
      check('library', '.chapter-line button')
      const doors = Array.from(document.querySelectorAll('[data-lesson]'), (el) => el.dataset.lesson)
      for (const door of doors) {
        tap('[data-lesson="' + door + '"]')
        check(door, '#bubble,#chapters,#stage button,.spot:not(:disabled)')
        tap('#chapters')
      }
      tap('#home')
      return { count, issues }
    })
    total += result.count
    if (result.issues.length) {
      console.error(size, JSON.stringify(result.issues))
      errors.push(size)
    } else console.log(size, result.count, 'controls OK')
  }
  // Rotate inside a live activity, not just while switching screens. Tapping
  // after the resize must reach the same task without clearing the child's choice.
  const turn = async (width, height) => {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
  }
  const touch = async (selector) => {
    const el = page.locator(selector).first()
    await el.waitFor({ state: 'visible' })
    const b = await el.boundingBox()
    assert(b && b.x >= -1 && b.y >= -1, selector)
    await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  }
  await turn(393, 677)
  await touch('#rabbit')
  await page.waitForSelector('[data-animal="rabbit"]')
  await turn(1024, 768)
  await touch('[data-animal="rabbit"]')
  await page.waitForSelector('[data-animal="rabbit"].met')
  await turn(768, 1024)
  await page.waitForSelector('[data-animal="cat"].clue')
  assert.equal(await page.locator('.steps .lit').count(), 1)
  await touch('#home')
  await touch('#shelf')
  await touch('[data-book="0"]')
  await touch('#forward')
  await touch('#forward')
  await turn(844, 390)
  await touch('[data-toy="choice0"]')
  await page.waitForSelector('#play[data-page="3"]')
  await turn(390, 844)
  await touch('#forward')
  await page.waitForSelector('#play[data-page="4"]')
  await touch('#close-book')
  await touch('[data-tab="2"]')
  await turn(1024, 768)
  await turn(430, 932)
  await touch('.sticker:nth-child(3)')
  await page.waitForSelector('.sticker:nth-child(3).sample')
  await touch('#home')
  await touch('#journey')
  await touch('[data-trip="3"]')
  await turn(1024, 768)
  await touch('[data-step="3"]')
  await turn(393, 677)
  await touch('[data-answer="0"]')
  await page.waitForSelector('#chosen .toy-apple')
  await turn(1180, 820)
  await page.waitForSelector('#chosen .toy-apple')
  console.log('Touch after rotation in an activity, story, sticker album, trip and picnic OK')
  await touch('#home')
  await touch('#lumi')
  for (const color of ['blue', 'red', 'yellow']) {
    await page.waitForFunction(
      (c) => document.querySelector('#phrase')?.textContent?.toLowerCase() === 'find ' + c + '!',
      color,
    )
    await touch('#' + color)
  }
  await page.waitForSelector('#replay')
  await touch('#yellow')
  await page.waitForSelector('#play[data-paint=yellow]')
  assert.equal(await page.textContent('#phrase'), 'Yellow like the sun!')
  for (const size of sizes) {
    const [w, h] = size.split('x').map(Number)
    await turn(w, h)
    const gap = await page.evaluate(() => {
      const bounds = (s) => document.querySelector(s).getBoundingClientRect()
      return Math.min(
        bounds('#bubble').left - bounds('#home').right,
        bounds('#sound').left - bounds('#bubble').right,
      )
    })
    assert(gap >= 1, 'Yellow comparison must fit between controls at ' + size + ', gap ' + gap)
  }
  console.log('Longer color response fits between replay and navigation controls')
  assert.deepEqual(errors, [])
  console.log(total, 'placements checked after navigation and resize')
} finally {
  await browser.close()
}
