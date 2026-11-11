// The website's tutorials (docs/plans/tutorials.md), recorded from the packaged app: it is started with a user folder
// of its own (nothing of the user's is touched), driven like a user by a storyboard (scripts/tutorials/<name>.mjs: a
// pointer drawn over the window follows the mouse, captions and key badges are drawn in the page, so they are in the
// picture), its window's frames taken from Chromium's screencast, and the MP4 made from them by Electron
// (scripts/tutorial-encode.cjs), with an .srt of the captions for YouTube. Build the app first, then
//   node scripts/tutorial-videos.mjs <name> [more names]   (into videos/tutorials, which git ignores)
// Needs the internet (PDB codes). The app is always ended with SIGKILL, also when this script is stopped: never
// closed (it would ask to save).

import { _electron as electron } from 'playwright'
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'fs'
import { spawnSync } from 'child_process'
import os from 'os'
import path from 'path'
import { fileURLToPath } from 'url'
import electronBinary from 'electron'

const root = fileURLToPath(new URL('..', import.meta.url))
const outDir = path.join(root, 'videos/tutorials')
const names = process.argv.slice(2)
if(!names.length) {
    console.log('node scripts/tutorial-videos.mjs <name...>: the names of scripts/tutorials/<name>.mjs')
    process.exit(1)
}

const EXECUTABLES = {
    darwin: `dist_electron/mac-${process.arch}/biomovies.app/Contents/MacOS/biomovies`,
    linux: 'dist_electron/linux-unpacked/biomovies',
    win32: 'dist_electron/win-unpacked/biomovies.exe'
}
// the window in CSS pixels, drawn at 1.5 x: a 1920 x 1080 video whose interface reads well on a small screen
const WIDTH = 1280
const HEIGHT = 720
const SCALE = 1.5
const VIDEO = { width: 1920, height: 1080, fps: 30 }
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

const env = { ...process.env }
delete env.ELECTRON_RUN_AS_NODE

