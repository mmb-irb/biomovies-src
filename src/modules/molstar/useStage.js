import { reactive } from 'vue'
import { PluginContext } from 'molstar/lib/mol-plugin/context'
import { DefaultPluginSpec } from 'molstar/lib/mol-plugin/spec'
import { PluginConfig } from 'molstar/lib/mol-plugin/config'
import { PluginBehaviors } from 'molstar/lib/mol-plugin/behavior'
import { DefaultTrackballBindings } from 'molstar/lib/mol-canvas3d/controls/trackball'
import { Binding } from 'molstar/lib/mol-util/binding'
import { PluginCommands } from 'molstar/lib/mol-plugin/commands'
import { StateTransform } from 'molstar/lib/mol-state'
import useCameraAnimation from '@/modules/molstar/useCameraAnimation'
import { registerPlddtTheme } from '@/modules/molstar/plddt'

let stage = reactive({})

// The full SsaoParams value the ambient-occlusion effect runs with when it is ON,
// captured once in createStage below. Needed because Molstar models `occlusion`
// as a MappedStatic whose 'off' branch is `PD.Group({})` -- switching the effect
// off therefore DISCARDS its params, so re-enabling it has to hand a complete set
// back rather than an empty object (which would leave SSAO running with no radius,
// bias or sample count). See setAmbientOcclusion.
let occlusionOnParams = null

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
        b.transformer !== PluginBehaviors.Representation.FocusLoci &&
        // Molstar's own keyboard shortcuts: Camera.CameraControls = I (spin), O (rock),
        // T (reset view), G (illumination), Shift+Space (fly mode); State.SnapshotControls =
        // Ctrl+arrows (next/previous/first/last state snapshot). This app has its own
        // menu accelerators, and none of these make sense in it.
        b.transformer !== PluginBehaviors.Camera.CameraControls &&
        b.transformer !== PluginBehaviors.State.SnapshotControls
    )
    return spec
}

// The trackball's bindings for the two ways the stage takes the mouse (useStage().setInteractionMode), made with the
// plugin (disableTrackballKeys below): the mouse gestures move the camera ('camera'), or none does ('pick': clicks and
// hover only).
const CAMERA_GESTURES = ['dragRotate', 'dragRotateZ', 'dragPan', 'dragZoom', 'dragFocus', 'dragFocusZoom', 'scrollZoom', 'scrollFocus', 'scrollFocusZoom']
let cameraBindings = null
let pickBindings = null
let appliedBindings = null

// The trackball's own keyboard bindings (W/A/S/D/R/F move, Q/E roll, Shift+arrows pitch/yaw, Shift boost,
// Ctrl+Space pointer lock), which Molstar matches regardless of extra modifiers: Ctrl+W zoomed the
// structure, and Shift+Left/Right (this app's "previous/next frame") rotated it. The mouse bindings
// are left as they are, except while the stage only takes clicks (the 'pick' bindings, setInteractionMode).
// Applied through `canvas3d.setAttribs` because bindings are attribs, not props.
const disableTrackballKeys = (plugin) => {
    const bindings = { ...DefaultTrackballBindings }
    for(const name of Object.keys(bindings)) {
        if(name.startsWith('key') || name === 'boostMove' || name === 'enablePointerLock') bindings[name] = Binding.Empty
    }
    cameraBindings = bindings
    pickBindings = { ...bindings }
    for(const name of CAMERA_GESTURES) pickBindings[name] = Binding.Empty
    plugin.canvas3d.setAttribs({ trackball: { bindings } })
    appliedBindings = 'camera'
}

