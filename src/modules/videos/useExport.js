// Export pipeline (enhancements roadmap item 10): Preview, Movie and GIF made from the timeline frame by frame,
// with nothing recorded from the screen and nothing written to disk but the result.
//
// Each output frame: the timeline is put on the frame's time (the same path as playing it); `settle` waits until
// Molstar has applied everything that time changed (state-tree updates such as trajectory seeks), then ONE synchronous
// scene commit applies the queued representation visibility/alpha changes and the camera snapshot (requestCameraReset)
// -- Molstar's render loop is stopped during the export, so nothing is drawn on screen; the frame is rendered OFFSCREEN
// at the output size by Mol*'s image pass, read back into one reused buffer, the captions and the logo are drawn over
// it on a 2D canvas, and that canvas is encoded in memory: MP4 through WebCodecs (Mediabunny: H.264, hardware when
// available, constant quality) or GIF (gifenc, one palette per frame, its flat colours kept exact: gifPalette.js).
//
// Framing: rendered directly at the output size. Mol*'s camera keeps its VERTICAL field of view whatever the aspect
// (camera.js, perspective and orthographic alike), so the video shows exactly the height the stage shows and only
// the sides depend on the stage's shape (a stage wider than the video loses its sides: LetterboxingMattes.vue shows
// them; a narrower one gets a bit more on the sides). The result does not depend on the window or the screen.
// Captions keep the size they have relative to the stage's height.
//
// Measured in phase 0 (exportSpike.js, 2026-10-19, see the roadmap's item-10 log): ~24 frames/s at 1080p for a
// project without trajectory (render ~33 ms), ~6 frames/s with a trajectory (settle ~150 ms: Molstar rebuilding the
// representations at each trajectory frame); multi-sampling on top of the stage's SMAA cost 3-6x for no visible gain,
// so it is off.
import { reactive } from 'vue'
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec } from 'mediabunny'
import { GIFEncoder, quantize, applyPalette } from 'gifenc'
import { stablePalette } from '@/modules/videos/gifPalette'
import { SyncRuntimeContext } from 'molstar/lib/mol-task/execution/synchronous'
import globals from '@/globals'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import useStage from '@/modules/molstar/useStage'
import { seeksIdle, setLoopControlledElsewhere } from '@/modules/molstar/useTrajectories'
import { applyPendingCamera } from '@/modules/molstar/useCamera'
import { stageWindowIdle, waitForStageWindow } from '@/modules/structure/stageWindowSync'
import { Camera } from 'molstar/lib/mol-canvas3d/camera'
import { cameraProject } from 'molstar/lib/mol-canvas3d/camera/util'
import { Mat4, Vec3, Vec4 } from 'molstar/lib/mol-math/linear-algebra'
import { isStereo, stereoGeometry, applyEye, resetEye, anaglyph } from '@/modules/videos/stereo'
import { captionStateAt, captionBoxAt } from '@/modules/captions/captionAnimation'
import { slideOffset } from '@/modules/captions/captionEffects'
import { captionBackground } from '@/modules/captions/captionDom'
import { drawCalloutsNow } from '@/modules/molstar/calloutLabels'
import { effectiveRange, timesBetween } from '@/modules/videos/exportRange'
import watermarkUrl from '@/assets/watermark.png'

