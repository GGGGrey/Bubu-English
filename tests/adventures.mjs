// Black-box walkthrough of every activity. Use actual pointer positions even for moving targets.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright'
import { gameResource } from './resources.mjs'

const root = new URL(process.env.BASE_URL || 'http://localhost:3000/')
const output = process.env.SHOTS
if (output) mkdirSync(output, { recursive: true })
const wk = !!process.env.WEBKIT
const browser = wk
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox'],
    })
const [width, height] = (process.env.SIZE || (wk ? '393x677' : '1024x768')).split('x').map(Number)
const lines = JSON.parse(readFileSync(new URL('../src/lines.json', import.meta.url)))
const errors = []
const main = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: 1,
  hasTouch: true,
  isMobile: true,
  serviceWorkers: 'block',
  locale: 'zh-CN',
})
main.on('pageerror', (e) => errors.push(e.message))
main.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
})
main.on('request', (r) => {
  if (!gameResource(r.url(), root) || r.url().includes('/voice/') || r.method() !== 'GET')
    errors.push(r.url().slice(0, 100))
})
main.setDefaultTimeout(9500)
const wait = (ms) => main.waitForTimeout(ms)
const prefs = () => main.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')).progress)
const shown = (selector) => main.locator(selector).first().waitFor({ state: 'visible' })
const snap = async (name) => {
  if (!output) return
  await wait(310)
  await main.screenshot({ path: join(output, name + '.jpg'), quality: 90 })
}
async function hit(selector) {
  const el = main.locator(selector).first()
  await el.waitFor({ state: 'visible' })
  const [x, y, top, w, h] = await el.evaluate((node) => {
    const { left, top, width, height } = node.getBoundingClientRect()
    const x = left + width * 0.5,
      y = top + height * 0.5
    const above = document.elementFromPoint(x, y)
    return [
      x,
      y,
      node.contains(above) ? '' : above?.outerHTML.slice(0, 100) || 'outside screen',
      width,
      height,
    ]
  })
  assert(!top, `${selector} is blocked at ${Math.round(x)},${Math.round(y)} by ${top}`)
  assert(Math.min(w, h) >= 35, selector + ' is too small')
  return [x, y]
}
async function tap(selector) {
  const [x, y] = await hit(selector)
  await main.touchscreen.tap(x, y)
  await wait(wk ? 170 : 72)
}
const phrase = async (key) => {
  assert(lines[key], 'Unknown cue ' + key)
  await main.waitForFunction(
    (text) => document.querySelector('#phrase')?.textContent === text,
    lines[key][0],
  )
}
async function drop(from, to) {
  const [x, y] = await hit(from)
  const [u, v] = await hit(to)
  await main.mouse.move(x, y)
  await main.mouse.down()
  await main.mouse.move(u, v, { steps: 8 })
  await shown('.in-hand')
  await main.mouse.up()
  await main.waitForSelector('.in-hand', { state: 'detached' })
}
async function round(place, index, fn) {
  await shown(`#play.${place}[data-part="${index}"]`)
  await snap(place + index)
  await fn()
  await shown('#play.completed #next')
  const stars = await main.locator('.steps .icon').count()
  assert.equal(await main.locator('.steps .lit').count(), stars)
  assert.equal((await prefs()).chapters[place][index], 1)
  await snap(place + index + '-win')
  console.log(place, index + 1, 'passed,', stars, 'steps')
  if (place !== 'concert' || index !== 2) await tap('#next')
}
const tag = (key, value) => '[' + key + '="' + value + '"]'
const toy = (id) => tag('data-toy', id)
const animal = (id) => tag('data-animal', id)
const book = (i) => tag('data-book', i)
const tab = (i) => tag('data-tab', i)
try {
  await main.goto(new URL(process.env.ENTRY || 'play.html', root).href + '#map', {
    waitUntil: 'domcontentloaded',
  })
  await shown('#shelf')
  if (!process.env.AUDIBLE) await tap('#sound')
  await snap('map')
  await tap('#rabbit')
  const teams = [
    ['rabbit', 'cat', 'duck'],
    ['bird', 'frog', 'squirrel'],
    ['rabbit', 'cat', 'squirrel'],
  ]
  for (const [n, team] of teams.entries()) {
    await round('grove', n, async () => {
      for (const [i, name] of team.entries()) {
        await phrase((n === 2 ? 'feed-' : 'q-') + name)
        if (!n && !i) {
          await tap(animal('cat'))
          assert.equal((await prefs()).album.rabbit.earned, false)
          assert.equal((await prefs()).album.rabbit.misses, 1)
          assert.equal(await main.locator('.lit').count(), 0)
          await shown(animal('rabbit') + '.clue')
          await snap('retry')
        }
        if (n === 1 && !i) await shown('.hidden-friends')
        if (n === 2 && i === 0 && !wk) await drop('.snack-item', animal(name))
        else await tap(animal(name))
      }
    })
  }
  const recipes = [
    ['apple', 'banana', 'strawberry'],
    ['banana', 'strawberry', 'milk'],
    ['strawberry', 'strawberry', 'strawberry'],
  ]
  for (const [n, recipe] of recipes.entries()) {
    await round('bakery', n, async () => {
      for (const [i, item] of recipe.entries()) {
        await phrase(n === 2 ? (i === 0 ? 'q-cake' : 'q-more') : 'q-' + item)
        const piece = '.piece:not([disabled]):has(.toy-' + item + ')'
        if (i === 0 && !wk) await drop(piece, '#dish')
        else await tap(piece)
        assert.equal(await main.locator('.topping').count(), i + 1)
      }
      await phrase(['q-mix', 'q-shake', 'q-blow'][n])
      await snap('dish-' + n)
      await tap('#dish')
    })
  }
  await round('brook', 0, async () => {
    for (const [i, n] of ['one', 'two', 'three'].entries()) {
      await phrase('q-' + n)
      if (i === 1 && !wk) await drop(toy(n), '#boat')
      else await tap(toy(n))
    }
    await phrase('q-sail')
    assert.equal(await main.locator('.boat-friends span').count(), 3)
    await snap('all-aboard')
    await tap('#boat')
  })
  await round('brook', 1, async () => {
    for (const name of ['red', 'yellow', 'blue']) {
      await phrase('q-' + name)
      await tap(tag('data-fish', name))
    }
  })
  await round('brook', 2, async () => {
    for (const n of [0, 1, 2]) {
      await phrase('q-jump' + (n + 1))
      await tap('.pad-' + n)
    }
  })
  await round('den', 0, async () => {
    for (const [i, name] of ['nose', 'ear', 'paw'].entries()) {
      await phrase('q-' + name)
      if (i === 1) await main.setViewportSize({ width: height, height: width })
      if (i === 2) await main.setViewportSize({ width, height })
      await wait(175)
      await tap(tag('data-body', name))
    }
  })
  await round('den', 1, async () => {
    for (const [name, q] of [
      ['soap', 'wash'],
      ['towel', 'towel'],
      ['toothbrush', 'brush'],
    ]) {
      await phrase('q-' + q)
      await tap(toy(name))
      await shown('.gift-' + name)
      if (name === 'soap') await snap('paws')
    }
  })
  await round('den', 2, async () => {
    for (const id of ['book', 'pillow', 'teddy']) {
      await phrase('q-' + id)
      await tap(toy(id))
    }
    await phrase('q-off')
    await snap('lights')
    await tap('#night')
  })
  const band = ['drum', 'bell', 'piano']
  await round('concert', 0, async () => {
    for (const name of band) {
      await phrase('q-' + name)
      await tap(toy(name))
    }
  })
  await round('concert', 1, async () => {
    for (const n of [1, 2, 3]) {
      await shown('.echo-row span:nth-child(' + n + ')')
      await phrase('q-copy')
      assert.equal(await main.locator('.heard').count(), n)
      for (const name of band.slice(0, n)) await tap(toy(name))
      assert.equal(await main.locator('.echoed').count(), n)
    }
  })
  await round('concert', 2, async () => {
    await tap('#dance-toggle')
    await shown('#dance-toggle svg')
    await wait(300)
    await tap('#dance-toggle')
    await shown('#dance-toggle .pause-icon')
    await tap('#beat')
    for (const name of ['clap', 'hop', 'wave', 'freeze']) {
      await phrase('q-' + name)
      await shown('#beat' + tag('data-move', name))
      await snap(name)
    }
  })
  const progress = await prefs()
  assert.equal(progress.discoveries.length, 5)
  assert.equal(Object.values(progress.album).filter((t) => t.earned).length, 26)
  await tap('#reward')
  await shown('.stickers')
  const cards = new Set()
  for (let i = 0; i < 3; i++) {
    const ids = await main.locator('.sticker.earned').evaluateAll((all) => all.map((el) => el.dataset.card))
    for (const id of ids) cards.add(id)
    await tap(tag('data-card', ids[0]))
    assert.equal(await main.innerText('#name-card'), lines['w-' + ids[0]][0].replace(/!$/, ''))
    await snap('stickers' + i)
    await tap('#next-sheet')
  }
  assert.equal(cards.size, 26)
  await tap('#review')
  const game = await main.locator('.review-card').evaluateAll((all) => all.map((el) => el.dataset.toy))
  assert.equal(new Set(game).size, 3)
  const found = new Set()
  for (let i = 0; i < 3; i++) {
    if (i > 0) await wait(1150)
    if (!process.env.AUDIBLE) await shown('.review-card.clue')
    const cue = await main.innerText('#phrase')
    const correct = game.find((id) => lines['w-' + id][0] === cue)
    assert(correct, 'Review prompt must match one of the cards')
    found.add(correct)
    await tap(toy(correct))
  }
  assert.equal(found.size, 3)
  await shown('#play.completed')
  await snap('review-win')
  await tap('#next')
  await shown('#play.map')
  assert.equal((await prefs()).reviews, 1)
  console.log('26 stickers and listening review passed')
  await tap('#shelf')
  await snap('books')
  for (const [i, name] of ['duck', 'cake', 'sleep'].entries()) {
    for (const choice of [0, 1]) {
      await tap('button' + book(i))
      await shown('#play[data-page="0"]')
      await tap('#read-line')
      await tap('#forward')
      await snap(name + '-object')
      await tap('#forward')
      assert(await main.isDisabled('#forward'))
      assert.equal(await main.locator('.story-choice').count(), 2)
      await snap(name + '-options')
      await tap(toy('choice' + choice))
      assert.equal(await main.innerText('#read-line span'), lines[name + '-4' + (choice ? 'b' : 'a')][0])
      await snap(name + '-path' + choice)
      await tap('#forward')
      await shown('#play[data-page="4"]')
      assert.equal((await prefs()).books[i], choice + 1)
      await snap(name + '-end')
      await tap('#previous')
      await tap('#forward')
      assert.equal((await prefs()).books[i], choice + 1)
      if (!choice) await tap('#close-book')
      else {
        await tap('#forward')
        await shown('#play.' + ['brook', 'bakery', 'den'][i])
        await tap('#chapters')
        await tap(tab(0))
      }
    }
    console.log(name, 'both story branches passed')
  }
  await tap(tab(1))
  assert.equal(await main.locator('[data-lesson] .i-star').count(), 15)
  await snap('all-games')
  await tap('[data-lesson=den-2]')
  await shown('#play.den[data-part="2"]')
  await tap('#home')
  await main.reload({ waitUntil: 'domcontentloaded' })
  await tap('#parent')
  await shown('.journal')
  assert.equal(await main.locator('.trail-summary .done').count(), 15)
  assert.deepEqual((await prefs()).books, [2, 2, 2])
  await main.locator('.journal:not(.trails)').scrollIntoViewIfNeeded()
  await snap('journal')
  await main.locator('#delete').tap()
  await tap('#clear')
  const blank = await prefs()
  assert.equal(blank.reviews, 0)
  assert.deepEqual(blank.album, {})
  assert.equal(
    Object.values(blank.chapters)
      .flat()
      .reduce((a, b) => a + b),
    0,
  )
  assert.deepEqual(blank.books, [0, 0, 0])
  assert.deepEqual(errors, [])
  console.log('Saved progress, resets and no remote data collection passed', width, height)
} catch (error) {
  console.log(
    'Last state',
    await main.locator('#play').getAttribute('class'),
    await main.locator('#phrase').allTextContents(),
    errors,
  )
  await snap('failure')
  throw error
} finally {
  await browser.close()
}
