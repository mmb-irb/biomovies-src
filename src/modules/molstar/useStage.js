import { reactive } from 'vue'
import { PluginContext } from 'molstar/lib/mol-plugin/context'
import { DefaultPluginSpec } from 'molstar/lib/mol-plugin/spec'
import { PluginBehaviors } from 'molstar/lib/mol-plugin/behavior'
import useCameraAnimation from '@/modules/molstar/useCameraAnimation'

let stage = reactive({})

// Tools.vue's own CenterAtom button: DefaultPluginSpec() registers
// Camera.FocusLoci (mol-plugin/behavior/dynamic/camera.js) and
// Representation.FocusLoci (.../dynamic/representation.js) by default, both
// of which move the camera on a plain click (and a few other chords) with no
// way to opt out via params alone -- confirmed by reading each one's own
// bindings, this app's own click gestures were deliberately built to use alt
// specifically to avoid colliding with them (see mouseObserver.js's own
// DISTANCE_BINDING comment). Found by the user's own manual testing that this
// native behavior conflicted with CenterAtom's own spec ("leave this button
// as the only way to center") -- excluded from the spec entirely rather than
// worked around, since nothing else in this app relies on either (camera
// focus is always driven explicitly, via useCameraActions.js; this app has
// no "structure focus" UI panel for Representation.FocusLoci's own
// non-camera-moving half to feed either).
const disableNativeFocusLoci = (spec) => {
    spec.behaviors = spec.behaviors.filter((b) =>
        b.transformer !== PluginBehaviors.Camera.FocusLoci &&
        b.transformer !== PluginBehaviors.Representation.FocusLoci
    )
    return spec
}

