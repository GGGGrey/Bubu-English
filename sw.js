const release = {"version":"c3c61fdd9cab57c5","core":["art/icon192.png","art/icon512.png","audio/beautiful.mp3","audio/blue-zh.mp3","audio/blue.mp3","audio/castle-zh.mp3","audio/dog-zh.mp3","audio/dog.mp3","audio/find-blue.mp3","audio/find-red.mp3","audio/find-yellow.mp3","audio/go-home-zh.mp3","audio/go-story-zh.mp3","audio/go-zh.mp3","audio/go.mp3","audio/helloThere.mp3","audio/make-blue-zh.mp3","audio/make-red-zh.mp3","audio/make-yellow-zh.mp3","audio/map-zh.mp3","audio/paint-zh.mp3","audio/paint.mp3","audio/penguin-zh.mp3","audio/penguin.mp3","audio/rabbit-zh.mp3","audio/rabbit.mp3","audio/ready-zh.mp3","audio/ready.mp3","audio/red-zh.mp3","audio/red.mp3","audio/saved-zh.mp3","audio/saved.mp3","audio/sing-zh.mp3","audio/sing.mp3","audio/stop-zh.mp3","audio/stop.mp3","audio/strawberry-zh.mp3","audio/strawberry.mp3","audio/thank.mp3","audio/water-zh.mp3","audio/water.mp3","audio/yellow-zh.mp3","audio/yellow.mp3","audio/your-turn-zh.mp3","audio/your-turn.mp3","index.html","manifest.webmanifest"],"optional":["art/castle-tall.webp","art/castle.webp","art/jeep.webp","art/map.webp","art/penguins.webp","art/snow.webp","art/tall.webp","assets/dist-BaEOnFtP.js","assets/kws-BEP1Bb78.wasm","assets/worker-entry-DFOmF6FD.js","lite.html","voice/english.data","voice/english.json","voice/input.js"]}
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
