import { state } from './store'
import type { Scene } from './store'

let ctx: AudioContext | undefined
let bus: GainNode, accompaniment: GainNode, music: GainNode
let line: { source: AudioBufferSourceNode; gain: GainNode } | undefined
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
    accompaniment = ctx.createGain()
    accompaniment.connect(bus)
    music = ctx.createGain()
    music.connect(accompaniment)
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
declare const __AUDIO_HASHES__: Record<string, string>

// The tablet and portable editions store each complete MP3 inline. No fetch,
// service worker or partial-buffer support is required to hear those voices.
function embedded(text: string) {
  const binary = atob(text)
  const data = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i)
  return data.buffer
}

async function download(file: string, retry: boolean) {
  const hash = __AUDIO_HASHES__[file]
  const url = './audio/' + file + (hash ? '?v=' + encodeURIComponent(hash.slice(0, 12)) : '')
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), retry ? 6000 : 4500)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      integrity: hash && 'sha256-' + hash,
      cache: retry ? 'reload' : 'default',
    })
    if (!response.ok || response.redirected || response.headers.get('content-type')?.includes('text/html'))
      throw Error('Audio unavailable')
    return await response.arrayBuffer()
  } finally {
    clearTimeout(timer)
  }
}

// Fetch one small MP3 just like Find blue. A stale or incomplete response gets
// one uncached attempt. Do not let a failed prefetch evict a newer request.
async function decode(clip: string) {
  const file = clip + '.mp3'
  const local = document.getElementById('audio-' + file)?.textContent
  if (local) {
    try {
      return await ctx!.decodeAudioData(embedded(local))
    } catch {
      // Recover the original line if the document was interrupted mid-clip.
    }
  }
  if (import.meta.env.MODE === 'portable') throw Error('Incomplete recording')
  try {
    return await ctx!.decodeAudioData(await download(file, false))
  } catch {
    return ctx!.decodeAudioData(await download(file, true))
  }
}
function load(clip: string) {
  const existing = cache.get(clip)
  if (existing) {
    cache.delete(clip)
    cache.set(clip, existing)
    return existing
  }
  const request = decode(clip).catch(() => {
    if (cache.get(clip) === request) cache.delete(clip)
    return null
  })
  // Even a short song can occupy 6 MB of decoded PCM at 48 kHz on iPad.
  if (clip.startsWith('song-'))
    for (const key of cache.keys()) if (key.startsWith('song-')) cache.delete(key)
  // Bound decoded PCM memory on older devices.
  if (cache.size >= 40) cache.delete(cache.keys().next().value!)
  cache.set(clip, request)
  return request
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
// Duck the notes already ringing as well as new ones, so a bright chime cannot mask
// the initial consonant. Restore them gradually across short pauses in a sentence.
function duck(voice: boolean) {
  if (!ctx) return
  const level = accompaniment.gain
  level.cancelScheduledValues(ctx.currentTime)
  level.setTargetAtTime(voice ? 0.36 : 1, ctx.currentTime, voice ? 0.014 : 0.22)
}
let interruptDelay: (() => void) | undefined
export function silence() {
  ++seq
  interruptDelay?.()
  interruptDelay = undefined
  if (line) {
    const { source, gain } = line
    const now = source.context.currentTime
    // A brief taper avoids a click on a tap in the middle of a vowel.
    gain.gain.setTargetAtTime(0, now, 0.005)
    source.stop(now + 0.026)
    line = undefined
    duck(false)
    echoUntil = performance.now() + 160
  }
  playing = false
}
// Use the same single-file decoder and cancellation path as dialogue.
// A song is the main instruction. The background music setting never mutes it.
// Read the audio clock rather than accumulating animation frame deltas.
export async function playSong(clip: string, offset: number, length: number) {
  silence()
  const ticket = seq
  if (!state.sound) {
    const start = performance.now()
    return { elapsed: () => offset + (performance.now() - start) / 1000, length, running: () => true }
  }
  if (!ctx) return
  const context = ctx
  const buffer = await load(clip)
  if (!buffer || ticket !== seq || document.hidden) return
  const source = context.createBufferSource()
  source.buffer = buffer
  const gain = context.createGain()
  source.connect(gain).connect(bus)
  line = { source, gain }
  duck(true)
  playing = true
  const start = context.currentTime
  gain.gain.value = 0.76
  if (offset > 0) {
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(0.76, start + 0.018)
  }
  source.onended = () => {
    source.disconnect()
    gain.disconnect()
    if (ticket === seq) {
      line = undefined
      playing = false
      duck(false)
    }
  }
  source.start(start, Math.min(offset, buffer.duration))
  return {
    elapsed: () => offset + context.currentTime - start,
    length: buffer.duration,
    running: () => context.state === 'running',
  }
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
      playing = item <= 600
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
    if (document.hidden) continue
    if (!buf) {
      if (!spoken) document.dispatchEvent(new Event('bubu-audio-unavailable'))
      continue
    }
    const source = ctx.createBufferSource()
    source.buffer = buf
    const gain = ctx.createGain()
    source.connect(gain).connect(bus)
    line = { source, gain }
    duck(true)
    playing = true
    spoken = true
    await new Promise<void>((done) => {
      source.onended = () => done()
      source.start()
    })
    source.disconnect()
    gain.disconnect()
    if (ticket !== seq) return false
    line = undefined
    duck(false)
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
  dest = accompaniment,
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
  if (
    !ctx ||
    ctx.state !== 'running' ||
    !state.sound ||
    !state.music ||
    document.hidden ||
    scene === 'concert' ||
    scene === 'song'
  )
    return
  const i = note++ % tune.length,
    n = tune[i]
  const base = scene === 'magic' ? 293.665 : scene === 'rescue' ? 246.94 : 261.626
  const f = base * 2 ** (n / 12),
    v = 0.015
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

// Short acoustic cues, kept on the same muted bus as narration.
export function instrument(name: string, note = 0) {
  const key = [392, 494, 587, 784, 659][note % 5]
  if (name === 'drum') {
    tone(155, 0.26, 0.18, 0, 'sine', 48)
    tone(260, 0.055, 0.05, 0, 'triangle', 60)
  } else if (name === 'bell') {
    tone(988, 0.76, 0.062)
    tone(1479, 0.63, 0.022)
    tone(2050, 0.3, 0.012)
  } else if (name === 'piano') {
    tone(key, 0.52, 0.085, 0, 'triangle')
    tone(key * 2, 0.27, 0.026)
    tone(key * 1.5, 0.6, 0.018)
  } else if (name === 'water') {
    tone(420, 0.15, 0.047, 0, 'sine', 885)
    tone(340, 0.11, 0.036, 0.075, 'sine', 1060)
  } else if (name === 'pour') {
    for (let i = 0; i < 5; i++) tone(270 + i * 60, 0.11, 0.04, 0.065 * i, 'sine', 560 + i * 44)
  } else if (name === 'hop') {
    tone(240, 0.18, 0.065, 0, 'sine', 765)
    tone(640, 0.12, 0.032, 0.18, 'sine', 235)
  }
}
