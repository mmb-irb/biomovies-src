const { resolve } = require('path')
const { defineConfig } = require('electron-vite')
const vue = require('@vitejs/plugin-vue')
const commonjs = require('@rollup/plugin-commonjs')
// the packages each bundle takes code from, for the app's third-party licences (scripts/build-licenses.mjs)
const { bundledPackagesPlugin } = require('./scripts/bundled-packages.cjs')

module.exports = defineConfig({
  main: {
    plugins: [commonjs({ transformMixedEsModules: true }), bundledPackagesPlugin('main')],
    build: {
      outDir: 'dist_electron/bundled/main',
      lib: {
        entry: resolve(__dirname, 'src/background.js')
      }
    }
  },
  preload: {
    plugins: [commonjs({ transformMixedEsModules: true }), bundledPackagesPlugin('preload')],
    build: {
      outDir: 'dist_electron/bundled/preload',
      lib: {
        entry: resolve(__dirname, 'public/preload.js')
      }
    }
  },
  renderer: {
    root: resolve(__dirname),
    // No hoisted static nodes: Vue 3.2 keeps the element a hoisted node was last mounted as, and through it (its
    // parent elements' listeners) the components of a closed project and everything their closures hold: the closed
    // project's Mol* stage, gigabytes with a big trajectory, until the next project opened.
    plugins: [vue({ template: { compilerOptions: { hoistStatic: false } } }), bundledPackagesPlugin('renderer')],
    // the dev server pre-bundles the dependencies of every source file when it starts: one it found later (a Mol*
    // module imported by a component loaded on demand, e.g. the sequence strip) made it reload the page, and the
    // editor came back without its project ("Could not read file undefined")
    optimizeDeps: {
      entries: ['index.html', 'src/**/*.vue', 'src/**/*.js']
    },
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src')
      },
      extensions: ['.mjs', '.js', '.ts', '.jsx', '.tsx', '.json', '.vue']
    },
    build: {
      outDir: 'dist_electron/bundled/renderer',
      rollupOptions: {
        input: resolve(__dirname, 'index.html')
      }
    }
  }
})
