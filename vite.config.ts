import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // Project Pages lives in a subdirectory. The standalone bundler inlines root-relative assets.
  base: mode === 'portable' ? '/' : './',
  build: { target: ['es2022', 'safari16'], assetsInlineLimit: 0 },
  optimizeDeps: { exclude: ['@sherpaw/kws'] },
}))
