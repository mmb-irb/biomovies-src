// The MP4 of a tutorial (scripts/tutorial-videos.mjs), from the frames it recorded: run by Electron, not by node,
//   electron scripts/tutorial-encode.cjs <recording folder> <out.mp4>
// encoded as the app's own exports are (useExport.js: mediabunny, WebCodecs' H.264, which QuickTime and YouTube play),
// in a hidden window. The folder holds the frames (frame-<n>.jpg) and recording.json: { frames: [{ file, t }], fps,
// width, height, speeds: [{ from, to, factor }] } (t, from, to: seconds of the recording). The video plays the
// recording at its real speed, except in the `speeds` stretches (sped up: the waits); each frame of the video shows the
// last frame recorded before its moment.
const { app, BrowserWindow } = require('electron')
const fs = require('fs')
const path = require('path')

// in the hidden window (node integration on): the frames drawn on a canvas, each added to the video
const encode = async ({ folder, out, mediabunny }) => {
    const fs = require('fs')
    const path = require('path')
    const { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec } = require(mediabunny)
    const rec = JSON.parse(fs.readFileSync(path.join(folder, 'recording.json'), 'utf8'))
    const { frames, fps, width, height, speeds = [] } = rec
    const speedAt = (t) => (speeds.find(s => t >= s.from && t < s.to) || { factor: 1 }).factor
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    const codec = await getFirstEncodableVideoCodec(['avc'], { width, height })
    if(!codec) throw new Error(`no H.264 encoder for ${width} x ${height}`)
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
    const source = new CanvasSource(canvas, { codec, quality: new Quality('very-high') })
    output.addVideoTrack(source, { frameRate: fps })
    await output.start()
    const start = frames[0].t
    const end = frames[frames.length - 1].t
    let index = 0
    let lastFile = null
    let count = 0
    for(let t = start; t <= end; t += speedAt(t) / fps) {
        while(index + 1 < frames.length && frames[index + 1].t <= t) index++
        const file = frames[index].file
        if(file !== lastFile) {
            const blob = new Blob([fs.readFileSync(path.join(folder, file))], { type: 'image/jpeg' })
            const bitmap = await createImageBitmap(blob)
            ctx.drawImage(bitmap, 0, 0, width, height)
            bitmap.close()
            lastFile = file
        }
        await source.add(count / fps, 1 / fps)
        count++
    }
    source.close()
    await output.finalize()
    fs.writeFileSync(out, new Uint8Array(output.target.buffer))
    return `${out}: ${count} frames, ${(count / fps).toFixed(1)} s (${codec})`
}

const main = async () => {
    const [folder, out] = process.argv.slice(2).filter(arg => !arg.startsWith('-'))
    const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false } })
    // a local page: WebCodecs works only on a secure page (a file is one, about:blank is not)
    const page = path.join(path.resolve(folder), 'encode.html')
    fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><title>encode</title>')
    await win.loadFile(page)
    const args = { folder: path.resolve(folder), out: path.resolve(out), mediabunny: require.resolve('mediabunny') }
    const message = await win.webContents.executeJavaScript(`(${encode.toString()})(${JSON.stringify(args)})`)
    console.log(message)
    if(!fs.existsSync(args.out)) throw new Error('no video written')
}

app.whenReady().then(main).then(() => app.exit(0), (e) => { console.error(e); app.exit(1) })
