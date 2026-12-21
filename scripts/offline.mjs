import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// The HTML has every illustration. Fetch full-size layers on demand, and speech only after consent.
const files = readdirSync('dist', { recursive: true })
  .map((f) => f.replaceAll('\\', '/'))
  .filter((f) => /\.(mp3|webp|png|css|js|woff2|webmanifest|html|data|wasm|json)$/.test(f) && f !== 'sw.js')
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
  version: version.digest('hex').slice(0, 16),
  core: files.filter((f) => !lazy(f)),
  optional: files.filter(lazy),
}
writeFileSync('dist/sw.js', 'const release = ' + JSON.stringify(release) + '\n' + worker)
writeFileSync('dist/.nojekyll', '')
