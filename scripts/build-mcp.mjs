// Builds biomovies' MCP helper (src/mcp/biomovies-mcp.js, roadmap item 9) into one file, with the MCP library in it:
// dist_electron/bundled/mcp/biomovies-mcp.cjs, which the app ships in its resources (package.json build.extraResources)
// and Claude Code runs with the app's binary as node (main-process/claudeCode.js). Run by the build and serve scripts.
import { build } from 'esbuild'
import { readFileSync } from 'fs'

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

await build({
    entryPoints: [new URL('../src/mcp/biomovies-mcp.js', import.meta.url).pathname],
    outfile: new URL('../dist_electron/bundled/mcp/biomovies-mcp.cjs', import.meta.url).pathname,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    define: { __BIOMOVIES_VERSION__: JSON.stringify(version) },
    legalComments: 'none',
    logLevel: 'warning'
})
