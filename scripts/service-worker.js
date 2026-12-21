// release is provided by offline.mjs. Keep all reads and cleanup within this installation.
const root = new URL(self.registration.scope)
const prefix = 'bubu-english:' + root.pathname + ':'
const key = prefix + release.version
const resolve = (path) => new URL(path, root).href
const core = release.core.map(resolve)
const pictures = release.optional.filter((name) => name.endsWith('.webp')).map(resolve)
const resources = new Set([...core, ...release.optional.map(resolve)])
const index = resolve('index.html')
const tablet = resolve('ipad.html')
const tabletPaths = new Map(
  [tablet, resolve('kids.html'), resolve('sing.html')].map((url) => [new URL(url).pathname, url]),
)
const tabletCore = [tablet, ...core.filter((path) => !path.startsWith(resolve('audio/')))]
const clips = new Map(
  Object.entries(release.clips).map(([name, [pack, start, end, version]]) => [
    resolve('audio/' + name + '.mp3') + '?v=' + encodeURIComponent(version),
    [resolve('audio/' + pack + '.data'), start, end],
  ]),
)
const shortcuts = new Set([root.href, ...release.aliases.map(resolve)])
const audio = new Map()
const canonical = new Map()
for (const name of release.core.filter((path) => path.startsWith('audio/'))) {
  const path = resolve(name)
  const versioned = path + '?v=' + encodeURIComponent(release.hashes[name].slice(0, 12))
  audio.set(path, versioned)
  canonical.set(versioned, path)
}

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
async function download(cache, path, url = audio.get(path) || path, retry = false) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 18000)
  try {
    // The tablet page just arrived in Safari. Reuse that response if possible.
    const res = await fetch(url, {
      cache: retry ? 'reload' : path === tablet ? 'force-cache' : 'no-cache',
      signal: controller.signal,
    })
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
      let ready = await download(cache, index)
      for (const alias of release.aliases) {
        if (ready) break
        ready = await download(cache, index, resolve(alias))
      }
      if (!ready) {
        await caches.delete(key)
        throw Error('No matching game document available')
      }
      // Chromium can notify an open tab before the activate handler even runs.
      // Finish copying before handover. The old worker keeps serving the old cache.
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== key) await migrate(name).catch(() => {})
      }
      await self.skipWaiting()
    })(),
  )
})
// Carry over unchanged tablet pages and art after checking their hashes. Tabs opened
// before 2.1 use fixed byte offsets and request packs without a version. Keep their
// original cached bytes separately for this update only, with no network transfer.
const previousPack = (url) => url + '?legacy=2.0'
async function migrate(name) {
  const previous = await caches.open(name)
  const current = await caches.open(key)
  for (const request of await previous.keys()) {
    const url = request.url
    if (!resources.has(url)) continue
    if (url === tablet || url.endsWith('.webp') || audio.has(url)) {
      const cached = await previous.match(request)
      if (!cached) continue
      if (url.endsWith('.data') && cached.url === url) await current.put(previousPack(url), cached)
      else await save(current, url, cached)
    }
  }
}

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
  // The embedded game already contains every recording. Don't fetch them twice.
  const required = stored.has(tablet) ? tabletCore : core
  const urls = mode === 'pictures' ? pictures : required
  const count = (group) => group.filter((url) => stored.has(url)).length
  return {
    missing: urls.filter((url) => !stored.has(url)),
    status: {
      type: 'bubu-progress',
      edition: release.edition,
      mode,
      core: count(required),
      total: required.length,
      pictures: count(pictures),
      images: pictures.length,
    },
  }
}
function tell(status) {
  for (const client of observers) client.postMessage(status)
}
async function prepare(cache, tabletSource) {
  if (mode === 'core' && tabletSource && !(await cache.match(tablet))) {
    // Reuse the actual URL just opened, even when an older ipad.html is still
    // in the HTTP cache. Reject mismatched bytes and request a fresh copy.
    if (!(await download(cache, tablet, tabletSource)))
      await download(cache, tablet, tablet + '?v=' + release.version)
  }
  const { missing, status } = await inventory(cache)
  tell(status)
  const failed = []
  async function warm(retry = false) {
    while (missing.length && failed.length < 4 && navigator.onLine !== false) {
      const url = missing.shift()
      if (await download(cache, url, undefined, retry)) {
        status[mode]++
        tell(status)
      } else if (!retry) failed.push(url)
    }
  }
  await Promise.all([warm(), warm(), warm()])
  // A single failed transfer can strand an otherwise complete install. Retry
  // just the misses once, bypassing the HTTP cache but never the digest check.
  // Leave sustained failures to the existing manual resume control.
  if (!missing.length && failed.length && failed.length < 4 && navigator.onLine !== false) {
    missing.push(...failed)
    await warm(true)
  }
}
async function handle(client, request) {
  const cache = await caches.open(key)
  if (request === 'status') {
    if (task) observers.add(client)
    client.postMessage((await inventory(cache)).status)
    return
  }
  const fromTablet = request === 'core' && tabletPaths.has(new URL(client.url).pathname)
  // A tab left open on the old homepage can start a regular install during
  // controllerchange. Also finish the tablet installation in that case.
  if (task && fromTablet) {
    await task
    if (await cache.match(tablet)) {
      client.postMessage((await inventory(cache)).status)
      return
    }
  }
  observers.add(client)
  if (!task) {
    mode = request
    const source = fromTablet && tabletPaths.get(new URL(client.url).pathname)
    task = prepare(cache, source).finally(async () => {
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
// Serve one ordinary audio/mpeg response from an already verified local
// archive. A live request never waits for a whole archive to download.
async function spokenClip(request, [pack, start, end]) {
  if (request.cache !== 'reload') {
    try {
      const archived = await caches.match(pack, { cacheName: key })
      if (archived) {
        const clip = (await archived.blob()).slice(start, end, 'audio/mpeg')
        if (clip.size === end - start) return new Response(clip)
      }
    } catch {
      /* Online playback is independent of browser storage. */
    }
  }
  return fetch(request)
}
self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return
  // Some WebKit and Chromium navigation requests carry the fragment. The
  // in-page scene switch (#map) shares the same offline document.
  if (request.mode === 'navigate') {
    url.search = ''
    url.hash = ''
  }
  const clip = clips.get(url.href)
  if (clip) {
    event.respondWith(spokenClip(request, clip))
    return
  }
  const path =
    tabletPaths.get(url.pathname) === url.href
      ? tablet
      : shortcuts.has(url.href)
        ? index
        : canonical.get(url.href) || url.href
  if (!resources.has(path)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(key).catch(() => null)
      if (
        request.mode === 'navigate' &&
        (path === index || path === tablet) &&
        request.cache !== 'reload'
      ) {
        const bundled = cache && (await cache.match(tablet).catch(() => null))
        if (bundled) return bundled
      }
      if (!url.search && audio.has(path) && path.endsWith('.data') && request.mode !== 'navigate') {
        // Only 2.0 asks for a pack without a version. An old, partially downloaded
        // installation must never slice a new recording with the old byte index.
        const previous = cache && (await cache.match(previousPack(path)).catch(() => null))
        return previous || new Response(null, { status: 409, statusText: 'Reload to update recordings' })
      }
      const hit = request.cache !== 'reload' && cache && (await cache.match(path).catch(() => null))
      if (hit) return hit
      const response = await fetch(request).catch(async (error) => {
        // A tablet opening an old home-screen bookmark may have only the regular
        // offline installation. It can still play the identical local recordings.
        if (cache && (path === tablet || path === index)) {
          const original = (await cache.match(tablet)) || (await cache.match(index))
          if (original) return original
        }
        throw error
      })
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
