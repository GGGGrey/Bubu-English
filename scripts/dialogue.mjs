// Optional authoring utility. Each pair consists of two complete, independently decodable MP3s.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const source = process.argv[2]
if (!source) throw Error('Provide a folder with the named English and -zh.mp3 dialogue clips')
const lines = JSON.parse(readFileSync('src/lines.json', 'utf8'))
const packs = new Map()
const offsets = {}
for (const [key, [, , group]] of Object.entries(lines)) {
  const pack = packs.get(group) ?? { bytes: 0, clips: [] }
  for (const tag of [key, key + '-zh']) {
    const audio = readFileSync(join(source, tag + '.mp3'))
    if (audio.byteLength < 1000) throw Error('Empty recording for ' + tag)
    offsets[tag] = [group, pack.bytes, pack.bytes + audio.byteLength]
    pack.clips.push(audio)
    pack.bytes += audio.byteLength
  }
  packs.set(group, pack)
}
for (const [id, { bytes, clips }] of packs) {
  writeFileSync('public/audio/' + id + '.data', Buffer.concat(clips))
  console.log(id, bytes, 'bytes in', clips.length, 'clips')
}
writeFileSync(
  'src/tracks.json',
  '{\n' +
    Object.entries(offsets)
      .map(([k, v]) => '  "' + k + '": ' + JSON.stringify(v))
      .join(',\n') +
    '\n}\n',
)
