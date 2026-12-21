// A static server for the production game. Only whitelisted files in dist are served.
import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { extname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
const dir = fileURLToPath(new URL('dist/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.data': 'application/octet-stream',
}
const files = new Set(
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name)),
)
createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end()
  let path = (req.url || '').split('?')[0]
  if (path === '/') path = '/index.html'
  if (!/^\/[a-zA-Z0-9_./-]+$/.test(path) || path.includes('..')) return res.writeHead(404).end()
  const file = join(dir, path)
  const ext = extname(file)
  if (!files.has(file) || !types[ext]) return res.writeHead(404).end()
  let data
  try {
    data = readFileSync(file)
  } catch {
    return res.writeHead(404).end()
  }
  res.setHeader('Content-Type', types[ext])
  res.setHeader(
    'Cache-Control',
    path.startsWith('/assets/') ? 'private, max-age=31536000, immutable' : 'no-cache',
  )
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()')
  res.setHeader('Vary', 'Accept-Encoding')
  if (
    /gzip/.test(req.headers['accept-encoding'] || '') &&
    ['.js', '.css', '.html', '.wasm'].includes(ext)
  ) {
    data = gzipSync(data, { level: 4 })
    res.setHeader('Content-Encoding', 'gzip')
  }
  res.setHeader('Content-Length', data.byteLength)
  res.end(req.method === 'HEAD' ? undefined : data)
}).listen(Number(process.env.PORT || 3000), '0.0.0.0', () =>
  console.log('Bubu English ready on', process.env.PORT || 3000),
)
