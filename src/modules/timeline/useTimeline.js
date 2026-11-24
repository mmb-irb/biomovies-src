import { reactive, ref, computed, watch } from 'vue'
import { appToast } from '@/modules/common/notify'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import transitionControls from '@/modules/transitions/transitionControls'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import useCaptions from '@/modules/captions/useCaptions'
import { clipFrame, fitFramePosition } from '@/modules/timeline/trajectoryFrames'
import { cursorMoved, cursorClip, restCursorAt } from '@/modules/timeline/cursorClip'
import { exploration, isExploring, enterExploration, leaveExploration } from '@/modules/timeline/exploration'
import { followCursor } from '@/modules/structure/stageWindowSync'
// Phase 7f-ii: backend-resolution seam for camera-orientation playback, the same
// dev-only flag pattern established throughout Phase 7c/7e. Lazily loaded, not
// statically imported, for the same reason commonRepresentations.js's own
// getMolstarModules() is lazy -- this composable is used by the always-mounted
// Timeline.vue, and every molstar/* module transitively pulls in the real
// `molstar` package.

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
            setCameraSnapshot: cameraMod.default().setCameraSnapshot,
            matrixToSnapshot: migrationMod.default().matrixToSnapshot,
            // Phase 7h-ii
            getCurrentModelRef: componentsMod.getCurrentModelRef,
            setFrame: trajectoriesMod.default().setFrame,
            setFramesTogether: trajectoriesMod.setFramesTogether,
            getOwnerModelRef: componentsMod.getOwnerModelRef,
            setOwnerFrameResolver: componentsMod.setOwnerFrameResolver,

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

// stops the timeline's playback (Timeline.vue watches playerStatus and clears its interval at once): undo / redo
// (useStructureHistory.js) redraw the project, which playing on through would keep moving under them
export const stopTimelinePlayback = () => {
    playerStatus.playing = false
}

// read by the right panel (Controls.vue), which does not follow the cursor while the timeline plays
export const isTimelinePlaying = () => playerStatus.playing

// exploration mode (timeline/exploration.js) starts only with the cursor resting on a clip and the timeline stopped
export const canExplore = computed(() => !playerStatus.playing && !!cursorClip.value)
// the Explore tool (tools/Explore.vue) and View > Explore Stage (Timeline.vue)
export const toggleExploration = () => {
    if(exploration.on) leaveExploration()
    else if(canExplore.value) enterExploration()
}

// the right panel edits the clip under the cursor once it rests (cursorClip.js): every time change starts the wait
// again; the end of a playback (paused, or the last keyframe reached) makes it rest at once, before anything is drawn
// with the playing state off (flush 'sync')
const readCursorTime = () => {
    try {
        return structureSettings().timeline.object?.getTime()
    } catch (e) {
        return null
    }
}
const noteCursorMoved = () => cursorMoved(readCursorTime, () => playerStatus.playing)
watch(() => playerStatus.playing, (playing) => {
    if(!playing) restCursorAt(readCursorTime())
}, { flush: 'sync' })

// see ownerFrame below
let ownerFrameResolverSet = false

// Shows `frame` (1-based) of a clip's trajectory on the stage without moving the timeline: the range handle being
// dragged in the trajectory window (TrajectoryWindow.vue). The clip's own model (its representations) and the shared one
// (measurements, labels), as frameFit does; the next setFrameActions puts the cursor's frame back.
export const previewClipFrame = (clip, frame) => {
    structureSettings().setControlFrames(frame, 'currentTrajectoryFrame')
    getMolstarModules().then(m => {
        const plugin = m.getMolstarStage()
        if(!plugin) return
        const ref = m.getOwnerModelRef(plugin, clip)
        if(ref) m.setFrame(plugin, ref, frame - 1).catch(() => {})
        const modelRef = m.getCurrentModelRef()
        if(modelRef) m.setFrame(plugin, modelRef, frame - 1).catch(() => {})
    }).catch(() => {})
}

