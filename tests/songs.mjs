// Play whole tracks on an iPad-sized touch screen with the network cut.
// AudioWorklet observes the actual output bus, not just the animation.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { measureAudio, listen } from './audio-meter.mjs'
const root = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const options = {
  viewport: { width: 1024, height: 768 },
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  serviceWorkers: 'block',
}
const errors = [],
  urls = []
const page = await browser.newPage(options)
const wait = (s, timeout = 30000) => page.waitForSelector(s, { timeout })
const attr = (key) => page.getAttribute('#play', 'data-' + key)
const records = () => page.evaluate(() => window.spoken)
const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')).progress)
const cue = (name) => wait('#play[data-mode="playing"][data-cue="' + name + '"] #song-cue')
const hold = (sel) => page.locator(sel).click({ delay: 1180 })
const songOrder = ['clap', 'go', 'colors']
try {
  await measureAudio(page, errors, {
    sound: true,
    music: false,
    language: 'bilingual',
    progress: { nextRound: 3, guidedPlays: [1, 1, 1, 0, 0, 0, 0, 0, 0, 0] },
  })
  await page.route('**/*', (route) => {
    const r = route.request()
    if (r.resourceType() === 'document' || r.url().startsWith('blob:') || r.url().startsWith('data:'))
      return route.continue()
    if (r.url().includes('/audio/') || r.url().includes('/voice/')) urls.push(r.url())
    return route.abort()
  })
  await page.goto(new URL('sing.html#clap', root).href)
  await wait('.recital #start')
  await page.context().setOffline(true)
  assert.equal(await page.locator('#play button:visible').count(), 1)
  assert.equal(await page.locator('#start').innerText(), 'Sing!')
  for (const [i, slug] of songOrder.entries()) {
    const before = (await records()).length
    await page.waitForTimeout(540)
    await page.tap('#start')
    await wait('#play[data-song="' + slug + '"]')
    await listen(page, 'song-' + slug)
    assert.deepEqual(
      (await records()).slice(before).map((v) => v.name),
      ['cue-' + slug, 'cue-' + slug + '-zh', 'song-' + slug],
    )
    assert.equal(await page.locator('#mic,#sound').count(), 0)
    if (i === 0) {
      await wait('#play[data-bar="1"] .lyric .lit')
      for (let i = 0; i < 4; i++) await page.touchscreen.tap(520, 500)
      assert.equal((await records()).length, before + 3, 'tapping cannot restart or skip singing')
      await page.tap('#song-pause')
      await wait('#play[data-mode="paused"]')
      const stopped = await attr('beat')
      await page.waitForTimeout(870)
      assert.equal(await attr('beat'), stopped)
      await page.tap('#song-pause')
      await wait('#play[data-mode="playing"]')
      let resumed = (await records()).at(-1)
      assert.equal(resumed.name, 'song-clap')
      assert(resumed.offset > 1)
      await wait('#play.your-turn')
      await cue('freeze')
      await page.setViewportSize({ width: 820, height: 1180 })
      await cue('wave')
    } else if (i === 1) {
      await page.waitForFunction(() => Number(document.querySelector('#play').dataset.beat) >= 5)
      await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
      await wait('#play[data-mode="paused"]')
      await page.waitForTimeout(480)
      await page.tap('#song-pause')
      await wait('#play[data-mode="playing"]')
      const last = (await records()).at(-1)
      assert.equal(last.name, 'song-go')
      assert(last.offset > 1)
      await cue('stop')
      const wheel = () => page.locator('.wheel.front i').evaluate((el) => el.style.rotate)
      const rotation = await wheel()
      await page.waitForTimeout(455)
      assert.equal(await wheel(), rotation)
      await page.setViewportSize({ width: 1024, height: 768 })
    } else {
      await cue('blue')
      await cue('red')
      await cue('yellow')
    }
    await wait('#play[data-turn="rest"] #done', 52000)
    const p = await progress()
    assert.equal(p.nextRound, 3)
    assert.equal(p.guidedPlays[10 + i], 1)
    assert.equal(p.guidedPlays[0], 1)
    assert.equal(p.nextSong, (i + 1) % 3)
    await page.tap('#done')
    await wait('#start')
    console.log('OK', slug, 'completed, game bookmark preserved')
  }
  await hold('#parent')
  await page.tap('#leave-songs')
  await wait('#start')
  assert.equal(await page.locator('#start').innerText(), 'Play!')
  assert.match(await page.getAttribute('#start', 'aria-label'), /水果沙拉/)
  await hold('#parent')
  await page.tap('[data-mode=english]')
  await page.tap('[data-sing="2"]')
  await wait('#play[data-mode="playing"]')
  assert.equal((await records()).at(-1).name, 'song-colors')
  assert.equal(await page.locator('.translation').innerText(), '')
  await hold('#home')
  await wait('#start')
  assert.equal((await progress()).nextRound, 3)
  assert.equal((await progress()).guidedPlays[12], 1)
  assert.deepEqual(errors, [])
  assert.deepEqual(urls, [])
  console.log('OK pause, interruption, gestures, English-only, exit and zero media requests')
} catch (e) {
  console.error(
    await page
      .locator('#play')
      .evaluate((el) => [el.className, el.dataset, el.innerText.slice(0, 130)])
      .catch(() => ''),
    errors,
    (await records().catch(() => [])).slice(-6),
  )
  throw e
} finally {
  await browser.close()
}
