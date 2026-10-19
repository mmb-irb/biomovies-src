// Export pipeline, phase 0 (enhancements roadmap item 10): a THROWAWAY spike, driven from DevTools, that measures
// the new way of making videos before the real module (useExport.js) and its modal are written.
//
// Each output frame: the timeline is put on the frame's time (the same path as playing it), the export waits until
// Molstar has applied everything that time changed (state updates such as trajectory seeks, then one synchronous
// scene commit, which also applies the camera snapshot), renders the frame OFFSCREEN at the requested size with
// Mol*'s image pass (independent of the window and of the screen), adds the captions and the logo on a 2D canvas, and
// encodes it in memory: MP4 with WebCodecs through Mediabunny, or GIF with gifenc. Nothing is written to disk but
// the result (to the Downloads folder).
//
// Framing ('height', the default): the frame is rendered directly at the requested size. Mol*'s camera keeps its
// VERTICAL field of view whatever the aspect (camera.js: perspective and orthographic alike), so the video shows
// exactly the height the stage shows, and only the sides change with the stage's shape: a stage narrower than the
// video gets more on the sides, a wider one loses its sides. The result depends on the camera and the size only,
// never on the window. 'cover' (the old HD export after going fullscreen, and the letterboxing mattes): the stage
// scaled to cover the frame, centre kept, so a stage narrower than the video loses its top and bottom; the pass
// renders the whole stage at that scale and only the frame is read back.
//
// DevTools:
//   await __exportCodecs()                      // which codecs/sizes WebCodecs can encode here
//   await __exportSpike({ width: 1920, height: 1080, fps: 25 })
//   await __exportSpike({ format: 'gif', width: 800, height: 450, fps: 12.5 })
//   __exportSpikeCancel()
// Options: format 'mp4' | 'gif'; width, height; fps (sampled on the timeline's 40 ms grid); from, to (ms);
// quality 'medium' | 'high' | 'very-high' or a bitrate in bits/s; codec 'avc' | 'hevc' | 'vp9' | 'av1';
// aa (Mol* multi-sample level, 0 = off: the stage's own SMAA post-processing antialiasing still applies, and 2-3
// looked the same at 4K for 3-6 times the time); captions, logo (booleans); captionScale 'stage' | 'screen';
// framing 'height' | 'cover';
// readback 'fast' | 'molstar'; save (false = measure only).
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec } from 'mediabunny'
import { GIFEncoder, quantize, applyPalette } from 'gifenc'
import { SyncRuntimeContext } from 'molstar/lib/mol-task/execution/synchronous'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import useStage from '@/modules/molstar/useStage'
import { seeksIdle } from '@/modules/molstar/useTrajectories'
import watermarkUrl from '@/assets/watermark.png'

let cancelled = false
let running = false
// One image pass per Mol* canvas. Every project gets a new plugin and WebGL context (MolstarViewport.vue, createStage):
// a pass kept from the previous project drew into that disposed context, and the frames came out black/white with
// only the captions and the logo (drawn on the 2D canvas) on them -- the first export after opening another project.
const imagePasses = new WeakMap()

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
})

// same as Timeline.vue's forceSetTime: setting the time the timeline already shows emits nothing
const setTimelineTime = (timeline, time) => {
    if(timeline.object.getTime() === time) {
        const dummy = time > 0 ? time - globals.timeline.step : time + globals.timeline.step
        timeline.object.setTime(dummy)
    }
    timeline.object.setTime(time)
}

// Waits until what the new time changed has been applied: the timeline's handlers run synchronously but start
// promise chains (camera, trajectory seeks, chains of clips created on demand) that reach Molstar's state tree a bit
// later. Settled = neither the state tree nor any trajectory seek busy on two checks in a row, one macrotask apart.
// Then one synchronous scene commit: representation visibility/alpha changes and the camera snapshot
// (requestCameraReset) are otherwise only applied by the render loop, which is stopped during the export.
const settle = async (plugin, timeoutMs = 60000) => {
    const deadline = performance.now() + timeoutMs
    let quiet = 0
    while(quiet < 2) {
        await sleep(0)
        const busy = plugin.state.data.behaviors.isUpdating.value || !seeksIdle()
        if(busy) {
            quiet = 0
            await sleep(2)
        } else {
            quiet++
        }
        if(performance.now() > deadline) {
            console.warn('[export] a frame did not settle in time, captured anyway')
            break
        }
    }
    plugin.canvas3d.commit(true)
}