// Stage interactions -- mirrors src/modules/ngl/useStage.js's shape
export default function useStage() {

    const createStage = async function (canvas, container) {
        if(stage && stage.dispose) stage.dispose()
        const spec = disableNativeFocusLoci(DefaultPluginSpec())
        // WebGL drawn by the processor (SwiftShader) where there is no usable graphics card (a virtual machine, a remote
        // desktop, GitHub's runners): Mol* refuses it by default ("Could not create a WebGL rendering context"), and no
        // project could open; slow, but drawn. Nothing changes where there is a graphics card.
        spec.config = [...(spec.config || []), [PluginConfig.General.AllowMajorPerformanceCaveat, true]]
        const plugin = new PluginContext(spec)
        await plugin.init()
        const ok = await plugin.initViewerAsync(canvas, container)
        if(!ok) throw new Error('Molstar failed to initialize viewer')

        disableTrackballKeys(plugin)
        // AlphaFold's confidence colours, not in DefaultPluginSpec (molstar/plddt.js)
        registerPlddtTheme(plugin)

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
        // complexity opaque path).
        //
        // That was first fixed by switching to 'blended' -- plain sequential
        // alpha blending, no fixed per-pixel layer budget to run out of, which
        // is what NGL (built on three.js's own default alpha blending) was
        // already doing. It fixed the opacity MAGNITUDE, but the trade-off
        // noted at the time ("only risks minor hue-mixing artifacts between
        // distinct transparent objects") was badly understated, and the user's
        // own next HD export showed why: during a transition where a protein
        // and a lipid membrane are BOTH mid-fade, the protein rendered as if it
        // were behind the membrane for the whole transition, then snapped in
        // front the instant both reached alpha 1 -- an even more obvious
        // "jumping" artifact than the original one. Confirmed by reading
        // mol-gl/renderer.js's own renderBlendedTransparent: it does
        // `state.depthMask(false)` and then walks `group.renderables` in
        // whatever order Scene already holds them, with no back-to-front sort
        // whatsoever. So with two overlapping alpha<1 representations, whichever
        // Molstar happens to submit LAST wins every shared pixel regardless of
        // actual depth -- not a subtle hue artifact but a wholesale, wrong
        // occlusion order. At alpha exactly 1 both become opaque
        // (scene.js's calculateHasOpaque), get real depth testing, and the
        // correct order appears in one frame: the pop.
        //
        // 'dpoit' (Depth Peeling order-independent transparency) is the third
        // option Molstar offers and the only one that gets BOTH right: dual
        // depth peeling resolves the transparent fragments per pixel in true
        // depth order and composites them with the ordinary "over" operator
        // (mol-canvas3d/passes/{draw,dpoit}.js), so occlusion order is correct
        // AND accumulated opacity is exact -- unlike WBOIT's single-pass
        // weighted average, which is what caused the original magnitude bug.
        // Safe to request unconditionally: DrawPass falls back to 'blended' by
        // itself if the required WebGL extensions are missing (draw.js's own
        // `this.transparencyMode = this.dpoit.supported ? 'dpoit' : 'blended'`),
        // so the worst case is exactly today's behavior.
        //
        // The one real limit is the peel budget: `dpoitIterations`
        // (Canvas3DParams, default 2) caps how many transparent layers per pixel
        // are resolved, and anything deeper is dropped -- which would read as
        // under-opacity again, the original complaint. A whole lipid membrane is
        // easily deep enough to matter, so this is the knob to turn first if any
        // magnitude problem comes back; it costs a full extra transparent-
        // geometry pass per iteration, hence not raised pre-emptively here.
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
        // `dpoitIterations` is the opposite: it really does live on
        // `Canvas3DParams`, so it goes through `plugin.canvas3d.setProps`.
        plugin.canvas3dContext.setProps({ transparency: 'dpoit' })

        // Real bug found by the user's own manual testing, with a real HD export as
        // evidence: during a transition whose two sides are the same geometry (a
        // pure colour change), the structure abruptly lost all of its shading for
        // two frames in the middle and got it back afterwards -- reported as a
        // sudden "big difference of opacity", but nothing about the opacity changed
        // at those frames at all.
        //
        // Root-caused arithmetically, not guessed. Molstar enables screen-space
        // ambient occlusion by DEFAULT (`PostprocessingParams.occlusion` is
        // `PD.MappedStatic('on', ...)`, mol-canvas3d/passes/postprocessing.js) and
        // this app has never configured postprocessing at all, so it inherits that.
        // Whether AO also covers TRANSPARENT geometry is then gated, per frame, on
        // `SsaoPass.isTransparentEnabled` (mol-canvas3d/passes/ssao.js):
        //
        //     scene.opacityAverage < 1 && scene.transparencyMin < props.transparentThreshold
        //
        // with `transparentThreshold` defaulting to 0.4. `scene.transparencyMin`
        // (mol-gl/scene.js's calculateTransparencyMin) is the smallest `1 - alpha`
        // over the visible primitives, so during the old symmetric crossfade it was
        // `min(t, 1-t)` -- which rises above 0.4 for exactly the middle fifth of
        // every transition. Worked through against the user's own frame numbers for
        // a 26->39 transition: AO on through frame 31, OFF at 32 and 33, back on at
        // 34 -- an exact match for the two frames they flagged.
        //
        // Raising the threshold to 1 makes the test `transparencyMin < 1`, i.e.
        // true whenever anything on screen is transparent at all, so the effect can
        // no longer switch itself on and off partway through a fade. It only ever
        // widens when transparent AO applies; it cannot disable AO anywhere it
        // already worked. Note this is the one postprocessing param that has to be
        // set explicitly rather than left default -- the coverage-preserving
        // crossfade (transitionControls.js) independently guarantees one side of
        // every transition is fully opaque, which keeps the OPAQUE half of the same
        // pass fed with a real depth buffer throughout, but it cannot affect this
        // threshold.
        //
        // `canvas3d.setProps` merges `postprocessing` with a SHALLOW Object.assign
        // (canvas3d.js `~line 1116`), so the whole `occlusion` mapped-static value
        // has to be handed over intact rather than just the one param -- hence
        // spreading the live params, and carrying the existing `name` through
        // instead of hardcoding 'on', so this only ever adjusts the threshold and
        // never silently switches the effect itself on or off.
        const occlusion = plugin.canvas3d.props.postprocessing.occlusion
        occlusionOnParams = { ...occlusion.params, transparentThreshold: 1 }
        plugin.canvas3d.setProps({
            postprocessing: {
                occlusion: { name: occlusion.name, params: occlusionOnParams }
            }
        })

        // Choosing between the three transparency modes is a purely visual
        // judgement call on real projects, and this is now the third attempt at
        // it -- so expose it as a DevTools-only hook, rather than needing a rebuild per
        // comparison. `__setMolstarTransparency('wboit'|'blended'|'dpoit', n?)`;
        // the optional second argument sets `dpoitIterations` (1-10, see above).
        // Logs the mode DrawPass actually ended up in, which is not necessarily
        // the one requested (the 'dpoit' -> 'blended' fallback above).
        // The plugin of the moment (stage), not this one: kept by the hook, a closed project's stayed in memory.
        window.__setMolstarTransparency = (mode, iterations) => {
            const plugin = stage
            if(!plugin?.canvas3d) return
            plugin.canvas3dContext.setProps({ transparency: mode })
            if(iterations !== undefined) plugin.canvas3d.setProps({ dpoitIterations: iterations })
            // forces the next frame to actually redraw with the new mode rather
            // than waiting for some unrelated scene change to dirty it
            plugin.canvas3d.update(void 0, true)
            plugin.canvas3d.requestDraw()
            console.log(`Molstar transparency requested: "${mode}", actually active: "${plugin.canvas3dContext.passes.draw.transparency}", dpoitIterations: ${plugin.canvas3d.props.dpoitIterations}`)
        }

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

        // Real bug found by the user: reopening a project SOMETIMES, randomly, shows
        // the structure absurdly zoomed in (a ~20 A window onto a ~200 A object) while
        // most opens are fine. Root-caused in `canvas3d.js`'s `resolveCameraReset`,
        // not guessed: every camera reset REQUEST -- the explicit
        // `plugin.managers.camera.reset()` at the end of loadFileToStage (which runs
        // before any representation exists), the project's initial-orientation
        // `requestCameraReset`, even `syncVisibility`'s own radiusMax === 0 fallback,
        // which `manualReset` does not gate -- is resolved on the next render tick
        // against whatever `scene.boundingSphereVisible` is AT THAT MOMENT, and with
        // `trackball.autoAdjustMinMaxDistance` on (the default) that runs
        //
        //     controls.setProps({ maxDistance: max(10 * radius, 20) })
        //
        // BEFORE its own `radius > 0` check. A reset that lands while the structure is
        // still being committed (empty or partial sphere) therefore pins maxDistance
        // to 20 A, and `checkDistances` in controls/trackball.js then drags the eye
        // back to that distance on the next frame, whatever the keyframe's real camera
        // distance is. Whether it happens is a pure race between the commit queue and
        // the render loop, hence "sometimes".
        //
        // This app owns camera framing itself (`manualReset` above, explicit
        // keyframes), so Molstar's per-reset distance clamp is turned off. `minDistance`
        // keeps the exact value the auto mode always produced (factor 0 * radius plus
        // padding 5), so zooming in is unchanged; `maxDistance` falls back to its
        // 1e150 default, and `checkDistances` still bounds it by `camera.state.radiusMax * 1000`.
        plugin.canvas3d.setProps({ trackball: { minDistance: 5, autoAdjustMinMaxDistance: { name: 'off', params: {} } } })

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

    // A project closed (MolstarViewport.vue): the plugin emptied, disposed and forgotten. Disposing it leaves its state
    // trees as they were (the structure, the trajectory, every model and representation built from them; the behaviors'
    // last structure), and the closed editor can stay reachable after it closes (Vue 3.2 keeps the elements of hoisted
    // static nodes and of transitions, and through their listeners the components and their closures), so both trees
    // are removed first: 4.4 GB stayed in memory after closing a project with a trajectory of a million atoms.
    const disposeStage = function () {
        const plugin = stage
        stage = reactive({})
        if(!plugin?.dispose) return
        Promise.resolve()
            .then(() => plugin.clear())
            .then(() => PluginCommands.State.RemoveObject(plugin, { state: plugin.state.behaviors, ref: StateTransform.RootRef }))
            .catch(e => console.warn('[stage] could not empty the closed project\'s stage:', e))
            .finally(() => {
                plugin.dispose()
                // collected now (background.js exposes gc), once the start screen has reset the project's storage and
                // history: left to V8, it was not while the start screen sat idle
                setTimeout(() => {
                    try { window.gc?.() } catch (e) { /* not exposed */ }
                }, 1000)
            })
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
    //
    // Three ways now (timeline/stageInteraction.js decides which): 'camera', all of it (a single clip keyframe selected, or
    // exploration mode); 'pick', clicks and hover with every camera gesture off, the trackball's mouse bindings emptied
    // (the cursor resting on a clip with nothing selected: Alt + clicks add that clip's distances, angles and labels);
    // 'none', nothing. Clicks reach Molstar's interaction events (mouseObserver.js bindClickPicking) whatever the
    // trackball's bindings are.
    const setInteractionMode = (plugin, mode) => {
        plugin.canvas3d.webgl.gl.canvas.style.pointerEvents = mode === 'none' ? 'none' : 'auto'
        const bindings = mode === 'pick' ? 'pick' : 'camera'
        if(!cameraBindings || bindings === appliedBindings) return
        plugin.canvas3d.setAttribs({ trackball: { bindings: bindings === 'pick' ? pickBindings : cameraBindings } })
        appliedBindings = bindings
    }

    // User-facing on/off switch for ambient occlusion (the soft contact shading
    // that darkens crevices where surfaces come close together, which is what
    // makes a structure read as three-dimensional rather than flat).
    //
    // Requested by the user as an escape hatch for a defect that cannot be fixed
    // any other way: during a transition between two representations that are
    // EXACTLY coincident (same style, same radius) but differently coloured, the
    // occlusion visibly fades out and then snaps back on the final frame.
    // Root-caused in Molstar's own shaders rather than guessed --
    // `mol-gl/shader/ssao.frag.js` multiplies a TRANSPARENT occluder's occlusion
    // contribution by that occluder's own alpha (`sampleDepthWithAlpha.y`, twice),
    // and the depth function is `gl.LESS` (renderer.js only ever changes it inside
    // renderDepthOpaqueBack, restoring it immediately), so at exactly equal depth
    // the FIRST-submitted fragment wins the transparent-depth write -- the
    // outgoing side, created first, whose alpha is precisely what has to fade for
    // the colour to change at all under dpoit's MAX front-colour blend. Occlusion
    // strength and the colour crossfade are therefore hard-wired to the same
    // number, in opposite directions. No alpha schedule can satisfy both, and a
    // geometric offset to break the coincidence was tried and reverted: a radial
    // nudge is mostly LATERAL for thin geometry, so ball+stick and line
    // representations rendered visibly doubled instead.
    //
    // Necessarily GLOBAL rather than per-representation, which is what the user
    // asked about first: ambient occlusion is a screen-space post-process
    // computed from the whole canvas depth buffer (`Canvas3DParams.postprocessing.
    // occlusion`), and `mol-repr/representation.js`'s own Representation.State has
    // no occlusion field at all -- confirmed by grepping every file under
    // mol-repr/ for "occlusion", which finds nothing. There is no way to exempt a
    // single representation from it.
    const setAmbientOcclusion = (plugin, enabled) => {
        if(!plugin?.canvas3d) return
        plugin.canvas3d.setProps({
            postprocessing: {
                occlusion: enabled
                    // `occlusionOnParams` is captured in createStage while the
                    // effect is still in its default ON state, so this always has
                    // a complete params set to restore -- see its declaration.
                    ? { name: 'on', params: occlusionOnParams ?? {} }
                    : { name: 'off', params: {} }
            }
        })
        // no explicit redraw needed: canvas3d.setProps ends in its own
        // requestDraw() unless told not to (canvas3d.js `~line 1153`)
    }

    return {
        stage,
        createStage,
        getStage,
        disposeStage,
        setInteractionMode,
        setAmbientOcclusion
    }

}
