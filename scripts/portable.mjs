// Bundle a no-install, touch-only version with every image, sound and font embedded.
import { build } from 'vite'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
const output = 'Bubu-English-offline.html'
const result = await build({
  mode: 'portable',
  build: { write: false, copyPublicDir: false },
  plugins: [
    {
      name: 'touch-only',
      load(id) {
        if (id.endsWith('/src/voice.ts'))
          return `
        export const stopMic=()=>{}, listen=()=>{}
        export const available=()=>false,active=()=>false`
      },
    },
  ],
})
const files = result.output
const entry = files.find((f) => f.type === 'chunk' && f.isEntry)
const stylesheet = files.find((f) => f.fileName.endsWith('.css'))
if (!entry || !stylesheet || entry.imports.length || entry.dynamicImports.length)
  throw Error('Expected a self-contained script and stylesheet')
const b64 = (bytes, type) => 'data:' + type + ';base64,' + Buffer.from(bytes).toString('base64')
const art = new Map()
const bodyStyles = stylesheet.source
  .toString()
  .replace(/url\((['"]?)\/(art|assets)\/([-\w.]+)\1\)/g, (_, q, folder, file) => {
    if (folder === 'art') {
      const token = '--img-' + file.replace('.webp', '')
      if (!art.has(token))
        art.set(token, 'url(' + b64(readFileSync('public/art/' + file), 'image/webp') + ')')
      return 'var(' + token + ')'
    }
    const font = files.find((f) => f.fileName === 'assets/' + file)
    if (!font) throw Error('Missing font ' + file)
    return 'url(' + b64(font.source, 'font/woff2') + ')'
  })
const css = ':root{' + Array.from(art, ([k, v]) => k + ':' + v).join(';') + '}' + bodyStyles
const sounds = readdirSync('public/audio')
  .filter((f) => f.endsWith('.mp3'))
  .map((f) => {
    const audio = b64(readFileSync('public/audio/' + f), 'audio/mpeg')
    return `<script type="text/plain" id="audio-${basename(f, '.mp3')}">${audio}</script>`
  })
  .join('\n')
const icon = b64(readFileSync('public/art/icon192.png'), 'image/png')
const title = readFileSync('public/licenses/Fredoka.txt', 'utf8').replaceAll('-->', '--&gt;')
const html = readFileSync('index.html', 'utf8')
  .replace(/^\s*<link [^>]+>/gm, '')
  .replace(
    '</head>',
    () => `<link rel="icon" href="${icon}"><style>${css}</style>\n<!-- ${title} -->\n</head>`,
  )
  .replace(
    /<script type="module" src="[^"]+"><\/script>/,
    () => sounds + `\n<script type="module">${entry.code.replaceAll('</script', '<\\/script')}</script>`,
  )
if (css.match(/url\(["']?\//) || html.includes('getUserMedia')) throw Error('Unexpected online dependency')
writeFileSync(output, html)
console.log('Created', output, Math.round(html.length / 1024), 'KiB')
