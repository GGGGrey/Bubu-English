// Measure actual master output in mobile WebKit and Chromium, even offline.
import assert from 'node:assert/strict'
import { hashes } from '../scripts/recordings.mjs'
const clips = Object.fromEntries(
  Object.entries(hashes).map(([file, digest]) => [digest, file.slice(0, -4)]),
)
export async function measureAudio(
  page,
  errors,
  settings = { sound: true, music: false, language: 'english' },
) {
  page.setDefaultTimeout(26000)
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(
    ({ names, settings }) => {
      localStorage.setItem('bubu.family.v1', JSON.stringify(settings))
      window.spoken = []
      const ids = new WeakMap()
      const decode = AudioContext.prototype.decodeAudioData
      AudioContext.prototype.decodeAudioData = async function (bytes) {
        const digest = await crypto.subtle.digest('SHA-256', bytes)
        const result = await decode.call(this, bytes)
        ids.set(result, names[btoa(String.fromCharCode(...new Uint8Array(digest)))])
        return result
      }
      // Measure on the rendering thread. A busy WebKit layout can outlast a
      // short spoken word and prevent any main-thread meter timer from firing.
      const connect = AudioNode.prototype.connect
      AudioNode.prototype.connect = function (target) {
        if (target === this.context.destination && this instanceof GainNode) {
          const ac = this.context
          const code = `registerProcessor('peak', class extends AudioWorkletProcessor {
          process(inputs) {
            let peak = 0
            for (const channel of inputs[0])
              for (const value of channel) peak = Math.max(peak, Math.abs(value))
            if (peak > 0.025) this.port.postMessage([currentTime, peak])
            return true
          }
        })`
          const url = 'data:text/javascript;charset=utf-8,' + encodeURIComponent(code)
          window.measuring = ac.audioWorklet.addModule(url).then(() => {
            const meter = new AudioWorkletNode(ac, 'peak')
            meter.port.onmessage = ({ data: [at, peak] }) => {
              const entry = window.spoken.at(-1)
              if (entry && at > entry.time + 0.14 && at <= entry.end)
                entry.peak = Math.max(entry.peak, peak)
            }
            connect.call(this, meter)
            // The parallel meter writes silence. The game's output is unchanged.
            connect.call(meter, target)
          })
        }
        return connect.apply(this, arguments)
      }
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function () {
        const time = this.context.currentTime
        window.spoken.push({
          name: ids.get(this.buffer),
          peak: 0,
          time,
          offset: arguments[1] || 0,
          end: time + this.buffer.duration - (arguments[1] || 0),
        })
        return start.apply(this, arguments)
      }
    },
    { names: clips, settings },
  )
}
export async function listen(page, name) {
  await page.waitForFunction(
    (key) => window.spoken.some((sound) => sound.name === key && sound.peak > 0.025),
    name,
    { polling: 40, timeout: 14000 },
  )
  const playback = await page.evaluate(() => window.spoken)
  assert.equal(playback.at(-1).name, name)
  console.log(name, 'master peak', playback.at(-1).peak.toFixed(3))
}
