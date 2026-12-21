// Bundle a no-install, touch-only version with every image, sound and font embedded.
import { build } from 'vite'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
const lite = process.argv.includes('--lite')
const output = lite ? 'dist/lite.html' : 'Bubu-English-offline.html'
const b64 = (bytes, type) => 'data:' + type + ';base64,' + Buffer.from(bytes).toString('base64')
const result = await build({
  mode: 'portable',
  build: { write: false, copyPublicDir: false },
  plugins: [
    {
      name: 'touch-only',
      load(id) {
        if (!lite && id.endsWith('/src/posters.css')) {
          const art = readdirSync('public/art')
            .filter((file) => file.endsWith('.webp'))
            .map(
              (file) =>
                '--img-' +
                basename(file, '.webp') +
                ':url(' +
                b64(readFileSync('public/art/' + file), 'image/webp') +
                ')',
            )
          return ':root{' + art.join(';') + '}'
        }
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
const css = stylesheet.source.toString()
const sounds = readdirSync('public/audio')
  .filter((f) => f.endsWith('.mp3') || f.endsWith('.data'))
  .map((f) => {
    const audio = b64(
      readFileSync('public/audio/' + f),
      f.endsWith('.mp3') ? 'audio/mpeg' : 'application/octet-stream',
    )
    return `<script type="text/plain" id="audio-${f}">${audio}</script>`
  })
  .join('\n')
const icon = b64(readFileSync('public/art/icon192.png'), 'image/png')
const title = ['Credits.txt', 'Fredoka.txt']
  .map((file) => readFileSync('public/licenses/' + file, 'utf8'))
  .join('\n')
  .replaceAll('-->', '--&gt;')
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
