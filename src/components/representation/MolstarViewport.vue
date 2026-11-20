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
  <div id="stage" ref="stageEl">
    <LetterboxingMattes v-if="loadLetterBoxing" />
    <div id="viewport" ref="containerEl">
      <!-- Full-size wrapper, on purpose: Molstar resizes its canvas from a ResizeObserver on the
           canvas's PARENT element (mol-util/input/input-observer.js). With no height of its own
           this div took its height from the canvas, so a change in the stage's height never
           changed the wrapper's size, the observer never fired and the canvas kept its old
           height (dragging the stage/timeline divider, fullscreen) while horizontal resizes
           worked, since a block's width always follows its container. -->
      <div style="width: 100%; height: 100%; position: relative;">
        <canvas ref="canvasEl" style="width: 100%; height: 100%; display: block;"></canvas>
        <!-- the labels set apart from their atom, drawn over Mol*'s canvas (roadmap item 24) -->
        <CalloutLabels v-if="stageLoaded" />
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
    <!-- the notices of timeline actions (toast group 'timeline'), docked at the bottom of the stage, just above the
         stage/timeline divider -->
    <TimelineNotice group="timeline" />
    <!-- exploration mode (modules/timeline/exploration.js): a frame and a label in the exploring colour, so the stage
         says it is detached from the timeline (the mouse goes through them) -->
    <div v-if="exploring" class="stage-exploring">
      <div class="stage-exploring-label"><i class="fa-solid fa-binoculars"></i> Exploring<span>: the camera is not saved</span></div>
    </div>
    <!-- the item at the cursor still being drawn (only those near the cursor are on the stage, structure/stageWindow.js);
         shown when it takes a moment, not for the quick ones -->
    <div v-if="preparing" class="stage-preparing"><i class="fa-solid fa-spinner fa-spin"></i> Preparing {{ preparing }}…</div>
  </div>
</template>

<script>
// Phase 1 migration viewer -- grows toward feature parity with Viewport.vue in
// isolation, reachable only via the dev-only route. See
// docs/molstar-migration-scoping.md and the molstar-migration plan for context.
// Takes the same props as the real Viewport.vue so later phases can keep extending
// this as a true drop-in candidate, even though only `path` is used so far.
import { ref, computed, watch, onMounted, onBeforeUnmount, inject } from 'vue'
import { exploration, leaveExploration } from '@/modules/timeline/exploration'
import { stageWindowStatus, forgetStageWindow } from '@/modules/structure/stageWindowState'
import { stageInteraction } from '@/modules/timeline/stageInteraction'
import { isRunningCommands } from '@/modules/commands/runner'
import { projectOpening } from '@/modules/commands/projectOpening'
import { notify } from '@/modules/common/notify'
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
import CalloutLabels from '@/components/representation/CalloutLabels'
import TimelineNotice from '@/components/custom/TimelineNotice'
import useStage from '@/modules/molstar/useStage'
import useMolstarEntityRefs from '@/modules/molstar/useEntityRefs'
import useComponents from '@/modules/molstar/useComponents'
import drawRepresentation, { resolveMolstarType, styleParams } from '@/modules/molstar/drawRepresentation'
import useRepresentations, { resolveColorSchemeName } from '@/modules/molstar/useRepresentations'
import useSelections from '@/modules/molstar/useSelections'
import useMeasurements from '@/modules/molstar/useMeasurements'
import mouseObserver from '@/modules/molstar/mouseObserver'
import useCamera from '@/modules/molstar/useCamera'
import useCameraMigration from '@/modules/molstar/useCameraMigration'
import { noteColorSchemes } from '@/modules/molstar/plddt'
import matrixUtils from '@/modules/utils/matrix'
import useRecorder from '@/modules/molstar/useRecorder'
import useTrajectories from '@/modules/molstar/useTrajectories'
import { nameBlankChains, isPdbExtension, setBlankChains } from '@/modules/structure/blankChains'