// Stage interactions -- mirrors src/modules/ngl/useStage.js's shape
export default function useStage() {

    const createStage = async function (canvas, container) {
        if(stage && stage.dispose) stage.dispose()
        const plugin = new PluginContext(disableNativeFocusLoci(DefaultPluginSpec()))
        await plugin.init()
        const ok = await plugin.initViewerAsync(canvas, container)
        if(!ok) throw new Error('Molstar failed to initialize viewer')

        // Molstar defaults to 'wboit' (Weighted, Blended order-independent
        // transparency) on every non-iOS platform (mol-plugin/features.js's
        // own PluginFeatureDetection.defaultTransparency) -- confirmed by the
        // user's own real HD export of a ball+stick<->spacefill transition
        // (a real regression class this migration was specifically meant to
        // fix, not introduce) that WBOIT visibly under-represents true
        // opacity for a densely self-overlapping alpha<1 representation like
        // a filled-in spacefill: many overlapping spheres along the same
        // view ray outrun WBOIT's single-pass weighted approximation, so the
        // whole transition looked stuck at a lower apparent opacity than the
        // actual alpha value for most of its length, then visibly POPPED to
        // the correct, fully solid look the instant alpha hit exactly 1 (a
        // real state change: alpha===1 bypasses the transparency pass
        // entirely and renders through Molstar's normal, unlimited-depth-
        // complexity opaque path). 'blended' -- plain sequential alpha
        // blending, no fixed per-pixel layer budget to run out of -- is what
        // NGL (built on three.js's own default alpha blending) was already
        // doing, so this is a like-for-like match to the pre-migration
        // baseline, not a new behavior. Costs any exact back-to-front
        // per-triangle sorting ('blended' draws in whatever order Molstar's
        // own Scene already submits primitives, unsorted) but that only
        // risks minor hue-mixing artifacts between distinct transparent
        // objects -- the reported bug is about opacity MAGNITUDE, which the
        // standard "over" compositing operator gets right regardless of
        // draw order.
        //
        // `transparency` lives on the CONTEXT (`Canvas3DContext.Params`,
        // canvas3d.js), not on `Canvas3D` itself -- `Canvas3DParams` (what
        // `plugin.canvas3d.setProps` validates against) has no `transparency`
        // key at all, so an earlier version of this fix called
        // `plugin.canvas3d.setProps({ transparency: 'blended' })` and it was
        // silently a no-op (confirmed by the user's re-test seeing zero
        // difference). Molstar's own XR entry/exit path
        // (mol-canvas3d/canvas3d.js, `~line 379`) does the exact same
        // `ctx.setProps({ transparency: 'blended' })` call on
        // `canvas3dContext`, not `canvas3d` -- that's the correct target.
        plugin.canvas3dContext.setProps({ transparency: 'blended' })

        // Real bug found by the user's own manual testing: switching a
        // representation's style (ball+stick -> spacefill in particular, since
        // spacefill's much bigger per-atom radius grows the scene's bounding
        // sphere the most) silently snapped the camera to a different zoom
        // level, with no app code anywhere asking for that. Root-caused by
        // reading `canvas3d.js`'s own render loop: every scene commit (any
        // representation add/update/Recreate -- setRepresentationType's own
        // style switch goes through exactly this) runs `commitScene`, which
        // -- unless `camera.manualReset` is on -- auto-requests a camera
        // reset whenever `shouldResetCamera()` decides some renderable's own
        // bounding sphere no longer fits inside what the camera was already
        // framing (`b.radius > camera.state.radiusMax`, exactly what happens
        // when spacefill's radius-15 spheres replace ball+stick's radius-3
        // ones). This app already deals out every deliberate camera
        // reset/fit itself and explicitly (`useComponents.js`'s own initial-
        // load `plugin.managers.camera.reset()`, `useCameraActions.js`'s
        // "Center" tool action) -- `manualReset: true` only turns off
        // Molstar's OWN silent auto-reset-on-commit path; those explicit
        // calls go through `requestCameraReset` directly, unconditional on
        // this flag (confirmed by reading its own implementation), so they
        // keep working exactly as before.
        plugin.canvas3d.setProps({ camera: { manualReset: true } })

        // Molstar's default click/hover "Picking Level" is 'residue' -- clicking a
        // cartoon/backbone representation (Molstar's own default preset) resolves to
        // a whole-residue Loci, not a specific atom, which is why atom-level picks
        // for measurements only worked once an atom-resolving representation
        // (ball+stick) was drawn. 'element' keeps picks at atom granularity
        // regardless of which representation is shown -- confirmed via the reference
        // project (BioBB/webs/checking/components/checking/PdbViewer.vue:180).
        plugin.managers.interactivity.setProps({ granularity: 'element' })

        // Phase 5 -- register the custom keyframed-camera animation once per plugin
        // instance, so it's available for plugin.managers.animation.play(...) later.
        useCameraAnimation().registerCameraAnimation(plugin)

        stage = plugin
        return stage
    }

    const getStage = function () {
        return stage
    }

    // Phase 7f: mirrors ngl/mouseControls.js's enableControls/disableControls --
    // NGL removes/re-adds its own named mouse-control bindings; Molstar's
    // trackball controls have no equivalent per-gesture enable/disable API at
    // any level (confirmed by reading TrackballControlsParams and canvas3d.d.ts
    // in full -- no "enabled" toggle exists), so this instead gates ALL pointer
    // interaction with the canvas itself via the DOM -- the one mechanism
    // guaranteed to block every gesture (drag/wheel/click) uniformly regardless
    // of Molstar's own internal wiring. plugin.canvas3d.webgl.gl.canvas is the
    // same real <canvas> element MolstarViewport.vue's own canvasEl ref points
    // to (a WebGL context always exposes its own backing canvas via the
    // standard gl.canvas property).
    const setInteractionEnabled = (plugin, enabled) => {
        plugin.canvas3d.webgl.gl.canvas.style.pointerEvents = enabled ? 'auto' : 'none'
    }

    return {
        stage,
        createStage,
        getStage,
        setInteractionEnabled
    }

}