const getImagePass = (plugin, aa) => {
    const c = plugin.canvas3d
    const props = {
        transparentBackground: false,
        cameraHelper: { axes: { name: 'off', params: {} } },
        multiSample: { ...c.props.multiSample, mode: aa > 0 ? 'on' : 'off', sampleLevel: aa, reuseOcclusion: false },
        postprocessing: { ...c.props.postprocessing },
        marking: { ...c.props.marking },
        illumination: { ...c.props.illumination, enabled: false }
    }
    let pass = imagePasses.get(c)
    if(!pass) {
        pass = c.getImagePass(props)
        imagePasses.set(c, pass)
    } else {
        pass.setProps(props)
    }
    return pass
}

// renders the stage at rw x rh and reads back the w x h frame at its centre into `out` (rows top to bottom)
const renderFrame = async (plugin, pass, rw, rh, w, h, out, readback) => {
    const x = Math.floor((rw - w) / 2)
    const y = Math.floor((rh - h) / 2)
    if(readback === 'molstar') {
        const imageData = await pass.getImageData(SyncRuntimeContext, rw, rh, { x, y, width: w, height: h })
        out.set(imageData.data)
        return
    }
    pass.setSize(rw, rh)
    await pass.render(SyncRuntimeContext)
    pass.colorTarget.bind()
    // WebGL rows go bottom to top; the background is opaque, so no alpha to divide by
    plugin.canvas3d.webgl.readPixels(x, rh - y - h, w, h, out)
    const row = w * 4
    const tmp = new Uint8Array(row)
    for(let top = 0, bottom = h - 1; top < bottom; top++, bottom--) {
        const a = top * row, b = bottom * row
        tmp.set(out.subarray(a, a + row))
        out.copyWithin(a, b, b + row)
        out.set(tmp, b)
    }
}

const captionBox = (cls, W, H, bw, bh, margin) => {
    const pos = (cls.find(c => /^caption-(t|m|b)(l|c|r)$/.test(c)) || 'caption-bc').slice(8)
    const x = pos[1] === 'l' ? margin : pos[1] === 'r' ? W - bw - margin : (W - bw) / 2
    const y = pos[0] === 't' ? margin : pos[0] === 'b' ? H - bh - margin : (H - bh) / 2
    return { x, y }
}

// the captions on screen (useCaptions.js: absolutely positioned divs in #stage, shown with style.visibility),
// drawn at `scale` output pixels per CSS pixel
const drawCaptions = (ctx, W, H, scale) => {
    document.querySelectorAll('#stage .caption').forEach(el => {
        if(el.style.visibility === 'hidden' || !el.innerText) return
        const cs = getComputedStyle(el)
        const fontPx = parseFloat(cs.fontSize) * scale
        const pad = parseFloat(cs.paddingLeft) * scale
        ctx.save()
        ctx.font = `${fontPx}px ${cs.fontFamily}`
        ctx.textBaseline = 'middle'
        const tw = Math.min(ctx.measureText(el.innerText).width, W - 2 * pad)
        const bw = tw + 2 * pad
        const bh = fontPx * 1.15 + 2 * pad
        const { x, y } = captionBox([...el.classList], W, H, bw, bh, 10 * scale)
        ctx.fillStyle = cs.backgroundColor
        ctx.fillRect(x, y, bw, bh)
        ctx.beginPath()
        ctx.rect(x, y, bw, bh)
        ctx.clip()
        // the CSS text-shadow: a 1 px black outline
        ctx.lineJoin = 'round'
        ctx.lineWidth = 2 * scale
        ctx.strokeStyle = '#000'
        ctx.strokeText(el.innerText, x + pad, y + bh / 2)
        ctx.fillStyle = cs.color
        ctx.fillText(el.innerText, x + pad, y + bh / 2)
        ctx.restore()
    })
}

const drawLogo = (ctx, logo, W, H, relHeight) => {
    const lh = H * relHeight
    const lw = lh * logo.naturalWidth / logo.naturalHeight
    ctx.save()
    ctx.globalAlpha = 0.2
    ctx.drawImage(logo, W - lw - 10, H - lh - 10, lw, lh)
    ctx.restore()
}

