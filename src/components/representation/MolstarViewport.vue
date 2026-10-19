<template>
  <!-- Phase 7c-i-a -- #stage/#viewport (and the extra wrapping div around the
  canvas, matching NGL's own #viewport > div > canvas shape) are load-bearing ids
  a surprising number of OTHER, unrelated components/modules already assume exist
  on whichever viewport is mounted -- Background.vue/Handler.vue/StatusBar.vue/
  Tools.vue/LetterboxingMattes.vue and commonRepresentations.js/useCaptions.js/
  useStructureHistory.js all do direct document.querySelector("#stage"/"#viewport"/
  "#viewport div canvas") calls. The #stage/#viewport width/height/position rules
  used to come from the unscoped <style> block of the NGL Viewport.vue; that file is
  gone, so the same rules now live in this component's own (deliberately UNSCOPED)
  <style> block at the bottom. Found the hard way: the first draft's
  plain, unlabeled wrapper div made Background.vue's unguarded
  document.querySelector("#viewport") return null and throw during setup(), which
  cascaded into corrupting the rest of Tools.vue's own mount (Handler.vue's
  unrelated #handler query then also failed) -- not two separate bugs, one root
  cause surfacing as two crashes. -->
  <div id="stage">
    <LetterboxingMattes v-if="loadLetterBoxing" />
    <div id="viewport" ref="containerEl">
      <!-- Full-size wrapper, on purpose: Molstar resizes its canvas from a ResizeObserver on the
           canvas's PARENT element (mol-util/input/input-observer.js). With no height of its own
           this div took its height from the canvas, so a change in the stage's height never
           changed the wrapper's size, the observer never fired and the canvas kept its old
           height (dragging the stage/timeline divider, fullscreen) while horizontal resizes
           worked, since a block's width always follows its container. -->
      <div style="width: 100%; height: 100%;">
        <canvas ref="canvasEl" style="width: 100%; height: 100%; display: block;"></canvas>
      </div>
    </div>
    <!-- Tools.vue's own Tooltips/Rotations buttons: real Viewport.vue's own
    template mounts these two the same way, right after #viewport -- neither
    was ever mounted here at all, the real gap behind "Legend does nothing"/
    "KFActions does nothing" (both fully backend-agnostic components already;
    bindHoverLegend/spinCamera/translateCamera had nothing to actually render
    into or be triggered from). -->
    <Legend />
    <KFActions v-if="stageLoaded" />
    <!-- Phase 5 debug overlay -- shows frames captured via window.__molstarPhase2.captureFrames() -->
    <div ref="framesEl" style="position: absolute; top: 8px; left: 8px; display: flex; gap: 4px; flex-wrap: wrap; max-width: 90%;"></div>
  </div>
</template>

<script>
// Phase 1 migration viewer -- grows toward feature parity with Viewport.vue in
// isolation, reachable only via the dev-only route. See
// docs/molstar-migration-scoping.md and the molstar-migration plan for context.
// Takes the same props as the real Viewport.vue so later phases can keep extending
// this as a true drop-in candidate, even though only `path` is used so far.
import { ref, computed, onMounted, onBeforeUnmount, inject } from 'vue'
import globals from '@/globals'
import useFlags from '@/modules/common/useFlags'
// setCurrentRepresentation only ever touches currentRepresentation(Name) refs +
// structureStorage.js (see its own body) -- genuinely backend-agnostic, unlike most
// of this same module's other exports (still 100% NGL-coupled underneath). Aliased
// since 'useRepresentations' is already taken below by the Molstar-side module.
import useSharedRepresentations from '@/modules/representations/useRepresentations'
// Phase 7i: same reasoning as useSharedRepresentations above -- both are
// genuinely backend-agnostic seams (structureStorage.js's own data), not
// Molstar-side modules, despite living under structure/.
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import useStructureHistory from '@/modules/structure/useStructureHistory'
import structureHistory from '@/modules/structure/structureHistory'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import commonUtils from '@/modules/utils/common'
// Phase 7i follow-up: pure DOM manipulation (document.querySelector/.style),
// never NGL-coupled at all -- same backend-agnostic category as
// useSharedRepresentations/structureStorage above. Real Viewport.vue's own
// onMounted already calls this the same way; this file never did.
import useCaptions from '@/modules/captions/useCaptions'
// Tools.vue's own Letterboxing button: pure DOM/flags.letterboxingEnabled,
// never NGL-coupled (LetterboxingMattes.vue's own document.querySelector
// calls already target "#viewport div canvas", the exact structure this
// file's own template comment above already matches) -- real Viewport.vue's
// own template mounts it the same way, this file just never did.
import LetterboxingMattes from '@/components/representation/LetterboxingMattes'
// Tools.vue's own Tooltips/Rotations buttons -- see this file's own template
// comment. Both fully backend-agnostic (Legend.vue: pure DOM/flags/
// viewport/useLegend.js; KFActions.vue: Molstar-aware as of this same pass).
import Legend from '@/components/representation/Legend'
import KFActions from '@/components/representation/KFActions'
// Video/GIF export wiring: setMolstarAxesVisible restores the camera-axes
// widget Timeline.vue's own "record-hd" handler turns off for HD export --
// see its own comment in useTimeline.js.
import useTimeline from '@/modules/timeline/useTimeline'
import useStage from '@/modules/molstar/useStage'
import useMolstarEntityRefs from '@/modules/molstar/useEntityRefs'
import useComponents from '@/modules/molstar/useComponents'
import drawRepresentation, { resolveMolstarType } from '@/modules/molstar/drawRepresentation'
import useRepresentations, { resolveColorSchemeName } from '@/modules/molstar/useRepresentations'
import useSelections from '@/modules/molstar/useSelections'
import useMeasurements from '@/modules/molstar/useMeasurements'
import mouseObserver from '@/modules/molstar/mouseObserver'
import useCamera from '@/modules/molstar/useCamera'
import useCameraMigration from '@/modules/molstar/useCameraMigration'
import matrixUtils from '@/modules/utils/matrix'
import useRecorder from '@/modules/molstar/useRecorder'
import useTrajectories from '@/modules/molstar/useTrajectories'
// low-res video/GIF (desktop-capture MediaRecorder + ffmpeg) and HD export's
// per-frame capture (DOM canvas/label/caption grab) are genuinely
// backend-agnostic -- neither cares which renderer drew what's on screen,
// see the molstar-migration plan's "Video/GIF export wiring" entry. Real
// Viewport.vue's own equivalent block is just ported here as-is, aliased
// since 'useRecorder' above is already taken by the unrelated Phase 5
// camera-animation debug harness.
import useVideoRecorder, { recordingMarks } from '@/modules/videos/useRecorder'

