// Builds biomovies' MCP helper (src/mcp/biomovies-mcp.js, roadmap item 9) into one file, with the MCP library in it:
// dist_electron/bundled/mcp/biomovies-mcp.cjs, which the app ships in its resources (package.json build.extraResources)
// and Claude Code runs with the app's binary as node (main-process/claudeCode.js). Run by the build and serve scripts.
// The packages bundled in it (development dependencies, not in the app's node_modules) are listed in
// dist_electron/bundled/licenses/mcp-packages.json, for their licences (scripts/build-licenses.mjs).
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
// the repo's folder as a path on every system (a URL's path is /D:/... on Windows)
const root = fileURLToPath(new URL('..', import.meta.url))

const result = await build({
    entryPoints: [path.join(root, 'src/mcp/biomovies-mcp.js')],
    outfile: path.join(root, 'dist_electron/bundled/mcp/biomovies-mcp.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    define: { __BIOMOVIES_VERSION__: JSON.stringify(version) },
    legalComments: 'none',
    metafile: true,
    logLevel: 'warning'
})

// the folder of each package an input file belongs to (the innermost node_modules/<name> or node_modules/@scope/name)
const packages = new Set()
for(const input of Object.keys(result.metafile.inputs)) {
    const match = input.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//)
    if(match) packages.add(path.resolve(root, match[1]))
}
mkdirSync(path.join(root, 'dist_electron/bundled/licenses'), { recursive: true })
writeFileSync(path.join(root, 'dist_electron/bundled/licenses/mcp-packages.json'), JSON.stringify([...packages].sort(), null, 1))