const stats = () => ({ total: 0, max: 0 })
const addStat = (s, v) => { s.total += v; if(v > s.max) s.max = v }

export const exportCodecs = async () => {
    const codecs = {
        'H.264 High 4.0': 'avc1.640028',
        'H.264 High 5.1': 'avc1.640033',
        'HEVC Main 5.1': 'hvc1.1.6.L153.B0',
        'VP9': 'vp09.00.51.08',
        'AV1': 'av01.0.12M.08'
    }
    const sizes = [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]
    const rows = []
    for(const [name, codec] of Object.entries(codecs)) {
        const row = { codec: name }
        for(const [width, height] of sizes) {
            const res = []
            for(const hardwareAcceleration of ['prefer-hardware', 'prefer-software']) {
                try {
                    const { supported } = await window.VideoEncoder.isConfigSupported({ codec, width, height, bitrate: 10e6, framerate: 25, hardwareAcceleration })
                    res.push(supported ? (hardwareAcceleration === 'prefer-hardware' ? 'hw' : 'sw') : '-')
                } catch(e) {
                    res.push('err')
                }
            }
            row[`${width}x${height}`] = res.join('/')
        }
        rows.push(row)
    }
    console.table(rows)
    return rows
}

export const exportSpike = async (opts = {}) => {
    if(running) { console.warn('[export] already running'); return }
    const o = {
        format: 'mp4', width: 1920, height: 1080, fps: 25, from: 0, to: null,
        quality: 'high', codec: 'avc', aa: 0, captions: true, logo: true, captionScale: 'stage', framing: 'height',
        readback: 'fast', save: true, ...opts
    }
    const plugin = useStage().getStage()
    const { timeline } = structureSettings()
    const { getLastKeyframe } = structureStorage()
    if(!plugin?.canvas3d || !timeline.object) { console.error('[export] no project open'); return }

    const W = Math.round(o.width / 2) * 2
    const H = Math.round(o.height / 2) * 2
    const step = globals.timeline.step
    const to = o.to === null ? getLastKeyframe() : o.to
    const frameMs = 1000 / o.fps
    const count = Math.floor((to - o.from) / frameMs) + 1
    const times = Array.from({ length: count }, (_, i) => Math.min(to, Math.round((o.from + i * frameMs) / step) * step))

    // output pixels per stage CSS pixel, and the size the pass renders at (see Framing above)
    const stageEl = plugin.canvas3d.webgl.gl.canvas
    const stageW = stageEl.clientWidth, stageH = stageEl.clientHeight
    const cover = o.framing === 'cover'
    const scale = cover ? Math.max(W / stageW, H / stageH) : H / stageH
    const rw = cover ? Math.max(W, Math.round(stageW * scale)) : W
    const rh = cover ? Math.max(H, Math.round(stageH * scale)) : H
    const captionScale = o.captionScale === 'screen' ? H / screen.height : scale
    const maxSize = plugin.canvas3d.webgl.maxRenderbufferSize || plugin.canvas3d.webgl.gl.getParameter(plugin.canvas3d.webgl.gl.MAX_RENDERBUFFER_SIZE)
    if(rw > maxSize || rh > maxSize) { console.error(`[export] render size ${rw}x${rh} above the GPU limit ${maxSize}`); return }

    console.log(`[export] ${o.format} ${W}x${H} @ ${o.fps} fps, ${count} frames (${o.from}-${to} ms), stage ${stageW}x${stageH} rendered at ${rw}x${rh} (${cover ? 'cover' : 'height'}), aa ${o.aa}`)

    running = true
    cancelled = false
    const startTime = timeline.object.getTime()
    const logo = o.logo ? await loadImage(watermarkUrl) : null
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d', { willReadFrequently: o.format === 'gif' })
    // one buffer for every frame: WebGL reads into it (Uint8Array), the 2D canvas puts it (ImageData over the same memory)
    const pixels = new Uint8Array(W * H * 4)
    const frameImage = new ImageData(new Uint8ClampedArray(pixels.buffer), W, H)

    let output, source, gif, encoderConfig, pass
    const t = { settle: stats(), render: stats(), composite: stats(), encode: stats() }
    const t0 = performance.now()
    let done = 0
    let result = null

    plugin.managers.interactivity.lociHighlights.clearHighlights()
    plugin.animationLoop.stop({ noDraw: true })
    try {
        pass = getImagePass(plugin, o.aa)
        await pass.updateBackground()

        if(o.format === 'gif') {
            gif = GIFEncoder()
        } else {
            const quality = typeof o.quality === 'number' ? new Quality({ bitrate: o.quality }) : new Quality(o.quality)
            const codec = await getFirstEncodableVideoCodec([o.codec, 'avc', 'vp9', 'av1'], { width: W, height: H })
            if(!codec) throw new Error(`no encodable video codec for ${W}x${H}`)
            output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
            source = new CanvasSource(canvas, { codec, quality, onEncoderConfig: (c) => { encoderConfig = c } })
            output.addVideoTrack(source, { frameRate: o.fps })
            await output.start()
        }

        for(let i = 0; i < count; i++) {
            if(cancelled) throw new Error('cancelled')
            let a = performance.now()
            setTimelineTime(timeline, times[i])
            await settle(plugin)
            let b = performance.now(); addStat(t.settle, b - a); a = b

            await renderFrame(plugin, pass, rw, rh, W, H, pixels, o.readback)
            b = performance.now(); addStat(t.render, b - a); a = b

            ctx.putImageData(frameImage, 0, 0)
            if(o.captions) drawCaptions(ctx, W, H, captionScale)
            if(logo) drawLogo(ctx, logo, W, H, o.format === 'gif' ? 0.2 : 0.15)
            b = performance.now(); addStat(t.composite, b - a); a = b

            if(gif) {
                const rgba = ctx.getImageData(0, 0, W, H).data
                const palette = quantize(rgba, 256)
                gif.writeFrame(applyPalette(rgba, palette), W, H, { palette, delay: frameMs, repeat: 0 })
            } else {
                await source.add(i / o.fps, 1 / o.fps)
            }
            b = performance.now(); addStat(t.encode, b - a)
            done++
            if(i % 25 === 0) console.log(`[export] frame ${i + 1}/${count}`)
        }

        let data
        if(gif) {
            gif.finish()
            data = gif.bytes()
        } else {
            source.close()
            await output.finalize()
            data = new Uint8Array(output.target.buffer)
        }
        const elapsed = performance.now() - t0
        const avg = (s) => +(s.total / done).toFixed(1)
        result = {
            frames: done, size: `${W}x${H}`, render: `${rw}x${rh}`, fps: o.fps, seconds: +(elapsed / 1000).toFixed(1),
            framesPerSecond: +(done / (elapsed / 1000)).toFixed(2),
            msPerFrame: { settle: avg(t.settle), render: avg(t.render), composite: avg(t.composite), encode: avg(t.encode) },
            maxMs: { settle: +t.settle.max.toFixed(1), render: +t.render.max.toFixed(1), composite: +t.composite.max.toFixed(1), encode: +t.encode.max.toFixed(1) },
            megabytes: +(data.byteLength / 1e6).toFixed(2),
            encoder: encoderConfig || 'gifenc'
        }
        if(o.save) {
            const ext = o.format === 'gif' ? 'gif' : 'mp4'
            const name = `biomovies-export-${W}x${H}-${o.fps}fps-${Date.now()}.${ext}`
            result.path = await window.ipcRenderer.invoke('export-save-downloads', { name, data })
        }
        const ms = result.msPerFrame
        console.log(`[export] done: ${done} frames in ${result.seconds} s (${result.framesPerSecond} frames/s); ms per frame: settle ${ms.settle}, render ${ms.render}, composite ${ms.composite}, encode ${ms.encode}; ${result.megabytes} MB${result.path ? ` -> ${result.path}` : ''}`, result)
    } catch(e) {
        if(output) await output.cancel().catch(() => {})
        console.error(`[export] stopped at frame ${done + 1}:`, e)
    } finally {
        // keep the pass, but give its render targets back (a 4K pass with multi-sampling holds hundreds of MB of GPU memory)
        if(pass) pass.setSize(1, 1)
        plugin.animationLoop.start({ immediate: true })
        setTimelineTime(timeline, startTime)
        running = false
    }
    return result
}

window.__exportCodecs = exportCodecs
window.__exportSpike = exportSpike
window.__exportSpikeCancel = () => { cancelled = true }