// Output sizes (16:9) and frame rates. Frame rates divide the timeline's 25 steps per second (40 ms), so every
// frame falls on a timeline step and GIF delays (centiseconds) are exact: `every` = timeline steps per frame.
export const VIDEO_SIZES = [
    { id: '720p', label: '720p (1280 × 720)', width: 1280, height: 720 },
    { id: '1080p', label: 'Full HD (1920 × 1080)', width: 1920, height: 1080 },
    { id: 'qhd', label: 'QHD (2560 × 1440)', width: 2560, height: 1440 },
    { id: '4k', label: '4K (3840 × 2160)', width: 3840, height: 2160 }
]
export const GIF_SIZES = [
    { id: 'xs', label: '480 × 270', width: 480, height: 270 },
    { id: 's', label: '640 × 360', width: 640, height: 360 },
    { id: 'm', label: '800 × 450', width: 800, height: 450 },
    { id: 'l', label: '1024 × 576', width: 1024, height: 576 }
]
export const FRAME_RATES = {
    mp4: [{ every: 1, label: '25 fps' }, { every: 2, label: '12.5 fps' }],
    gif: [{ every: 2, label: '12.5 fps' }, { every: 3, label: '8.3 fps' }, { every: 5, label: '5 fps' }]
}
export const QUALITIES = [
    { id: 'medium', label: 'Medium' },
    { id: 'high', label: 'High' },
    { id: 'very-high', label: 'Very high' }
]
// what each entry of the Create Video menu starts with
export const EXPORT_PRESETS = {
    preview: { kind: 'preview', format: 'mp4', size: '720p', every: 1, quality: 'medium' },
    movie: { kind: 'movie', format: 'mp4', size: '1080p', every: 1, quality: 'high' },
    gif: { kind: 'gif', format: 'gif', size: 'm', every: 2, quality: null }
}

export const exportState = reactive({ running: false, frame: 0, total: 0 })

let cancelRequested = false
export const cancelExport = () => { cancelRequested = true }
// quitting or closing the window during an export, after the user confirmed it (background.js confirmCloseDuringExport);
// registered once per page, not in the list of listeners removed when a project closes
window.ipcRenderer.on('export-cancel', () => cancelExport())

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

