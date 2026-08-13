import { reactive, ref, computed } from 'vue'
import { useToast } from 'primevue/usetoast'
import globals from '@/globals'
import useStage from '@/modules/ngl/useStage'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import animationControls from '@/modules/ngl/animationControls'
import transitionControls from '@/modules/ngl/transitionControls'
import useComponents from '@/modules/ngl/useComponents'
import useRepresentations from '@/modules/representations/useRepresentations'
import mouseControls from '@/modules/ngl/mouseControls'
import structureSettings from '@/modules/structure/structureSettings'
import useCaptions from '@/modules/captions/useCaptions'
import useTrajectories from '@/modules/ngl/useTrajectories'
// Phase 7f-ii: backend-resolution seam for camera-orientation playback, the same
// dev-only flag pattern established throughout Phase 7c/7e. Lazily loaded, not
// statically imported, for the same reason commonRepresentations.js's own
// getMolstarModules() is lazy -- this composable is used by the always-mounted
// Timeline.vue, and every molstar/* module transitively pulls in the real
// `molstar` package.
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

// Video/GIF export wiring: remembers the axes-widget props that were live
// before HD export turned them off, so setMolstarAxesVisible(true) can put
// back exactly what was there (including any future user customization of
// color/scale/etc) instead of guessing a default -- module-level, matching
// molstarModulesPromise below, since only one plugin instance is ever alive.
let savedMolstarAxesProps = null

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useCamera'),
            import('@/modules/molstar/useCameraMigration'),
            import('@/modules/molstar/useComponents'),
            import('@/modules/molstar/useTrajectories'),
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useRepresentations')
        ]).then(([stageMod, cameraMod, migrationMod, componentsMod, trajectoriesMod, entityRefsMod, reprMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            setInteractionEnabled: stageMod.default().setInteractionEnabled,
            setCameraSnapshot: cameraMod.default().setCameraSnapshot,
            matrixToSnapshot: migrationMod.default().matrixToSnapshot,
            // Phase 7h-ii
            getCurrentModelRef: componentsMod.getCurrentModelRef,
            setFrame: trajectoriesMod.default().setFrame,
            // Phase 7i follow-up
            getAllMolstarRefs: entityRefsMod.default().getAllRefs,
            setRepresentationVisibility: reprMod.default().setRepresentationVisibility
        }))
    }
    return molstarModulesPromise
}

/*const removeRepresentation = reactive({
    status: false,
    name: null
})*/

const playerStatus = reactive({
    playing: false
})