export default function useTimeline() {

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
        getNumberOfOnlyClips,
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
        getAlignableKeyframes,
        getAllKeyframesC,
        getAllRepresentations,
        recalculateAllKFBounds,
        getTransitionTrajectory
    } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { setRepresentationsOpacity } = transitionControls()
    const { setRepresentationsVisibility, setLabelsVisibility, setCurrentRepresentation } = useRepresentations()
    const { getKeyframe, timelineModel, /*settings,*/ getControlFrames, setControlFrames, setSaved, timeline, setKeyframe, setKeyframeC, setClip, setCaption, setCurrentClip, setCurrentCaption, unsetClip, unsetCaption, deselectAllKeyFrames, deselectAllKeyFramesC, setProperty, getProperty } = structureSettings()
    const { setCaptionsVisibility } = useCaptions()

    // Free-running (not fitted to the timeline) trajectory playback has no
    // Molstar equivalent (see molstar-migration plan, Phase 7h scoping). Warns
    // once instead of silently doing nothing.
    let warnedAboutUnfittedTrajectory = false
    const playOrPauseTrajectory = (play) => {
        if(!warnedAboutUnfittedTrajectory) {
            warnedAboutUnfittedTrajectory = true
            console.warn('Trajectory auto-play without "Fit clip in timeline" is not supported yet under the Molstar backend (see molstar-migration plan, Phase 7h).')
        }
    }

    // the toasts through their bus, not PrimeVue's useToast(): the commands (modules/commands) call this module outside
    // a component's setup(), where useToast() throws
    const toast = appToast
    const clicking = ref(false)
    const selectingGroupWithMouse = ref(false)
    const fitFrames = computed(() => getProperty('fitFrames'))


    //const timelineStep = computed(() => settings.timelineStep)

    // define "global" vars for this process
    let direction = 1
    // the two keyframes of a clip in the timeline model
    const clipKeyframes = (clip) => timelineModel.rows.filter(item => item.id === getProperty('currentFile'))[0]
                        .keyframes.filter(item => item.clip === clip)

    // Trajectory frame (1-based) shown by a clip at `time`, in "fit" mode (timeline/trajectoryFrames.js). A clip whose
    // trajectory does not play shows the first frame of its range; a smoothed one a fraction (10.25), its atoms between
    // two frames (molstar/smoothModel.js).
    const clipFrameAt = (clip, time) => {
        const clp_settings = getTrajectoryClip(clip)?.settingsFit
        if(!clp_settings) return 1
        const clip_kfs = clipKeyframes(clip)
        const playing = !!fitFrames.value && !!getTrajectoryStatus(clip) && clip_kfs.length >= 2
        return clipFrame(clp_settings, { playing, clipStart: clip_kfs[0]?.val, time, smooth: !!clp_settings.smooth })
    }

    // 0-based frame of an "owner" (molstar/useComponents.js: a clip, or a side of a transition, with its own model): a
    // clip, its frame now if the timeline is inside it, else the frame at its nearest end (the first one before the clip,
    // the last one after it: the one it shows when the cursor enters it); the outgoing side of a transition, the last
    // frame of the clip before it; the incoming side, the first frame of the clip after it. null: no trajectory.
    const ownerFrame = (key) => {
        if(!getProperty('isTraj')) return null
        const [id, side] = String(key).split(':')
        if(!side) {
            const kfs = clipKeyframes(id)
            if(kfs.length < 2) return null
            const now = timeline.object ? timeline.object.getTime() : kfs[0].val
            return clipFrameAt(id, Math.min(Math.max(now, kfs[0].val), kfs[1].val)) - 1
        }
        // between two clips playing their trajectories both sides show the same frame, moving (roadmap item 19)
        const moving = transitionFrameAt(id)
        if(moving !== null) return moving - 1
        const trans = getAllRepresentations().find(entry => entry.id === id)
        const clip = trans && (side === 'init' ? trans.init : trans.end)
        if(!clip) return null
        const kfs = clipKeyframes(clip)
        if(kfs.length < 2) return null
        return clipFrameAt(clip, side === 'init' ? kfs[1].val : kfs[0].val) - 1
    }
    // the frame (1-based) both sides of a transition show at `time` when it joins two clips playing their trajectories
    // (timeline/transitionFrames.js), else null (each side keeps its own frame)
    const transitionFrameAt = (trans, time = null) => {
        const t = getTransitionTrajectory(trans)
        if(!t) return null
        const now = time !== null ? time : (timeline.object ? timeline.object.getTime() : t.aEnd)
        return t.plan.frameAt(now)
    }
    // the chains are created with these frames (registered once; the resolver only reads storage)
    if(!ownerFrameResolverSet) {
        ownerFrameResolverSet = true
        getMolstarModules().then(m => m.setOwnerFrameResolver(ownerFrame)).catch(() => {})
    }

    // sets an owner's own model to `frame` (0-based); a no-op when it already shows it (useTrajectories.js setFrame)
    const setOwnerFrame = (m, plugin, key, frame) => {
        if(frame === null || frame === undefined) return
        const ref = m.getOwnerModelRef(plugin, key)
        if(ref) m.setFrame(plugin, ref, frame).catch(() => {})
    }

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
        // exercised UI surface (the trajectory settings, TrajectoryWindow.vue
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
        // a smoothed clip (roadmap item 49): its models at its place with the fraction (10.25), the atoms between two
        // frames (molstar/smoothModel.js); the toolbar's counter above keeps the whole frame
        const position = clp_settings.smooth ? fitFramePosition(clp_settings, clip_kfs[0].val, timer) : currTrjFr
        getMolstarModules().then(m => {
            const plugin = m.getMolstarStage()
            // the clip's own model (its representations), then the shared one (measurements, labels); both coalesced
            // (molstar/useTrajectories.js); a pending seek fails when the trajectory is removed meanwhile
            setOwnerFrame(m, plugin, clip, position - 1)
            const modelRef = m.getCurrentModelRef()
            if(modelRef) m.setFrame(plugin, modelRef, position - 1).catch(() => {})
        })

        // USEFUL FOR BOUNCE ?????
        //console.log(clp_settings.range[1]*clp_settings.iterations - Math.round(currTrjFr/timeout_fit))

    }
    // ***************
    // ***************

    // Applies a keyframe orientation (either the exact keyframe matrix or the
    // interpolated mid-transition matrix from getFrameOrientation) to Molstar's
    // live camera, instantly (durationMs 0).
    const applyOrientationToMolstar = (orientation) => {
        // exploration mode (timeline/exploration.js): the camera is free; leaving it puts the cursor's view back
        if(isExploring()) return
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            const snapshot = m.matrixToSnapshot(orientation, { mode: getProperty('cameraType') })
            m.setCameraSnapshot(plugin, snapshot, 0)
        })
    }

    // How the stage takes the mouse (the camera with a single clip keyframe selected, only clicks for the clip under the
    // resting cursor, or nothing) follows the selection, the cursor and the playback: timeline/stageInteraction.js,
    // applied by MolstarViewport.vue. This file used to switch it on and off itself (on a keyframe click, on every time
    // change).

    // The 'bk' case (blank timeline region, no clip/transition active) hides every
    // registered ref (representations, measurements and labels alike, one shared
    // registry) -- Molstar has no master visibility switch, only each
    // representation's own. Safe regardless of ordering with the 'kf'/'fr' cases'
    // setRepresentationsVisibility/setLabelsVisibility sweeps: both are absolute
    // (own -> visible, everyone else -> hidden), not toggles, so moving from a
    // blank region back into a clip/transition re-derives full visibility from scratch.
    const setAllMolstarRepresentationsVisible = (status) => {
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            for(const [, ref] of m.getAllMolstarRefs()) {
                m.setRepresentationVisibility(plugin, ref, status)
            }
        })
    }

    // When the cursor moves to another item, every other clip's own model is moved to the frame it will show when the
    // cursor enters it (ownerFrame: its first frame from before, its last from after). The seek is asynchronous while
    // the representations are shown at once, so a clip entered with its model still elsewhere (e.g. on its last frame,
    // played before) showed that frame first: one wrong frame at the start of a trajectory clip, also in HD videos.
    // No-ops for the models already there (useTrajectories.js setFrame).
    // The sides of the other transitions too: one joining two clips that play their trajectories shows a moving frame
    // (item 19), the one it starts from (or ends on) when the cursor enters it from before (or from after).
    let ownersSyncedFor = null
    const syncIdleClipFrames = (current) => {
        if(current === ownersSyncedFor) return
        ownersSyncedFor = current
        const others = (getAllRepresentations() || []).filter(entry => entry.id !== current)
        const clips = others.filter(entry => entry.type === 'clip')
        const sides = others.filter(entry => entry.type === 'trans' && entry.init && entry.end).flatMap(entry => [`${entry.id}:init`, `${entry.id}:end`])
        if(!clips.length && !sides.length) return
        getMolstarModules().then(m => {
            const plugin = m.getMolstarStage()
            clips.forEach(entry => setOwnerFrame(m, plugin, entry.id, ownerFrame(entry.id)))
            sides.forEach(key => setOwnerFrame(m, plugin, key, ownerFrame(key)))
        }).catch(() => {})
    }

    const setFrameActions = (moment, timer, currRepr) => {
        let orientation
        // only the items near the cursor have their representations on the stage (structure/stageWindow.js)
        followCursor(timer)
        if(getProperty('isTraj') && moment.type !== 'bk' && moment.representation) syncIdleClipFrames(moment.representation)
        // own models (molstar/useComponents.js) that do not follow frameFit: both sides of a transition (on every tick
        // when it joins two clips playing their trajectories, item 19; else a fixed frame each), and a clip whose
        // trajectory does not play -- a no-op when the model already shows that frame
        if(getProperty('isTraj') && moment.type !== 'bk' && moment.representation) {
            const id = moment.representation
            const keys = moment.parentKind === 'transition' ? [`${id}:init`, `${id}:end`]
                : (!(fitFrames.value && getTrajectoryStatus(id)) ? [id] : [])
            // a transition playing the trajectory through (item 19): the shared model (measurements, labels) and the
            // toolbar's frame counter follow the frame too, as frameFit does for a clip
            const through = moment.parentKind === 'transition' ? transitionFrameAt(id, timer) : null
            if(through !== null) setControlFrames(through, 'currentTrajectoryFrame')
            // a clip whose trajectory does not play shows the first frame of its range: the shared model and the
            // toolbar's frame counter too (they kept the frame shown before, e.g. the last one of the clip played before)
            const still = moment.parentKind === 'clip' && !getTrajectoryStatus(id) ? ownerFrame(id) : null
            if(still !== null) setControlFrames(still + 1, 'currentTrajectoryFrame')
            if(keys.length) getMolstarModules().then(m => {
                const plugin = m.getMolstarStage()
                if(through !== null) {
                    // both sides and the shared model in ONE update, the stage drawn once it is done
                    // (useTrajectories.js setFramesTogether): moved one by one they showed two frames cross-fading
                    const refs = [...keys.map(key => m.getOwnerModelRef(plugin, key)), m.getCurrentModelRef()]
                    m.setFramesTogether(plugin, refs, through - 1, { hold: true }).catch(() => {})
                    return
                }
                keys.forEach(key => setOwnerFrame(m, plugin, key, ownerFrame(key)))
                const modelRef = still !== null ? m.getCurrentModelRef() : null
                if(modelRef) m.setFrame(plugin, modelRef, still).catch(() => {})
            }).catch(() => {})
        }
        // control frames
        const ctrlFr = getControlFrames()
        setControlFrames(moment.representation, 'currentTimelineClip')
        //console.log(moment)
        switch(moment.type) {
          case 'kf':  // makes clip associated to this KF visible and invisible the rest
                      setRepresentationsVisibility(moment.representation, true)
                      // makes labels associated to this KF visible and invisible the rest
                      setLabelsVisibility(moment.representation, true)
                      // set keyframe to orientation according to storage
                      orientation = getKeyframeOrientation(moment.frame)
                      applyOrientationToMolstar(orientation)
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
                        setRepresentationsOpacity(moment.representation, trans_types_kf, opacity_kf, sector_kf)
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
          case 'fr':  // makes clip associated to this KF visible and invisible the rest
                      setRepresentationsVisibility(moment.representation, true)
                      // and its labels, as at a keyframe: they were only swept there, so a cursor moved straight
                      // into another clip (a click on the ruler, a drag) kept the labels of the clip it came from
                      setLabelsVisibility(moment.representation, true)
                      // set frame to orientation according to I don't know what :___(
                      orientation = getFrameOrientation(timer, moment.representation)
                      applyOrientationToMolstar(orientation)
                      if(moment.parentKind === 'transition') {
                        //console.log('In transition!!!!')
                        // get all transition's representations type (init or end)
                        var trans_types_f = getTransitionTypes(moment.representation)
                        // get opacity percentage for this frame depending on the position in the transition
                        var opacity_f = getFrameOpacity(timer, moment.representation)
                        // check if at the init part or at the end part of the transition
                        var sector_f = checkTransitionSector(timer, moment.representation)
                        // set opacity for all representations of the transition
                        setRepresentationsOpacity(moment.representation, trans_types_f, opacity_f, sector_f)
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
          case 'bk':  // hides everything
                      setAllMolstarRepresentationsVisible(false)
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
          case 'fr':  // set current caption to visible (at the opacity of its fades for this time)
                      setCaptionsVisibility(moment.caption, true, timer)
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

    // a keyframe moved alone with the "move" buttons takes the cursor along and stays selected (moveFrames)
    let keepSelectionOnNextTimeChange = false

    // on time change (wether via player or ticker)
    const onTimeChanged = (event, timeline, moment, momentC, timer, currRepr) => {
        const keepSelection = keepSelectionOnNextTimeChange
        keepSelectionOnNextTimeChange = false
        if(!keepSelection) {
            setKeyframe(null)
            setKeyframeC(null)
            timeline.object.deselectAll()
        }
        //console.log(event, timeline, stage, moment, timer, currRepr);
        timer.value = event.val
        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
        //setFrameActions(moment.value, stage, timer.value, currRepr.value)
        setFrameActions(checkTimer(timeline.object.getTime()), timer.value, currRepr.value)
        
        if(timer.value >= getLastKeyframe()) {
            playerStatus.playing = false
        }

        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank) - CAPTIONS
        //setFrameActionsC(momentC.value, timer.value)
        setFrameActionsC(checkTimerC(timeline.object.getTime()), timer.value)

        noteCursorMoved()
    }

    // variable to control if obj.preventDefault() when selecting clip
    let clipSelected = false
    // variable to control if obj.preventDefault() when selecting caption
    let captionSelected = false

    // click on a frame of the timeline
    // Enables the "remove" button for a multiple selection of keyframes (ids) only when EVERY selected
    // keyframe belongs to a clip, transition or caption whose two keyframes are both selected (a whole
    // item), and at least one clip would remain (the timeline always needs one). `removeClip.items` lists
    // what Timeline.vue's deleteClip has to remove. Also used by the "Select all keyframes" button, which
    // selects every clip and so always ends up disabled.
    // A clip can be removed when another clip remains (the timeline always needs one; the count was of clips and
    // transitions, so that a clip with a fade could be removed when it was the only one); a transition or a fade always.
    const canRemove = (kind) => kind !== 'clip' || getNumberOfOnlyClips() > 1

    const updateRemoveFromSelection = (ids) => {
        const parents = new Map()
        let known = true
        for(const id of ids) {
            const info = getKeyframeInfo(id)
            if(!info) { known = false; break }
            const entry = parents.get(info.parentId) || { kind: info.parentKind, count: 0 }
            entry.count++
            parents.set(info.parentId, entry)
        }
        const whole = known && parents.size > 0 && [...parents.values()].every(item => item.count === 2)
        const selectedClips = [...parents.values()].filter(item => item.kind === 'clip').length
        if(!whole || selectedClips >= getNumberOfOnlyClips()) {
            setProperty('removeClip', { status: false, name: null })
            return
        }
        const items = [...parents].map(([name, item]) => ({ name, kind: item.kind }))
        setProperty('removeClip', { status: true, name: items[0].name, kind: items[0].kind, items })
    }

    const onSelected = (obj, timeline, moment, timer) => {

        // clip keyframes, plus the outer ends of fades (a transition keyframe next to a clip stands for that
        // clip's keyframe), as long as one clip keyframe is selected -- see getAlignableKeyframes
        const multKFs = getAlignableKeyframes(obj.selected)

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

        // what the "move selected keyframes" buttons move: one keyframe alone too (moveFrames)
        if(obj.selected && obj.selected.length > 0) setProperty('multipleKFsPush', multKFsPush)
        else setProperty('multipleKFsPush', [])

        const multKFsPushC = obj.selected
                            .map((item) => ({ 
                                id: item.id,
                                val: item.val,
                                orientation: item.orientation
                            }))
                            .filter(item => getKeyframeInfo(item.id)?.parentKind === 'caption')

        if(obj.selected && obj.selected.length > 0) setProperty('multipleKFsPushC', multKFsPushC)
        else setProperty('multipleKFsPushC', [])
        // A keyframe clicked alone puts the cursor on it below (setTime), and the cursor move clears the timeline's
        // selection (onTimeChanged), which calls this again with nothing selected: that emptied the snapshots above,
        // so the "move" buttons stayed disabled with one keyframe selected. They are put back after the cursor move.
        const restoreMoveSnapshots = () => {
            setProperty('multipleKFsPush', multKFsPush)
            setProperty('multipleKFsPushC', multKFsPushC)
        }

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
                    restoreMoveSnapshots()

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
                    restoreMoveSnapshots()
                    // the stage takes the mouse (the camera) once the keyframe is set, if it is a clip's
                    // (timeline/stageInteraction.js)
                    // AIXÒ DEIXA DE FUNCIONAR EN ALGUN MOMENT!!!!!!!
                    setKeyframe(moment.value.frame)
                    // UNDEFINED SOME TIMES AFTER UNDO & TRAJECTORIES :_________(
                    console.log(getKeyframe())
                    setKeyframeC(null)
                    //console.log(timeline.object.getSelectedKeyframes())
                    // change current representation
                    setCurrentRepresentation(moment.value.representation)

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
                            setCurrentRepresentation(obj.selected[0].clip)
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

                            if(canRemove(kf0Info.parentKind)) setProperty('removeClip', { status: true, name: r, kind: kf0Info.parentKind })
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

                            setCurrentRepresentation(null)

                            /*if(suitable.consecutive && !suitable.gap)
                                console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are consecutive but the gap is too small`)

                            if(!suitable.consecutive)
                                console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are not suitable`)*/
                        }
                    }
                }

            }

            // more than two keyframes selected (rectangle selection): "remove" is enabled only when
            // they are whole clips/transitions/captions
            if(obj.selected.length > 2) updateRemoveFromSelection(obj.selected.map(item => item.id))

        } 

    }

    // ---------------------------------------------------------------------------------------
    // MULTIPLE SELECTION AND MULTIPLE DRAG
    //
    // Shift+click on a keyframe or on a clip/transition bar adds it to the selection (or removes it if
    // it is already fully selected); the rectangle selection already existed. Pressing the mouse on an
    // item that is part of a multiple selection and dragging moves the whole selection.
    //
    // How it works with animation-timeline-js: `_moveElements` already moves every dragged element by
    // ONE offset, clamped by each keyframe's own min/max. Those bounds (recalculateMaxMinKF) are the
    // neighbouring keyframes' positions, which for a selection that moves together would block it
    // (a clip's end could never go past the old start of the next clip when both move). So when a
    // multiple drag starts the bounds facing another SELECTED keyframe are lifted (only the outer limits,
    // against keyframes that stay, remain) and everything is recalculated when it finishes.
    // `animation-timeline-js` offers no mouse-up event, hence the window listener as a fallback when
    // the press turned out to be a plain click and no drag (so no DragFinished) happened.
    const multiDrag = { active: false, last: new Map() }

    const liftBoundsOfSelection = (ids) => {
        const selectedIds = new Set(ids)
        for(const type of ['kfs', 'captions']) {
            const mapped = type === 'kfs' ? getMapKeyFrames() : getMapKeyFramesC()
            const times = Object.keys(mapped).map(t => parseInt(t)).sort((a, b) => a - b)
            const rowId = type === 'kfs' ? getProperty('currentFile') : globals.timeline.captions
            const rowKfs = timelineModel.rows.find(row => row.id === rowId)?.keyframes || []
            times.forEach((time, i) => {
                const id = mapped[time]
                if(!selectedIds.has(id)) return
                const kf = rowKfs.find(item => item.id === id)
                if(!kf) return
                // same distances recalculateMaxMinKF uses: 2 steps inside a clip, 1 step between items
                const gap = (otherId) => getKeyframeInfo(otherId)?.parentId === getKeyframeInfo(id)?.parentId
                    ? globals.timeline.step * 2
                    : getProperty('timelineStep')
                if(i > 0) {
                    const prevId = mapped[times[i - 1]]
                    kf.min = selectedIds.has(prevId) ? 0 : times[i - 1] + gap(prevId)
                } else if(typeof kf.min !== 'number') {
                    kf.min = 0
                }
                if(i < times.length - 1) {
                    const nextId = mapped[times[i + 1]]
                    kf.max = selectedIds.has(nextId) ? Number.MAX_SAFE_INTEGER : times[i + 1] - gap(nextId)
                } else {
                    // last keyframe of the timeline: nothing to its right can stop it
                    kf.max = Number.MAX_SAFE_INTEGER
                }
            })
        }
    }

    const finishMultiDrag = () => {
        if(!multiDrag.active) return
        multiDrag.active = false
        multiDrag.last.clear()
        // restore every keyframe's own bounds from the new positions
        try {
            recalculateAllMaxMin()
        } catch (e) {
            console.error(`finishMultiDrag: could not recalculate the keyframe limits (${e.message})`)
        }
        // the selection snapshots kept in the settings carry the positions from when they were taken
        for(const prop of ['multipleKFs', 'multipleKFsPush', 'multipleKFsPushC']) {
            const items = getProperty(prop)
            if(!items || !items.length) continue
            for(const item of items) {
                const kf = timelineModel.rows.flatMap(row => row.keyframes).find(k => k.id === item.id)
                if(kf) item.val = kf.val
            }
        }
        timeline.object.redraw()
    }

    const beginMultiDrag = (selectedKfs) => {
        multiDrag.active = true
        multiDrag.last = new Map(selectedKfs.map(kf => [kf.id, kf.val]))
        liftBoundsOfSelection(selectedKfs.map(kf => kf.id))
        const onUp = () => {
            window.removeEventListener('mouseup', onUp)
            setTimeout(finishMultiDrag, 0)
        }
        window.addEventListener('mouseup', onUp)
    }

    // returns true when the press has been handled here (the caller must stop)
    const handleMultiSelectionMouseDown = (obj, timeline) => {
        const target = obj.target
        if(!target || (target.type !== 'keyframe' && target.type !== 'group')) return false
        const targetKfs = target.type === 'keyframe' ? [target.keyframe] : (target.keyframes || [])
        if(!targetKfs.length || !targetKfs[0]) return false
        const args = obj.args

        // Shift+click: add to / remove from the selection, and do not start a drag
        if(args.shiftKey && !args.ctrlKey) {
            clicking.value = true
            selectingGroupWithMouse.value = false
            obj.preventDefault()
            timeline.object.select(targetKfs, targetKfs.every(kf => kf.selected) ? 'revert' : 'append')
            return true
        }

        // plain press on an item that belongs to a multiple selection: drag the whole selection
        if(!args.shiftKey && !args.ctrlKey && targetKfs.every(kf => kf.selected)) {
            const selected = timeline.object.getSelectedKeyframes()
            const isOwnPair = selected.length === 2 &&
                getKeyframeInfo(selected[0].id)?.parentId === getKeyframeInfo(selected[1].id)?.parentId
            const multiple = selected.length > targetKfs.length && !(target.type === 'keyframe' && isOwnPair)
            if(multiple && (selected.length > 2 || target.type === 'keyframe')) {
                clicking.value = true
                selectingGroupWithMouse.value = false
                beginMultiDrag(selected)
                // the library builds a group drag from the keyframes of the pressed group: give it all of them
                if(target.type === 'group') target.keyframes = [...selected]
                return true
            }
        }

        return false
    }

    // A whole clip (or transition, fade) or description selected: Ctrl + click (Cmd + click on macOS too: only Ctrl was
    // read, roadmap item 22) or a double click on its bar. `target`: the library's group under the mouse (its keyframes,
    // `val` the time clicked, where the cursor goes)
    const selectKey = (args) => !!(args && (args.ctrlKey || args.metaKey))
    const selectClipGroup = (target, timeline) => {
        selectingGroupWithMouse.value = true
        timeline.object.setTime(target.val)
        clipSelected = true
        timeline.object.select(target.keyframes)
        setClip(target.keyframes[0].clip, target.keyframes[0].id)
        setCurrentRepresentation(target.keyframes[0].clip)
        // Enable "remove" right here instead of relying only on the library's Selected event
        // (onSelected): after moving a keyframe the button stayed disabled when the same clip was
        // selected again, until an empty part of the timeline was clicked. Same rule as onSelected:
        // both keyframes of the same clip/transition, and something left (canRemove).
        const kfInfo0 = getKeyframeInfo(target.keyframes[0].id)
        const kfInfo1 = target.keyframes[1] ? getKeyframeInfo(target.keyframes[1].id) : null
        if(kfInfo0 && kfInfo1 && kfInfo0.parentId === kfInfo1.parentId && canRemove(kfInfo0.parentKind)) {
            setProperty('removeClip', { status: true, name: kfInfo0.parentId, kind: kfInfo0.parentKind })
        }
    }
    const selectCaptionGroup = (target, timeline) => {
        timeline.object.setTime(target.val)
        captionSelected = true
        timeline.object.select(target.keyframes)
        setCaption(target.keyframes[0].caption, target.keyframes[0].id)
        // same as for clips: do not depend on the library's Selected event to enable "remove"
        if(target.keyframes.length === 2) setProperty('removeClip', { status: true, name: target.keyframes[0].caption, kind: 'caption' })
    }
    // A double click on a bar (the library's doubleClick: two presses within 400 ms and 3 px; the second press is not a
    // mouse-down). On that press's release the library deselects everything and moves the cursor (its click), so the
    // selection is made once the release is over.
    const onDoubleClick = (obj, timeline) => {
        // the first click moved the cursor under the mouse, and the library prefers it to the group as the target: the
        // group is looked for among all the elements under the mouse
        const target = (obj.elements || []).find(element => element.type === 'group' && element.keyframes?.length)
        if(!target) return
        const isCaption = target.row && target.row.id === globals.timeline.captions
        const select = () => setTimeout(() => {
            if(isCaption) selectCaptionGroup(target, timeline)
            else selectClipGroup(target, timeline)
        }, 0)
        window.addEventListener('mouseup', select, { once: true })
    }

    const onMouseDown = (obj, timeline, moment, timer) => {

        finishMultiDrag()
        if(handleMultiSelectionMouseDown(obj, timeline)) return

        //console.log(obj)

        if(obj.target && obj.target.row && obj.target.row.id !== globals.timeline.captions) {

            clicking.value = true

            if(obj.target && obj.target.type === 'group' && selectKey(obj.args)) {
                obj.preventDefault()
                selectClipGroup(obj.target, timeline)
            } else if(obj.target && obj.target.type === 'keyframe') {
                selectingGroupWithMouse.value = false
                clipSelected = false
                unsetClip()
                // nothing at this moment?
                deselectAllKeyFrames()
            } else if(obj.target && obj.target.type === 'group' && !selectKey(obj.args)) {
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

            if(obj.target && obj.target.type === 'group' && selectKey(obj.args)) {
                obj.preventDefault()
                selectCaptionGroup(obj.target, timeline)
            } else if(obj.target && obj.target.type === 'keyframe') {
                captionSelected = false
                unsetCaption()
                console.log('unset caption')
                // nothing at this moment?
                deselectAllKeyFramesC()
            } else if(obj.target && obj.target.type === 'group' && !selectKey(obj.args)) {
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
    const onDrag = (obj, momentDEPRECATED, momentCDEPRECATED, timer, currKF, currRepr) => {

        // several selected keyframes moving together (see handleMultiSelectionMouseDown)
        if(multiDrag.active) {
            clearTimeout(timeOutDrag)
            timeOutDrag = setTimeout(() => {
                setSaved(false)
                pushToHistory('timeline', { item_type: 'group', action: 'drag' })
            }, globals.timeOutHistory)

            const moved = obj.elements.filter(element => element.keyframe).map(element => element.keyframe)
            if(!moved.length) return
            // update the stored positions from the far end towards the direction of the move, so a
            // keyframe never lands on the (old) position of one that has not moved yet
            const first = moved[0]
            const direction = first.val - (multiDrag.last.get(first.id) ?? first.val) >= 0 ? 1 : -1
            moved.sort((a, b) => direction > 0 ? b.val - a.val : a.val - b.val)
            let anyCaption = false
            for(const kf of moved) {
                if(getKeyframeInfo(kf.id)?.parentKind === 'caption') {
                    anyCaption = true
                    setKeyframeValueC(kf.id, kf.val)
                } else {
                    setKeyframeValue(kf.id, kf.val)
                }
                multiDrag.last.set(kf.id, kf.val)
            }
            if(moved.some(kf => getKeyframeInfo(kf.id)?.parentKind !== 'caption')) {
                setFrameActions(checkTimer(timeline.object.getTime()), timer.value, currRepr.value)
            }
            if(anyCaption) setFrameActionsC(checkTimerC(timeline.object.getTime()), timer.value)
            return
        }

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
                // The dragged keyframe, not currKF: currKF could still be another keyframe (selected before), and
                // then the dragged one moved in the timeline (whose keyframe objects are the stored ones in a new
                // project) but kept its old time in mappedKeyframes -- nothing shown at its new time.
                const draggedKf = obj.elements[0].keyframe.id
                if(currKF.value !== draggedKf) setKeyframe(draggedKf)
                setProperty('selectedKeyframe', { id: draggedKf, clip: obj.elements[0].keyframe.clip, val: obj.elements[0].keyframe.val, orientation: obj.elements[0].keyframe.orientation })
                setKeyframeValue(draggedKf, obj.elements[0].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKF(draggedKf, obj.elements[0].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActions(checkTimer(timeline.object.getTime()), timer.value, currRepr.value)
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
                setFrameActions(checkTimer(timeline.object.getTime()), timer.value, currRepr.value)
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

    // Moves the selected keyframes one step to the left (-1) or right (1) ("move selected keyframes" buttons
    // and shortcuts). The selection does not have to be contiguous: with two clips selected and the
    // transition between them left out, the keyframes next to the transition must stop before reaching it
    // (and the ones moving away from it open a gap, which is allowed). So EVERY selected keyframe is checked
    // against its neighbour in the direction of the move, unless that neighbour moves too; the move is
    // refused (nothing changes) if any of them cannot. Checking only the first/last selected keyframe, as
    // this used to do, let an interior one land on top of an unselected keyframe: the mapping then pushed
    // that keyframe to another time without updating its stored value, and everything went out of step.
    const moveFrames = (dir, type) => {

        const prop = type === 'kfs' ? 'multipleKFsPush' : 'multipleKFsPushC'
        const mpKFs = type === 'kfs' ? getMapKeyFrames() : getMapKeyFramesC()

        // keyframes to move
        const multKfs = getProperty(prop)
        const moving = new Set(multKfs.map(item => item.id))
        // one keyframe alone (and nothing selected in the other row), with the cursor on it: the cursor goes along
        const otherProp = type === 'kfs' ? 'multipleKFsPushC' : 'multipleKFsPush'
        const followed = multKfs.length === 1 && !(getProperty(otherProp) || []).length && timeline.object.getTime() === multKfs[0].val
            ? multKfs[0].id : null
        const step = getProperty('timelineStep')

        const times = Object.keys(mpKFs).map((item) => parseInt(item)).sort((a, b) => a - b)

        // CONTROL IF EVERY SELECTED KEYFRAME CAN MOVE
        for(let i = 0; i < times.length; i++) {
            const id = mpKFs[times[i]]
            if(!moving.has(id)) continue
            const newTime = times[i] + step * dir
            // first frame of the timeline
            if(newTime < 0) return false
            const neighbourTime = times[i + dir]
            if(neighbourTime === undefined) continue
            const neighbourId = mpKFs[neighbourTime]
            if(moving.has(neighbourId)) continue
            // same minimum distances recalculateMaxMinKF uses: 2 steps inside an item, 1 between items
            const gap = getKeyframeInfo(neighbourId)?.parentId === getKeyframeInfo(id)?.parentId
                ? globals.timeline.step * 2
                : step
            if(dir > 0 ? newTime > neighbourTime - gap : newTime < neighbourTime + gap) return false
        }

        // move them from the far end towards the direction of the move, so a keyframe never lands on the
        // (old) position of one that has not moved yet (editMapKeyframes overwrites on collision)
        const ordered = [...multKfs].sort((a, b) => dir > 0 ? b.val - a.val : a.val - b.val)

        ordered.forEach((item) => {
            // get kf id
            var kf_id = item.id
            // get new kf time value
            var time_val = setKFTime(kf_id, dir, type)

            if(type === 'kfs') {
                // update mpKFs & mappedFrames
                setKeyframeValue(kf_id, time_val)
            } else {
                // update mpKFs & mappedFrames
                setKeyframeValueC(kf_id, time_val)
            }
        })

        // recalculate the limits of everything around the keyframes just moved
        multKfs.forEach((item) => {
            if(type === 'kfs') recalculateMaxMinKF(item.id)
            else recalculateMaxMinKFC(item.id)
        })

        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
        if(type === 'kfs') {
            setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime(), null)
        } else {
            setFrameActionsC(checkTimerC(timeline.object.getTime()), timeline.object.getTime())
        }

        // the selection snapshots carry the positions from when they were taken
        multKfs.forEach((item) => {
            const kf = timelineModel.rows.flatMap(row => row.keyframes).find(k => k.id === item.id)
            if(kf) item.val = kf.val
        })

        // the cursor follows a keyframe moved alone, which stays selected (as if clicked at its new place): the stage
        // shows that keyframe, and a camera change still goes into it
        if(followed) {
            const newVal = multKfs[0].val
            const selectedKf = getProperty('selectedKeyframe')
            if(selectedKf && selectedKf.id === followed) setProperty('selectedKeyframe', { ...selectedKf, val: newVal })
            if(newVal !== timeline.object.getTime()) {
                keepSelectionOnNextTimeChange = true
                timeline.object.setTime(newVal)
            }
        }

        timeline.object.redraw()

        return true
    }

    // "Fit the clip to the trajectory" (TrajectoryWindow.vue): the clip takes the length its trajectory settings need,
    // all or nothing. Resolves to { fitted: true }, or, when the next item is too close, { fitted: false, needed, room }
    // (ms) with the clip left as it was: it used to grow as far as it could, warn, and leave the switch on (and
    // re-fitting at every change of the settings), as if it fitted. A clip is never made shorter than two steps (its
    // keyframes' own distance).
    const fitToTimeline = (clip, new_duration) => {

        // get clip KFs
        const clp_kfs = getRowKeyframes(clip)

        // kf2 val if enough space after clip
        const ideal_kf2_val = clp_kfs[0].val + Math.max(new_duration, globals.timeline.step * 2)

        // The clip may grow up to one step before the next keyframe of the timeline (whatever it belongs to: the next
        // clip, or a transition / fade attached to this one), with no limit when it is the last one. This used
        // getNextTimelineGapSingle, whose `next_val` is 0 both for "last keyframe" and for "no gap after it": a clip
        // with a fade out right after it (no gap) was taken as the last one and grew over the fade, with no warning.
        const nextTimes = Object.keys(getMapKeyFrames()).map(t => parseInt(t)).filter(t => t > clp_kfs[1].val)
        const limit = nextTimes.length ? Math.min(...nextTimes) - globals.timeline.step : Infinity

        if(ideal_kf2_val > limit) return { fitted: false, needed: new_duration, room: limit - clp_kfs[0].val }

        // set kf2 to new value in timeline
        setKFTimeTrj(clp_kfs[1].id, ideal_kf2_val)

        // BEWARE: THERE IS SOMETHING WEIRD HERE, IT SEEMS THAT storedRepresentations AND timelineModel ARE LINKED BEFORE DOING SOME UNDO
        // TRY TO INVESTIGATE
        // modify storedRepresentations, mappedFrames & mamappedKeyframes
        setKeyframeValue(clp_kfs[1].id, ideal_kf2_val)

        // recalculate max / min after moving keyframe
        recalculateMaxMinKF(clp_kfs[1].id, ideal_kf2_val)

        timeline.object.redraw()
        return { fitted: true }
    }

    const recalculateAllMaxMin = () => {
        recalculateAllKFBounds()
        timeline.object.redraw()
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
        updateRemoveFromSelection,
        onMouseDown,
        onDoubleClick,
        onDrag,
        finishMultiDrag,
        createRows,
        moveTimelineIntoTheBounds,
        moveFrames,
        fitToTimeline,
        recalculateAllMaxMin,
        // Phase 7i follow-up: exposed so Timeline.vue's own project-load initial-
        // orientation code can call it directly -- see its own comment.
        applyOrientationToMolstar
    }

}