export default {
  name: 'MolstarViewport',
  components: { LetterboxingMattes, Legend, KFActions },
  props: ["path", "trajPath", "isProject", "isTraj", "isTemplate"],
  setup(props) {
    const canvasEl = ref(null)
    const containerEl = ref(null)
    const framesEl = ref(null)
    const loadLetterBoxing = ref(false)
    const { flags, setFlagStatus } = useFlags()
    // KFActions.vue's own v-if gate -- mirrors real Viewport.vue's own
    // template (`<KFActions v-if="stageLoaded" />`).
    const stageLoaded = computed(() => flags.stageLoaded)
    const { setCurrentRepresentation } = useSharedRepresentations()
    const { setLoading, getProperty, setProperty, timeline, getTimeline, getSettings, setSaved } = structureSettings()
    const { getFirstClip, getAllCaptions, getLastKeyframe, checkTimer, getTransitionTypes, getAllKeyframes, setKeyframeOrientation, getStorage, setAllTrajectoryRanges, resetAllTrajectorySettings } = structureStorage()
    const { redrawStage, undo, redo, initHistory } = useStructureHistory()
    const { resetStructureHistory } = structureHistory()
    const { deleteAllRepresentations } = commonRepresentations()
    const { generateStructure } = commonUtils()
    // a yes/no warning shown by the main process ('confirm-warning'), resolves true to go on
    const confirmWarning = (message) => window.ipcRenderer.invoke('confirm-warning', message)
    const { drawCaptions } = useCaptions()
    const { setMolstarAxesVisible, startsWithFadeIn } = useTimeline()
    const { createStage } = useStage()
    const { clearRefs: clearMolstarRefs } = useMolstarEntityRefs()
    const { loadFileToStage, loadTrajectoryToStage, attachTrajectory, detachTrajectory } = useComponents()
    const { drawNewRepresentation, cloneRepresentation } = drawRepresentation()
    const { removeRepresentation, setRepresentationColor, setRepresentationOpacity, setRepresentationRadius, setRepresentationType, toggleRepresentationVisibility } = useRepresentations()
    const { getKeywordSelection, createAtomGroupSelection, createComponentFromSelection } = useSelections()
    const { removeMeasurement } = useMeasurements()
    const { bindClickPicking, bindOrientationSaving, bindHoverLegend } = mouseObserver()
    const { getCameraSnapshot } = useCamera()
    const { snapshotToMatrix } = useCameraMigration()
    const { decomposeMatrix4, composeMatrix4 } = matrixUtils()
    const { captureKeyframedFrames } = useRecorder()
    const { setFrame, getFrameCount } = useTrajectories()
    const { getStream, initFFmpeg, generateHDVideo } = useVideoRecorder()
    const $router = inject('$router')
    let stage = null
    let structureRef = null
    let selectionCount = 0
    let clickSub = null
    let orientationSub = null
    let hoverLegendSub = null
    let keyframeA = null
    let keyframeB = null
    let modelRef = null
    let trajectoryRef = null
    let mediaRecorder = null
    let oldStageWidth, oldTopHeight
    const platform = ref(null)

    // A template carries the keyframe orientations of the structure it was made with: matrices whose translation
    // is the camera target (minus the centre of that structure) and whose scale is the camera distance. Applied
    // to another structure they point at empty space. They are refitted here, keeping what they say about HOW the
    // structure is framed and replacing WHERE and HOW FAR:
    // - `settings.initOrientation` is the framing a new project of the template's structure started from (the
    //   default framing of its first ball+stick representation, see useComponents.js createBootstrapRepresentation);
    // - the same framing is measured for THIS structure, on a temporary whole-structure ball+stick drawn only for that
    //   (measuring on the template's own representations would not do: a spacefill or a surface make the bounding
    //   sphere, and with it the default distance, bigger, so not even the original structure would map to itself);
    // - every keyframe keeps its rotation, its scale is multiplied by the ratio of the two default distances (a
    //   close-up stays as close, relative to the structure) and its translation is the new target plus the keyframe's
    //   own offset from the old one (a pan) scaled by the same ratio. With the original structure the ratio is 1 and
    //   the offset 0, so nothing changes.
    // Ported from the NGL loadFileToStage, which replaced every translation and ADDED the difference of the scales:
    // a close-up (scale 8 against a default of 68) went negative as soon as the new default was smaller.
    const fitTemplateOrientations = async () => {
      const initOrientation = getProperty('initOrientation')
      if(!initOrientation) {
        console.warn('Template: it carries no initial orientation, keeping its keyframe orientations')
        return
      }

      let fitted = null
      const tempRef = await drawNewRepresentation(stage, structureRef, 'ball+stick', { color: resolveColorSchemeName('sstruc') })
      try {
        stage.managers.camera.reset()
        fitted = await new Promise((resolve) => {
          const timer = setTimeout(() => { sub?.unsubscribe(); resolve(null) }, 3000)
          let skippedStale = false
          const sub = stage.canvas3d.didDraw.subscribe(() => {
            if(!skippedStale) { skippedStale = true; return }
            clearTimeout(timer)
            sub.unsubscribe()
            resolve(snapshotToMatrix(getCameraSnapshot(stage)))
          })
        })
      } finally {
        await removeRepresentation(stage, tempRef)
      }

      const newFraming = fitted && decomposeMatrix4(fitted)
      const oldFraming = decomposeMatrix4(initOrientation)
      const ratio = newFraming ? newFraming.scale.z / oldFraming.scale.z : NaN
      if(!Number.isFinite(ratio) || ratio <= 0) {
        console.warn('Template: could not measure the default framing of the new structure, keeping the template orientations')
        return
      }

      getAllKeyframes(true).forEach((kf) => {
        const decomposed = decomposeMatrix4(kf.orientation)
        const translation = newFraming.translation.clone()
          .add(decomposed.translation.clone().sub(oldFraming.translation).multiplyScalar(ratio))
        const scale = decomposed.scale.clone().multiplyScalar(ratio)
        setKeyframeOrientation(kf.id, composeMatrix4(translation, decomposed.rotation, scale))
      })

      // the framing this structure starts from, like in a new project
      setProperty('initOrientation', fitted)
    }

    // Phase 7c-ii-b -- remembers which selection component `key` (see add() below)
    // a given representation ref was created against, so changeSelection() knows
    // which component to re-key rather than needing a new one per call.
    const selectionKeyByRepRef = new Map()
    // Phase 7c-ii-c -- remembers which structure/selection ref a representation was
    // attached to, so setType() can compute correct type-appropriate defaults for
    // the new style (see useRepresentations.js's setRepresentationType).
    const attachedRefByRepRef = new Map()

    // Phase 2/3 debug harness -- throwaway, DevTools-console-only test wiring to
    // exercise create/color/opacity/visibility/remove via refs, no real UI (see the
    // molstar-migration plan, Phases 2-3). Not for production use.
    // `selection` (Phase 3, optional) is either a keyword string (e.g. "water" --
    // KEYWORD_TO_QUERY's own persisted-id keys as of 7c-iii-b, lowercase, not the
    // display name) or
    // { chain: 'A', residue: 19 } (either field optional) -- when given, the
    // representation is restricted to that sub-selection instead of the whole
    // structure. Note chain/residue are the PDB-file ("author") ids, matching what
    // you see printed in the file itself, not necessarily 1/A/etc.
    window.__molstarPhase2 = {
      add: async (type, color, selection) => {
        let selectionRef = null
        let selectionKey = null
        if(selection) {
          selectionKey = `phase3-selection-${selectionCount++}`
          const query = typeof selection === 'string' ? getKeywordSelection(selection) : createAtomGroupSelection(selection)
          selectionRef = await createComponentFromSelection(stage, structureRef, query, selectionKey)
        }
        const repRef = await drawNewRepresentation(stage, structureRef, type, { color }, selectionRef)
        if(selectionKey) selectionKeyByRepRef.set(repRef, selectionKey)
        attachedRefByRepRef.set(repRef, selectionRef || structureRef)
        return repRef
      },
      // Phase 7c-ii-b -- changes an EXISTING representation's selection in place,
      // without removing/recreating the representation itself. Only works for a rep
      // originally created *with* a selection via add() above (a plain whole-
      // structure rep has no selection component to re-key). Exercises
      // tryCreateComponent's applyOrUpdateTagged call (node_modules/molstar/lib/
      // mol-plugin-state/builder/structure.js) -- calling createComponentFromSelection
      // again with the SAME key updates the existing selection component's
      // expression in place (same node, same ref) instead of creating a duplicate;
      // the representation attached to that ref picks up the new selection
      // automatically since it's still the same parent node, not a new one.
      changeSelection: async (repRef, selection) => {
        const key = selectionKeyByRepRef.get(repRef)
        if(!key) throw new Error('This representation was not created with a selection (see add()) -- nothing to re-key')
        const query = typeof selection === 'string' ? getKeywordSelection(selection) : createAtomGroupSelection(selection)
        return createComponentFromSelection(stage, structureRef, query, key)
      },
      setColor: (repRef, colorThemeName) => setRepresentationColor(stage, repRef, colorThemeName),
      // Phase 7c-ii-d -- exposes the biomovies colorScheme.id -> Molstar theme-name
      // table directly for manual testing, e.g.
      // setColor(ref, resolveColorSchemeName('chainid')). Pure/synchronous, no plugin
      // dependency, so it's just passed through as-is rather than wrapped.
      resolveColorSchemeName,
      // alpha is a common param on every representation's geometry -- works the same
      // way for plain representations (Phase 2) and measurements (Phase 4), any ref.
      setOpacity: (repRef, value) => setRepresentationOpacity(stage, repRef, value),
      // Phase 7c-ii-c -- radius is the representation's sizeTheme value/scale
      // multiplier (see useRepresentations.js's setRepresentationRadius).
      setRadius: (repRef, value) => setRepresentationRadius(stage, repRef, value),
      // Phase 7c-ii-c -- changes an EXISTING representation's style/type in place
      // (triggers Molstar's own internal Recreate, same ref throughout -- see
      // useRepresentations.js's setRepresentationType). `type` is a biomovies-style
      // name (e.g. 'cartoon'), resolved the same way add() resolves one.
      setType: (repRef, type) => {
        const attachedRef = attachedRefByRepRef.get(repRef)
        if(!attachedRef) throw new Error('Unknown representation ref -- was it created via add()?')
        return setRepresentationType(stage, repRef, attachedRef, resolveMolstarType(type))
      },
      // Phase 7c-ii-e -- duplicates an EXISTING representation's exact current
      // settings (type/color/radius, including anything setType/setColor/setRadius
      // already changed) onto a new node, attached to the same structure/selection
      // ref the source was on (see drawRepresentation.js's cloneRepresentation).
      // Registers the clone's attachedRef the same way add() does so setType works
      // on it too. Deliberately does NOT copy the source's selectionKey (if any) --
      // that key tags the shared *selection component* node both would-be reps sit
      // under, so reusing it would make changeSelection() on the clone silently
      // re-key the original's selection too, not give the clone an independent one.
      clone: async (repRef) => {
        const attachedRef = attachedRefByRepRef.get(repRef)
        if(!attachedRef) throw new Error('Unknown representation ref -- was it created via add()?')
        const newRef = await cloneRepresentation(stage, repRef, structureRef, attachedRef === structureRef ? null : attachedRef)
        attachedRefByRepRef.set(newRef, attachedRef)
        return newRef
      },
      toggleVisibility: (repRef) => toggleRepresentationVisibility(stage, repRef),
      remove: (repRef) => removeRepresentation(stage, repRef),
      // Phase 4's own addDistance/addAngle/addLabel debug entries (manually fed by a
      // DevTools-triggered pick buffer) are superseded by Phase 7e-iii's real
      // click-modifier wiring below (bindClickPicking) -- removed rather than kept
      // alongside, since the real gesture now does what those simulated by hand.
      removeMeasurement: (measRef) => removeMeasurement(stage, measRef),
      // Phase 5 -- orbit/zoom to a view (mouse controls already work), then mark it;
      // captureFrames interpolates between the two marked keyframes and renders the
      // result as <img> elements in the top-left overlay for quick visual inspection.
      markKeyframeA: () => { keyframeA = getCameraSnapshot(stage) },
      markKeyframeB: () => { keyframeB = getCameraSnapshot(stage) },
      captureFrames: async (frameCount = 5, durationInMs = 2000) => {
        if(!keyframeA || !keyframeB) throw new Error('Call markKeyframeA() and markKeyframeB() first')
        const frames = await captureKeyframedFrames(stage, keyframeA, keyframeB, frameCount, durationInMs)
        framesEl.value.innerHTML = ''
        frames.forEach((dataUri) => {
          const img = document.createElement('img')
          img.src = dataUri
          img.style.width = '120px'
          img.style.border = '1px solid white'
          framesEl.value.appendChild(img)
        })
        return frames
      },
      // Phase 6 -- manual seek-to-frame only (no auto-play/loop/bounce this pass).
      setFrame: (frameIndex) => setFrame(stage, modelRef, frameIndex),
      getFrameCount: () => getFrameCount(stage, trajectoryRef)
    }

    onMounted(async () => {
      // Phase 7c-i-a -- mirrors real Viewport.vue's own onMounted reset, so
      // Main.vue's sibling components (Tools/Controls/Timeline/StatusBar, all gated
      // on flags.stageLoaded) behave the same regardless of which viewport is
      // mounted when Main.vue's dev-only backend flag switches between them.
      setFlagStatus('stageLoaded', false)

      stage = await createStage(canvasEl.value, containerEl.value)

      const ipcRenderer = window.ipcRenderer
      platform.value = await ipcRenderer.invoke('platform')
      // FFMPEG -- real Viewport.vue's own onMounted loads this the same way,
      // needed by both low-res video/GIF (handleStop) and HD export
      // (generateHDVideo) below.
      await initFFmpeg()
      const content = await ipcRenderer.invoke('file-content', props.path)
      const ext = props.path.split('.').pop()

      // Phase 7h-i: `props.isTraj` (the real signal Main.vue already passes down,
      // same as real Viewport.vue) is now checked too, not just the dev-only
      // `trajPath` query param the standalone /molstar-spike route uses -- the
      // real dev-flag-toggle path through Main.vue could never reach
      // loadTrajectoryToStage before this, since it never populates `trajPath`.
      if(props.trajPath) {
        // molstar-dev-read-binary-file is dev-only tooling added in Phase 6 --
        // reads an arbitrary path's raw bytes (file-content would corrupt binary
        // trajectory formats via its .toString()). See molstar-migration plan, Phase 6.
        const trajContent = await ipcRenderer.invoke('molstar-dev-read-binary-file', props.trajPath)
        const trajExt = props.trajPath.split('.').pop()
        const result = await loadTrajectoryToStage(stage, content, ext, trajContent, trajExt, props.isProject)
        trajectoryRef = result.trajectoryRef
        structureRef = result.structureRef
        modelRef = result.modelRef
      } else if(props.isTraj === 'true') {
        // Real flow -- same 'traj-content' IPC handler ngl/useComponents.js's own
        // loadFileToStage trajectory branch already uses; the main process
        // resolves the actual path itself from shared.trajPath (set by the real
        // "open project + trajectory" flow, background.js's own
        // openTrajectoryFiles/'new-project-traj'), so no path argument is needed
        // here. `trj.content` is already raw bytes (fs.readFileSync with no
        // encoding, background.js's own openTrajectoryContent) -- no Blob
        // wrapping needed, matching the dev-route branch above.
        const trj = await ipcRenderer.invoke('traj-content')
        let result
        try {
          result = await loadTrajectoryToStage(stage, content, ext, trj.content, trj.extension, props.isProject, { confirmWarning })
        } catch (e) {
          // the trajectory cannot belong to the structure (checkCoordinatesMatch), or the user chose not to go on:
          // close the project and go back to the start screen
          if(!e.cancelled) ipcRenderer.send('open-warning-dialog', { msg: `The project could not be opened. ${e.message}` })
          ipcRenderer.send('is-saved-project', { saved: true })
          $router.push({ name: 'Home', params: { closing: true } })
          return
        }
        trajectoryRef = result.trajectoryRef
        structureRef = result.structureRef
        modelRef = result.modelRef
      } else {
        structureRef = await loadFileToStage(stage, content, ext, props.isProject)
      }

      // Phase 7i: loadFileToStage's own isProject branch (and, as of this
      // follow-up, loadTrajectoryToStage's own too) deliberately creates the
      // model/structure only, no representation -- redrawStage (shared with
      // undo/redo, useStructureHistory.js) replays every clip's own persisted
      // representations onto it. Pulled out of the plain-file `else` branch
      // above so a reopened project WITH a trajectory also gets replayed --
      // found by the user's own manual testing that this combination was never
      // handled at all: the isTraj branch always built its own untracked
      // bootstrap representation and returned before this could ever run,
      // so a trajectory project's own real representations were never drawn.
      // Awaited: setCurrentRepresentation right below needs a real
      // getFirstClip() id to exist as an actual drawn representation once
      // Controls.vue reads it, not a race against this still being in flight.
      if(props.isProject === 'true') {
        // before drawing the template's own representations: see fitTemplateOrientations
        if(String(props.isTemplate) === 'true') await fitTemplateOrientations()
        await redrawStage()
      }

      // Phase 7c-i-a -- the two calls real Viewport.vue's own onMounted makes that
      // Main.vue's sibling components actually depend on to do anything useful:
      // stageLoaded unblocks Tools/Controls/Timeline/StatusBar mounting at all (see
      // Main.vue's v-if guards), and setCurrentRepresentation is what makes
      // Controls.vue's own inner guard (currRepr) pass so DynamicRepresentation.vue
      // renders. Phase 7i: `repr_name` now resolves correctly for a real project
      // load too (getFirstClip(), same accessor real Viewport.vue's own
      // isProject branch already uses), now that redrawStage above actually
      // replays its representations first.
      setFlagStatus('stageLoaded', true)
      setCurrentRepresentation(props.isProject === 'true' ? getFirstClip() : globals.representations.first_name)

      // Phase 7i follow-up: found by the user's own manual testing -- a
      // reopened project's own persisted captions never appeared at all under
      // Molstar, unlike everything else redrawStage above now replays. Real
      // Viewport.vue's own onMounted already draws them the same way,
      // unconditionally whenever any exist; this file just never had the
      // call. drawCaptions/getAllCaptions are pure DOM/storage reads, no
      // backend branch needed.
      const captions = getAllCaptions()
      if(captions.length > 0) drawCaptions(captions)

      // Phase 7e-iii -- real click-modifier creation wiring, replacing the Phase 4
      // debug harness's own alt-only buffering above. See mouseObserver.js's own
      // comments for the exact chord mapping and why each one is safe from
      // Molstar's own reserved default bindings.
      clickSub = bindClickPicking(stage)
      // Phase 7f -- real keyframe-orientation save wiring, closing the gap this
      // comment used to defer. See mouseObserver.js's own bindOrientationSaving
      // for why a debounced canvas3d.didDraw stands in for NGL's own
      // dragged/scrolled/doubleClicked signals.
      orientationSub = bindOrientationSaving(stage)
      // Tools.vue's own Tooltips button: checkMouseSignals-equivalent
      // hover-driven legend updates, closing the gap the comment above used to
      // leave open -- see mouseObserver.js's own bindHoverLegend.
      hoverLegendSub = bindHoverLegend(stage)

      // Tools.vue's own Letterboxing button: real Viewport.vue's own onMounted
      // sets this only once the initial representation has actually loaded
      // (loadFileToStage's own .then()) -- mirrored here at the equivalent
      // point in this file's own load sequence (everything above has already
      // resolved by this point, project or not).
      loadLetterBoxing.value = true

      // Phase 7i follow-up: real Viewport.vue's own onMounted wires these the
      // same way -- undo(stage)/redo(stage) (useStructureHistory.js) ultimately
      // call loadAndDraw -> deleteAllRepresentations/deleteAllLabels/redrawStage,
      // all Molstar-aware as of this same phase, so this is now real, working
      // undo/redo under Molstar too, not just NGL. `stage` here is the Molstar
      // plugin -- every Molstar-aware branch those functions take resolves the
      // live plugin internally (getMolstarStage()) and ignores this argument
      // entirely, the same "harmless to pass, only the NGL branch reads it"
      // convention already established throughout this migration (redrawStage/
      // cloneListOfRepresentations/deleteAllRepresentations).
      ipcRenderer.on("undo", () => undo())
      ipcRenderer.on("redo", () => redo())

      // Project > Load Trajectory: the main process has set the trajectory path (shared.trajPath) after the file
      // dialog. Attach it to the loaded structure (molstar/useComponents.js attachTrajectory, which checks it belongs
      // to it), then redraw every clip on the new structure, give every clip the trajectory's frame range, and start
      // the history again (an undo across this point would bring back a project without the trajectory while the
      // stage keeps it). The answer goes back to the main process ('trajectory-attached').
      // Project > Remove Trajectory: back to the plain structure (molstar/useComponents.js detachTrajectory), every clip
      // redrawn on it, the trajectory settings of every clip reset, history started again (same reason as above).
      ipcRenderer.on("detach-trajectory", async () => {
        setLoading(true)
        let swapped = false
        try {
          const result = await detachTrajectory(stage, {
            beforeSwap: async () => {
              swapped = true
              await deleteAllRepresentations()
            }
          })
          structureRef = result.structureRef
          modelRef = result.modelRef
          trajectoryRef = null
          resetAllTrajectorySettings()
          setProperty('isTraj', false)
          await redrawStage()
          resetStructureHistory()
          initHistory(generateStructure(getStorage(), getTimeline(), getSettings()))
          setSaved(false)
          ipcRenderer.send('trajectory-detached', { ok: true })
          const ct = timeline.object.getTime()
          timeline.object.setTime(ct + 1)
          setTimeout(() => timeline.object.setTime(ct), 1)
        } catch (e) {
          console.error(`detach-trajectory: ${e.message}`)
          if(swapped) await redrawStage()
          ipcRenderer.send('trajectory-detached', { error: e.message })
        } finally {
          setLoading(false)
        }
      })

      ipcRenderer.on("attach-trajectory", async () => {
        setFlagStatus('loadingTrajectory', true)
        setLoading(true)
        let swapped = false
        try {
          const trj = await ipcRenderer.invoke('traj-content')
          const result = await attachTrajectory(stage, trj.content, trj.extension, {
            confirmWarning,
            beforeSwap: async () => {
              swapped = true
              await deleteAllRepresentations()
            }
          })
          if(!result) {
            ipcRenderer.send('trajectory-attached', { cancelled: true })
            return
          }
          structureRef = result.structureRef
          modelRef = result.modelRef
          trajectoryRef = result.trajectoryRef
          setAllTrajectoryRanges(result.frameCount)
          setProperty('isTraj', true)
          // "Fit trajectory" is the only trajectory playback the Molstar viewer supports (without it, play only warns and
          // the clip's trajectory panel stays closed) -- a project that had it switched off must not keep it so
          setProperty('fitFrames', true)
          await redrawStage()
          resetStructureHistory()
          initHistory(generateStructure(getStorage(), getTimeline(), getSettings()))
          setSaved(false)
          ipcRenderer.send('trajectory-attached', { ok: true })
          // apply the current moment again (visibility, opacity, camera, trajectory frame)
          const ct = timeline.object.getTime()
          timeline.object.setTime(ct + 1)
          setTimeout(() => timeline.object.setTime(ct), 1)
        } catch (e) {
          console.error(`attach-trajectory: ${e.message}`)
          // something failed after the old representations were removed: draw them again on whatever structure is there
          if(swapped) await redrawStage()
          ipcRenderer.send('trajectory-attached', { error: e.message })
        } finally {
          setLoading(false)
          setFlagStatus('loadingTrajectory', false)
        }
      })

      // Close Project (menu / Cmd+W): the main process has already resized the window and
      // sent this. Drop every channel listener registered while a project is open (so they
      // are not called several times after the next one opens), then go back to Home with
      // `closing`, which makes Home reset the settings, storage and history. This handler
      // lived in the removed NGL Viewport.vue; without it the window shrank to the home
      // size but kept showing the open project.
      ipcRenderer.on("project-close", () => {
        for(const channel of [
          "project-close", "file-open", "get-saved-status", "get-project-data", "get-template-data",
          "undo", "redo", "shortcut", "full-screen", "file-path", "reset-timeline", "stop-play-timeline",
          "start-record-low", "stop-record-low", "stop-record-low-timeline", "start-play-timeline", "prepare-play-timeline", "rewind-play-timeline",
          "start-record-hd", "stop-record-hd", "record-hd", "start-hd-video-generation", "hd-raw-images",
          "query-timeline-lenght", "progress-video", "progress-rendering", "traj-range", "background-log",
          "notify-updates", "change-theme", "modify-menu-theme", "status-bar", "view-stage",
          "view-timeline", "view-representations", "view-tools", "show-pdb-form", "attach-trajectory", "detach-trajectory",
          // the editor's windows (ModalMdposit.vue, ModalExport.vue) register theirs again when the next project opens
          "show-mdposit-trajectory", "show-export"
        ]) ipcRenderer.removeAllListeners(channel)

        mediaRecorder = null

        setLoading(true)
        $router.push({ name: 'Home', params: { closing: true } })
      })

      // Video/GIF export wiring (see the molstar-migration plan) -- ported
      // verbatim from real Viewport.vue's own equivalent listeners. None of
      // this is Molstar-specific: low-res video/GIF records whatever's on
      // screen via desktop-capture MediaRecorder, and HD export's per-frame
      // capture (useStructureHistory-independent, see Timeline.vue's own
      // "record-hd" handler) reads the DOM canvas/labels/captions directly --
      // both already work against MolstarViewport's own #stage/#viewport/
      // canvas structure (deliberately matched to NGL's, see this file's own
      // template comment).

      // when stage is full screen (recording low res video)
      ipcRenderer.on("full-screen", async (state) => {
        setLoading(true)
        if(state) {
          document.querySelectorAll(".gutter").forEach(item => item.style.display = 'none')
          document.querySelector("#split-ctrl").style.display = 'none'
          document.querySelector("#split-tml").style.display = 'none'
          oldStageWidth = document.querySelector("#split-stg").style.width
          document.querySelector("#split-stg").style.width = '100%'
          oldTopHeight = document.querySelector("#split-top").style.height
          document.querySelector("#split-top").style.height = '100%'
          document.querySelector("#status-bar").style.display = 'none'
          document.querySelector("#main-container").style.height = '100%'
        } else {
          document.querySelectorAll(".gutter").forEach(item => item.style.display = 'block')
          document.querySelector("#split-ctrl").style.display = 'block'
          document.querySelector("#split-tml").style.display = 'block'
          document.querySelector("#split-stg").style.width = oldStageWidth
          document.querySelector("#split-top").style.height = oldTopHeight
          document.querySelector("#status-bar").style.display = 'flex'
          document.querySelector("#main-container").style.height = 'calc(100vh - 20px)'

          mediaRecorder = null

          // Restores the axes widget (if HD export turned it off) once we're
          // actually back in editing mode. `full-screen`/false is sent by
          // windows-module.js whenever the low-res/GIF/HD window CLOSES --
          // fires reliably regardless of whether export finished normally,
          // was cancelled, or the window was closed directly, unlike
          // "stop-record-hd" (only sent on an explicit UI stop-click, found by
          // the user's own manual testing to not always fire before returning
          // here). setMolstarAxesVisible(true) is a no-op if they were never
          // turned off (low-res/GIF close), so unconditional here is safe.
          await setMolstarAxesVisible(true)
        }
        setTimeout(() => setLoading(false), 1000)
      })

      // when starting low res video recording
      ipcRenderer.on("start-record-low", async (id, resolution, framerate, type) => {
        mediaRecorder = await getStream(id, resolution, framerate, type, platform.value)
        mediaRecorder.start()
        recordingMarks.start = performance.now()
        // tells the main process it can start the timeline (see background.js, 'start-record-low')
        ipcRenderer.send('recorder-started')
      })

      // when stopping low res video recording
      ipcRenderer.on("stop-record-low", async () => {
        mediaRecorder.stop()
        mediaRecorder = null
      })

      // when stopping HD video recording
      ipcRenderer.on("stop-record-hd", async () => {})

      // send to the main process the total timeline length (to calculate progress in video window)
      ipcRenderer.on("query-timeline-lenght", async () => {
        ipcRenderer.send('answer-timeline-length', getLastKeyframe())
      })

      ipcRenderer.on("hd-raw-images", async (arrayOfImages, w, h) => {
        generateHDVideo(arrayOfImages, w, h, getProperty('bgColor'), startsWithFadeIn())
      })
    })

    onBeforeUnmount(() => {
      clickSub?.unsubscribe()
      orientationSub?.unsubscribe()
      hoverLegendSub?.unsubscribe()
      stage?.dispose()
      delete window.__molstarPhase2
      // The id -> state-tree-ref registry points into the plugin just disposed, and
      // nothing else clears it on close: Home.vue's project-close only clears the NGL
      // registry (ngl/useEntityRefs). Project ids are small and repeat across projects
      // (id_2, id_19, ...), so the next project opened in the same session started with
      // every one of them already "registered" to a dead node -- visibility sweeps,
      // per-tick fades and undo's delete-everything pass all resolve ids through it
      // before the new representations exist. A restart cleared it, which is why
      // closing and reopening a project in one session misbehaved "sometimes" and an
      // app restart "fixed" it.
      clearMolstarRefs()
      // Phase 7i follow-up: removes the listeners just added above -- this file
      // has no "project-close" cleanup handler the way real Viewport.vue does
      // but Vue's own onBeforeUnmount already fires whenever Main.vue swaps
      // ActiveViewport or the project closes, so this is the right place to
      // avoid leaking a stale listener (with a closure over this mount's own
      // now-disposed `stage`) if the SAME renderer process later mounts a
      // fresh instance of this component. Now also covers the video/GIF/HD
      // export listeners added alongside undo/redo above.
      window.ipcRenderer.removeAllListeners("undo")
      window.ipcRenderer.removeAllListeners("redo")
      window.ipcRenderer.removeAllListeners("full-screen")
      window.ipcRenderer.removeAllListeners("start-record-low")
      window.ipcRenderer.removeAllListeners("stop-record-low")
      window.ipcRenderer.removeAllListeners("stop-record-hd")
      window.ipcRenderer.removeAllListeners("query-timeline-lenght")
      window.ipcRenderer.removeAllListeners("hd-raw-images")
    })

    return { canvasEl, containerEl, framesEl, loadLetterBoxing, stageLoaded }
  }
}
</script>

<!-- Deliberately NOT scoped: other components address these elements by id from outside. These are
     the rules that used to live in the (now removed) NGL Viewport.vue; without them the canvas
     only fills the top part of the stage area. -->
<style>

#stage {
  position: relative;
  width: 100%;
  height: 100%;
}
#viewport {
  width: 100%;
  height: 100%;
}
#viewport div canvas {
  background: transparent !important;
}

</style>
