// What the movie holds, for the describeTimeline command (commands/definitions.js): its clips in time order with their
// representations, camera and trajectory, the transitions and fades between them, the descriptions and the scene's
// settings, in the words and with the references (numbers, ids) the other commands take. A pure function of a project's
// state as generateStructure (utils/common.js) makes it, the object saved in the project file and in every undo step:
// checked in node on project files.
import matrixUtils from '@/modules/utils/matrix'
import globals from '@/globals'

const { decomposeMatrix4 } = matrixUtils()

// ms (the timeline's unit) to seconds
export const seconds = (ms) => Math.round(ms / 10) / 100

const round = (value, digits) => Math.round(value * 10 ** digits) / 10 ** digits

// How the camera moves during an item, from the orientations of its two keyframes (NGL-style matrices: translation the
// point looked at, negated; rotation; scale the distance to it, molstar/useCameraMigration.js): degrees turned, how much
// closer it gets (above 1) or further (below 1), and Ångströms the point looked at moves.
export const cameraMove = (start, end) => {
    if(!start || !end) return null
    try {
        const a = decomposeMatrix4(start)
        const b = decomposeMatrix4(end)
        const dot = Math.min(1, Math.abs(a.rotation.dot(b.rotation)))
        return {
            turn: round(2 * Math.acos(dot) * 180 / Math.PI, 1),
            zoom: b.scale.x > 0 ? round(a.scale.x / b.scale.x, 2) : 1,
            move: round(a.translation.distanceTo(b.translation), 1)
        }
    } catch (e) {
        return null
    }
}

// a representation as the commands take it (addRepresentation)
export const describeRepresentation = (item, number) => {
    const p = item.properties
    const custom = p.selection.id === 'custom'
    const described = {
        number,
        id: item.id,
        selection: custom ? (p.selectionText || '*') : p.selection.id
    }
    if(custom && p.distBased && (p.selectionText || '').trim()) described.within = { distance: p.distance, wholeResidues: !!p.wholeRes }
    described.style = p.style.id
    described.colorScheme = p.colorScheme.id
    if(p.colorScheme.id === 'uniform') described.color = p.color
    described.opacity = p.opacity
    if(p.radius !== null && p.radius !== undefined) described.radius = p.radius
    described.visible = item.visible !== false
    if(p.showInteractions) described.interactions = true
    return described
}

// A description as the commands take it (addDescription). One that changes between its keyframes
// (captions/captionAnimation.js) has its position, size and opacity at the last keyframe in `atLastKeyframe`, and its
// easing; the others are at its first.
export const describeDescription = (caption, keyframes, number) => {
    const p = caption.props || {}
    const described = {
        number,
        id: caption.id,
        start: seconds(keyframes[0].val),
        end: seconds(keyframes[1].val),
        text: p.text,
        position: p.position,
        size: p.size,
        font: p.font,
        color: p.color,
        background: p.background,
        backgroundVisible: p.opaque !== false,
        opacity: p.opacity ?? 1,
        appear: p.appear || 'fade',
        fadeIn: seconds(p.fadeIn || 0),
        disappear: p.disappear || 'fade',
        fadeOut: seconds(p.fadeOut || 0)
    }
    if(p.animate && p.end) {
        described.atLastKeyframe = {
            position: p.end.position ?? p.position,
            size: p.end.size ?? p.size,
            opacity: p.end.opacity ?? p.opacity ?? 1
        }
        described.easing = p.easing || 'ease-in-out'
    }
    return described
}

// a clip's labels and measurements (structureStorage.js addStorageLabel, addNewDistance) as the commands give them,
// numbered in their order in the clip; their atoms as the commands take them ("145:A.SG": the stored "/0" left out)
const atomOf = (stored) => String(stored || '').replace(/\/\d+$/, '')
// a callout's placement: by itself out of the structure (with its gap) or fixed (with its offset), as plain numbers
const calloutOf = (p) => p.placement === 'fixed'
    ? { placement: 'fixed', offset: { x: (p.offset || globals.calloutOffset).x, y: (p.offset || globals.calloutOffset).y } }
    : { placement: 'auto', gap: p.gap ?? globals.calloutGap }
