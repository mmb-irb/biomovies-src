// Video export check (enhancements roadmap item 10): which video encoders the app's Electron offers on this machine,
// whether WebGL2 works (Mol* needs it), and how fast Mediabunny encodes, with the same libraries and choices as
// src/modules/videos/useExport.js. A small Electron page, not the app. Used by .github/workflows/export-codecs.yaml
// on GitHub's Linux and Windows runners; also runs locally:
//
//   node scripts/export-codecs/run.js            (Linux without a screen: start Xvfb and set DISPLAY first)
//
// Results in OUT_DIR (default scripts/export-codecs/out): summary.md, results.json and the encoded MP4s.
const { spawn } = require('child_process')
const path = require('path')

const electron = require('electron')
const args = [path.join(__dirname, 'main.js')]
// on Linux the unpacked electron from npm has no setuid sandbox helper
if(process.platform === 'linux') args.unshift('--no-sandbox')

const env = { ...process.env }
// set by some tools (and Claude Code): would make electron run as plain node
delete env.ELECTRON_RUN_AS_NODE
env.OUT_DIR = env.OUT_DIR || path.join(__dirname, 'out')

const child = spawn(electron, args, { env, stdio: 'inherit' })
// never hang a CI job: 5 minutes at most
const timer = setTimeout(() => {
    console.error('export-codecs: no result after 5 minutes, stopping')
    child.kill('SIGKILL')
    process.exit(1)
}, 5 * 60 * 1000)
child.on('exit', (code) => {
    clearTimeout(timer)
    process.exit(code || 0)
})
