import type { KeywordSpotter, KeywordEntry } from '@sherpaw/kws'
import type { Level, Word } from './store'
import { silence, speaking } from './sound'

const phones: Record<Word, string> = {
  go: 'G OW1',
  stop: 'S T AA1 P',
  red: 'R EH1 D',
  blue: 'B L UW1',
  yellow: 'Y EH1 L OW0',
}
export function vocabulary(scene: Level): KeywordEntry[] {
  const list: Word[] = scene === 'magic' ? ['red', 'blue', 'yellow'] : ['go', 'stop']
  return list.map((label) => ({
    label,
    matches: [{ tokens: phones[label].split(' ') }],
    score: 1,
    threshold: 0.12,
  }))
}
let detector: KeywordSpotter | undefined
let vocabularyInUse: Level | undefined
let loading: Promise<KeywordSpotter> | undefined
async function getDetector(scene: Level) {
  if (!loading) {
    loading = (async () => {
      const [{ createKeywordSpotter }, data, meta] = await Promise.all([
        import('@sherpaw/kws'),
        fetch('./voice/english.data'),
        fetch('./voice/english.json'),
      ])
      if (!data.ok || !meta.ok) throw Error('Model unavailable')
      vocabularyInUse = scene
      return createKeywordSpotter({
        model: { data: await data.arrayBuffer(), metadata: await meta.json() },
        keywords: vocabulary(scene),
        maxActivePaths: 6,
      })
    })().catch((e) => {
      loading = undefined
      throw e
    })
  }
  detector = await loading
  return detector
}
let token = 0,
  ctx: AudioContext | undefined,
  stream: MediaStream | undefined,
  worklet: AudioWorkletNode | undefined
let timeout = 0,
  timer = 0
export function stopMic() {
  token++
  clearTimeout(timeout)
  clearInterval(timer)
  if (worklet) {
    worklet.port.onmessage = null
    worklet.disconnect()
    worklet = undefined
  }
  stream?.getTracks().forEach((t) => t.stop())
  stream = undefined
  if (ctx) void ctx.close().catch(() => {})
  ctx = undefined
  if (detector) void detector.reset().catch(() => {})
  const btn = document.querySelector<HTMLElement>('#mic')
  btn?.classList.remove('listening', 'opening', 'paused')
  btn?.setAttribute('aria-pressed', 'false')
  btn?.setAttribute('aria-label', '语音指令')
}
export function available() {
  return (
    window.isSecureContext &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof AudioContext !== 'undefined' &&
    typeof AudioWorkletNode !== 'undefined'
  )
}
export function active() {
  return !!ctx
}
export async function listen(scene: Level, send: (word: Word) => void, notice: (message: string) => void) {
  stopMic()
  silence()
  const id = token
  const button = document.getElementById('mic')!
  button.style.setProperty('--left', '1')
  button.classList.add('opening')
  button.setAttribute('aria-label', '准备中，点按取消')
  const abort = (message: string) => {
    if (token !== id) return
    stopMic()
    notice(message)
  }
  let ready = false
  try {
    const audio = new AudioContext({ latencyHint: 'interactive' })
    ctx = audio
    void audio.resume().catch(() => {})
    timeout = window.setTimeout(() => abort('语音准备超时，可以直接点屏幕玩'), 35000)
    const [engine] = await Promise.all([
      getDetector(scene),
      audio.audioWorklet.addModule(new URL('./voice/input.js', document.baseURI).href),
    ])
    if (token !== id) return
    // Skip a costly model rebuild when the vocabulary is already active.
    if (vocabularyInUse !== scene) {
      vocabularyInUse = scene
      try {
        await engine.setKeywords(vocabulary(scene), { maxActivePaths: 6 })
      } catch (e) {
        vocabularyInUse = undefined
        throw e
      }
    }
    if (token !== id) return
    const input = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    if (token !== id) {
      input.getTracks().forEach((t) => t.stop())
      return
    }
    stream = input
    const node = new AudioWorkletNode(audio, 'bubu-mic')
    worklet = node
    audio.createMediaStreamSource(input).connect(node)
    const sink = audio.createGain()
    sink.gain.value = 0
    node.connect(sink).connect(audio.destination)
    clearTimeout(timeout)
    timeout = window.setTimeout(stopMic, 30000)
    button.classList.remove('opening')
    button.classList.add('listening')
    button.setAttribute('aria-pressed', 'true')
    button.setAttribute('aria-label', '正在听，点按关闭麦克风')
    ready = true
    input.getAudioTracks()[0].onended = () => {
      if (token === id) stopMic()
    }
    let running = false,
      muted = false,
      generation = 0,
      last = -1000,
      tail = 0
    const waiting: Float32Array[] = [],
      lead: Float32Array[] = []
    const start = performance.now()
    timer = window.setInterval(() => {
      button.style.setProperty('--left', String(Math.max(0, 1 - (performance.now() - start) / 30000)))
    }, 200)
    // One operation at a time. Join queued frames if a slow device briefly falls behind.
    async function flush() {
      if (running) return
      running = true
      try {
        while (waiting.length && id === token) {
          const pass = generation
          const frames = waiting.splice(0)
          const size = frames[0].length
          const samples = new Float32Array(size * frames.length)
          frames.forEach((frame, i) => samples.set(frame, i * size))
          const hits = await engine.processAudio(samples, audio.sampleRate)
          if (hits.length && id === token && pass === generation && !speaking()) {
            last = performance.now()
            generation++
            waiting.length = 0
            send(hits[0].label as Word)
          }
        }
      } catch (e) {
        console.warn('Local recognizer stopped', e instanceof Error ? e.name : 'input')
        abort('语音已暂停，可以继续点屏幕')
      } finally {
        running = false
      }
    }
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (id !== token) return
      if (speaking() || performance.now() - last < 450) {
        if (!muted) {
          generation++
          muted = true
          waiting.length = lead.length = tail = 0
          button.classList.add('paused')
          void engine.reset().catch(() => {})
        }
        return
      }
      if (muted) {
        button.classList.remove('paused')
        muted = false
      }
      // Keep the initial consonant, skip long quiet gaps and allow enough trailing
      // silence for recognition. These transient frames never leave the page.
      let energy = 0
      for (const x of data) energy += x * x
      const rms = Math.sqrt(energy / data.length)
      button.style.setProperty('--level', String(Math.min(1, rms * 15)))
      if (rms > 0.002) tail = audio.sampleRate * 1.25
      if (tail <= 0) {
        lead.push(data)
        if (lead.length > Math.ceil((audio.sampleRate * 0.18) / data.length)) lead.shift()
        return
      }
      tail -= data.length
      waiting.push(...lead.splice(0), data)
      if (waiting.length * data.length > audio.sampleRate * 1.5) {
        abort('设备有点忙，试试点屏幕吧')
        return
      }
      void flush()
    }
  } catch (e) {
    const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
    abort(denied ? '没有麦克风权限，可以直接用手玩' : ready ? '语音已暂停' : '麦克风暂时不可用，可以用手玩')
  }
}
