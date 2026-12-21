import type { Scene } from './store'

// A scene is playable from the inline artwork alone. Upgrade each shared layer only
// after validating the entire response so a failed CSS image can't replace the poster.
const ready = new Set<string>()
const loading = new Map<string, AbortController>()
let scene: Scene | undefined

async function upgrade(name: string, job: AbortController, retry = false) {
  const { signal } = job
  let blob = ''
  try {
    const response = await fetch('./art/' + name + '.webp', {
      signal,
      cache: retry ? 'reload' : 'default',
    })
    if (
      !response.ok ||
      response.redirected ||
      !response.headers.get('content-type')?.startsWith('image/webp')
    )
      throw Error('Image unavailable')
    blob = URL.createObjectURL(await response.blob())
    const image = new Image()
    image.src = blob
    await image.decode()
    if (signal.aborted) return
    if (!image.naturalWidth) throw Error('Empty image')
    document.documentElement.style.setProperty('--img-' + name, 'url("' + blob + '")')
    ready.add(name)
    // One URL per layer for the lifetime of this document. Rotation and replay reuse it.
    blob = ''
  } catch {
    if (!signal.aborted && !retry && navigator.onLine) {
      const timer = window.setTimeout(() => void upgrade(name, job, true), 2500)
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
      return
    }
  } finally {
    if (blob) URL.revokeObjectURL(blob)
  }
  if (loading.get(name) === job) loading.delete(name)
}

function refresh() {
  // Match both breakpoints in map.css and magic.css, including a square viewport.
  const needed =
    scene === 'map'
      ? [matchMedia('(max-aspect-ratio: 999/1000)').matches ? 'tall' : 'map']
      : scene === 'magic'
        ? [matchMedia('(max-aspect-ratio: 1/1)').matches ? 'castle-tall' : 'castle']
        : ['snow', 'jeep', 'penguins']
  for (const [name, job] of loading) {
    if (needed.includes(name)) continue
    job.abort()
    loading.delete(name)
  }
  for (const name of needed) {
    if (ready.has(name) || loading.has(name)) continue
    const job = new AbortController()
    loading.set(name, job)
    void upgrade(name, job)
  }
}

export function showIllustrations(next: Scene) {
  if (!scene) {
    window.addEventListener('online', refresh)
    window.addEventListener('resize', refresh)
  }
  scene = next
  refresh()
}
