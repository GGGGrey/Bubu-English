// release is provided by offline.mjs. Keep all reads and cleanup within this installation.
const root = new URL(self.registration.scope)
const prefix = 'bubu-english:' + root.pathname + ':'
const key = prefix + release.version
const resolve = (path) => new URL(path, root).href
const core = release.core.map(resolve)
const resources = new Set([...core, ...release.optional.map(resolve)])
const index = resolve('index.html')

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key)
      // A missing icon or audio clip must not make the illustrated game unavailable offline.
      await cache.add(new Request(index, { cache: 'no-cache' }))
      const queue = core.filter((url) => url !== index)
      async function warm() {
        while (queue.length) {
          const url = queue.shift()
          try {
            await cache.add(url)
          } catch {
            // The fetch handler can fill in a missed clip when it is played.
          }
        }
      }
      await Promise.all([warm(), warm(), warm()])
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
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  if (request.mode === 'navigate') url.search = ''
  const path = url.href === root.href ? index : url.href
  if (!resources.has(path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(key)
      const hit = request.cache !== 'reload' && (await cache.match(path))
      if (hit) return hit
      const response = await fetch(request)
      if (
        response.ok &&
        !response.redirected &&
        (path.endsWith('.html') || !response.headers.get('content-type')?.startsWith('text/html'))
      ) {
        try {
          await cache.put(path, response.clone())
        } catch {
          /* Storage exhaustion must not prevent online play. */
        }
      }
      return response
    })(),
  )
})
