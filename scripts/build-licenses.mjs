// Writes dist_electron/bundled/licenses/THIRD_PARTY_LICENSES.txt: the licence of everything biomovies ships that is not
// its own, as their licences ask (a copy of the copyright notice and licence with every copy). Shipped in the app's
// resources (package.json build.extraResources: Resources/licenses/), next to biomovies' own licence (GPL-3.0) and
// Electron's and Chromium's, and opened by Help > Third-Party Licenses (main-process/licenses.js). Run by the build
// scripts, after electron-vite build and build-mcp.mjs.
//
// What is listed: every package of the production dependency tree (package.json dependencies: what the main process
// loads at run time, which electron-builder puts in the app's node_modules), the packages bundled in the main process,
// the preload script and the renderer (dist_electron/bundled/licenses/{main,preload,renderer}-packages.json, from
// scripts/bundled-packages.cjs) and in the assistants' helper (mcp-packages.json, from build-mcp.mjs), and the fonts of
// src/fonts (their copyright from the font file; the SIL Open Font License text from Font Awesome's licence file, which
// carries it).
import { execSync } from 'child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = path.join(root, 'dist_electron/bundled/licenses')
const own = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

// the folders of the production dependency tree (npm exits with an error on an extraneous or invalid package, its
// output is still the tree)
const productionTree = () => {
    let text
    try {
        text = execSync('npm ls --omit=dev --all --parseable', { cwd: root, maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
    } catch(e) {
        text = e.stdout?.toString() || ''
    }
    return text.split('\n').filter(line => line.includes(`${path.sep}node_modules${path.sep}`))
}

// the packages the bundles took code from
const BUNDLES = { main: 'electron-vite build', preload: 'electron-vite build', renderer: 'electron-vite build', mcp: 'npm run build:mcp' }
const bundledPackages = () => Object.entries(BUNDLES).flatMap(([name, command]) => {
    const file = path.join(out, `${name}-packages.json`)
    if(!existsSync(file)) throw new Error(`${name}-packages.json is missing: run "${command}" first`)
    return JSON.parse(readFileSync(file, 'utf8'))
})

const LICENSE_FILE = /^(licen[cs]e|copying|notice)([-._].*)?$/i

const describe = (dir) => {
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
    const license = typeof pkg.license === 'string' ? pkg.license
        : pkg.license?.type || (pkg.licenses || []).map(l => l.type || l).join(' OR ') || 'not stated'
    const author = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name
    const repository = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
    const texts = readdirSync(dir).filter(name => LICENSE_FILE.test(name)).sort()
        .map(name => readFileSync(path.join(dir, name), 'utf8').trim())
    return { name: pkg.name, version: pkg.version, license, author, url: pkg.homepage || repository, texts }
}

// the copyright line of a TrueType / OpenType font (its 'name' table, name 0), '' when it has none
const fontCopyright = (file) => {
    const data = readFileSync(file)
    const tables = data.readUInt16BE(4)
    for(let i = 0; i < tables; i++) {
        const record = 12 + i * 16
        if(data.toString('latin1', record, record + 4) !== 'name') continue
        const table = data.readUInt32BE(record + 8)
        const count = data.readUInt16BE(table + 2)
        const strings = table + data.readUInt16BE(table + 4)
        for(let j = 0; j < count; j++) {
            const entry = table + 6 + j * 12
            const [platform, , , nameId, length, offset] = [0, 2, 4, 6, 8, 10].map(k => data.readUInt16BE(entry + k))
            if(nameId !== 0) continue
            const bytes = data.subarray(strings + offset, strings + offset + length)
            // Windows and Unicode names are UTF-16BE, Macintosh ones single bytes
            return platform === 1 ? bytes.toString('latin1') : Buffer.from(bytes).swap16().toString('utf16le')
        }
    }
    return ''
}

// the SIL Open Font License 1.1, as Font Awesome's licence file carries it
const oflText = () => {
    const text = readFileSync(path.join(root, 'node_modules/@fortawesome/fontawesome-free/LICENSE.txt'), 'utf8')
    const start = text.indexOf('SIL OPEN FONT LICENSE')
    const end = text.indexOf('\n----', start)
    if(start < 0 || end < 0) throw new Error('the SIL Open Font License text was not found in Font Awesome\'s licence file')
    return text.slice(start, end).trim()
}

const RULE = '='.repeat(100)
const rule = '-'.repeat(100)

// one entry per package and version (the tree can hold several copies of the same one)
const entries = new Map()
for(const dir of [...productionTree(), ...bundledPackages()]) {
    if(!existsSync(path.join(dir, 'package.json'))) continue
    const entry = describe(dir)
    const key = `${entry.name}@${entry.version}`
    if(!entries.has(key)) entries.set(key, entry)
}
const packages = [...entries.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version, undefined, { numeric: true }))

const fontsDir = path.join(root, 'src/fonts')
const fonts = readdirSync(fontsDir).filter(name => /\.(ttf|otf)$/i.test(name)).sort()

const lines = [
    `biomovies ${own.version}: third-party licences`,
    RULE,
    '',
    'biomovies is free software, licensed under the GNU General Public License v3.0 (LICENSE.txt, next to this file).',
    'It is provided "as is", WITHOUT WARRANTY OF ANY KIND; use it at your own risk (sections 15 and 16 of the licence).',
    '',
    'It is built on the software and fonts listed below, each under its own licence, reproduced here as their',
    'licences ask. Electron\'s licence is in LICENSE.electron.txt, and those of Chromium and the other components inside',
    'Electron in LICENSES.chromium.html, both next to this file.',
    '',
    `Packages: ${packages.length}. Fonts: ${fonts.length}.`,
    '',
    RULE,
    'PACKAGES',
    RULE
]
for(const p of packages) {
    lines.push('', `${p.name} ${p.version}`, `License: ${p.license}`)
    if(p.author) lines.push(`Author: ${p.author}`)
    if(p.url) lines.push(`URL: ${p.url}`)
    lines.push('')
    if(p.texts.length) lines.push(...p.texts.flatMap((text, i) => (i ? ['', text] : [text])))
    else lines.push(`(The package carries no licence file: it is distributed under the ${p.license} licence.)`)
    lines.push('', rule)
}

lines.push('', RULE, 'FONTS', RULE, '')
for(const name of fonts) {
    const copyright = fontCopyright(path.join(fontsDir, name))
    lines.push(`${name}${copyright ? `: ${copyright}` : ''}`)
}
lines.push('', 'These fonts are licensed under the SIL Open Font License, Version 1.1:', '', oflText())

mkdirSync(out, { recursive: true })
writeFileSync(path.join(out, 'THIRD_PARTY_LICENSES.txt'), lines.join('\n') + '\n')
// Electron's and Chromium's licences next to it (package.json build.extraResources takes them from this folder). They
// come with Electron's own files, which Electron 43 downloads only when first asked for (no install script): on a
// fresh machine (GitHub Actions) its installer is run first, into the download cache electron-builder then uses.
const electronDist = path.join(root, 'node_modules/electron/dist')
if(!existsSync(path.join(electronDist, 'LICENSE'))) {
    console.log('Electron\'s files are not downloaded yet: running its installer')
    execSync(`node "${path.join(root, 'node_modules/electron/install.js')}"`, { cwd: root, stdio: 'inherit' })
}
copyFileSync(path.join(electronDist, 'LICENSE'), path.join(out, 'LICENSE.electron.txt'))
copyFileSync(path.join(electronDist, 'LICENSES.chromium.html'), path.join(out, 'LICENSES.chromium.html'))
console.log(`THIRD_PARTY_LICENSES.txt: ${packages.length} packages, ${fonts.length} fonts`)