export default function useTimeline() {

    const { getStage } = useStage()
    const { 
        //mappedKeyframes,
        getMapKeyFrames,
        getMapKeyFramesC,
        //mappedKeyframesC,
        getLastKeyframe,
        getKeyframeOrientation, 
        getFrameOrientation, 
        getFrameOpacity,
        checkTransitionSector,
        setKeyframeValue,
        setKeyframeValueC,
        recalculateMaxMinKF,
        recalculateMaxMinKFC,
        checkIfSuitableForTransition,
        getTransitionTypes,
        getNumberOfClips,
        setKFTime,
        setKFTimeTrj,
        checkTimer,
        checkTimerC,
        getKeyframeInfo,
        getKFMin,
        getKFMax,
        getTrajectoryStatus,
        //getTransTrajectoryStatus,
        getRowKeyframes,
        //getNextTimelineGap,
        getNextTimelineGapSingle,
        getTrajectoryClip,
        getAllKeyframes,
        getAllKeyframesC,
        //setTrajectorySettingsPropFit
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { setStageOrientation } = animationControls()
    const { setRepresentationsOpacity } = transitionControls()
    const { useMolstarBackend } = useDevBackendFlag()
    const { setComponentVisibility } = useComponents()
    const { setRepresentationsVisibility, setLabelsVisibility, getRepresentationByName, setCurrentRepresentation } = useRepresentations()
    const { getKeyframe, timelineModel, /*settings,*/ getControlFrames, setControlFrames, setSaved, timeline, setKeyframe, setKeyframeC, setClip, setCaption, setCurrentClip, setCurrentCaption, unsetClip, unsetCaption, deselectAllKeyFrames, deselectAllKeyFramesC, setProperty, getProperty } = structureSettings()
    const { enableControls, disableControls } = mouseControls()
    const { setCaptionsVisibility } = useCaptions()
    const { playTrajectory, pauseTrajectory, setCurrentFrame } = useTrajectories()

    // Phase 7h: mode 2 (NGL's own free-running, `!fitFrames` playback) is
    // deliberately not given a Molstar equivalent (see molstar-migration plan,
    // Phase 7h scoping -- already half-vestigial under NGL itself). Guards the
    // three real call sites below rather than letting them call NGL's own
    // player.object.play()/pause() directly -- player.object is always null
    // under Molstar (no NGL trajectory player is ever created there), which
    // would throw. Warns once instead of silently no-oping, matching this
    // migration's own established discipline of surfacing gaps clearly rather
    // than failing silently.
    let warnedAboutUnfittedTrajectory = false
    const playOrPauseTrajectory = (play) => {
        if(useMolstarBackend.value) {
            if(!warnedAboutUnfittedTrajectory) {
                warnedAboutUnfittedTrajectory = true
                console.warn('Trajectory auto-play without "Fit clip in timeline" is not supported yet under the Molstar backend (see molstar-migration plan, Phase 7h).')
            }
            return
        }
        play ? playTrajectory() : pauseTrajectory()
    }

    const toast = useToast()
    const stage = getStage()
    const clicking = ref(false)
    const selectingGroupWithMouse = ref(false)
    const fitFrames = computed(() => getProperty('fitFrames'))
    const currTraj = computed(() => stage.compList[0].trajList[0])


    //const timelineStep = computed(() => settings.timelineStep)

    // define "global" vars for this process
    let direction = 1
    const frameFit = (timer, moment) => {

        // current clip
        const clip = moment.representation
        // current timeline frame
        const curr_tml_fr = getControlFrames('currentTimelineFrame')
        // next timeline frame
        const next_tml_fr = timer / globals.timeline.step
        // current clip keyframes
        const clip_kfs = timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.clip === clip)

        //console.log(clip_kfs)
        if(clip_kfs.length < 2) return false

        // absolute clip range in frames
        const abs_clip_range = [clip_kfs[0].val / globals.timeline.step, clip_kfs[1].val / globals.timeline.step]
        // relative clip range in frames
        const rel_clip_range = [0, abs_clip_range[1] - abs_clip_range[0]]

        //console.log(abs_clip_range, rel_clip_range)

        // check direction        
        if(next_tml_fr > curr_tml_fr) direction = 1
        if(next_tml_fr < curr_tml_fr) direction = -1

        // set current timeline frame
        setControlFrames(next_tml_fr, 'currentTimelineFrame')

        // get current clip settings for trajectory fitted
        const clp_settings = getTrajectoryClip(clip).settingsFit

        // get step for this clip
        const step_fit = clp_settings.step
        // get timeout for this clip
        const timeout_fit = clp_settings.timeout

        // calculate current trajectory frame
        let currTrjFr
        /*if(moment.type === 'kf') {
            let kf_type = moment.frame.match(globals.timeline.kf_type_regex)[1]
            //console.log(direction, kf_type)
            // go to first keyframe
            if(kf_type == '1') {
                //currTrjFr = clp_settings.range[0]
                //currTrjFr = (rel_clip_range[0] + clp_settings.range[0])*timeout_fit
                let new_fr = next_tml_fr - abs_clip_range[0] < 0 ? 0 : next_tml_fr - abs_clip_range[0]
                // adjust to step_fit
                new_fr *= step_fit
                // go to frame (taking into account step, directio and settings range), last "- direction" compensates that traj starts at 1 and timeline at 0
                currTrjFr = new_fr + direction + (clp_settings.range[0]*timeout_fit - direction)
            }
            // go to last keyframe
            if(kf_type == '2') {
                //******currTrjFr = clp_settings.range[1]
                currTrjFr = rel_clip_range[1]*step_fit + clp_settings.range[0]
                //******console.log(currTrjFr, clp_settings.range[1])
                currTrjFr = currTrjFr > clp_settings.range[1] ? clp_settings.range[1]*timeout_fit : currTrjFr + clp_settings.range[0]
            }
            if(kf_type == '2') {
                let new_fr = next_tml_fr - abs_clip_range[0] < 0 ? 0 : next_tml_fr - abs_clip_range[0]
                // adjust to step_fit
                new_fr *= step_fit
                // go to frame (taking into account step, directio and settings range), last "- direction" compensates that traj starts at 1 and timeline at 0
                currTrjFr = new_fr + direction + (clp_settings.range[0]*timeout_fit - direction)
            }
        } else {
            //console.log(next_tml_fr,abs_clip_range[0])
            //currTrjFr = getControlFrames('currentTrajectoryFrame') + step_fit * direction
            // new frame from timeline and (absolute) clip range
            let new_fr = next_tml_fr - abs_clip_range[0] < 0 ? 0 : next_tml_fr - abs_clip_range[0]
            // adjust to step_fit
            new_fr *= step_fit
            // go to frame (taking into account step, direction and settings range), last "- direction" compensates that traj starts at 1 and timeline at 0
            currTrjFr = new_fr + direction + (clp_settings.range[0]*timeout_fit - direction)
        }*/

        // new frame from timeline and (absolute) clip range
        let new_fr = next_tml_fr - abs_clip_range[0] < 0 ? 0 : next_tml_fr - abs_clip_range[0]
        // adjust to step_fit
        //new_fr *= step_fit
        // go to frame (taking into account step, direction and settings range), last "- direction" compensates that traj starts at 1 and timeline at 0
        //currTrjFr = new_fr + direction + (clp_settings.range[0]*timeout_fit - direction)
        currTrjFr = new_fr*step_fit + direction + clp_settings.range[0]*timeout_fit - direction

        // IDK... normalizing according to timeout_fit?
        currTrjFr = Math.round(currTrjFr/timeout_fit) < clp_settings.range[1] ? Math.round(currTrjFr/timeout_fit) : clp_settings.range[1]

        // trick when timeout & fit
        if(timeout_fit > 1 && step_fit > 1) currTrjFr = currTrjFr - currTrjFr%step_fit + 1

        if(clp_settings.bounce) {
            //currTrjFr = clp_settings.range[1] - currTrjFr + 1
            //console.log(currTrjFr , (clp_settings.range[1] - clp_settings.range[0]))
            //console.log(clp_settings.range[1] + (clp_settings.range[1] - (currTrjFr + (clp_settings.range[1] - clp_settings.range[0]))))
            currTrjFr = clp_settings.range[1] + (clp_settings.range[1] - (currTrjFr + (clp_settings.range[1] - clp_settings.range[0])))
        }

        // TODO: UPDATE Timeline.vue CURRENT FRAME WHEN CHANGING SOMETHING IN TRAJECTORY CONTROLS???

        // normalize according to timeout, max value clp_settings.range[1]
        // OK EXCEPT RANGES // DISABLE AND DO IT MANUALLY WITH MULTIPLE FRAMES??????
        /*if(Math.round(currTrjFr/timeout_fit) < clp_settings.range[1]) {
            currTrjFr = Math.round(currTrjFr/timeout_fit)
        } else {
            if(clp_settings.loop && clp_settings.iterations > 1) {
                if(Math.round(currTrjFr/timeout_fit) < clp_settings.range[1]*clp_settings.iterations) {
                    //console.log(Math.round(currTrjFr/timeout_fit) % clp_settings.range[1] + 1)
                    //console.log(Math.round(currTrjFr/timeout_fit) - clp_settings.range[1]*(clp_settings.iterations - 1))
                    console.log((Math.round(currTrjFr/timeout_fit) % clp_settings.range[1] + 1) /clp_settings.iterations  + clp_settings.range[0])
                    //console.log((Math.ceil(currTrjFr/timeout_fit) % clp_settings.range[1] + 1), (Math.ceil(currTrjFr/timeout_fit) % (clp_settings.range[1] - clp_settings.range[0])) + 1)
                    currTrjFr = (Math.round(currTrjFr/timeout_fit) % clp_settings.range[1] + 1)
                } else
                    currTrjFr = clp_settings.range[1]
            } else{
                currTrjFr = clp_settings.range[1]
            }
        }*/
        
        //currTrjFr = Math.round(currTrjFr/timeout_fit) < clp_settings.range[1] ? Math.round(currTrjFr/timeout_fit) : clp_settings.range[1]

        setControlFrames(currTrjFr, 'currentTrajectoryFrame')
        // Phase 7h-ii: this is the ONLY trajectory-playback mode with a real,
        // exercised UI surface (TrajectoryControls.vue's "Fit clip in timeline"
        // controls) -- an explicit seek every tick, computed above purely from
        // `timer` and the clip's own settingsFit, same clock that already drives
        // camera orientation every tick (7f). Mode 2 (NGL's own free-running
        // TrajectoryPlayer, gated on `!fitFrames`) is deliberately NOT given a
        // Molstar branch -- descoped per the molstar-migration plan's own Phase
        // 7h scoping (already half-vestigial under NGL itself). `currTrjFr` is
        // 1-indexed (this function's own "traj starts at 1" comments above) --
        // Molstar's modelIndex is 0-indexed (molstar/useTrajectories.js's own
        // setFrame, confirmed by reading ModelFromTrajectory's own default
        // `{modelIndex: 0}`), hence the `- 1`.
        if(useMolstarBackend.value) {
            getMolstarModules().then(m => {
                const modelRef = m.getCurrentModelRef()
                if(!modelRef) return
                m.setFrame(m.getMolstarStage(), modelRef, currTrjFr - 1)
            })
        } else {
            setCurrentFrame(currTraj.value, currTrjFr)
        }

        // USEFUL FOR BOUNCE ?????
        //console.log(clp_settings.range[1]*clp_settings.iterations - Math.round(currTrjFr/timeout_fit))

    }
    // ***************
    // ***************

    // Phase 7f-ii: applies the SAME orientation matrix setStageOrientation just
    // set on NGL's own (invisible-when-Molstar-is-active) stage onto Molstar's
    // own live camera too -- a real gap found by the user's own manual testing:
    // 7f-i only wired the save direction (drag on the Molstar viewport -> write
    // into a keyframe), never the apply direction (keyframe/timeline position ->
    // move Molstar's own camera), so selecting a different keyframe or scrubbing
    // the timeline never visibly moved the Molstar camera at all -- it just sat
    // wherever it was last dragged, decoupled from which keyframe was selected,
    // which looked like "every keyframe shares the same orientation."
    // Deliberately reuses NGL's own already-computed matrix (either the exact
    // keyframe's own orientation, or getFrameOrientation's own decompose/
    // lerp+slerp/compose-interpolated mid-transition matrix) rather than
    // re-deriving/interpolating separately on the Molstar side -- only the
    // final "set the camera" step differs by backend, matching this migration's
    // own established discipline of reusing backend-agnostic math wherever
    // it already exists instead of duplicating it. durationMs: 0, matching
    // NGL's own animationControls.orient's own instant-set convention (no
    // NGL-side tweening either).
    const applyOrientationToMolstar = (orientation) => {
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            const snapshot = m.matrixToSnapshot(orientation, { mode: getProperty('cameraType') })
            m.setCameraSnapshot(plugin, snapshot, 0)
        })
    }

    // Video/GIF export wiring (see the molstar-migration plan) -- Molstar
    // equivalent of NGL's own waitForRender (ngl/useStage.js), needed by
    // Timeline.vue's own "record-hd" handler below: forceSetTime just above
    // only updates state, the actual redraw (representations/labels moving to
    // their new positions) happens on Molstar's own next render pass, deferred
    // just like NGL's own requestAnimationFrame-driven one -- capturing before
    // it fires is the same "jumping labels" bug class already fixed for NGL.
    // Mirrors useComponents.js's own createBootstrapRepresentation's identical
    // canvas3d.didDraw skip-first-then-resolve idiom (didDraw is a
    // BehaviorSubject -- it fires its current, stale value synchronously the
    // instant .subscribe() is called, before a *new* render has happened).
    //
    // Timed out (500ms -- generous relative to a ~16ms render tick) rather
    // than waiting on didDraw unconditionally -- a real hang found by the
    // user's own manual testing of HD export: `didDraw` only fires when
    // Canvas3D's own continuous render loop actually finds something dirty
    // to redraw (confirmed by reading canvas3d.js's own `render`/`draw`), so
    // if a given frame's `forceSetTime` happens to compute the exact same
    // visual state as the previous one (a static hold, the tail end of an
    // interpolation, etc. -- content-dependent, not a fixed frame index,
    // matching the reported "sometimes works, sometimes stops" and no
    // console error either, since nothing ever throws -- the promise just
    // never resolved), NOTHING requests a new render and this would wait
    // forever. `forceSetTime` has already applied the correct state
    // synchronously either way -- the only reason to wait on `didDraw` at all
    // is to let an ACTUAL visual change finish rendering before capturing;
    // when there's no change to render, there's nothing to wait for, so
    // timing out and capturing anyway is correct, not just a fallback.
    const waitForMolstarRender = () => {
        return getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            return new Promise((resolve) => {
                let skippedStale = false
                const timer = setTimeout(() => {
                    sub.unsubscribe()
                    resolve()
                }, 500)
                const sub = plugin.canvas3d.didDraw.subscribe(() => {
                    if(!skippedStale) { skippedStale = true; return }
                    clearTimeout(timer)
                    sub.unsubscribe()
                    resolve()
                })
            })
        })
    }

    // Video/GIF export wiring: Molstar draws its own camera-orientation axes
    // widget by default (NGL never had one, so there's no existing setting
    // for it) -- shows up in every captured frame during HD export, which the
    // user doesn't want. `canvas3d.setProps`'s own `camera.helper.axes` is a
    // MappedStatic param ('on'/'off'): turning it back on needs the exact
    // params the 'on' state had (setProps's own internal merge multiplies
    // `params.scale`/`labelScale` by pixelRatio, so it expects a COMPLETE
    // params object, not a partial one) -- reading the live props back before
    // switching off, via canvas3d's own `.props` getter, and replaying that
    // exact value on the way back in sidesteps needing to know or guess
    // Molstar's own defaults.
    const setMolstarAxesVisible = (visible) => {
        return getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            if(!visible) {
                savedMolstarAxesProps = plugin.canvas3d.props.camera.helper.axes
                plugin.canvas3d.setProps({ camera: { helper: { axes: { name: 'off', params: {} } } } })
            } else if(savedMolstarAxesProps) {
                plugin.canvas3d.setProps({ camera: { helper: { axes: savedMolstarAxesProps } } })
                savedMolstarAxesProps = null
            }
        })
    }

    // Phase 7f: mirrors mouseControls.js's own enableControls/disableControls
    // call sites below -- a real gap found by the user's own manual testing
    // (the Molstar viewport stayed interactive even with no keyframe selected,
    // unlike NGL's own real, already-established convention). See
    // molstar/useStage.js's own setInteractionEnabled for why this gates the
    // canvas's own pointer-events rather than a per-gesture Molstar API (none
    // exists).
    const setMolstarInteractionEnabled = (enabled) => {
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            m.setInteractionEnabled(plugin, enabled)
        })
    }

    // Phase 7i follow-up: found by the user's own manual testing -- the 'bk'
    // (blank timeline region, no clip/transition active) case below only ever
    // called `setComponentVisibility(false, stage)`, an NGL-only call
    // (ngl/useComponents.js) operating on `stage` (this composable's own
    // top-level `getStage()`, always the NGL stage singleton regardless of
    // which backend is active, since Viewport.vue -- the only thing that ever
    // calls NGL's own createStage() -- never mounts while Molstar is active).
    // Under Molstar this silently did nothing: NGL has a single Component-level
    // visibility switch layered on top of every representation's own
    // visibility, which is what "hide everything" meant there; Molstar has no
    // such master switch, only each representation's own. Hides every
    // currently-registered ref (representations, measurements, AND labels
    // alike -- molstar/useEntityRefs.js is one shared registry across every
    // entity kind) directly instead. Safe regardless of ordering with the
    // 'kf'/'fr' cases' own setRepresentationsVisibility/setLabelsVisibility
    // sweeps (7g-i) -- both are already ABSOLUTE sweeps over every known id
    // (own -> visible, everyone else -> hidden), not toggles, so moving from a
    // blank region back into a clip/transition re-derives full visibility from
    // scratch regardless of what this left hidden.
    const setAllMolstarRepresentationsVisible = (status) => {
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            for(const [, ref] of m.getAllMolstarRefs()) {
                m.setRepresentationVisibility(plugin, ref, status)
            }
        })
    }

    const setFrameActions = (moment, stage, timer, currRepr) => {
        let orientation
        // control frames
        const ctrlFr = getControlFrames()
        setControlFrames(moment.representation, 'currentTimelineClip')
        //console.log(moment)
        switch(moment.type) {
          case 'kf':  // set current component to visible
                      setComponentVisibility(true, stage)
                      // makes clip associated to this KF visible and invisible the rest
                      setRepresentationsVisibility(moment.representation, true)
                      // makes labels associated to this KF visible and invisible the rest
                      setLabelsVisibility(moment.representation, true)
                      // set keyframe to orientation according to storage
                      orientation = getKeyframeOrientation(moment.frame)
                      setStageOrientation(stage, orientation)
                      if(useMolstarBackend.value) applyOrientationToMolstar(orientation)
                      if(moment.parentKind === 'transition') {
                        //console.log('In transition!!!!')
                        // get all transition's representations type (init or end)
                        var trans_types_kf = getTransitionTypes(moment.representation)
                        //console.log(trans_types)
                        // check if it's first or last frame
                        var type = moment.position
                        // set representation opacity depending on type
                        var opacity_kf = type === 'start' ? { init: 1, end: 0 } : { init: 0, end: 1 }
                        // check if at the init part or at the end part of the transition
                        var sector_kf = type === 'start' ? 'init' : 'end'
                        // set opacity for all representations of the transition
                        setRepresentationsOpacity(stage, moment.representation, trans_types_kf, opacity_kf, sector_kf)
                      }
                      if(getProperty('isTraj')) {
                        if(moment.parentKind === 'transition') {
                            //var trans_types_kf_trj = getTransitionTypes(moment.representation)
                            /*var type_trj_kf = moment.frame.match(globals.timeline.kf_type_regex)[1]
                            // check if at the init part or at the end part of the transition
                            var sector_trj_kf = type_trj_kf == 1 ? 'init' : 'end'
                            //console.log(sector_trj_kf)
                            var play_trj_kf = getTransTrajectoryStatus(moment.representation, sector_trj_kf)
                            if(!fitFrames.value) {
                                play_trj_kf ? playTrajectory() : pauseTrajectory()
                            } else {
                                // FIT FRAMES!!!
                                if(play_trj_kf) {
                                    //frameFit(timer, moment)
                                }
                            }*/
                            //console.log(sector_trj_kf, play_trj_kf)
                        } else {
                            var play_kf = getTrajectoryStatus(moment.representation)
                            //console.log(play_kf ? 'play!!' : 'pause!!')
                            if(!fitFrames.value) {
                                playOrPauseTrajectory(play_kf)
                            } else {
                                // FIT FRAMES!!!
                                if(play_kf) {
                                    frameFit(timer, moment)
                                }
                            }
                        }
                      }
                      break;
          case 'fr':  // set current component to visible
                      setComponentVisibility(true, stage)
                      // makes clip associated to this KF visible and invisible the rest
                      // **************
                      // **************
                      setRepresentationsVisibility(moment.representation, true)
                      // **************
                      // **************
                      // set frame to orientation according to I don't know what :___(
                      orientation = getFrameOrientation(timer, moment.representation)
                      setStageOrientation(stage, orientation)
                      if(useMolstarBackend.value) applyOrientationToMolstar(orientation)
                      if(moment.parentKind === 'transition') {
                        //console.log('In transition!!!!')
                        // get all transition's representations type (init or end)
                        var trans_types_f = getTransitionTypes(moment.representation)
                        // get opacity percentage for this frame depending on the position in the transition
                        var opacity_f = getFrameOpacity(timer, moment.representation)
                        // check if at the init part or at the end part of the transition
                        var sector_f = checkTransitionSector(timer, moment.representation)
                        // set opacity for all representations of the transition
                        setRepresentationsOpacity(stage, moment.representation, trans_types_f, opacity_f, sector_f)
                      }
                      if(getProperty('isTraj')) {
                        if(moment.parentKind === 'transition') {
                            /*var sector_trj_f = checkTransitionSector(timer, moment.representation)
                            //console.log(sector_trj_f)
                            var play_trj_f = getTransTrajectoryStatus(moment.representation, sector_trj_f)
                            if(!fitFrames.value) {
                                play_trj_f ? playTrajectory() : pauseTrajectory()
                            } else {
                                // FIT FRAMES!!!
                                if(play_trj_f) {
                                    //frameFit(timer, moment)
                                }
                            }*/
                        } else {
                            var play_f = getTrajectoryStatus(moment.representation)
                            if(!fitFrames.value) {
                                playOrPauseTrajectory(play_f)
                            } else {
                                // FIT FRAMES!!!
                                if(play_f) {
                                    frameFit(timer, moment)
                                }
                            }
                        }
                      }
                      break;
          case 'bk':  // set current component to invisible
                      setComponentVisibility(false, stage)
                      if(useMolstarBackend.value) setAllMolstarRepresentationsVisible(false)
                      if(getProperty('isTraj') && !fitFrames.value) {
                        playOrPauseTrajectory(false)
                      } else {
                        // FIT FRAMES?????
                      }
                      break;
            
            
        }
    }

    const setFrameActionsC = (moment, timer) => {
        
        switch(moment.type) {
          case 'kf': 
          case 'fr':  // set current caption to visible
                      setCaptionsVisibility(moment.caption, true)
                      break;
          case 'bk':  // set all captions to invisible
                      setCaptionsVisibility(null, false)
                      break;
            
            
        }
    }

    /*const getTimelineKF = (kf) => {
        const model = timeline.object.getModel()

        const obj = JSON.parse(JSON.stringify(model.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.id === kf)[0]))

        return obj
    }*/

    // ********************
    // TIMELINE EVENTS
    // ********************

    // on time change (wether via player or ticker)
    const onTimeChanged = (event, timeline, stage, moment, momentC, timer, currRepr) => {
        disableControls(stage)
        if(useMolstarBackend.value) setMolstarInteractionEnabled(false)
        setKeyframe(null)
        setKeyframeC(null)
        timeline.object.deselectAll()
        //console.log(event, timeline, stage, moment, timer, currRepr);
        timer.value = event.val
        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
        //setFrameActions(moment.value, stage, timer.value, currRepr.value)
        setFrameActions(checkTimer(timeline.object.getTime()), stage, timer.value, currRepr.value)
        
        if(timer.value >= getLastKeyframe()) {
            playerStatus.playing = false
        }

        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank) - CAPTIONS
        //setFrameActionsC(momentC.value, timer.value)
        setFrameActionsC(checkTimerC(timeline.object.getTime()), timer.value)
    }

    // variable to control if obj.preventDefault() when selecting clip
    let clipSelected = false
    // variable to control if obj.preventDefault() when selecting caption
    let captionSelected = false

    // click on a frame of the timeline
    const onSelected = (obj, timeline, stage, moment, timer) => {

        const multKFs = obj.selected
                            .map((item) => ({ 
                                id: item.id,
                                val: item.val,
                                orientation: item.orientation
                            }))
                            .filter(item => getKeyframeInfo(item.id)?.parentKind === 'clip')

        // *********************************
        // *********************************
        // FIX THAT!!!!!
        // WHEN CHANGING ORIENTATION MODIFY timelineModel.rows AS WELL!!!!!!!
        setProperty('multipleKFs', multKFs)
        // *********************************
        // *********************************

        const multKFsPush = obj.selected
                            .map((item) => ({ 
                                id: item.id,
                                val: item.val,
                                orientation: item.orientation
                            }))
                            .filter(item => getKeyframeInfo(item.id)?.parentKind !== 'caption')

        if(obj.selected && obj.selected.length > 1) setProperty('multipleKFsPush', multKFsPush)
        else setProperty('multipleKFsPush', [])

        const multKFsPushC = obj.selected
                            .map((item) => ({ 
                                id: item.id,
                                val: item.val,
                                orientation: item.orientation
                            }))
                            .filter(item => getKeyframeInfo(item.id)?.parentKind === 'caption')

        if(obj.selected && obj.selected.length > 1) setProperty('multipleKFsPushC', multKFsPushC)
        else setProperty('multipleKFsPushC', [])

        if(clicking.value) {

            // avoid calling twice this function
            clicking.value = false

            //unsetCaption()

            if(obj.selected.length === 0) {
                captionSelected = false
                clipSelected = false
                selectingGroupWithMouse.value = false
                unsetCaption()
                unsetClip()
                setProperty('selectedKeyframe', null)
                console.log('No keyframe selected!')
            }

            //if(!("caption" in obj.selected[0])) {
            if(obj.selected.length > 0 && "caption" in obj.selected[0]) {

                // ??????????????
                // ??????????????
                //setProperty('removeClip', { status: false, name: null })
                //setProperty('kfPair', null)
                setProperty('currentKeyframe', null)
                // ??????????????
                // ??????????????

                if (obj.selected.length === 1) {

                    captionSelected = false
                    //unsetCaption()
                    //************** */

                    console.log(obj.selected[0])

                    //console.log(`Selecting ${obj.selected[0].id} keyframe`)
                    timer.value = obj.selected[0].val
                    timeline.object.setTime(timer.value)

                    console.log("selecting caption (1 KF)!!")

                    setCurrentCaption(obj.selected[0].caption)
                    setKeyframeC(obj.selected[0].id)
    

                } else {

                    //console.log('Selecting more than one KF!!!')
                    if(obj.selected.length === 2) {

                        captionSelected = true

                        //console.log(obj.selected[0])
                        // **************************
                        // TODO WHEN CAPTIONS IN CONTROLS
                        console.log("selecting caption (2 KFs)!!")
                        //console.log(obj.selected[0])
                        setCurrentCaption(obj.selected[0].caption)
                        //console.log(obj.selected[0])
                        // ????????????????
                        //setKeyframeC(obj.selected[0].id)
                        // ????????????????
                        //setKeyframe(null)
                        // **************************

                        // CHECK IF BOTH BELONG TO THE SAME CAPTION!!!
                        setProperty('removeClip', { status: true, name: obj.selected[0].caption, kind: 'caption' })
                        //console.log(obj)

                    }

                }    

            } else {

                setCurrentCaption(null)

                // resetting remove representation
                /*removeRepresentation.status = false
                removeRepresentation.name = null*/
                setProperty('removeClip', { status: false, name: null })
                
                // TODO: MOVE FROM HERE WHEN ACCEPTING TRANSTIONS AT THE BEGGINING AND END OF THE TIMELINE (ONLY ONE KF SELECTED AND TRANSITION BEFORE OR AFTER IT)
                setProperty('kfPair', null)

                //console.log(obj)
                
                if(obj.selected.length === 0) {
                    clipSelected = false
                    unsetClip()
                    //console.log('No keyframe selected!')
                } else if (obj.selected.length === 1) {
                    // leaving this empty disables the option of selecting more than one keyframe via ctrl + click

                    //console.log(obj.selected)

                    setProperty('selectedKeyframe', { id: obj.selected[0].id, clip: obj.selected[0].clip, val: obj.selected[0].val, orientation: obj.selected[0].orientation })

                    // **********
                    clipSelected = false
                    unsetClip()
                    //************** 


                    //console.log(`Selecting ${obj.selected[0].id} keyframe`)
                    timer.value = obj.selected[0].val
                    // ******************************
                    // TO CHECK THAT!!!!! IT'S CALLED TWO TIMES!!!!!
                    // this function is called more than once ???? O_o'
                    // I don't like to put the cursor on the selected, KF; but at this moment, if I don't do that,
                    // it doesn't work
                    // THIS CALL MAKES THAT THE FUNCION onSelected IS CALLED AGAIN. TAKE A LOOK TO SEE WHAT HAPPENS 
                    // WITH THIS FUNCTION DISABLED
                    // if this function is disabled, when I select a KF, what I'm visualizing does not correspond with the selected KF
                    timeline.object.setTime(timer.value)
                    // ******************************
                    // enable controls only when selected KF belongs to a clip
                    if(getKeyframeInfo(obj.selected[0].id)?.parentKind === 'clip') {
                        enableControls(stage)
                        if(useMolstarBackend.value) setMolstarInteractionEnabled(true)
                    }
                    // AIXÒ DEIXA DE FUNCIONAR EN ALGUN MOMENT!!!!!!!
                    setKeyframe(moment.value.frame)
                    // UNDEFINED SOME TIMES AFTER UNDO & TRAJECTORIES :_________(
                    console.log(getKeyframe())
                    setKeyframeC(null)
                    //console.log(timeline.object.getSelectedKeyframes())
                    // change current representation
                    var rep = getRepresentationByName(moment.value.representation)
                    setCurrentRepresentation(rep, moment.value.representation)

                } else {

                    //console.log('Selecting more than one KF!!!')
                    if(obj.selected.length === 2) {

                        if(!selectingGroupWithMouse.value) {
                            console.log("selecting pair without clicking")
                            //console.log(obj)
                            clipSelected = true
                            //console.log(obj.target.keyframes)
                            timeline.object.select(obj.selected)
                            //setClip(obj.target.group.group, obj.target.group.keyframes[0].model.id)
                            setClip(obj.selected[0].clip, obj.selected[0].id)
                            //var rep = getRepresentationByName(obj.target.group.group)
                            var rep2 = getRepresentationByName(obj.selected[0].clip)
                            //console.log(rep, obj.target.group.group)
                            //setCurrentRepresentation(rep, obj.target.group.group)
                            setCurrentRepresentation(rep2, obj.selected[0].clip)
                        }

                        //console.log(obj)

                        clipSelected = true
                        setCurrentClip(obj.selected[0].clip)

                        //console.log(`Selecting ${obj.selected[0].id} and ${obj.selected[1].id}`)
                        //console.log(getKeyframeInfo(obj.selected[0].id).parentId)
                        // check if both are part of the same representation (exact id match --
                        // a substring check here would false-positive e.g. repr_1 against repr_10)
                        var kf0Info = getKeyframeInfo(obj.selected[0].id)
                        var r = kf0Info.parentId
                        if(getKeyframeInfo(obj.selected[1].id).parentId === r) {
                            //console.log('Both KFs are part of the same representation')
                            /*removeRepresentation.status = true
                            removeRepresentation.name = r*/

                            // check if more than one clip created
                            if(getNumberOfClips() > 1) setProperty('removeClip', { status: true, name: r, kind: kf0Info.parentKind })
                        } else {
                            // check if they are suitable
                            console.log(`Selecting ${obj.selected[0].id} and ${obj.selected[1].id}`)

                            //console.log(obj.selected[0]) // group, id, val
                            const suitable = checkIfSuitableForTransition(obj.selected[0], obj.selected[1])

                            if(suitable.consecutive && suitable.gap) {
                                //console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are suitable`)
                                setProperty('kfPair', { kfs: suitable.kfs, gap: true })
                            }

                            if(suitable.consecutive && !suitable.gap) {
                                //console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are not suitable`)
                                setProperty('kfPair', { kfs: suitable.kfs, gap: false })
                            }

                            // TRICK for fix the bug that select 3 kfs when selecting two of different clips
                            // deselect all keyframes
                            deselectAllKeyFrames()
                            // reselect only the 2 keyframes
                            setKeyframe(obj.selected[0].id)
                            setKeyframe(obj.selected[1].id)
                            // this fixes the error of the controls, but it leaves "unselected" both kfs in the timeline
                            /*if(!obj.selected[0].id.includes('trans') && !obj.selected[1].id.includes('trans')) {
                                setKeyframe(obj.selected[0].id)
                                setKeyframe(obj.selected[1].id)
                            } else {
                                setKeyframe(null)
                            }*/

                            setCurrentRepresentation(null, null)

                            /*if(suitable.consecutive && !suitable.gap)
                                console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are consecutive but the gap is too small`)

                            if(!suitable.consecutive)
                                console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are not suitable`)*/
                        }
                    }
                }

            }

        } 

    }

    const onMouseDown = (obj, timeline, stage, moment, timer) => {

        //console.log(obj)

        if(obj.target && obj.target.row && obj.target.row.id !== globals.timeline.captions) {

            clicking.value = true

            if(obj.target && obj.target.type === 'group' && obj.args.ctrlKey) {

                selectingGroupWithMouse.value = true

                // TODO (WHEN POSSIBLE): CHANGE GROUP COLOR ON SELECTED
                //console.log(`Selecting ${obj.target.group.group} clip`)
                // call to obj.preventDefault() only first time 
                //if(!clipSelected) obj.preventDefault()
                // *****************
                //if(obj.args.ctrlKey) {
                obj.preventDefault()
                timeline.object.setTime(obj.target.val)
                //}
                // *****************

                clipSelected = true
                //console.log(obj.target.keyframes)
                timeline.object.select(obj.target.keyframes)
                //setClip(obj.target.group.group, obj.target.group.keyframes[0].model.id)
                setClip(obj.target.keyframes[0].clip, obj.target.keyframes[0].id)
                //var rep = getRepresentationByName(obj.target.group.group)
                var rep = getRepresentationByName(obj.target.keyframes[0].clip)
                //console.log(rep, obj.target.group.group)
                //setCurrentRepresentation(rep, obj.target.group.group)
                setCurrentRepresentation(rep, obj.target.keyframes[0].clip)

                //setKeyframeC(null)

                //console.log([obj.target.keyframes[0].id, obj.target.keyframes[1].id])

                //setProperty('kfPair', { kfs: [obj.target.keyframes[0].id, obj.target.keyframes[1].id], gap: true })

                //console.log(timeline.object)
            } else if(obj.target && obj.target.type === 'keyframe') {
                selectingGroupWithMouse.value = false
                clipSelected = false
                unsetClip()
                // nothing at this moment?
                deselectAllKeyFrames()
            } else if(obj.target && obj.target.type === 'group' && !obj.args.ctrlKey) {
                selectingGroupWithMouse.value = false
                clicking.value = false
                clipSelected = false
                unsetClip()
                // nothing at this moment?
                deselectAllKeyFrames()
                setProperty('selectedKeyframe', null)
                setProperty('currentKeyframe', null)
            }

        } else {

            clicking.value = true

            if(obj.target && obj.target.type === 'group' && obj.args.ctrlKey) {
                //if(!captionSelected) obj.preventDefault()
                obj.preventDefault()
                timeline.object.setTime(obj.target.val)
                captionSelected = true
                console.log('mouse down Captions group')
                console.log(obj.target.keyframes[0])
                timeline.object.select(obj.target.keyframes)
                //console.log(obj.target.keyframes)
                setCaption(obj.target.keyframes[0].caption, obj.target.keyframes[0].id)
            } else if(obj.target && obj.target.type === 'keyframe') {
                captionSelected = false
                unsetCaption()
                console.log('unset caption')
                // nothing at this moment?
                deselectAllKeyFramesC()
            } else if(obj.target && obj.target.type === 'group' && !obj.args.ctrlKey) {
                clicking.value = false
                captionSelected = false
                unsetCaption()
                // nothing at this moment?
                deselectAllKeyFramesC()
                setProperty('selectedKeyframe', null)
                setProperty('currentKeyframeC', null)
            }

        }

    }

    // drag either group or keyframe
    let timeOutDrag, timeOutTrick
    const onDrag = (obj, stage, momentDEPRECATED, momentCDEPRECATED, timer, currKF, currRepr) => {

        if(obj.target && obj.target.row && obj.target.row.id !== globals.timeline.captions) {

            // set saved to false & update history
            clearTimeout(timeOutDrag)
            timeOutDrag = setTimeout(() => {
                setSaved(false)
                pushToHistory('timeline', { item_type: 'group', action: 'drag' })
            }, globals.timeOutHistory)

            if(!obj.target.group) {
                //console.log(obj.elements[0])
                // fix when currKF is null or undefined
                if(currKF.value === null || currKF.value === undefined) setKeyframe(obj.elements[0].keyframe.id)
                console.log(`dragging keyframe ${currKF.value}`)
                setProperty('selectedKeyframe', { id: obj.elements[0].keyframe.id, clip: obj.elements[0].keyframe.clip, val: obj.elements[0].keyframe.val, orientation: obj.elements[0].keyframe.orientation })
                // change current keyframe 
                // THIS IF GIVES PROBLEMS BECAUSE SOMETIMES currKF.value == undefined
                /*if(currKF.value)*/ setKeyframeValue(currKF.value, obj.elements[0].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKF(currKF.value, obj.elements[0].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActions(checkTimer(timeline.object.getTime()), stage, timer.value, currRepr.value)
                //setFrameActions(moment.value, stage, timer.value, currRepr.value)
            } else {
                //console.log(`dragging clip ${obj.target.group.group}`)
                // change both keyframes
                setKeyframeValue(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                setKeyframeValue(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKF(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                recalculateMaxMinKF(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActions(checkTimer(timeline.object.getTime()), stage, timer.value, currRepr.value)
                //setFrameActions(moment.value, stage, timer.value, currRepr.value)
            }

        } else {

            // set saved to false & update history
            clearTimeout(timeOutDrag)
            timeOutDrag = setTimeout(() => {
                setSaved(false)
                pushToHistory('timeline', { item_type: 'group', action: 'drag' })
            }, globals.timeOutHistory)

            if(!obj.target.group) {
                // change current keyframe 
                // aquí no entenc per què se li ha de passar currKF.value, provo amb l'id de KF
                setKeyframeValueC(obj.target.keyframes[0].id, obj.elements[0].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKFC(obj.target.keyframes[0].id, obj.elements[0].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                //setFrameActionsC(momentC.value, timer.value)
                setFrameActionsC(checkTimerC(timeline.object.getTime()), timer.value)
            } else {
                // change both keyframes
                setKeyframeValueC(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                setKeyframeValueC(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKFC(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                recalculateMaxMinKFC(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                //setFrameActionsC(momentC.value, timer.value)
                setFrameActionsC(checkTimerC(timeline.object.getTime()), timer.value)
            }

        }

        // dirty trick for updating frame actions
        /*clearTimeout(timeOutTrick)
        timeOutTrick = setTimeout(() => {
            var ct = timeline.object.getTime()
            timeline.object.setTime(ct + 1)
            setTimeout(() => timeline.object.setTime(ct), 1 )
        }, 500)*/
        // THIS IS A REALLY DIRTY TRICK, TRY TO FIX THE PROBLEM WITH undo + MOVING IN TIMELINE
    }

    // create rows (outline block)
    const createRows = (options, outlineContainer, headerElement, cmodel) => {
        headerElement.style.maxHeight = headerElement.style.minHeight = options.headerHeight + 'px';
        cmodel.value.rows.forEach(function (row, index) {
            var div = document.createElement('div');
            div.classList.add('tml-outline-node');
            div.style.maxHeight = div.style.minHeight = (row.height || options.rowsStyle.height) + 'px';
            div.style.marginBottom = options.rowsStyle.marginBottom + 'px';
            div.innerText = row.id ;
            outlineContainer.appendChild(div);
        });
    }

    // check if cursor reaches timeline bounds
    const moveTimelineIntoTheBounds = (timeline) => {
        if (timeline.object) {
          if (timeline.object._startPos || timeline.object._scrollAreaClickOrDragStarted) {
            // User is manipulating items, don't move screen in this case.
            return;
          }
          const fromPx = timeline.object.scrollLeft;
            const toPx = timeline.object.scrollLeft + timeline.object.getClientWidth();
  
          let positionInPixels = timeline.object.valToPx(timeline.object.getTime()) + timeline.object._leftMargin();
          // Scroll to timeline position if timeline is out of the bounds:
          if (positionInPixels <= fromPx || positionInPixels >= toPx) {
            timeline.object.scrollLeft = positionInPixels;
          }
        }
    }

    const moveFrames = (dir, stage, type) => {

        const prop = type === 'kfs' ? 'multipleKFsPush' : 'multipleKFsPushC'
        //const mpKFs = type === 'kfs' ? mappedKeyframes : mappedKeyframesC
        const mpKFs = type === 'kfs' ? getMapKeyFrames() : getMapKeyFramesC()

        // get keyframes to move
        const multKfs = getProperty(prop)
        // sort them by time
        multKfs.sort((a,b) => a.val - b.val)

        // get times of mpKFs as an array 
        var arrayTimes = Object.keys(mpKFs)
        arrayTimes = arrayTimes.map((item) => parseInt(item))

        // CONTROL IF I CAN GO LEFT
        // get updated time of first frame (multKfs[0].id)
        var tf = parseInt(Object.keys(mpKFs).find(key => mpKFs[key] === multKfs[0].id))
        // check if multKfs[0].id is the first of mpKFs
        if(tf === arrayTimes[0]) {
            // if it's the first, put 0 as a stop when direction is left
            if(tf === 0 && dir === -1) return false
        } else { 
            // if not, check with multKfs[0].id minimum
            var min = getKFMin(multKfs[0].id, type)
            if(tf === min && dir === -1) return false
        }

        // CONTROL IF I CAN GO RIGHT
        // get updated time of last frame (multKfs[multKfs.length - 1].id)
        var tl = parseInt(Object.keys(mpKFs).find(key => mpKFs[key] === multKfs[multKfs.length - 1].id))
        // check if multKfs[multKfs.length - 1].id is the last of mpKFs
        if(tl === arrayTimes[arrayTimes.length - 1]) {
            // if it's the last, to the infinite and beyond!
        } else { 
            // if not, check with multKfs[multKfs.length - 1].id maximum
            var max = getKFMax(multKfs[multKfs.length - 1].id, type)
            if(tl === max && dir === 1) return false
        }

        // foreach selected keyframe
        Object.keys(multKfs).forEach(key => {
            // get kf id
            var kf_id = multKfs[key].id
            // get new kf time value
            var time_val = setKFTime(kf_id, dir, type)

            if(type === 'kfs') {
                // update mpKFs & mappedFrames
                setKeyframeValue(kf_id, time_val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKF(kf_id, time_val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                var moment = checkTimer(timeline.object.getTime())
                setFrameActions(moment, stage, timeline.object.getTime(), null)
            } else {
                // update mpKFs & mappedFrames
                setKeyframeValueC(kf_id, time_val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKFC(kf_id, time_val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                var momentC = checkTimerC(timeline.object.getTime())
                setFrameActionsC(momentC, timeline.object.getTime())
            }

            timeline.object.redraw()
        });

    }

    let intervalToastFit
    let allowToastFit = true
    const fitToTimeline = (clip, new_duration) => {

        // get clip KFs
        const clp_kfs = getRowKeyframes(clip)

        // kf2 val if enough space after clip
        const ideal_kf2_val = clp_kfs[0].val + new_duration

        // check gap with next clip
        const nxt_tml_gp = getNextTimelineGapSingle(clp_kfs[1], clp_kfs[1].val - new_duration)

        // new timeline value of the clip's second KF (next_val === 0 means is last KF)
        const new_kf2_val = nxt_tml_gp.next_val === 0 || nxt_tml_gp.next_val > ideal_kf2_val ? clp_kfs[0].val + new_duration : nxt_tml_gp.next_val - globals.timeline.step

        // set kf2 to new value in timeline
        setKFTimeTrj(clp_kfs[1].id, new_kf2_val)

        // BEWARE: THERE IS SOMETHING WEIRD HERE, IT SEEMS THAT storedRepresentations AND timelineModel ARE LINKED BEFORE DOING SOME UNDO
        // TRY TO INVESTIGATE
        // modify storedRepresentations, mappedFrames & mamappedKeyframes
        setKeyframeValue(clp_kfs[1].id, new_kf2_val)

        //console.log(clp_kfs[1].id, new_kf2_val)

        // recalculate max / min after moving keyframe
        recalculateMaxMinKF(clp_kfs[1].id, new_kf2_val)

        // warn user if not all traj
        if(new_kf2_val < ideal_kf2_val) {
            if(allowToastFit) {
                allowToastFit = false
                clearInterval(intervalToastFit)
                toast.add({ 
                    severity: 'warn', 
                    summary: 'Not enough space', 
                    detail: `There was not enough space between the selected clip and the next one for fitting the whole trajectory.`,
                    group: 'bc',
                    life: 10000
                });

                intervalToastFit = setInterval(() => allowToastFit = true, 10000)
            }            
        }

        timeline.object.redraw()
    }

    const recalculateAllMaxMin = () => {
        var aks = getAllKeyframes(true)
        var aksc = getAllKeyframesC()

        Object.keys(aks).forEach(key => {
            var kf_id = aks[key].id
            recalculateMaxMinKF(kf_id, aks[key].val)        
            timeline.object.redraw()
        });

        Object.keys(aksc).forEach(key => {
            var kf_id = aksc[key].id
            recalculateMaxMinKFC(kf_id, aksc[key].val)
            timeline.object.redraw()
        });
    }

    return {
        //removeRepresentation,
        playerStatus,
        frameFit,
        /*checkTimer,
        checkTimerC,*/
        setFrameActions,
        onTimeChanged,
        onSelected,
        onMouseDown,
        onDrag,
        createRows,
        moveTimelineIntoTheBounds,
        moveFrames,
        fitToTimeline,
        recalculateAllMaxMin,
        // Phase 7i follow-up: exposed so Timeline.vue's own project-load initial-
        // orientation code can call it directly -- see its own comment.
        applyOrientationToMolstar,
        // Video/GIF export wiring: exposed so Timeline.vue's own "record-hd"
        // handler can call it directly -- see its own comment.
        waitForMolstarRender,
        // Video/GIF export wiring: exposed so MolstarViewport.vue's own
        // "stop-record-hd" handler can restore it once HD export finishes --
        // see its own comment.
        setMolstarAxesVisible
    }

}