// The offline manual (Help > Offline Documentation saves public/manual.pdf): the docs repo's pages in one PDF.
// A copy goes into the docs (source/_static/biomovies-manual.pdf), which Read the Docs serves with them (the website's
// PDF button and the Introduction link to it). Sphinx builds them as one page (its singlehtml builder, from docs/source/manual.rst: every page but the release
// notes, which are read from GitHub), and this repo's Electron prints it to PDF (A4, page numbers; the print styles
// are in the docs' theme_overrides.css). Sphinx runs in a Python environment of its own, made on first use in
// node_modules/.cache/docs-venv (needs python3). Run it when the docs change:
//   node scripts/docs-manual.mjs [docs folder] [pdf]   (defaults: ../docs/docs, public/manual.pdf)

import { execFileSync, spawnSync } from 'child_process'
import { copyFileSync, existsSync, mkdtempSync, writeFileSync, statSync } from 'fs'
import { createRequire } from 'module'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'

const root = fileURLToPath(new URL('..', import.meta.url))
const require = createRequire(import.meta.url)
const docs = path.resolve(process.argv[2] || path.join(root, '../docs/docs'))
const pdf = path.resolve(process.argv[3] || path.join(root, 'public/manual.pdf'))
const isWin = process.platform === 'win32'

// Sphinx, in its own environment
const venv = path.join(root, 'node_modules/.cache/docs-venv')
const bin = (name) => path.join(venv, isWin ? 'Scripts' : 'bin', isWin ? `${name}.exe` : name)
if(!existsSync(bin('sphinx-build'))) {
    console.log(`making a Python environment for Sphinx in ${venv}`)
    execFileSync(isWin ? 'python' : 'python3', ['-m', 'venv', venv], { stdio: 'inherit' })
    execFileSync(bin('pip'), ['install', '-q', 'sphinx', '-r', path.join(docs, 'requirements.txt')], { stdio: 'inherit' })
}
const html = mkdtempSync(path.join(os.tmpdir(), 'biomovies-manual-'))
console.log('building the pages as one')
const built = spawnSync(bin('sphinx-build'), ['-q', '-b', 'singlehtml', '-D', 'master_doc=manual', path.join(docs, 'source'), html], { encoding: 'utf8' })
if(built.status !== 0) throw new Error(`sphinx-build failed:\n${built.stderr}`)
const page = path.join(html, 'manual.html')
if(!existsSync(page)) throw new Error(`no ${page}`)

// printed by Electron (a window never shown)
const main = path.join(html, 'print-main.cjs')
writeFileSync(main, `
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
app.whenReady().then(async () => {
    const win = new BrowserWindow({ show: false, width: 1100, height: 1400 })
    await win.loadFile(${JSON.stringify(page)})
    await new Promise(resolve => setTimeout(resolve, 2000))
    const data = await win.webContents.printToPDF({
        pageSize: 'A4', printBackground: true,
        margins: { top: 0.6, bottom: 0.7, left: 0.6, right: 0.6 },
        displayHeaderFooter: true,
        headerTemplate: '<div></div>',
        footerTemplate: '<div style="font-size:8px; width:100%; text-align:center; color:#888;"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'
    })
    fs.writeFileSync(${JSON.stringify(pdf)}, data)
    app.quit()
})
`)
console.log('printing')
const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE
const printed = spawnSync(require('electron'), [main], { env, encoding: 'utf8', timeout: 120000 })
if(printed.status !== 0) throw new Error(`printing failed:\n${printed.stderr}`)
console.log(`${pdf}: ${(statSync(pdf).size / 1e6).toFixed(1)} MB`)
const published = path.join(docs, 'source/_static/biomovies-manual.pdf')
copyFileSync(pdf, published)
console.log(`copied to ${published}`)
