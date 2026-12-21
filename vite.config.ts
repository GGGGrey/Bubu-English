import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { defineConfig } from 'vite'

// Missing bilingual takes must fail the build instead of leaving a silent button.
function checkDialogue() {
  const lines: Record<string, string[]> = JSON.parse(readFileSync('src/lines.json', 'utf8'))
  const offsets: Record<string, [string, number, number]> = JSON.parse(
    readFileSync('src/tracks.json', 'utf8'),
  )
  const lengths = new Map<string, number>()
  for (const [key, [, , group]] of Object.entries(lines)) {
    for (const id of [key, key + '-zh']) {
      const [pack, start, end] = offsets[id] ?? []
      if (
        pack !== group ||
        start !== (lengths.get(group) ?? 0) ||
        !Number.isSafeInteger(end) ||
        end <= start
      )
        throw Error('Repack dialogue for ' + id + ' with scripts/dialogue.mjs')
      lengths.set(group, end)
    }
  }
  for (const [group, size] of lengths) {
    if (statSync('public/audio/' + group + '.data').size !== size)
      throw Error('Audio pack does not match the clip index for ' + group)
  }
}

// The byte ranges in tracks.json are specific to one edition of each recording.
function audioHashes() {
  return Object.fromEntries(
    readdirSync('public/audio')
      .filter((file) => /\.(mp3|data)$/.test(file))
      .map((file) => [
        file,
        createHash('sha256')
          .update(readFileSync('public/audio/' + file))
          .digest('base64'),
      ]),
  )
}

export default defineConfig(({ mode, command }) => {
  if (command === 'build') checkDialogue()
  return {
    base: mode === 'portable' ? '/' : './',
    define: { __AUDIO_HASHES__: JSON.stringify(mode === 'production' ? audioHashes() : {}) },
    build: {
      target: ['es2022', 'safari16'],
      assetsInlineLimit: 0,
      // Resolve optional speech imports relative to the final HTML document.
      rolldownOptions: { output: { entryFileNames: '[name]-[hash].js' } },
    },
    optimizeDeps: { exclude: ['@sherpaw/kws'] },
    plugins:
      mode === 'portable'
        ? []
        : [
            {
              name: 'inline-game',
              apply: 'build',
              enforce: 'post',
              generateBundle: {
                order: 'post',
                handler(_, bundle) {
                  const page = bundle['index.html']
                  if (page?.type !== 'asset') throw Error('Missing game document')
                  let html = page.source.toString()
                  const entry = Object.values(bundle).find((f) => f.type === 'chunk' && f.isEntry)
                  const css = Object.values(bundle).find((f) => f.fileName.endsWith('.css'))
                  if (entry?.type !== 'chunk' || entry.imports.length || css?.type !== 'asset')
                    throw Error('Expected a single entry script and stylesheet')
                  if (!html.includes('./' + entry.fileName) || !html.includes('./' + css.fileName))
                    throw Error('Unexpected Vite entry paths')
                  if (entry.code.includes('__VITE_PRELOAD__')) throw Error('Unresolved lazy import')
                  const styles = css.source.toString()
                  if (/url\(['"]?(?!data:)[./]/.test(styles)) throw Error('External first-paint asset')
                  html = html.replace(
                    /<script type="module" [^>]*src="[^"]+"><\/script>/,
                    () =>
                      `<script type="module">${entry.code.replaceAll('</script', '<\\/script')}</script>`,
                  )
                  html = html.replace(/<link rel="stylesheet" [^>]+>/, () => `<style>${styles}</style>`)
                  if (html.includes('./' + entry.fileName) || html.includes('./' + css.fileName))
                    throw Error('Failed to inline the game')
                  page.source = html
                  delete bundle[entry.fileName]
                  delete bundle[css.fileName]
                },
              },
            },
          ],
  }
})