export const describeLabel = (label, number) => {
    const p = label.properties || {}
    return { number, id: label.id, at: atomOf(p.selection), text: p.text, size: p.size, color: p.color, background: p.background, backgroundVisible: p.opaque !== false, callout: !!p.callout, ...(p.callout ? calloutOf(p) : {}), ...(p.transitions === false ? { transitions: false } : {}) }
}
export const describeMeasurement = (item, number) => {
    const p = item.properties || {}
    const angle = item.kind === 'angle'
    const value = item[item.kind]
    return {
        number,
        id: item.id,
        kind: angle ? 'angle' : 'distance',
        atoms: (p.atomPair?.[0] || p.atomTriple?.[0] || []).map(atomOf),
        ...(value !== undefined ? { value: angle ? `${value}°` : `${value} Å` } : {}),
        size: p.labelSize,
        color: p.color,
        // shown only while its clip is (transitions/stillAnnotations.js); said only when so
        ...(p.transitions === false ? { transitions: false } : {})
    }
}

export const describeTimelineData = (project) => {
    const settings = project.settings || {}
    const entries = project.representations || []
    const keyframesOf = new Map((project.storedRepresentations || []).map(item => [item.id, item.keyframes]))
    const timed = (entry) => {
        const kfs = keyframesOf.get(entry.id)
        return kfs && kfs.length === 2 ? { entry, kfs } : null
    }
    const byStart = (a, b) => a.kfs[0].val - b.kfs[0].val

    const clips = entries.filter(entry => entry.type === 'clip').map(timed).filter(Boolean).sort(byStart)
    const clipNumber = new Map(clips.map((item, i) => [item.entry.id, i + 1]))
    const trans = entries.filter(entry => entry.type === 'trans').map(timed).filter(Boolean).sort(byStart)
    const transitions = trans.filter(item => item.entry.init && item.entry.end)
    const fades = trans.filter(item => !item.entry.init !== !item.entry.end)

    const describedClips = clips.map(({ entry, kfs }, i) => {
        const clip = {
            number: i + 1,
            id: entry.id,
            start: seconds(kfs[0].val),
            end: seconds(kfs[1].val),
            duration: seconds(kfs[1].val - kfs[0].val),
            representations: (entry.list || []).map((item, j) => describeRepresentation(item, j + 1)),
            camera: cameraMove(kfs[0].orientation, kfs[1].orientation)
        }
        const labels = (entry.labels || []).map((item, j) => describeLabel(item, j + 1))
        const measurements = (entry.others || []).map((item, j) => describeMeasurement(item, j + 1))
        if(labels.length) clip.labels = labels
        if(measurements.length) clip.measurements = measurements
        if(settings.isTraj && entry.trajectory) {
            const fit = entry.trajectory.settingsFit || {}
            clip.trajectory = { play: !!entry.trajectory.status, range: fit.range, step: fit.step, timeout: fit.timeout, reverse: !!fit.bounce, smooth: !!fit.smooth }
        }
        return clip
    })

    const describedTransitions = transitions.map(({ entry, kfs }, i) => ({
        number: i + 1,
        id: entry.id,
        from: clipNumber.get(entry.init) ?? null,
        to: clipNumber.get(entry.end) ?? null,
        start: seconds(kfs[0].val),
        end: seconds(kfs[1].val),
        duration: seconds(kfs[1].val - kfs[0].val)
    }))
    const describedFades = fades.map(({ entry, kfs }, i) => ({
        number: i + 1,
        id: entry.id,
        clip: clipNumber.get(entry.init || entry.end) ?? null,
        side: entry.end ? 'in' : 'out',
        start: seconds(kfs[0].val),
        end: seconds(kfs[1].val),
        duration: seconds(kfs[1].val - kfs[0].val)
    }))

    const captionKeyframes = new Map((project.storedCaptions || []).map(item => [item.id, item.keyframes]))
    const descriptions = (project.captions || [])
        .map(caption => ({ caption, kfs: captionKeyframes.get(caption.id) }))
        .filter(item => item.kfs && item.kfs.length === 2)
        .sort((a, b) => a.kfs[0].val - b.kfs[0].val)
        .map((item, i) => describeDescription(item.caption, item.kfs, i + 1))

    const ends = [...clips, ...trans].map(item => item.kfs[1].val)
    for(const item of project.storedCaptions || []) if(item.keyframes?.[1]) ends.push(item.keyframes[1].val)

    return {
        duration: seconds(ends.length ? Math.max(...ends) : 0),
        structures: [{
            name: settings.currentFile || null,
            frames: settings.isTraj ? (settings.controlFrames?.frameCount || null) : null,
            clips: describedClips,
            transitions: describedTransitions,
            fades: describedFades
        }],
        descriptions,
        scene: {
            background: `#${settings.bgColor || 'f1f1f1'}`,
            camera: settings.cameraType || 'perspective',
            ambientOcclusion: settings.ambientOcclusion !== false
        }
    }
}
