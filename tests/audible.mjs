import { readFileSync } from 'node:fs'
// Observe playback starts rather than inferring them from network requests.
export async function inspectSound(page) {
  const tracks = JSON.parse(readFileSync(new URL('../src/tracks.json', import.meta.url)))
  await page.addInitScript((offsets) => {
    const ids = new WeakMap()
    const slice = ArrayBuffer.prototype.slice
    ArrayBuffer.prototype.slice = function (from, to) {
      const bytes = slice.apply(this, arguments)
      const group = ids.get(this)
      if (group?.endsWith('.data')) {
        const clip = Object.entries(offsets).find(
          ([, [name, start, end]]) => group === name + '.data' && start === from && end === to,
        )
        if (clip) ids.set(bytes, clip[0])
      }
      return bytes
    }
    const decode = AudioContext.prototype.decodeAudioData
    const bytes = Response.prototype.arrayBuffer
    const start = AudioBufferSourceNode.prototype.start
    window.order = []
    Response.prototype.arrayBuffer = async function () {
      const data = await bytes.call(this)
      if (this.url.includes('/audio/'))
        ids.set(data, new URL(this.url).pathname.split('/').pop().replace('.mp3', ''))
      return data
    }
    AudioContext.prototype.decodeAudioData = async function (data) {
      const result = await decode.call(this, data)
      ids.set(result, ids.get(data))
      return result
    }
    AudioBufferSourceNode.prototype.start = function (...args) {
      const id = ids.get(this.buffer)
      if (id) window.order.push({ id, time: performance.now(), length: this.buffer.duration * 1000 })
      return start.apply(this, args)
    }
  }, tracks)
}
