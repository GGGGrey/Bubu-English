import { chromium } from 'playwright'
import { gameResource } from './resources.mjs'
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'bubu-voice-'))
const game = process.argv[2] || 'magic'
const words = game === 'magic' ? ['blue', 'red', 'yellow'] : ['go', 'stop', 'go', 'stop']
const path = join(dir, 'speech.wav')
const parts = words.map((w) =>
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    '-i',
    (process.env.SAMPLE_DIR || 'tests/fixtures') + '/' + w + '.mp3',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    's16le',
    'pipe:1',
  ]),
)
const pauses = game === 'magic' ? [5, 5, 5] : [4.95, 7.9, 5.15, 2]
const raw = Buffer.concat([
  Buffer.alloc(96000),
  ...parts.flatMap((p, i) => [p, Buffer.alloc(96000 * pauses[i])]),
])
execFileSync(
  'ffmpeg',
  ['-loglevel', 'error', '-f', 's16le', '-ac', '1', '-ar', '48000', '-i', 'pipe:0', path],
  { input: raw },
)
const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/chromium',
  args: [
    '--no-sandbox',
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--use-file-for-fake-audio-capture=' + path,
  ],
})
try {
  const page = await browser.newPage({ hasTouch: true })
  page.on('pageerror', (e) => console.log('ERROR', e.message))
  page.on('console', (m) => {
    if (m.type() !== 'debug') console.log('Log:', m.text().slice(-320))
  })
  page.on('worker', (w) => {
    console.log('Worker:', w.url())
    w.on('close', () => console.log('worker stopped'))
  })
  page.on('response', (r) => {
    if (r.status() >= 400 || r.url().includes('.wasm')) console.log('response', r.status(), r.url())
  })
  const base = process.env.BASE_URL || 'http://localhost:3000'
  await page.goto(base + '#map', { waitUntil: 'networkidle' })
  const requests = []
  page.on('request', (r) => requests.push([r.method(), r.url()]))
  await page.tap('#' + game)
  await page.tap('#mic')
  const sum = (await page.locator('.equation').textContent())
    .match(/\d+/g)
    .map(Number)
    .reduce((a, b) => a + b)
  await page.fill('#sum', String(sum))
  await page.tap('#parent-gate button')
  let saw = false
  for (let i = 0; i < 47; i++) {
    await page.waitForTimeout(900)
    const info = await page.evaluate(() => [
      document.querySelector('#mic')?.className,
      document.querySelector('#phrase')?.textContent,
      document.querySelector('#notice')?.textContent,
      document.querySelector('#play').className,
    ])
    console.log(i, ...info)
    if (info[0]?.includes('listening')) saw = true
    if (info[3].includes('completed') || info[2]) break
  }
  assert(saw)
  const data = await page.evaluate(() => JSON.parse(localStorage.getItem('bubu.family.v1')).progress)
  console.log(data)
  for (const w of words)
    assert.ok(data.counts[w].voice >= words.filter((a) => a === w).length, w + ' not triggered')
  assert.equal(data.wins[game], 1)
  assert(requests.every(([m, url]) => m === 'GET' && gameResource(url, base)))
} finally {
  await browser.close()
}
