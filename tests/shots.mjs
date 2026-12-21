import { chromium, webkit } from 'playwright'
import { mkdirSync } from 'node:fs'
const out = process.env.SHOTS || './screenshots'
mkdirSync(out, { recursive: true })
const browser = process.env.WEBKIT
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH })
  : await chromium.launch({
      executablePath: process.env.CHROME || '/usr/bin/chromium',
      args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
    })
const page = await browser.newPage({ hasTouch: true, serviceWorkers: 'block' })
page.on('pageerror', (e) => console.log('ERROR', e.message))
page.on('console', (m) => {
  if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 190))
})
page.on('response', (r) => {
  if (r.status() >= 400) console.log('response', r.status(), r.url())
})
await page.goto((process.env.BASE_URL || 'http://localhost:3000/') + '#map', { waitUntil: 'networkidle' })
const steps = process.env.SIZES?.split(',') || ['1024x768', '1280x720', '390x844', '844x390', '768x1024']
for (const scene of ['home', 'castle', 'car']) {
  if (scene === 'castle') await page.locator('#magic').tap()
  if (scene === 'car') {
    await page.locator('#home').tap()
    await page.locator('#bubu').tap()
  }
  for (const size of steps) {
    const [width, height] = size.split('x').map(Number)
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    await page.screenshot({ path: out + '/' + scene + '-' + size + '.jpg', quality: 88 })
  }
}
await browser.close()
