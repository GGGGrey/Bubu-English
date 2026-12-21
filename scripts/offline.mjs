import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// The HTML has every illustration. Fetch full-size layers on demand, and speech only after consent.
// The new path is also reachable by devices still under an older, cache-first service worker.
const aliases = ['play.html', 'voice.html']
for (const alias of aliases) copyFileSync('dist/index.html', 'dist/' + alias)
const files = readdirSync('dist', { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter(
    (f) =>
      /\.(mp3|webp|png|css|js|woff2|webmanifest|html|data|wasm|json)$/.test(f) &&
      f !== 'sw.js' &&
      !aliases.includes(f),
  )
  .sort()
const worker = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8')
const version = createHash('sha256').update(worker)
for (const f of files) version.update(f).update(readFileSync('dist/' + f))
const lazy = (f) =>
  f.endsWith('.webp') ||
  f === 'lite.html' ||
  f.startsWith('voice/') ||
  f.endsWith('.wasm') ||
  f.includes('worker-entry') ||
  f.includes('/dist-')
const release = {
  aliases,
  version: version.digest('hex').slice(0, 16),
  core: files.filter((f) => !lazy(f)),
  optional: files.filter(lazy),
  // Check each file before counting it as ready, even on networks that replace a
  // broken download with a 200 response. No recognition files in this batch.
  hashes: Object.fromEntries(
    files
      .filter((f) => !lazy(f) || f.endsWith('.webp'))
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
