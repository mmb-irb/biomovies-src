// Electron side of the video export check (see run.js): opens bench.mjs in a hidden window, writes what it reports.
const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const fs = require('fs')

// CI runners and containers have no GPU: let Chromium fall back to SwiftShader for WebGL, to see whether WebGL2 works
// at all (the app itself does not set this)
app.commandLine.appendSwitch('enable-unsafe-swiftshader')

const outDir = process.env.OUT_DIR || path.join(__dirname, 'out')
app.whenReady().then(async () => {
    fs.mkdirSync(outDir, { recursive: true })
    const win = new BrowserWindow({ show: false, width: 800, height: 600, webPreferences: { preload: path.join(__dirname, 'preload.js') } })
    ipcMain.on('log', (e, line) => console.log(line))
    ipcMain.on('save', (e, { name, data }) => fs.writeFileSync(path.join(outDir, path.basename(name)), Buffer.from(data)))
    ipcMain.on('report', (e, report) => {
        report.electron = process.versions.electron
        report.chrome = process.versions.chrome
        report.platform = `${process.platform} ${process.arch}`
        fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(report, null, 2))
        fs.writeFileSync(path.join(outDir, 'summary.md'), toMarkdown(report))
        console.log(toMarkdown(report))
        // a failed check fails the CI job
        app.exit(report.error ? 1 : 0)
    })
    await win.loadFile(path.join(__dirname, 'index.html'))
})

const toMarkdown = (r) => {
    const lines = []
    lines.push(`## Video export check: ${r.platform}`)
    lines.push('')
    lines.push(`Electron ${r.electron} (Chrome ${r.chrome})`)
    lines.push('')
    lines.push(`**WebGL2 (Mol\\*):** ${r.webgl || 'not available'}`)
    lines.push('')
    lines.push('**Encoders** (hw = hardware, sw = software, - = none):')
    lines.push('')
    lines.push(`| Codec | ${r.sizes.join(' | ')} |`)
    lines.push(`|---|${r.sizes.map(() => '---').join('|')}|`)
    for(const row of r.codecs) lines.push(`| ${row.codec} | ${row.support.join(' | ')} |`)
    lines.push('')
    lines.push(`**What the export would use** (H.264, else VP9, else AV1): ${r.exportCodecs.map(e => `${e.size} ${e.codec || 'none'}`).join(', ')}`)
    lines.push('')
    lines.push('**Encoding speed** (100 synthetic frames, `Quality(\'high\')`, as useExport.js):')
    lines.push('')
    for(const s of r.speeds) lines.push(`- ${s.size}: ${s.error ? `failed: ${s.error}` : `${s.codec} (${s.mode}), ${s.fps} frames/s, ${s.megabytes} MB, ${s.readBack}`}`)
    if(r.gif) lines.push(`- GIF 800x450: ${r.gif}`)
    if(r.error) {
        lines.push('')
        lines.push(`**Error:** ${r.error}`)
    }
    lines.push('')
    return lines.join('\n')
}
