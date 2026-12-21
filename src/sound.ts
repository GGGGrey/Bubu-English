import { state } from './store'
import type { Scene } from './store'

let ctx: AudioContext | undefined
let bus: GainNode, music: GainNode
let line: AudioBufferSourceNode | undefined
let seq = 0,
  playing = false,
  echoUntil = 0
const cache = new Map<string, Promise<AudioBuffer | null>>()
let note = 0,
  scene: Scene = 'map'
export function unlock() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    bus = ctx.createGain()
    bus.connect(ctx.destination)
    music = ctx.createGain()
    music.connect(bus)
    updateVolume()
    setInterval(playNote, 490)
    playNote()
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
}
export function updateVolume() {
  if (!ctx) return
  bus.gain.value = state.sound ? 0.92 : 0
  music.gain.value = state.music ? 1 : 0
}
export function setScene(s: Scene) {
  scene = s
  note = 0
}
export function suspend() {
  silence()
  if (ctx) void ctx.suspend().catch(() => {})
}
function load(clip: string) {
  if (!cache.has(clip)) {
    const url =
      import.meta.env.MODE === 'portable'
        ? document.getElementById('audio-' + clip)!.textContent!
        : './audio/' + clip + '.mp3'
    const request = fetch(url)
      .then((r) => r.arrayBuffer())
      .then((b) => ctx!.decodeAudioData(b))
      .catch(() => {
        cache.delete(clip)
        return null
      })
    cache.set(clip, request)
  }
  return cache.get(clip)!
}
function enabled(clip: string) {
  return !!clip && (state.language !== 'english' || !clip.endsWith('-zh'))
}
export function preload(...clips: string[]) {
  if (ctx && state.sound) for (const c of clips) if (enabled(c)) void load(c)
}
export function speaking() {
  return playing || performance.now() < echoUntil
}
let interruptDelay: (() => void) | undefined
export function silence() {
  ++seq
  interruptDelay?.()
  interruptDelay = undefined
  if (line) {
    line.stop()
    line = undefined
    echoUntil = performance.now() + 160
  }
  playing = false
}
// All parts of one utterance, including pauses, share a cancellation token.
// A touch, new prompt, microphone activation or scene change supersedes the entire line.
export async function say(...clips: (string | number)[]) {
  silence()
  if (!ctx || !state.sound || document.hidden) return false
  const ticket = seq
  const queue = clips
    .filter((c) => typeof c === 'number' || enabled(c))
    .map((c) => (typeof c === 'number' ? c : load(c)))
  let spoken = false
  for (const item of queue) {
    if (typeof item === 'number') {
      if (!spoken) continue
      // Do not briefly invite a reply in the middle of a bilingual line.
      playing = item <= 400
      await new Promise<void>((done) => {
        const timer = window.setTimeout(done, item)
        interruptDelay = () => {
          clearTimeout(timer)
          done()
        }
      })
      if (ticket !== seq) return false
      interruptDelay = undefined
      playing = false
      continue
    }
    const buf = await item
    if (ticket !== seq) return false
    if (!buf || document.hidden) continue
    const source = ctx.createBufferSource()
    source.buffer = buf
    source.connect(bus)
    line = source
    playing = true
    spoken = true
    await new Promise<void>((done) => {
      source.onended = () => done()
      source.start()
    })
    if (ticket !== seq) return false
    line = undefined
    playing = false
    echoUntil = performance.now() + 210
  }
  return spoken
}
function tone(
  hz: number,
  length = 0.42,
  volume = 0.06,
  delay = 0,
  type: OscillatorType = 'sine',
  to = hz,
  dest = bus,
) {
  if (!ctx || !state.sound || document.hidden) return
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator(),
    env = ctx.createGain()
  osc.frequency.setValueAtTime(hz, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + length * 0.88)
  osc.type = type
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.023, length * 0.15))
  env.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(env).connect(dest)
  osc.start(t)
  osc.stop(t + length + 0.02)
}
const tune = [
  0, 4, 7, 14, 12, -1, 9, -1, 2, 5, 9, 12, 11, 7, -1, -1, -3, 0, 4, 7, 9, -1, 4, -1, -5, 2, 7, 9, 7, -1, -1,
  -1,
]
function playNote() {
  if (!ctx || ctx.state !== 'running' || !state.sound || !state.music || document.hidden) return
  const i = note++ % tune.length,
    n = tune[i]
  const base = scene === 'magic' ? 293.665 : scene === 'rescue' ? 246.94 : 261.626
  const f = base * 2 ** (n / 12),
    v = speaking() ? 0.006 : 0.016
  if (n !== -1) {
    tone(f, 1.6, v, 0, 'sine', f, music)
    tone(f * 2, 1, v * 0.3, 0.003, 'sine', f * 2, music)
    if (i % 8 === 0) tone(f / 2, 2.8, v * 0.9, 0, 'sine', f / 2, music)
  }
}
export function chime(kind: 'tap' | 'magic' | 'go' | 'stop' | 'win' | 'pop' | 'star' = 'tap') {
  if (kind === 'go') {
    tone(125, 0.52, 0.09, 0, 'triangle', 260)
    tone(394, 0.19, 0.035, 0.13)
    return
  }
  if (kind === 'stop') {
    tone(470, 0.24, 0.06, 0, 'sine', 163)
    tone(120, 0.2, 0.08, 0.14)
    return
  }
  if (kind === 'pop' || kind === 'tap') {
    tone(kind === 'pop' ? 370 : 460, 0.21, 0.08, 0, 'sine', kind === 'pop' ? 830 : 610)
    return
  }
  const melody =
    kind === 'magic'
      ? [523, 784, 1047, 1319, 1568]
      : kind === 'star'
        ? [523, 523, 784, 784, 880, 880, 784, 0, 698, 698, 659, 659, 587, 587, 523]
        : [523, 659, 784, 1047, 0, 988, 1175, 1568]
  melody.forEach((f, i) => {
    if (f) tone(f, 0.74, 0.055, i * (kind === 'star' ? 0.28 : 0.095))
  })
}
