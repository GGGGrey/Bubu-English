// The source archive is an authoring and offline-transfer format. The browser
// plays individual MP3s, identical to the original color cues.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'

const read = (file) => readFileSync('public/audio/' + file)
export const ranges = JSON.parse(readFileSync('src/tracks.json', 'utf8'))
const audio = new Map()
const packs = new Map()
for (const file of readdirSync('public/audio').sort()) {
  if (file.endsWith('.mp3')) audio.set(file, read(file))
  else if (file.endsWith('.data')) packs.set(file.slice(0, -5), read(file))
}
export const expanded = new Map()
for (const [name, [group, start, end]] of Object.entries(ranges)) {
  const file = name + '.mp3'
  const pack = packs.get(group)
  assert(/^[a-zA-Z0-9-]+$/.test(name) && !audio.has(file), 'Ambiguous recording ' + name)
  assert(pack && start >= 0 && start < end && end <= pack.length, 'Bad range for ' + name)
  const clip = pack.subarray(start, end)
  assert(clip.length > 1000, 'Empty recording ' + name)
  audio.set(file, clip)
  expanded.set(file, clip)
}
export const hashes = Object.fromEntries(
  Array.from(audio, ([file, clip]) => [file, createHash('sha256').update(clip).digest('base64')]),
)

// One element per clip keeps memory use low. Decode only the requested line
// without fetching data: URLs, slicing a shared buffer or consulting the worker.
export function inlineRecordings() {
  return Array.from(
    audio,
    ([file, clip]) =>
      '<script type="text/plain" id="audio-' + file + '">' + clip.toString('base64') + '</script>',
  ).join('\n')
}
