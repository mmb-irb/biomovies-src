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
      },
      // Anthropic's SDK (main-process/assistantAnthropic.js) loaded from node_modules at run time, not bundled: rollup
      // cannot read the named exports of one of its CommonJS dependencies (standardwebhooks); a run-time dependency
      rollupOptions: {
        external: ['@anthropic-ai/sdk', /^@anthropic-ai\/sdk\//]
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
    // Mol* served unbundled (its own files, in the order the app imports them, as the built app has them): pre-bundled,
    // Mol*'s circular imports came out in a wrong order whenever the app imported a Mol* module it had not before (one
    // more entry point re-splits it: 2026-11-06, mol-plugin/config), and the editor was blank ("Cannot read properties
    // of undefined (reading 'Provider')", mmcif.js using ModelSymmetry before it was defined)
    optimizeDeps: {
      entries: ['index.html', 'src/**/*.vue', 'src/**/*.js'],
      exclude: ['molstar'],
      // what Mol* imports from other packages still pre-bundled, as Mol* resolves them (`molstar > `: its own rxjs is 7,
      // the project's is ESLint's 6): mutative's file is CommonJS (imported by path), the others fewer requests
      include: ['molstar > mutative/dist/index.js', 'molstar > rxjs', 'molstar > rxjs/operators', 'molstar > immutable', 'molstar > tslib']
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