export default {
  name: 'MolstarViewport',
  components: { LetterboxingMattes, Legend, KFActions, TimelineNotice, CalloutLabels },
  props: ["path", "trajPath", "isProject", "isTraj", "isTemplate"],
  setup(props) {
    const canvasEl = ref(null)
    // the stage's height as --stage-h: the descriptions' drag offsets are in stage heights (main.css .caption,
    // captions/captionAnimation.js)
    const stageEl = ref(null)
    const setStageHeight = () => stageEl.value?.style.setProperty('--stage-h', `${stageEl.value.clientHeight}px`)
    const stageResizeObserver = new ResizeObserver(setStageHeight)
    const containerEl = ref(null)
    const framesEl = ref(null)
    const loadLetterBoxing = ref(false)
    const { flags, setFlagStatus } = useFlags()
    // KFActions.vue's own v-if gate -- mirrors real Viewport.vue's own
    // template (`<KFActions v-if="stageLoaded" />`).
    const stageLoaded = computed(() => flags.stageLoaded)
    const { setCurrentRepresentation } = useSharedRepresentations()
    const { setLoading, getProperty, setProperty, timeline, getTimeline, getSettings, setSaved } = structureSettings()
    const { getFirstClip, getAllCaptions, getLastKeyframe, checkTimer, getTransitionTypes, getAllKeyframes, setKeyframeOrientation, getStorage, setAllTrajectoryRanges, fitAllTrajectoryRanges, resetAllTrajectorySettings } = structureStorage()
    const { redrawStage, undo, redo, initHistory } = useStructureHistory()
    const { resetStructureHistory } = structureHistory()
    const { deleteAllRepresentations } = commonRepresentations()
    const { generateStructure } = commonUtils()
    // a yes/no warning shown by the main process ('confirm-warning'), resolves true to go on
    const confirmWarning = (message) => window.ipcRenderer.invoke('confirm-warning', message)
    const { drawCaptions } = useCaptions()
    const { createStage, disposeStage, setInteractionMode } = useStage()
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
    // A template file made with a trajectory of another length (roadmap item 27): its clips' frames fitted to this one
    // (structureStorage.js fitAllTrajectoryRanges), said in a notice
    const fitTemplateFrames = () => {
      if(String(props.isTraj) !== 'true') return
      const frames = getProperty('controlFrames')?.frameCount
      if(!frames) return
      const { made, cut } = fitAllTrajectoryRanges(frames)
      if(!made) return
      const what = made > frames
        ? (cut ? `${cut} frame range${cut === 1 ? '' : 's'} (of clips, transitions or fades) going past frame ${frames} ${cut === 1 ? 'was' : 'were'} cut there.` : 'its clips play the frames they did.')
        : `its clips play the frames they did in the template (up to frame ${made}): change them in the trajectory window.`
      notify({ severity: 'warn', summary: 'Template made for another trajectory', detail: `It was made with a trajectory of ${made} frames, and this one has ${frames}: ${what}`, group: 'bc', life: 12000 })
    }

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
      // the Mol* plugin of this stage (DevTools diagnostics: what its state tree holds)
      getStage: () => stage,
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
        return setRepresentationType(stage, repRef, attachedRef, resolveMolstarType(type), styleParams(type))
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

    // How the stage takes the mouse follows the editor (timeline/stageInteraction.js): the camera with a single clip
    // keyframe selected (or exploring), only clicks for the clip under the resting cursor (its labels, distances and
    // angles), or nothing. "Center in atom" (tools/CenterAtom.vue) waits for its click only while the camera is edited.
    const applyStageInteraction = (mode) => {
      if(!stage?.canvas3d) return
      setInteractionMode(stage, mode)
      if(mode !== 'camera' && flags.selectingAtom) setFlagStatus('selectingAtom', false)
    }
    watch(stageInteraction, applyStageInteraction)

    onMounted(async () => {
      setStageHeight()
      stageResizeObserver.observe(stageEl.value)
      // Phase 7c-i-a -- mirrors real Viewport.vue's own onMounted reset, so
      // Main.vue's sibling components (Tools/Controls/Timeline/StatusBar, all gated
      // on flags.stageLoaded) behave the same regardless of which viewport is
      // mounted when Main.vue's dev-only backend flag switches between them.
      setFlagStatus('stageLoaded', false)
      // a new stage: nothing of the project before is on it (structure/stageWindow.js)
      forgetStageWindow()

      stage = await createStage(canvasEl.value, containerEl.value)

      const ipcRenderer = window.ipcRenderer
      // the channels listened to while a project is open (here, Home.vue, Main.vue and the editor's components), dropped
      // when it closes or cannot be opened, so that they are not called several times after the next one opens
      const releaseChannels = () => {
        for(const channel of [
          "project-close", "file-open", "get-saved-status", "get-project-data", "get-template-data",
          "undo", "redo", "shortcut", "file-path", "traj-range", "background-log",
          "change-theme", "modify-menu-theme", "status-bar", "view-stage",
          "view-timeline", "view-representations", "view-tools", "show-pdb-form", "attach-trajectory", "detach-trajectory",
          // the start screen's (Home.vue), registered again when it comes back
          "show-code-form", "show-mdposit-form", "template-chosen",
          // the editor's export window (ModalExport.vue) registers it again when the next project opens
          "show-export"
        ]) ipcRenderer.removeAllListeners(channel)
      }
      // the project cannot be opened (a structure Mol* cannot read, a trajectory that does not fit it, or the user chose
      // not to go on): say why (to the createProject command when it opens it: its error says it), close it and go back
      // to the start screen
      const failOpen = (e) => {
        if(projectOpening.active) projectOpening.failure = e.cancelled ? 'you chose not to go on.' : (e.message || 'Mol* could not read it.')
        else if(!e.cancelled) ipcRenderer.send('open-warning-dialog', { msg: `The project could not be opened. ${e.message}` })
        ipcRenderer.send('is-saved-project', { saved: true })
        releaseChannels()
        $router.push({ name: 'Home', params: { closing: true } })
      }
      const ext = props.path.split('.').pop()
      // a PDB file's chains with no name named (structure/blankChains.js): Mol* would read them as a chain " ", which
      // no selection can name
      let content = await ipcRenderer.invoke('file-content', props.path)
      setBlankChains([])
      if(isPdbExtension(ext) && typeof content === 'string') {
        const named = nameBlankChains(content)
        content = named.text
        setBlankChains(named.chains)
      }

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
          // the trajectory cannot belong to the structure (checkCoordinatesMatch), or the user chose not to go on
          failOpen(e)
          return
        }
        trajectoryRef = result.trajectoryRef
        structureRef = result.structureRef
        modelRef = result.modelRef
      } else {
        try {
          structureRef = await loadFileToStage(stage, content, ext, props.isProject)
        } catch (e) {
          // a file Mol* cannot read: the loader stayed on screen
          failOpen(e)
          return
        }
      }

      // whether the structure takes the pLDDT colours (molstar/plddt.js), before anything is drawn with them
      noteColorSchemes(stage, structureRef)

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
        if(String(props.isTemplate) === 'true') {
          await fitTemplateOrientations()
          fitTemplateFrames()
        }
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
      applyStageInteraction(stageInteraction.value)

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
      // not while commands run (a script, modules/commands/runner.js): their changes become one step when they end
      ipcRenderer.on("undo", () => { if(!isRunningCommands()) undo() })
      ipcRenderer.on("redo", () => { if(!isRunningCommands()) redo() })

      // Project > Load Trajectory: the main process has set the trajectory path (shared.trajPath) after the file
      // dialog. Attach it to the loaded structure (molstar/useComponents.js attachTrajectory, which checks it belongs
      // to it), then redraw every clip on the new structure, give every clip the trajectory's frame range, and start
      // the history again (an undo across this point would bring back a project without the trajectory while the
      // stage keeps it). The answer goes back to the main process ('trajectory-attached').
      // Project > Remove Trajectory: back to the plain structure (molstar/useComponents.js detachTrajectory), every clip
      // redrawn on it, the trajectory settings of every clip reset, history started again (same reason as above).
      ipcRenderer.on("detach-trajectory", async () => {
        // exploration mode (timeline/exploration.js) is left first: the stage is redrawn and the cursor's moment applied
        await leaveExploration({ restoreCamera: false })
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
          noteColorSchemes(stage, structureRef)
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
        await leaveExploration({ restoreCamera: false })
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
          noteColorSchemes(stage, structureRef)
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
        releaseChannels()
        setLoading(true)
        $router.push({ name: 'Home', params: { closing: true } })
      })
    })

    onBeforeUnmount(() => {
      stageResizeObserver.disconnect()
      clickSub?.unsubscribe()
      orientationSub?.unsubscribe()
      hoverLegendSub?.unsubscribe()
      clickSub = orientationSub = hoverLegendSub = null
      disposeStage()
      stage = null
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
      // fresh instance of this component.
      window.ipcRenderer.removeAllListeners("undo")
      window.ipcRenderer.removeAllListeners("redo")
    })

    const exploring = computed(() => exploration.on)

    // the item at the cursor being drawn, named on the stage after 400 ms (a quick one shows no note)
    const preparing = ref('')
    let preparingTimer = null
    watch(() => stageWindowStatus.name, (name) => {
      clearTimeout(preparingTimer)
      if(!name) preparing.value = ''
      else preparingTimer = setTimeout(() => { preparing.value = stageWindowStatus.name }, 400)
    })
    onBeforeUnmount(() => clearTimeout(preparingTimer))

    return { canvasEl, stageEl, containerEl, framesEl, loadLetterBoxing, stageLoaded, exploring, preparing }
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
.stage-exploring {
  position: absolute; inset: 0; z-index: 15; pointer-events: none;
  box-shadow: inset 0 0 0 3px var(--notice-info);
}
.stage-exploring-label {
  position: absolute; top: 10px; left: 50%; transform: translateX(-50%);
  padding: .25rem .85rem; border-radius: 999px; white-space: nowrap;
  background: var(--notice-info); color: var(--notice-panel);
  font-size: 13px; font-weight: 700; box-shadow: 0 2px 8px rgba(0, 0, 0, .3); user-select: none;
}
.stage-exploring-label i { margin-right: .35rem; }
.stage-exploring-label span { font-weight: 400; }
/* at the top right: the tools strip is at the top left (Tools.vue) */
.stage-preparing {
  position: absolute; top: 10px; right: 10px; z-index: 15; pointer-events: none;
  padding: .25rem .75rem; border-radius: 999px; white-space: nowrap;
  background: var(--notice-panel); color: var(--notice-text); border: 1px solid var(--notice-border);
  font-size: 13px; box-shadow: 0 2px 8px rgba(0, 0, 0, .3); user-select: none;
}
.stage-preparing i { margin-right: .35rem; }

</style>
