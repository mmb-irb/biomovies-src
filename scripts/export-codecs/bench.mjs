// Page side of the video export check (see run.js). Same libraries and choices as src/modules/videos/useExport.js.
import { Output, Mp4OutputFormat, BufferTarget, CanvasSource, Quality, getFirstEncodableVideoCodec, Input, BufferSource, ALL_FORMATS } from '../../node_modules/mediabunny/dist/bundles/mediabunny.mjs'
import { GIFEncoder, quantize, applyPalette } from '../../node_modules/gifenc/dist/gifenc.esm.js'

const SIZES = [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]
const CODECS = { 'H.264 High 5.1': 'avc1.640033', 'H.264 High 4.0': 'avc1.640028', 'HEVC': 'hvc1.1.6.L153.B0', 'VP9': 'vp09.00.51.08', 'AV1': 'av01.0.12M.08' }
const log = (line) => window.bench.log(line)

const report = { sizes: SIZES.map(([w, h]) => `${w}x${h}`), codecs: [], exportCodecs: [], speeds: [] }

const webgl2 = () => {
    const gl = document.createElement('canvas').getContext('webgl2')
    if(!gl) return null
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    return `${renderer}; max renderbuffer ${gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)}; float colour buffers ${!!gl.getExtension('EXT_color_buffer_float')}`
}

const support = async (codec, width, height) => {
    const out = []
    for(const hardwareAcceleration of ['prefer-hardware', 'prefer-software']) {
        const ok = await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: 10e6, framerate: 25, hardwareAcceleration })
            .then(r => r.supported).catch(() => false)
        out.push(ok ? (hardwareAcceleration === 'prefer-hardware' ? 'hw' : 'sw') : '-')
    }
    return out.join('/')
}

// 100 frames of a moving gradient and text, drawn on a 2D canvas and encoded as the export does; then read back
const encode = async (width, height) => {
    const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width, height })
    if(!codec) return { size: `${width}x${height}`, error: 'no encoder' }
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    let config
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() })
    const source = new CanvasSource(canvas, { codec, quality: new Quality('high'), onEncoderConfig: (c) => { config = c } })
    output.addVideoTrack(source, { frameRate: 25 })
    await output.start()
    const n = 100
    const t0 = performance.now()
    for(let i = 0; i < n; i++) {
        const g = ctx.createLinearGradient(0, 0, width, height)
        g.addColorStop(0, `hsl(${i * 3}, 60%, 45%)`)
        g.addColorStop(1, '#111')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, width, height)
        ctx.fillStyle = '#fff'
        ctx.font = `${height / 15}px sans-serif`
        ctx.fillText(`frame ${i}`, width / 2 + 300 * Math.sin(i / 8), height / 2)
        await source.add(i / 25, 1 / 25)
    }
    source.close()
    await output.finalize()
    const seconds = (performance.now() - t0) / 1000
    const data = new Uint8Array(output.target.buffer)
    window.bench.save(`export-${width}x${height}.mp4`, data)
    const input = new Input({ source: new BufferSource(output.target.buffer), formats: ALL_FORMATS })
    const track = await input.getPrimaryVideoTrack()
    const stats = await track.computePacketStats()
    return {
        size: `${width}x${height}`,
        codec: config.codec,
        mode: config.bitrateMode || 'bitrate',
        hardwareAcceleration: config.hardwareAcceleration || 'no-preference',
        fps: +(n / seconds).toFixed(1),
        megabytes: +(data.byteLength / 1e6).toFixed(2),
        readBack: `read back: ${stats.packetCount} frames, ${stats.averagePacketRate.toFixed(1)} fps, ${(stats.averageBitrate / 1e6).toFixed(1)} Mbit/s`
    }
}

const gif = () => {
    const w = 800, h = 450
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const encoder = GIFEncoder()
    const t0 = performance.now()
    for(let i = 0; i < 50; i++) {
        const g = ctx.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, `hsl(${i * 5}, 70%, 50%)`)
        g.addColorStop(1, '#222')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        const rgba = ctx.getImageData(0, 0, w, h).data
        const palette = quantize(rgba, 256)
        encoder.writeFrame(applyPalette(rgba, palette), w, h, { palette, delay: 80, repeat: 0 })
    }
    encoder.finish()
    const seconds = (performance.now() - t0) / 1000
    return `${(50 / seconds).toFixed(1)} frames/s, ${(encoder.bytes().byteLength / 1e6).toFixed(2)} MB`
}

try {
    report.webgl = webgl2()
    log(`WebGL2: ${report.webgl || 'not available'}`)
    if(typeof VideoEncoder === 'undefined') throw new Error('WebCodecs VideoEncoder is not available')
    for(const [name, codec] of Object.entries(CODECS)) {
        const row = { codec: name, support: [] }
        for(const [w, h] of SIZES) row.support.push(await support(codec, w, h))
        report.codecs.push(row)
        log(`${name}: ${row.support.join('  ')}`)
    }
    for(const [w, h] of SIZES) report.exportCodecs.push({ size: `${w}x${h}`, codec: await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1'], { width: w, height: h }) })
    for(const [w, h] of [[1920, 1080], [3840, 2160]]) {
        const s = await encode(w, h).catch(e => ({ size: `${w}x${h}`, error: String(e && e.message || e) }))
        report.speeds.push(s)
        log(`${s.size}: ${JSON.stringify(s)}`)
    }
    report.gif = gif()
} catch(e) {
    report.error = String(e && e.stack || e)
}
window.bench.report(report)
