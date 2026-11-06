// A Vite / Rollup plugin (electron.vite.config.js) that lists the packages a bundle took code or styles from: the main
// process, the preload script and the renderer bundle their dependencies (package.json devDependencies), which then
// are not in the app's node_modules, and minified code loses their notices. Their licences go in the app's
// THIRD_PARTY_LICENSES.txt (scripts/build-licenses.mjs), which reads dist_electron/bundled/licenses/<name>-packages.json.
// Builds only (not the dev server).
const fs = require('fs')
const path = require('path')

const PACKAGE_DIR = /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//

const bundledPackagesPlugin = (name) => ({
    name: 'biomovies-bundled-packages',
    apply: 'build',
    buildEnd() {
        const packages = new Set()
        for(const id of this.getModuleIds()) {
            // virtual modules start with \0, and a module may carry a query (?commonjs-proxy, ?vue&type=style...)
            const file = id.replace(/^\0/, '').split('?')[0]
            const match = file.match(PACKAGE_DIR)
            if(match && fs.existsSync(path.join(match[1], 'package.json'))) packages.add(match[1])
        }
        const out = path.resolve(__dirname, '../dist_electron/bundled/licenses')
        fs.mkdirSync(out, { recursive: true })
        fs.writeFileSync(path.join(out, `${name}-packages.json`), JSON.stringify([...packages].sort(), null, 1))
    }
})

module.exports = { bundledPackagesPlugin }