// The timeline's handlers run synchronously but start promise chains (camera, trajectory seeks, clip chains created
// on demand) that reach Molstar's state tree a bit later: settled = neither the state tree nor any trajectory seek
// busy on two checks in a row, one macrotask apart. Then one synchronous scene commit (see the top of the file).
// The items the cursor came near are drawn first (structure/stageWindow.js), however long they take (a big structure
// can take minutes): that is not a frame failing to settle.
const settle = async (plugin, timeoutMs = 60000) => {
    let deadline = performance.now() + timeoutMs
    let quiet = 0
    while(quiet < 2) {
        await sleep(0)
        if(!stageWindowIdle()) {
            quiet = 0
            await waitForStageWindow()
            deadline = performance.now() + timeoutMs
            continue
        }
        if(plugin.state.data.behaviors.isUpdating.value || !seeksIdle()) {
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
    // a camera held back until something was visible (useCamera.js): now there is, and no draw of the stage would apply it
    if(applyPendingCamera(plugin.canvas3d)) plugin.canvas3d.commit(true)
}

// One image pass per Mol* canvas: every project gets a new plugin and WebGL context (MolstarViewport.vue), and a pass
// kept from a previous project draws into its disposed context (phase 0: black/white frames with only the captions
// and the logo on them).
const imagePasses = new WeakMap()
const getImagePass = (plugin) => {
    const c = plugin.canvas3d
    const props = {
        transparentBackground: false,
        cameraHelper: { axes: { name: 'off', params: {} } },
        multiSample: { ...c.props.multiSample, mode: 'off', reuseOcclusion: false },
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

// The pass is kept, but small between renders: its render targets go back (hundreds of MB of GPU memory at 4K). Not
// 1 x 1: Mol*'s ambient occlusion pass makes its textures floor(size / devicePixelRatio) wide (mol-canvas3d/passes/
// ssao.js setSize), so with a pixel ratio above 1 (a Retina screen, or the app zoomed in) 1 x 1 gave 0 x 0 and threw
// "empty textures are not allowed": after the export window's 3D still was rendered (it stayed black) and after a
// video's last frame (the stage was then never drawn again: the restart of its render loop came after). 64 stays above
// 0 up to a pixel ratio of 64.
const IDLE_PASS_SIZE = 64
const releaseImagePass = (pass) => {
    try {
        pass.setSize(IDLE_PASS_SIZE, IDLE_PASS_SIZE)
    } catch(e) {
        console.warn('[export] could not shrink the image pass:', e)
    }
}

// renders the frame at w x h and reads it into `out` (rows top to bottom; the background is opaque, so no alpha to divide by)
const renderFrame = async (plugin, pass, w, h, out) => {
    pass.setSize(w, h)
    await pass.render(SyncRuntimeContext)
    pass.colorTarget.bind()
    plugin.canvas3d.webgl.readPixels(0, 0, w, h, out)
    const row = w * 4
    const tmp = new Uint8Array(row)
    for(let top = 0, bottom = h - 1; top < bottom; top++, bottom--) {
        const a = top * row, b = bottom * row
        tmp.set(out.subarray(a, a + row))
        out.copyWithin(a, b, b + row)
        out.set(tmp, b)
    }
}

// One eye of a 3D frame (stereo.js): the image pass copies the stage's camera into its own and updates it before
// rendering, so that update is followed, for this render only, by the eye's changes.
const renderEye = async (plugin, pass, w, h, out, eye) => {
    const camera = pass._camera
    camera.update = function() {
        const changed = Camera.prototype.update.call(this)
        applyEye(this, eye)
        return changed
    }
    try {
        await renderFrame(plugin, pass, w, h, out)
    } finally {
        delete camera.update
        resetEye(camera)
    }
}

// A 3D frame on `ctx` (stereo.js layouts): both eyes rendered, then put side by side / one above the other, or mixed
// for red / cyan glasses; the captions and the logo drawn in each eye at the same place (on the screen plane, where
// they stay readable), squeezed like the eye in the half-size layouts. `buffers`: { left, right, out } RGBA arrays of
// the eye's size (out: the anaglyph's, of the frame's size) with their ImageData.
const renderStereoFrame = async (plugin, pass, ctx, W, H, stereo, geometry, buffers, overlay) => {
    const { width: ew, height: eh } = geometry.eye
    const eye = (name) => ({ eye: name, depth: stereo.depth, screenPlane: stereo.screenPlane, aspectFactor: geometry.aspectFactor })
    await renderEye(plugin, pass, ew, eh, buffers.left.pixels, eye('left'))
    await renderEye(plugin, pass, ew, eh, buffers.right.pixels, eye('right'))
    if(stereo.layout === 'anaglyph') {
        anaglyph(buffers.left.pixels, buffers.right.pixels, buffers.out.image.data)
        ctx.putImageData(buffers.out.image, 0, 0)
        overlay(ctx)
        return
    }
    for(const name of ['left', 'right']) {
        const [x, y] = geometry.at[name]
        ctx.putImageData(buffers[name].image, x, y)
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(geometry.squeeze[0], geometry.squeeze[1])
        overlay(ctx)
        ctx.restore()
    }
}

// RGBA buffers shared by WebGL (Uint8Array) and the 2D canvas (ImageData over the same memory)
const imageBuffer = (w, h) => {
    const pixels = new Uint8Array(w * h * 4)
    return { pixels, image: new ImageData(new Uint8ClampedArray(pixels.buffer), w, h) }
}

// The captions on screen (absolutely positioned divs in #stage, shown with style.visibility) at `scale` output px per CSS
// px, as they are at `time`, worked out from the project's data (captionAnimation.js: place, drag offset, size, opacity;
// captionEffects.js: how they appear and disappear), so the right panel's editing look never gets into a video. Placed in
// the frame as main.css places them on the stage (the frame is the stage's height, so the offsets in heights of it and
// the sizes scale together). Returns where they were drawn: { id, x, y, w, h } each (their background's box, grown or
// shrunk; the screenshot commands' check of what they cover).
const drawCaptions = (ctx, W, H, scale, time) => {
    const { getAllCaptions, getRowKeyframesC } = structureStorage()
    const boxes = []
    document.querySelectorAll('#stage .caption').forEach(el => {
        if(el.style.visibility === 'hidden') return
        const kfs = getRowKeyframesC(el.id)
        const props = (getAllCaptions() || []).find(caption => caption.id === el.id)?.props
        const text = props?.text || ''
        if(!text || !kfs?.[1]) return
        const state = captionStateAt(props, kfs[0].val, kfs[1].val, time)
        const opacity = state.opacity * state.fade
        if(opacity <= 0 || state.scale <= 0) return
        const cs = getComputedStyle(el)
        const fontPx = state.size * scale
        const pad = parseFloat(cs.paddingLeft) * scale
        ctx.save()
        ctx.globalAlpha = opacity
        ctx.font = `${fontPx}px ${cs.fontFamily}`
        ctx.textBaseline = 'middle'
        const tw = Math.min(ctx.measureText(text).width, W - 2 * pad)
        const bw = tw + 2 * pad
        const bh = fontPx * 1.15 + 2 * pad
        const frame = { left: 0, top: 0, width: W, height: H }
        const box = captionBoxAt(state, frame, bw, bh, 10 * scale, H)
        // Slide: from / to just outside the frame
        const slide = slideOffset(state.slide, box, bw, bh, frame)
        const x = box.x + slide.dx
        const y = box.y + slide.dy
        // Grow / Shrink: about the point of the description on its place
        if(state.scale !== 1) {
            const ax = x + state.fx * bw
            const ay = y + state.fy * bh
            ctx.translate(ax, ay)
            ctx.scale(state.scale, state.scale)
            ctx.translate(-ax, -ay)
            boxes.push({ id: el.id, x: ax + (x - ax) * state.scale, y: ay + (y - ay) * state.scale, w: bw * state.scale, h: bh * state.scale })
        } else {
            boxes.push({ id: el.id, x, y, w: bw, h: bh })
        }
        // the background (Highlight: swept in from the left)
        ctx.fillStyle = captionBackground(props)
        ctx.fillRect(x, y, bw * state.sweep, bh)
        ctx.beginPath()
        ctx.rect(x, y, bw, bh)
        ctx.clip()
        // Typewriter: the letters typed so far, where the whole text goes
        const shown = state.reveal >= 1 ? text : text.slice(0, Math.floor(text.length * state.reveal))
        // the CSS text-shadow: a 1 px black outline
        ctx.lineJoin = 'round'
        ctx.lineWidth = 2 * scale
        ctx.strokeStyle = '#000'
        ctx.strokeText(shown, x + pad, y + bh / 2)
        ctx.fillStyle = cs.color
        ctx.fillText(shown, x + pad, y + bh / 2)
        ctx.restore()
    })
    return boxes
}

// The callout labels (molstar/calloutLabels.js) as the frame shows them: from the stage's camera, which the image pass
// copied to render it, at `scale` output px per stage px (as the captions); drawn before the captions, which cover them
const drawFrameCallouts = (plugin, ctx, W, H, scale) => drawCalloutsNow(plugin, ctx, W, H, scale)

// the logo, bottom right, 20 % opaque, 15 % of the height (20 % in GIFs), as the ffmpeg recipes drew it
const drawLogo = (ctx, logo, W, H, relHeight) => {
    const lh = H * relHeight
    const lw = lh * logo.naturalWidth / logo.naturalHeight
    ctx.save()
    ctx.globalAlpha = 0.2
    ctx.drawImage(logo, W - lw - 10, H - lh - 10, lw, lh)
    ctx.restore()
}

// The time the export window's 3D still shows: the cursor's when it is on a clip, else the middle of the nearest clip
// (the start of a fade in, a transition or an empty part of the timeline showed little or nothing).
export const stereoPreviewTime = () => {
    const { timeline } = structureSettings()
    const storage = structureStorage()
    const now = timeline.object?.getTime() ?? 0
    const moment = storage.checkTimer(now)
    if(moment.type !== 'bk' && moment.parentKind === 'clip') return now
    const step = globals.timeline.step
    let best = null
    for(const entry of storage.getAllRepresentations() || []) {
        if(entry.type !== 'clip') continue
        const kfs = storage.getRowKeyframes(entry.id)
        if(!kfs?.[1]) continue
        const start = kfs[0].val
        const end = kfs[1].val
        const distance = now < start ? start - now : now > end ? now - end : 0
        if(!best || distance < best.distance) best = { distance, time: start + Math.round((end - start) / 2 / step) * step }
    }
    return best ? best.time : now
}

// moves the timeline's cursor (the export window puts it back where it was when it closes)
export const moveTimelineTo = (time) => {
    const { timeline } = structureSettings()
    if(timeline.object && typeof time === 'number') setTimelineTime(timeline, time)
}

// A moment in 3D and small, for the export window: the depth and the screen plane are tuned on it before the video is
// made. `time`: the moment to show (stereoPreviewTime), the cursor is moved there first if needed. Drawn into `target`,
// fitted (side by side full width is twice as wide); the image pass renders between two frames of the stage, as Mol*'s
// screenshots do. Resolves to true once drawn.
export const renderStereoPreview = async (stereo, target, { width = 640, time = null } = {}) => {
    if(exportState.running || !isStereo(stereo) || !target) return false
    const plugin = useStage().getStage()
    if(!plugin?.canvas3d) return false
    const { timeline } = structureSettings()
    if(typeof time === 'number' && timeline.object && timeline.object.getTime() !== time) {
        setTimelineTime(timeline, time)
        await settle(plugin)
    }
    const W = width
    const H = Math.round(W * 9 / 16 / 2) * 2
    const geometry = stereoGeometry(stereo.layout, W, H)
    const canvas = document.createElement('canvas')
    canvas.width = geometry.width
    canvas.height = geometry.height
    const ctx = canvas.getContext('2d')
    const buffers = {
        left: imageBuffer(geometry.eye.width, geometry.eye.height),
        right: imageBuffer(geometry.eye.width, geometry.eye.height),
        out: stereo.layout === 'anaglyph' ? imageBuffer(W, H) : null
    }
    const pass = getImagePass(plugin)
    try {
        await pass.updateBackground()
        const stageH = plugin.canvas3d.webgl.gl.canvas.clientHeight || H
        const now = timeline.object?.getTime() ?? 0
        await renderStereoFrame(plugin, pass, ctx, W, H, stereo, geometry, buffers, (c) => {
            drawFrameCallouts(plugin, c, W, H, H / stageH)
            drawCaptions(c, W, H, H / stageH, now)
        })
    } finally {
        releaseImagePass(pass)
    }
    const tctx = target.getContext('2d')
    const scale = Math.min(target.width / canvas.width, target.height / canvas.height)
    const dw = canvas.width * scale
    const dh = canvas.height * scale
    tctx.fillStyle = '#000'
    tctx.fillRect(0, 0, target.width, target.height)
    tctx.drawImage(canvas, (target.width - dw) / 2, (target.height - dh) / 2, dw, dh)
    return true
}

// One frame of the movie at `time` (ms) as a video shows it (the descriptions, the logo), `width` px wide and 16:9: the
// screenshot commands (commands/screenshotCommands.js). The cursor is moved there and stays; the image pass renders
// between two frames of the stage, as renderStereoPreview. Resolves to { canvas, project, captions }: `project` turns a
// point of the structure into [x, y, depth] in the picture (pixels from its top left; depth 0 at the near plane, 1 at
// the far one, outside: not drawn), with the camera the picture was rendered with; `captions`: the descriptions'
// boxes in it (drawCaptions).
export const renderStill = async (time, { width = 640 } = {}) => {
    if(exportState.running) throw new Error('An export is running: a picture can be taken once it ends.')
    const plugin = useStage().getStage()
    const { timeline } = structureSettings()
    if(!plugin?.canvas3d || !timeline.object) throw new Error('No project is open.')
    const W = Math.round(width / 2) * 2
    const H = Math.round(W * 9 / 16 / 2) * 2
    setTimelineTime(timeline, time)
    await settle(plugin)
    const logo = await loadImage(watermarkUrl)
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    const buffer = imageBuffer(W, H)
    const pass = getImagePass(plugin)
    let projectionView
    try {
        await pass.updateBackground()
        await renderFrame(plugin, pass, W, H, buffer.pixels)
        projectionView = Mat4.clone(pass._camera.projectionView)
    } finally {
        releaseImagePass(pass)
    }
    ctx.putImageData(buffer.image, 0, 0)
    const stageH = plugin.canvas3d.webgl.gl.canvas.clientHeight || H
    drawFrameCallouts(plugin, ctx, W, H, H / stageH)
    const captions = drawCaptions(ctx, W, H, H / stageH, time)
    drawLogo(ctx, logo, W, H, 0.15)
    const viewport = { x: 0, y: 0, width: W, height: H }
    const out = Vec4()
    const point = Vec3()
    // window coordinates count from the bottom; the picture's rows from the top (renderFrame turns them)
    const project = ([x, y, z]) => {
        cameraProject(out, Vec3.set(point, x, y, z), viewport, projectionView)
        return [out[0], H - out[1], out[3] > 0 ? out[2] : -1]
    }
    return { canvas, project, captions }
}

// times (ms) of the output frames: every `every` timeline steps from 0, plus the last keyframe when the grid misses it;
// with `range` ({ from, to }, exportRange.js; null: the whole movie) from its start to its end
export const getFrameTimes = (every, range = null) => {
    const { getLastKeyframe } = structureStorage()
    const step = globals.timeline.step
    const { from, to } = effectiveRange(range, getLastKeyframe(), step)
    return timesBetween(from, to, step * every)
}

// The codec of an MP4 of width x height: H.264 wherever this computer has it. Another codec (VP9, AV1) only on one with
// no H.264 at all: a size beyond what its H.264 encoder takes (3D side by side full width at 4K, 7680 x 2160) fell back
// to VP9, which QuickTime and most players cannot play in an MP4 -- the file looked corrupted. That size is now "not
// available here".
let hasH264 = null
const videoCodecFor = async (width, height) => {
    if(hasH264 === null) hasH264 = !!(await getFirstEncodableVideoCodec(['avc'], { width: 1280, height: 720 }).catch(() => null))
    return getFirstEncodableVideoCodec(hasH264 ? ['avc'] : ['vp9', 'av1'], { width, height }).catch(() => null)
}

// which video sizes can be encoded here, per 3D layout (side by side full width makes the frame twice as wide), cached
// per session
const encodableSizes = {}
export const getEncodableSizes = (layout = 'off') => {
    if(!encodableSizes[layout]) {
        encodableSizes[layout] = (async () => {
            const out = {}
            for(const size of VIDEO_SIZES) {
                const { width, height } = stereoGeometry(layout, size.width, size.height)
                out[size.id] = await videoCodecFor(width, height)
            }
            return out
        })()
    }
    return encodableSizes[layout]
}

// Renders the timeline, whole or a part of it (`opts.range`: { from, to } in ms, exportRange.js; the video starts at
// `from`). `opts`: format 'mp4' | 'gif' | 'png', width, height, every, quality (mp4), stereo (mp4:
// { layout, depth, screenPlane }, stereo.js; layout 'off' or none: a normal video). `onFrame(index,
// total, canvas)` is called after each frame is composed (progress, live preview). Resolves with
// { data, mimeType, extension, width, height, fps, frames, seconds, elapsed, codec }; rejects with an Error whose
// `cancelled` is true when cancelled. 'png' (kept from the old HD export, not in the UI for now): every frame is
// written as frame-NNNNN.png into the folder chosen beforehand ('export-png-folder', see exportPngFrames below);
// `data` is null then.
export const renderVideo = async (opts, onFrame = () => {}) => {
    if(exportState.running) throw new Error('An export is already running.')
    const plugin = useStage().getStage()
    const { timeline } = structureSettings()
    if(!plugin?.canvas3d || !timeline.object) throw new Error('No project is open.')

    const W = Math.round(opts.width / 2) * 2
    const H = Math.round(opts.height / 2) * 2
    const fps = 1000 / (globals.timeline.step * opts.every)
    const times = getFrameTimes(opts.every, opts.range)
    // a 3D video (stereo.js): the output frame of its layout, each eye rendered on its own
    const stereo = opts.format === 'mp4' && isStereo(opts.stereo) ? opts.stereo : null
    const geometry = stereo ? stereoGeometry(stereo.layout, W, H) : null
    const OW = geometry ? geometry.width : W
    const OH = geometry ? geometry.height : H
    const stageH = plugin.canvas3d.webgl.gl.canvas.clientHeight || H
    const captionScale = H / stageH
    const maxSize = plugin.canvas3d.webgl.maxRenderbufferSize
    if(W > maxSize || H > maxSize) throw new Error(`This graphics card cannot render ${W} × ${H} images (its limit is ${maxSize} pixels).`)

    exportState.running = true
    exportState.frame = 0
    exportState.total = times.length
    cancelRequested = false
    window.ipcRenderer.send('export-busy', true)

    const startTime = timeline.object.getTime()
    const canvas = document.createElement('canvas')
    canvas.width = OW
    canvas.height = OH
    const ctx = canvas.getContext('2d', { willReadFrequently: opts.format === 'gif' })
    const png = opts.format === 'png'
    // one buffer for every frame: WebGL reads into it (Uint8Array), the 2D canvas puts it (ImageData over the same
    // memory); a 3D video has one per eye instead
    const frameBuffer = geometry ? null : imageBuffer(W, H)
    const stereoBuffers = geometry ? {
        left: imageBuffer(geometry.eye.width, geometry.eye.height),
        right: imageBuffer(geometry.eye.width, geometry.eye.height),
        out: stereo.layout === 'anaglyph' ? imageBuffer(W, H) : null
    } : null
    const t0 = performance.now()

    let output, source, gif, pass, codec = null
    plugin.managers.interactivity.lociHighlights.clearHighlights()
    // the render loop is the export's until it ends: a transition's frame update (useTrajectories.js
    // setFramesTogether) must not start it again
    setLoopControlledElsewhere(true)
    plugin.animationLoop.stop({ noDraw: true })
    try {
        const logo = await loadImage(watermarkUrl)
        pass = getImagePass(plugin)
        await pass.updateBackground()

        if(opts.format === 'gif') {
            gif = GIFEncoder()
        } else if(!png) {
            codec = await videoCodecFor(OW, OH)
            if(!codec) throw new Error(`No video encoder available for ${OW} × ${OH} on this computer.`)
            output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
            source = new CanvasSource(canvas, { codec, quality: new Quality(opts.quality || 'high') })
            output.addVideoTrack(source, { frameRate: fps })
            await output.start()
        }

        for(let i = 0; i < times.length; i++) {
            if(cancelRequested) {
                const e = new Error('Export cancelled.')
                e.cancelled = true
                throw e
            }
            setTimelineTime(timeline, times[i])
            await settle(plugin)
            if(geometry) {
                await renderStereoFrame(plugin, pass, ctx, W, H, stereo, geometry, stereoBuffers, (c) => {
                    drawFrameCallouts(plugin, c, W, H, captionScale)
                    drawCaptions(c, W, H, captionScale, times[i])
                    drawLogo(c, logo, W, H, 0.15)
                })
            } else {
                await renderFrame(plugin, pass, W, H, frameBuffer.pixels)
                ctx.putImageData(frameBuffer.image, 0, 0)
                drawFrameCallouts(plugin, ctx, W, H, captionScale)
                drawCaptions(ctx, W, H, captionScale, times[i])
                drawLogo(ctx, logo, W, H, gif ? 0.2 : 0.15)
            }
            if(gif) {
                const rgba = ctx.getImageData(0, 0, W, H).data
                // the frame's flat colours (background, description boxes) exact, so that they do not blink
                const palette = stablePalette(rgba, quantize)
                gif.writeFrame(applyPalette(rgba, palette), W, H, { palette, delay: 1000 / fps, repeat: 0 })
            } else if(png) {
                const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
                const name = `frame-${String(i + 1).padStart(5, '0')}.png`
                await window.ipcRenderer.invoke('export-png-frame', { name, data: new Uint8Array(await blob.arrayBuffer()) })
            } else {
                await source.add(i / fps, 1 / fps)
            }
            exportState.frame = i + 1
            onFrame(i, times.length, canvas)
        }

        let data = null
        if(gif) {
            gif.finish()
            data = gif.bytes()
        } else if(!png) {
            source.close()
            await output.finalize()
            data = new Uint8Array(output.target.buffer)
        }
        return {
            data,
            mimeType: gif ? 'image/gif' : png ? 'image/png' : 'video/mp4',
            extension: gif ? 'gif' : png ? 'png' : 'mp4',
            width: OW, height: OH, fps, codec: gif ? 'gif' : png ? 'png' : codec,
            stereo: stereo ? stereo.layout : null,
            frames: times.length,
            seconds: times.length / fps,
            elapsed: (performance.now() - t0) / 1000
        }
    } catch(e) {
        if(output) await output.cancel().catch(() => {})
        throw e
    } finally {
        // the project may have been closed meanwhile (plugin disposed): restoring is best effort
        try {
            setLoopControlledElsewhere(false)
            plugin.animationLoop.start({ immediate: true })
            if(timeline.object) setTimelineTime(timeline, startTime)
        } catch(e) {
            console.warn('[export] could not restore the stage:', e)
        }
        // after the stage is back, and on its own: it threw on Retina screens and kept the stage from being drawn again
        if(pass) releaseImagePass(pass)
        setLoopControlledElsewhere(false)
        exportState.running = false
        window.ipcRenderer.send('export-busy', false)
    }
}

// PNG frames of the whole timeline into a folder (the old HD export's "raw images folder"), kept for a later option in
// the export window; for now from DevTools: await __exportPngFrames({ size: '1080p', every: 1 }). Asks for the folder.
export const exportPngFrames = async ({ size = '1080p', every = 1 } = {}) => {
    const s = VIDEO_SIZES.find(v => v.id === size) || VIDEO_SIZES[1]
    const folder = await window.ipcRenderer.invoke('export-png-folder')
    if(!folder) return null
    const result = await renderVideo({ format: 'png', width: s.width, height: s.height, every })
    console.log(`[export] ${result.frames} PNG frames (${s.width} × ${s.height}) in ${folder}, ${result.elapsed.toFixed(1)} s`)
    return { ...result, folder }
}
window.__exportPngFrames = exportPngFrames

// DevTools: which codecs and sizes WebCodecs can encode here (hw = hardware encoder, sw = software) -- for checking
// other platforms (Linux, Windows) without the export window
window.__exportCodecs = async () => {
    const codecs = { 'H.264 High 5.1': 'avc1.640033', 'HEVC Main 5.1': 'hvc1.1.6.L153.B0', 'VP9': 'vp09.00.51.08', 'AV1': 'av01.0.12M.08' }
    const rows = []
    for(const [name, codec] of Object.entries(codecs)) {
        const row = { codec: name }
        for(const { width, height } of VIDEO_SIZES) {
            const res = []
            for(const hardwareAcceleration of ['prefer-hardware', 'prefer-software']) {
                const ok = await window.VideoEncoder.isConfigSupported({ codec, width, height, bitrate: 10e6, framerate: 25, hardwareAcceleration })
                    .then(r => r.supported).catch(() => false)
                res.push(ok ? (hardwareAcceleration === 'prefer-hardware' ? 'hw' : 'sw') : '-')
            }
            row[`${width}x${height}`] = res.join('/')
        }
        rows.push(row)
    }
    console.table(rows)
    return rows
}
