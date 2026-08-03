const { resolve } = require('path')
const { defineConfig } = require('electron-vite')
const vue = require('@vitejs/plugin-vue')
const commonjs = require('@rollup/plugin-commonjs')

module.exports = defineConfig({
  main: {
    plugins: [commonjs({ transformMixedEsModules: true })],
    build: {
      outDir: 'dist_electron/bundled/main',
      lib: {
        entry: resolve(__dirname, 'src/background.js')
      }
    }
  },
  preload: {
    plugins: [commonjs({ transformMixedEsModules: true })],
    build: {
      outDir: 'dist_electron/bundled/preload',
      lib: {
        entry: resolve(__dirname, 'public/preload.js')
      }
    }
  },
  renderer: {
    root: resolve(__dirname),
    plugins: [vue()],
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src')
      },
      extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue']
    },
    server: {
      headers: {
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cross-Origin-Opener-Policy': 'same-origin'
      }
    },
    build: {
      outDir: 'dist_electron/bundled/renderer',
      rollupOptions: {
        input: resolve(__dirname, 'index.html')
      }
    }
  }
})
