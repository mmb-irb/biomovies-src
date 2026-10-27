// The movie's scene, the same all along: the stage's background colour, the camera's projection (perspective or
// orthographic) and ambient occlusion (contact shading), kept in the project's settings (structureSettings: bgColor, a
// hex without '#'; cameraType; ambientOcclusion). `changeScene` changes them, stored then on the stage; the apply
// functions put what is stored on the stage (the tools when the editor opens, undo / redo). The tools strip
// (Background.vue, Camera.vue, AmbientOcclusion.vue), undo / redo (useStructureHistory.js) and the setScene command
// (commands/sceneCommands.js). History is the caller's.
import structureSettings from '@/modules/structure/structureSettings'

const { getProperty, setProperty } = structureSettings()

// the editor's Mol* modules, loaded when first needed (as the tools did): this module is loaded with the editor
let molstarPromise = null
const getMolstar = () => {
    if(!molstarPromise) {
        molstarPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useCamera'),
            import('molstar/lib/mol-util/color')
        ]).then(([stageMod, cameraMod, colorMod]) => ({
            getStage: stageMod.default().getStage,
            setAmbientOcclusion: stageMod.default().setAmbientOcclusion,
            getCameraSnapshot: cameraMod.default().getCameraSnapshot,
            setCameraSnapshot: cameraMod.default().setCameraSnapshot,
            Color: colorMod.Color
        }))
    }
    return molstarPromise
}

// The background: on the stage's element (seen while the canvas is hidden, useStructureHistory.js) and on Mol*'s
// canvas, which paints its own on every render (mol-gl/renderer.js `backgroundColor`), so that the element alone is
// not seen under it.
export const applyBackground = async () => {
    const hex = getProperty('bgColor')
    const viewport = document.querySelector('#viewport')
    if(viewport) viewport.style.backgroundColor = '#' + hex
    const m = await getMolstar()
    const plugin = m.getStage()
    if(plugin?.canvas3d) plugin.canvas3d.setProps({ renderer: { backgroundColor: m.Color.fromHexStyle('#' + hex) } })
}

// The projection, on the camera now: Mol*'s camera snapshot carries the mode, so the current one is asked for again
// with it (at once). The timeline applies it with every keyframe's camera (useTimeline.js, matrixToSnapshot's `mode`).
export const applyCameraType = async () => {
    const m = await getMolstar()
    const plugin = m.getStage()
    if(!plugin?.canvas3d) return
    m.setCameraSnapshot(plugin, { ...m.getCameraSnapshot(plugin), mode: getProperty('cameraType') })
}

// Ambient occlusion: for the whole stage, a post-process of the canvas (molstar/useStage.js setAmbientOcclusion). A
// project or history entry from before the setting has none: on.
export const applyAmbientOcclusion = async () => {
    const m = await getMolstar()
    m.setAmbientOcclusion(m.getStage(), getProperty('ambientOcclusion') ?? true)
}

// Changes the scene: any of `background` (a hex, '#' optional), `camera` ('perspective' or 'orthographic') and
// `ambientOcclusion` (true or false); stored, then on the stage.
export const changeScene = async ({ background, camera, ambientOcclusion } = {}) => {
    const applied = []
    if(background !== undefined) {
        setProperty('bgColor', background.replace(/^#/, ''))
        applied.push(applyBackground())
    }
    if(camera !== undefined) {
        setProperty('cameraType', camera)
        applied.push(applyCameraType())
    }
    if(ambientOcclusion !== undefined) {
        setProperty('ambientOcclusion', ambientOcclusion)
        applied.push(applyAmbientOcclusion())
    }
    await Promise.all(applied)
}
