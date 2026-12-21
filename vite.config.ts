import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: mode === 'portable' ? '/' : './',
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
                  () => `<script type="module">${entry.code.replaceAll('</script', '<\\/script')}</script>`,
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
}))
