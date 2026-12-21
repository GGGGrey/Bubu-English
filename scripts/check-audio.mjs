// The iPad fix is documented in docs/ipad-audio.md. Run this on the actual
// distribution before pushing Pages, including when publishing a prebuilt tree.
import { strict as assert } from 'node:assert'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { hashes, ranges, expanded } from './recordings.mjs'

const read = (file) => readFileSync('dist/' + file)
const digest = (bytes) => createHash('sha256').update(bytes).digest('base64')
const files = Object.keys(hashes).sort()
const music = ['clap', 'go', 'colors'].flatMap((id) => ['song-' + id, 'cue-' + id, 'cue-' + id + '-zh'])
assert(
  files.length - music.length >= 567,
  'Check for missing iPad recordings against the verified 2.1.1 catalogue',
)
for (const name of [
  'find-blue',
  'talk-3-0',
  'talk-3-0-zh',
  'sleep-1',
  'sleep-1-zh',
  'q-apple',
  'go',
  ...music,
])
  assert(hashes[name + '.mp3'], 'Missing audition or game cue ' + name)
assert.deepEqual(
  readdirSync('dist/audio')
    .filter((file) => file.endsWith('.mp3'))
    .sort(),
  files,
)
for (const name of files) assert.equal(digest(read('audio/' + name)), hashes[name], name)

const manifest = JSON.parse(read('ipad.webmanifest'))
assert.equal(manifest.start_url, './ipad.html')
assert.equal(manifest.scope, './')
assert.equal(manifest.display, 'standalone')
const release = JSON.parse(read('sw.js').toString().split('\n')[0].split(' = ')[1])
for (const file of ['ipad.html', 'ipad.webmanifest', 'index.html'])
  assert.equal(release.hashes[file], digest(read(file)), 'Stale offline version for ' + file)
// The lightweight offline edition serves individual lines out of these packs.
// Verify those bytes too, independently of the standalone MP3s above.
assert.deepEqual(Object.keys(release.clips).sort(), Object.keys(ranges).sort(), 'Offline clip index')
const packs = new Map()
const offline = new Set(release.core)
for (const file of files) {
  if (!expanded.has(file)) {
    assert(
      offline.has('audio/' + file) && release.hashes['audio/' + file] === hashes[file],
      'Offline cue ' + file,
    )
    continue
  }
  const key = file.slice(0, -4)
  const [group, start, end] = ranges[key]
  const path = 'audio/' + group + '.data'
  if (!packs.has(path)) {
    const bytes = read(path)
    assert(offline.has(path) && digest(bytes) === release.hashes[path], 'Offline pack ' + path)
    packs.set(path, bytes)
  }
  assert.deepEqual(
    release.clips[key],
    [group, start, end, hashes[file].slice(0, 12)],
    'Offline index ' + file,
  )
  assert.equal(digest(packs.get(path).subarray(start, end)), hashes[file], 'Offline bytes ' + file)
}
const ipad = read('ipad.html')
for (const entry of ['kids.html', 'sing.html'])
  assert(read(entry).equals(ipad), entry + ' must carry all iPad voices and songs')
for (const file of ['ipad.html', 'lite.html']) {
  const html = read(file).toString()
  if (file === 'ipad.html') assert(html.includes('rel="manifest" href="./ipad.webmanifest"'))
  const voices = [...html.matchAll(/<script type="text\/plain" id="audio-([^"]+\.mp3)">([^<]+)<\/script>/g)]
  assert.deepEqual(voices.map((m) => m[1]).sort(), files, 'Missing or duplicate embedded audio in ' + file)
  for (const [, name, data] of voices)
    assert.equal(digest(Buffer.from(data, 'base64')), hashes[name], file + ' incomplete audio ' + name)
}
console.log(
  files.length,
  'MP3s,',
  packs.size,
  'offline packs, iPad launch and all embedded voices verified',
)
