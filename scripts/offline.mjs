import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { expanded, hashes, inlineRecordings, ranges } from './recordings.mjs'

// The HTML has every illustration. Fetch full-size layers on demand, and speech only after consent.
// The new path is also reachable by devices still under an older, cache-first service worker.
const aliases = ['play.html', 'voice.html']
for (const alias of aliases) copyFileSync('dist/index.html', 'dist/' + alias)
// A full-featured tablet entry carries all voices in the document. Keep the
// regular homepage light for a first visit over mobile data.
const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'))
manifest.start_url = './ipad.html'
writeFileSync('dist/ipad.webmanifest', JSON.stringify(manifest, null, 2) + '\n')
// Render the built-in welcome as the document arrives. The first scene replaces
// this panel after the final voice, even on devices without a service worker.
const splash = `<main id="play" class="welcome">
  <div class="duo" aria-hidden="true"></div>
  <div id="voice-loading" role="status" style="position:absolute;left:50%;bottom:max(6%,var(--bottom));transform:translateX(-50%);width:min(340px,88vw);padding:16px 26px;text-align:center;border:3px solid white;border-radius:28px;background:#fff8e9;color:#186569;font-size:clamp(16px,2.6vmin,21px);box-shadow:0 4px 0 #e8bb8f,0 9px 24px #42277455">
    正在准备布布和露米的声音
    <progress aria-label="角色配音加载进度" max="${Object.keys(hashes).length}" value="0" style="display:block;width:100%;height:16px;margin:8px auto 0;accent-color:#078b8a"></progress>
    <a hidden href="./voice.html" style="color:#644091;font-size:.88em;padding:10px 0 4px;display:block">网络慢？先玩普通版</a>
  </div>
</main>
<script>
(() => {
  const panel = document.getElementById('voice-loading')
  const start = performance.now()
  const timer = setInterval(() => {
    if (!panel.isConnected) return clearInterval(timer)
    panel.querySelector('progress').value = document.querySelectorAll('script[id^="audio-"]').length
    if (performance.now() - start > 8000) panel.querySelector('a').hidden = false
  }, 250)
})()
</script>`
const tablet = readFileSync('dist/index.html', 'utf8')
  .replace('href="./manifest.webmanifest"', 'href="./ipad.webmanifest"')
  .replace('<main id="play"></main>', () => splash)
  .replace('</body>', () => inlineRecordings() + '</body>')
writeFileSync('dist/ipad.html', tablet)
// Existing iPad shortcuts are cached by 2.1.1. The new path can reach this
// version immediately and still starts the same game with the same progress.
copyFileSync('dist/ipad.html', 'dist/kids.html')
// Identical tablet bytes. The path opens the songbook, even with a 2.2 worker.
copyFileSync('dist/ipad.html', 'dist/sing.html')
const files = readdirSync('dist', { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter(
    (f) =>
      /\.(mp3|webp|png|css|js|woff2|webmanifest|html|data|wasm|json)$/.test(f) &&
      f !== 'sw.js' &&
      f !== 'kids.html' &&
      f !== 'sing.html' &&
      !(f.startsWith('audio/') && expanded.has(f.slice(6))) &&
      !aliases.includes(f),
  )
  .sort()
const worker = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8')
const version = createHash('sha256').update(worker)
for (const f of files) version.update(f).update(readFileSync('dist/' + f))
const lazy = (f) =>
  f.endsWith('.webp') ||
  f === 'lite.html' ||
  f === 'ipad.html' ||
  f.startsWith('voice/') ||
  f.endsWith('.wasm') ||
  f.includes('worker-entry') ||
  f.includes('/dist-')
const release = {
  aliases,
  edition: JSON.parse(readFileSync('package.json', 'utf8')).version,
  // Each versioned MP3 can also be served from a validated offline archive.
  clips: Object.fromEntries(
    Object.entries(ranges).map(([name, slice]) => [name, [...slice, hashes[name + '.mp3'].slice(0, 12)]]),
  ),
  version: version.digest('hex').slice(0, 16),
  core: files.filter((f) => !lazy(f)),
  optional: files.filter(lazy),
  // Check each file before counting it as ready, even on networks that replace a
  // broken download with a 200 response. No recognition files in this batch.
  hashes: Object.fromEntries(
    files
      .filter((f) => !lazy(f) || f.endsWith('.webp') || f === 'ipad.html')
      .map((f) => [
        f,
        createHash('sha256')
          .update(readFileSync('dist/' + f))
          .digest('base64'),
      ]),
  ),
}
writeFileSync('dist/sw.js', 'const release = ' + JSON.stringify(release) + '\n' + worker)
writeFileSync('dist/.nojekyll', '')
