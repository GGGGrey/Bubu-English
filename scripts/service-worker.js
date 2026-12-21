// release is provided by offline.mjs. Keep all reads and cleanup within this installation.
const root = new URL(self.registration.scope)
const prefix = 'bubu-english:' + root.pathname + ':'
const key = prefix + release.version
const resolve = (path) => new URL(path, root).href
const core = release.core.map(resolve)
const pictures = release.optional.filter((name) => name.endsWith('.webp')).map(resolve)
const resources = new Set([...core, ...release.optional.map(resolve)])
const index = resolve('index.html')
const play = resolve('play.html')

async function save(cache, path, response) {
  if (
    !response.ok ||
    response.redirected ||
    (!path.endsWith('.html') && response.headers.get('content-type')?.startsWith('text/html'))
  )
    return false
  const expected = release.hashes[path.slice(root.href.length)]
  if (expected) {
    const data = await response.clone().arrayBuffer()
    const hash = await crypto.subtle.digest('SHA-256', data)
    if (btoa(String.fromCharCode(...new Uint8Array(hash))) !== expected) return false
  }
  await cache.put(path, response)
  return true
}

// Limit slow transfers so they can be retried without restarting the application.
async function download(cache, path, url = path) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 18000)
  try {
    const res = await fetch(url, { cache: 'no-cache', signal: controller.signal })
    return await save(cache, path, res)
  } catch {
    return false
  } finally {
    clearTimeout(timeout)
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // A stalled recording must not keep the old installation active.
      const cache = await caches.open(key)
      if (!(await download(cache, index)) && !(await download(cache, index, play))) {
        await caches.delete(key)
        throw Error('No matching game document available')
      }
      await self.skipWaiting()
    })(),
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        const oldRootCache = root.pathname === '/' && /^bubu-v1-[a-f0-9]{12}$/.test(name)
        if ((name.startsWith(prefix) && name !== key) || oldRootCache) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})

let task
let mode = ''
const observers = new Set()
async function inventory(cache) {
  const stored = new Set((await cache.keys()).map((req) => req.url))
  const urls = mode === 'pictures' ? pictures : core
  const count = (group) => group.filter((url) => stored.has(url)).length
  return {
    missing: urls.filter((url) => !stored.has(url)),
    status: {
      type: 'bubu-progress',
      mode,
      core: count(core),
      total: core.length,
      pictures: count(pictures),
      images: pictures.length,
    },
  }
}
function tell(status) {
  for (const client of observers) client.postMessage(status)
}
async function prepare(cache) {
  const { missing, status } = await inventory(cache)
  tell(status)
  let failures = 0
  async function warm() {
    while (missing.length && failures < 4 && navigator.onLine !== false) {
      const url = missing.shift()
      if (await download(cache, url)) {
        status[mode]++
        tell(status)
      } else failures++
    }
  }
  await Promise.all([warm(), warm(), warm()])
}
async function handle(client, request) {
  const cache = await caches.open(key)
  if (request === 'status') {
    if (task) observers.add(client)
    client.postMessage((await inventory(cache)).status)
    return
  }
  observers.add(client)
  if (!task) {
    mode = request
    task = prepare(cache).finally(async () => {
      mode = ''
      try {
        tell((await inventory(cache)).status)
      } finally {
        observers.clear()
        task = undefined
      }
    })
  } else client.postMessage((await inventory(cache)).status)
  await task
}
self.addEventListener('message', (event) => {
  const request = event.data?.prepare
  if (!event.source?.url?.startsWith(root.href) || !['core', 'pictures', 'status'].includes(request)) return
  event.waitUntil(
    handle(event.source, request).catch(() => event.source.postMessage({ type: 'bubu-storage-error' })),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  if (request.mode === 'navigate') url.search = ''
  const path = url.href === root.href || url.href === play ? index : url.href
  if (!resources.has(path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(key).catch(() => null)
      const hit = request.cache !== 'reload' && cache && (await cache.match(path).catch(() => null))
      if (hit) return hit
      const response = await fetch(request)
      if (cache) {
        // Keep foreground play available even when Safari has run out of storage.
        try {
          await save(cache, path, response.clone())
        } catch {
          /* Continue online. */
        }
      }
      return response
    })(),
  )
})