let app = null
const killApp = () => {
    try { app?.process().kill('SIGKILL') } catch(e) { /* already gone */ }
    app = null
}
for(const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGALRM']) process.on(signal, () => { killApp(); process.exit(1) })
process.on('exit', killApp)

// What is drawn over the window: the pointer (moved by the storyboard only: the real mouse, moved over the window
// during a recording, must not move it), the click rings, the caption, a key badge, the menu
// path of a menu entry, the "sped up" badge and the title card. pointer-events: none, so the editor gets every event.
const OVERLAY = () => {
    if(document.getElementById('tut-layer')) return
    const style = document.createElement('style')
    style.textContent = `
      #tut-layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; font-family: Figtree, sans-serif; }
      #tut-pointer { position: absolute; left: 0; top: 0; width: 22px; height: 22px; transform: translate(-3px, -2px); filter: drop-shadow(0 1px 2px rgba(0,0,0,.5)); }
      .tut-ring { position: absolute; width: 34px; height: 34px; margin: -17px 0 0 -17px; border-radius: 50%; border: 3px solid #e8a33d; animation: tut-ring .5s ease-out forwards; }
      @keyframes tut-ring { from { transform: scale(.3); opacity: 1 } to { transform: scale(1.3); opacity: 0 } }
      #tut-caption { position: absolute; top: 18px; transform: translateX(-50%); max-width: 70%; padding: 9px 18px; border-radius: 10px;
        background: rgba(20, 24, 23, .88); color: #fff; font-size: 19px; font-weight: 500; line-height: 1.35; text-align: center;
        box-shadow: 0 4px 16px rgba(0,0,0,.3); opacity: 0; transition: opacity .25s; }
      #tut-caption.on { opacity: 1; }
      #tut-badges { position: absolute; top: 18px; right: 18px; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
      .tut-badge { padding: 6px 12px; border-radius: 8px; background: rgba(20,24,23,.88); color: #fff; font-size: 17px; font-weight: 600; }
      .tut-badge.key { font-size: 22px; letter-spacing: 1px; border: 1px solid rgba(255,255,255,.35); }
      .tut-badge.fast { background: #6b9080; }
      #tut-title { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: linear-gradient(135deg, #2c3e38, #6b9080); color: #fff; opacity: 0; transition: opacity .6s; }
      #tut-title.on { opacity: 1; }
      #tut-title.on ~ #tut-pointer { visibility: hidden; }
      #tut-title .kicker { font-size: 18px; letter-spacing: 3px; text-transform: uppercase; opacity: .8; }
      #tut-title .name { font-size: 44px; font-weight: 700; margin-top: 10px; }
      #tut-title .sub { font-size: 18px; margin-top: 14px; opacity: .85; }`
    document.head.appendChild(style)
    const layer = document.createElement('div')
    layer.id = 'tut-layer'
    layer.innerHTML = `
      <div id="tut-title"><div class="kicker"></div><div class="name"></div><div class="sub"></div></div>
      <div id="tut-caption"></div><div id="tut-badges"></div>
      <svg id="tut-pointer" viewBox="0 0 22 22"><path d="M3 2 L3 18 L7.5 14 L10.5 20.5 L13.5 19 L10.5 12.8 L16.5 12.5 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>`
    document.body.appendChild(layer)
    const pointer = layer.querySelector('#tut-pointer')
    window.tutPointer = (x, y) => { pointer.style.left = `${x}px`; pointer.style.top = `${y}px` }
    window.tutRing = (x, y) => {
        const ring = document.createElement('div')
        ring.className = 'tut-ring'
        ring.style.left = `${x}px`; ring.style.top = `${y}px`
        layer.appendChild(ring)
        setTimeout(() => ring.remove(), 600)
    }
}

// one tutorial: the app started, the storyboard run while the frames are taken, the app killed, the video made
const record = async (name) => {
    const { default: storyboard } = await import(`./tutorials/${name}.mjs`)
    const work = mkdtempSync(path.join(os.tmpdir(), `bmtut-${name}-`))
    // a short user folder: the assistant connection's socket lives in it (macOS: 104 bytes at most for its path)
    const userData = mkdtempSync(path.join(process.platform === 'win32' ? os.tmpdir() : '/tmp', 'bmtut-'))
    console.log(`${name}: ${storyboard.title}`)
    const frames = []
    const captions = []
    const speeds = []
    let page = null
    let cdp = null
    const now = () => Date.now() / 1000
    try {
        app = await electron.launch({
            executablePath: path.join(root, EXECUTABLES[process.platform]),
            args: [`--user-data-dir=${userData}`, `--force-device-scale-factor=${SCALE}`],
            env,
            timeout: 90000
        })
        for(let i = 0; i < 120 && !page; i++) {
            for(const win of app.windows()) if(await win.$('.ss-dialog').catch(() => null)) page = win
            if(!page) await sleep(500)
        }
        if(!page) throw new Error('no start screen')
        // the window kept at the recording's size: the app makes it as big as the screen when a project opens
        // (main-process/windows-module.js resizeWindow, setBounds), which squeezed the frames of a project opened while
        // recording (the assistant's) until the next fitWindow
        const fitWindow = () => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows().forEach(win => {
            if(!win.tutorialSize) { win.setBounds = () => {}; win.tutorialSize = true }
            win.unmaximize(); win.setContentSize(w, h); win.center()
        }), [WIDTH, HEIGHT])
        await fitWindow()
        await page.evaluate(OVERLAY)
        await page.mouse.move(WIDTH / 2, HEIGHT / 2)
        await page.evaluate(([x, y]) => window.tutPointer(x, y), [WIDTH / 2, HEIGHT / 2])
        // what a storyboard uses
        let pointer = { x: WIDTH / 2, y: HEIGHT / 2 }
        const ease = (u) => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2
        const glide = async (x, y, ms = 700) => {
            const from = { ...pointer }
            const steps = Math.max(8, Math.round(ms / 16))
            for(let i = 1; i <= steps; i++) {
                const u = ease(i / steps)
                const px = from.x + (x - from.x) * u
                const py = from.y + (y - from.y) * u
                await page.mouse.move(px, py)
                await page.evaluate(([x, y]) => window.tutPointer(x, y), [px, py])
                await sleep(ms / steps)
            }
            pointer = { x, y }
        }
        // a target: a selector, a Playwright locator or a point { x, y }
        const centre = async (target) => {
            if(typeof target !== 'string' && !target?.boundingBox) return target
            const locator = typeof target === 'string' ? page.locator(target).first() : target.first()
            await locator.waitFor({ state: 'visible', timeout: 30000 })
            // an item in a list scrolled away (a dropdown opens on its chosen item)
            await locator.scrollIntoViewIfNeeded().catch(() => {})
            const box = await locator.boundingBox()
            return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
        }
        const t = {
            page,
            app,
            sleep,
            fitWindow,
            // a caption until the next one (or caption(null))
            caption: async (text) => {
                const last = captions[captions.length - 1]
                if(last && last.to === null) last.to = now()
                if(text) captions.push({ text, from: now(), to: null })
                await page.evaluate((text) => {
                    const el = document.getElementById('tut-caption')
                    if(!text) { el.classList.remove('on'); return }
                    const stage = document.getElementById('split-stg')
                    const box = stage && stage.offsetParent ? stage.getBoundingClientRect() : { left: 0, width: window.innerWidth }
                    el.style.left = `${box.left + box.width / 2}px`
                    el.textContent = text
                    el.classList.add('on')
                }, text || null)
            },
            title: async (kicker, name, sub = '') => {
                await page.evaluate(([kicker, name, sub]) => {
                    const el = document.getElementById('tut-title')
                    el.querySelector('.kicker').textContent = kicker
                    el.querySelector('.name').textContent = name
                    el.querySelector('.sub').textContent = sub
                    el.classList.toggle('on', !!name)
                }, [kicker, name, sub])
            },
            badge: (text, kind = '', ms = 1600) => page.evaluate(([text, kind, ms]) => {
                const el = document.createElement('div')
                el.className = `tut-badge ${kind}`
                el.textContent = text
                document.getElementById('tut-badges').appendChild(el)
                if(ms) setTimeout(() => el.remove(), ms)
                else el.dataset.keep = '1'
            }, [text, kind, ms]),
            clearBadges: () => page.evaluate(() => document.querySelectorAll('.tut-badge').forEach(el => el.remove())),
            moveTo: async (target, ms) => { const p = await centre(target); await glide(p.x, p.y, ms) },
            // a click; { shift, alt }: with those keys held (a badge says so), { double: true } a double click
            click: async (target, ms, { shift = false, alt = false, double = false } = {}) => {
                const p = await centre(target)
                await glide(p.x, p.y, ms)
                await sleep(150)
                const keys = [alt && 'Alt', shift && 'Shift'].filter(Boolean)
                if(keys.length) {
                    await t.badge(`${keys.map(k => k === 'Alt' && process.platform === 'darwin' ? '⌥ Alt' : k).join(' + ')} + click`, 'key', 1800)
                    for(const key of keys) await page.keyboard.down(key)
                    await sleep(250)
                }
                await page.evaluate(([x, y]) => window.tutRing(x, y), [p.x, p.y])
                if(double) await page.mouse.dblclick(p.x, p.y)
                else { await page.mouse.down(); await sleep(70); await page.mouse.up() }
                for(const key of keys.reverse()) await page.keyboard.up(key)
                await sleep(250)
            },
            // the mouse wheel where the pointer is (negative: zoom in on the stage), in small turns
            wheel: async (dy, turns = 8) => {
                for(let i = 0; i < turns; i++) { await page.mouse.wheel(0, dy / turns); await sleep(60) }
                await sleep(300)
            },
            drag: async (from, to, ms = 1200) => {
                const a = await centre(from)
                const b = await centre(to)
                await glide(a.x, a.y)
                await sleep(150)
                await page.evaluate(([x, y]) => window.tutRing(x, y), [a.x, a.y])
                await page.mouse.down()
                await sleep(120)
                await glide(b.x, b.y, ms)
                await sleep(120)
                await page.mouse.up()
                await sleep(250)
            },
            type: (text, delay = 110) => page.keyboard.type(text, { delay }),
            // a shortcut shown, then pressed
            key: async (keys, label = keys) => {
                await t.badge(label, 'key', 1800)
                await sleep(500)
                await page.keyboard.press(keys)
                await sleep(400)
            },
            // a PrimeVue dropdown (`dropdown`: its selector) set to the option named `option`
            choose: async (dropdown, option) => {
                await t.click(dropdown)
                await sleep(350)
                await t.click(page.locator('.p-dropdown-panel li.p-dropdown-item').filter({ hasText: new RegExp(`^\\s*${option}`) }), 500)
                await sleep(400)
            },
            // a menu entry by its labels (native menus are not in the picture: the path shows as a badge)
            menu: async (...labels) => {
                await t.badge(labels.join('  ›  '), '', 2200)
                await sleep(700)
                await app.evaluate(({ Menu }, labels) => {
                    let items = Menu.getApplicationMenu().items
                    let item = null
                    for(const label of labels) {
                        item = items.find(entry => entry.label === label)
                        if(!item) throw new Error(`no menu entry ${labels.join(' > ')}`)
                        items = item.submenu ? item.submenu.items : []
                    }
                    item.click()
                }, labels)
                await sleep(500)
            },
            // `action` (a function) opens a native message box, not in the picture: it is answered with its button
            // `label`, and its question shows as a badge with the answer
            answerDialog: async (label, action) => {
                await app.evaluate(({ dialog }, label) => {
                    const original = dialog.showMessageBox
                    globalThis.tutDialog = null
                    dialog.showMessageBox = async (...args) => {
                        dialog.showMessageBox = original
                        const options = args.find(arg => arg && Array.isArray(arg.buttons)) || { buttons: [] }
                        globalThis.tutDialog = options.message || options.title || ''
                        const index = options.buttons.indexOf(label)
                        return { response: index < 0 ? 0 : index, checkboxChecked: false }
                    }
                }, label)
                await action()
                let message = null
                for(let i = 0; i < 50 && message === null; i++) {
                    await sleep(100)
                    message = await app.evaluate(() => globalThis.tutDialog)
                }
                if(message === null) throw new Error(`no dialog to answer with "${label}"`)
                await t.badge(`${message}  ›  ${label}`, '', 3200)
            },
            // `wait` (a function) sped up by `factor` in the video, with a badge
            fast: async (factor, wait) => {
                await t.badge(`sped up ×${factor}`, 'fast', 0)
                const from = now()
                await wait()
                speeds.push({ from, to: now(), factor })
                await page.evaluate(() => document.querySelectorAll('.tut-badge.fast').forEach(el => el.remove()))
            },
            // the timeline's keyframes on screen (commands/runner.js timelinePoints), and the point of a value on it
            keyframes: () => page.evaluate(() => window.biomovies.timelinePoints()),
            timelineX: (val) => page.evaluate((val) => window.biomovies.timelineX(val), val),
            // where an atom is drawn on the stage (commands/runner.js atomPoint)
            atomPoint: (selection) => page.evaluate((selection) => window.biomovies.atomPoint(selection), selection),
            run: (name, input = {}) => page.evaluate(([name, input]) => window.biomovies.run(name, input), [name, input]),
            // a script of commands (off camera, in prepare): throws when one fails
            script: async (commands) => {
                const outcome = await page.evaluate((script) => window.biomovies.script(script), { biomoviesScript: 1, commands })
                if(!outcome.ok) throw new Error(`script: ${outcome.error}`)
                return outcome
            },
            // the editor open and the structure drawn
            editorReady: async () => {
                await page.waitForSelector('#split-stg', { timeout: 120000 })
                for(let i = 0; i < 240; i++) {
                    const points = await page.evaluate(() => window.biomovies?.timelinePoints?.() || []).catch(() => [])
                    const loading = await page.$('.ss-dialog').catch(() => null)
                    if(points.length && !loading) break
                    await sleep(500)
                }
            }
        }
        // what the tutorial starts from, made before the first frame (a project built by commands)
        if(storyboard.prepare) await storyboard.prepare(t)
        // the title card on screen before the first frame: the video starts with it
        await page.evaluate(([kicker, name, sub]) => {
            const el = document.getElementById('tut-title')
            el.querySelector('.kicker').textContent = kicker
            el.querySelector('.name').textContent = name
            el.querySelector('.sub').textContent = sub
            el.style.transition = 'none'
            el.classList.add('on')
            el.getBoundingClientRect()
            el.style.transition = ''
        }, ['biomovies tutorial', storyboard.title, storyboard.subtitle || ''])
        await sleep(1500)

        // the frames: Chromium sends one when the picture changes, each acknowledged
        cdp = await page.context().newCDPSession(page)
        let n = 0
        cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
            const file = `frame-${String(n++).padStart(6, '0')}.jpg`
            writeFileSync(path.join(work, file), Buffer.from(data, 'base64'))
            frames.push({ file, t: metadata.timestamp || now() })
            cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
        })
        await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: VIDEO.width, maxHeight: VIDEO.height, everyNthFrame: 1 })

        // the title card a moment, then the tutorial
        await sleep(2400)
        await t.title('', '')
        await sleep(700)
        await storyboard.run(t)
        await t.caption(null)
        await sleep(600)
        await cdp.send('Page.stopScreencast').catch(() => {})
    } finally {
        killApp()
        await sleep(1000)
        rmSync(userData, { recursive: true, force: true })
    }
    if(!frames.length) throw new Error(`${name}: no frames`)
    // the last frame held a moment
    frames.push({ file: frames[frames.length - 1].file, t: frames[frames.length - 1].t + 1 })
    writeFileSync(path.join(work, 'recording.json'), JSON.stringify({ frames, speeds, ...VIDEO }))
    mkdirSync(outDir, { recursive: true })
    const mp4 = path.join(outDir, `${name}.mp4`)
    const encoded = spawnSync(electronBinary, [path.join(root, 'scripts/tutorial-encode.cjs'), work, mp4], { stdio: 'inherit', env })
    if(encoded.status !== 0) throw new Error(`${name}: the encoding failed (frames kept in ${work})`)
    // the captions' times in the video (the sped-up stretches shorter)
    const start = frames[0].t
    const videoTime = (t) => {
        let v = t - start
        for(const s of speeds) v -= Math.max(0, Math.min(t, s.to) - s.from) * (1 - 1 / s.factor)
        return Math.max(0, v)
    }
    const stamp = (s) => {
        const ms = Math.round(s * 1000)
        const p = (n, w = 2) => String(n).padStart(w, '0')
        return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
    }
    const end = frames[frames.length - 1].t
    const srt = captions.map((c, i) => `${i + 1}\n${stamp(videoTime(c.from))} --> ${stamp(videoTime(c.to ?? end))}\n${c.text}\n`).join('\n')
    writeFileSync(path.join(outDir, `${name}.srt`), srt)
    rmSync(work, { recursive: true, force: true })
    console.log(`  ${mp4} (${frames.length} frames recorded), ${name}.srt`)
}

try {
    for(const name of names) {
        if(!existsSync(path.join(root, 'scripts/tutorials', `${name}.mjs`))) throw new Error(`no storyboard scripts/tutorials/${name}.mjs`)
        await record(name)
    }
} catch(e) {
    console.error(e)
    process.exitCode = 1
} finally {
    killApp()
}
