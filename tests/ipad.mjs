// Reproduce music with missing speech. Measure the master output with music
// disabled and identify each buffer by content, not by a successful HTTP request.
import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { measureAudio, listen } from './audio-meter.mjs'
import { hashes } from '../scripts/recordings.mjs'

const root = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const tablet = {
  viewport: { width: 1024, height: 768 },
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  reducedMotion: 'reduce',
}
const errors = []
const watch = (page) => measureAudio(page, errors)
async function openParent(page) {
  if (await page.locator('#start').count()) await page.locator('#parent').click({ delay: 1150 })
  else await page.tap('#parent')
}
async function samples(page) {
  await openParent(page)
  // Keep the settings chime completely outside the meter window.
  await page.evaluate(() => window.measuring)
  await page.waitForTimeout(500)
  for (const [option, name] of [
    ['color', 'find-blue'],
    ['picnic', 'talk-3-0'],
    ['bedtime', 'sleep-1'],
  ]) {
    await page.selectOption('#sample-scene', option)
    await page.tap('#sample')
    await listen(page, name)
    assert(await page.locator('#sample-error').isHidden())
  }
  await page.tap('#close')
}
async function scenes(page) {
  for (const [selector, key] of [
    ['#rabbit', 'q-rabbit'],
    ['#water', 'q-one'],
    ['#strawberry', 'q-apple'],
    ['#dog', 'q-nose'],
    ['#sing', 'q-drum'],
    ['#bubu', 'go'],
  ]) {
    await page.tap(selector)
    await listen(page, key)
    await page.tap('#home')
  }
}
try {
  // Use the actual child link with the microphone, music, worker and all remote
  // media out of the equation. Confirm character audio in multiple new rounds.
  {
    const page = await browser.newPage({ ...tablet, serviceWorkers: 'block' })
    await watch(page)
    try {
      const requests = []
      await page.route('**/audio/**', (route) => {
        requests.push(route.request().url())
        return route.abort()
      })
      await page.goto(new URL('kids.html', root).href)
      await page.context().setOffline(true)
      for (const [round, name] of [
        [0, 'find-blue'],
        [1, 'go'],
        [3, 'q-apple'],
        [9, 'q-book'],
      ]) {
        if (round) {
          await openParent(page)
          await page.selectOption('#round-choice', String(round))
          if (round === 3) await page.tap('[data-mode=adaptive]')
          if (round === 9) await page.tap('[data-mode=bilingual]')
          await page.tap('#close')
        }
        await page.tap('#start')
        await listen(page, name)
        if (round === 3 || round === 9) {
          await listen(page, name + '-zh')
          const [first, second] = await page.evaluate(() => window.spoken.slice(-2))
          const gap = second.time - first.end
          if (round === 3) assert(gap > 2, 'Adaptive Chinese should wait for a response')
          else {
            assert(gap >= 0.18 && gap < 1.1, 'Bilingual prompts should stay together')
            await page.waitForSelector('#play[data-turn=choose]')
            assert(await page.evaluate(() => window.spoken.at(-1).name === 'q-book-zh'))
          }
          console.log('Guided', name, 'to Chinese gap', gap.toFixed(2), 's')
        }
        await page.locator('#home').click({ delay: 1150 })
        await page.waitForSelector('#start')
      }
      assert.deepEqual(requests, [])
      console.log('Guided rounds play embedded voices with no network')
    } finally {
      await page.close()
    }
  }
  for (const inline of [false, true]) {
    const page = await browser.newPage({ ...tablet, serviceWorkers: 'block' })
    await watch(page)
    const voiceRequests = []
    let rejected = false
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
      if (url.pathname.includes('/audio/')) voiceRequests.push(url.pathname)
      if (inline && route.request().resourceType() !== 'document') return route.abort()
      if (url.pathname.endsWith('.data')) return route.abort()
      if (url.pathname.endsWith('/talk-3-0.mp3') && !rejected) {
        rejected = true
        return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: 'truncated' })
      }
      return route.continue()
    })
    try {
      await page.goto(new URL(inline ? 'ipad.html' : 'voice.html', root).href + '#map')
      if (inline) {
        await page.context().setOffline(true)
        assert.equal(await page.locator('script[id^="audio-"]').count(), Object.keys(hashes).length)
      }
      await samples(page)
      await scenes(page)
      if (inline) {
        assert.deepEqual(voiceRequests, [])
        const files = await page.evaluate(async () => {
          const entries = {}
          for (const tag of document.querySelectorAll('script[id^="audio-"]')) {
            const data = Uint8Array.from(atob(tag.textContent), (c) => c.charCodeAt(0))
            const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
            entries[tag.id.slice(6)] = btoa(String.fromCharCode(...hash))
          }
          return entries
        })
        assert.deepEqual(files, hashes)
        console.log(Object.keys(files).length, 'embedded recordings match the original bytes')
      } else {
        assert(voiceRequests.every((url) => url.endsWith('.mp3')))
        assert.equal(voiceRequests.filter((url) => url.endsWith('/talk-3-0.mp3')).length, 2)
      }
      console.log(
        inline
          ? 'All external media blocked, embedded voices OK'
          : 'No archive dependency, failed first MP3 retried OK',
      )
    } catch (e) {
      console.error('Observed', await page.evaluate(() => window.spoken), voiceRequests.slice(-9))
      throw e
    } finally {
      await page.close()
    }
  }
  // A permanent outage should give a parent a working route without clearing storage.
  {
    const page = await browser.newPage({ ...tablet, serviceWorkers: 'block' })
    await watch(page)
    try {
      await page.route('**/audio/**', (route) => route.abort())
      await page.goto(new URL('voice.html', root).href)
      await openParent(page)
      await page.selectOption('#sample-scene', 'picnic')
      await page.tap('#sample')
      await page.waitForSelector('#sample-error a')
      assert.equal(await page.getAttribute('#tablet-voices', 'href'), './ipad.html')
      await page.tap('#sample-error a')
      await page.waitForURL(new URL('ipad.html', root).href)
      await openParent(page)
      assert.equal(await page.locator('#bundled-voices').count(), 1)
      await page.evaluate(() => window.measuring)
      await page.selectOption('#sample-scene', 'picnic')
      await page.tap('#sample')
      await listen(page, 'talk-3-0')
      console.log('A failed audition links to working local speech')
    } finally {
      await page.close()
    }
  }
  // Safari and the home-screen app may have independent storage. Install each in a fresh profile.
  for (const entry of ['ipad.html', '']) {
    const page = await browser.newPage(tablet)
    await watch(page)
    try {
      await page.goto(new URL(entry, root).href, { waitUntil: 'domcontentloaded' })
      await openParent(page)
      await page.waitForSelector('#offline[data-ready="yes"], #offline[data-ready="hd"]', {
        timeout: 95000,
      })
      const launch = await page.evaluate(async () => {
        const manifest = document.querySelector('link[rel=manifest]').href
        const data = await (await fetch(manifest)).json()
        return [manifest, new URL(data.start_url, manifest).href, new URL(data.scope, manifest).href]
      })
      assert.deepEqual(launch, [
        new URL(entry ? 'ipad.webmanifest' : 'manifest.webmanifest', root).href,
        new URL(entry, root).href,
        root.href,
      ])
      await page.context().setOffline(true)
      await page.setViewportSize({ width: 820, height: 1180 })
      const response = await page.goto(new URL('?offline-test=home-screen', root).href, {
        waitUntil: 'domcontentloaded',
      })
      assert(response.fromServiceWorker())
      assert.equal(!!(await page.locator('#audio-sleep-1\\.mp3').count()), !!entry)
      await samples(page)
      console.log('Offline home screen after', entry || 'regular installation', 'OK')
    } catch (e) {
      console.error(
        'Offline',
        await page.locator('#offline').allTextContents(),
        await page.evaluate(() => window.spoken),
      )
      throw e
    } finally {
      await page.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
