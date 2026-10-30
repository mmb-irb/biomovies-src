import { reactive, ref, watch } from 'vue'
import { Timeline } from 'animation-timeline-js'
import globals from '@/globals'

const loading = ref(false)

let settings = reactive({
    initOrientation: null,
    selectedKeyframe: null,
    currentKeyframe: null,
    // 'clip'/'transition', mirrors getKeyframeInfo's parentKind convention -- kept in
    // sync with currentKeyframe everywhere it's set, via keyframeKindResolver below,
    // instead of parsing currentKeyframe's id string (see isReprKeyframe)
    currentKeyframeKind: null,
    currentKeyframeC: null,
    currentClip: null,
    multipleKFs: [],
    multipleKFsPush: [],
    multipleKFsPushC: [],
    firstCaption: false,
    currentCaption: 'caption_1',
    bgColor: 'f1f1f1',
    stageTooltips: false,
    cameraType: 'perspective',
    // Ambient occlusion -- the soft contact shading that darkens crevices where
    // surfaces come close together. On by default (Molstar's own default too), so
    // the app looks its best out of the box; the Tools-menu switch
    // (tools/AmbientOcclusion.vue) exists so it can be turned off, which is
    // currently the only escape hatch for the transition defect documented in
    // molstar/useStage.js's setAmbientOcclusion. Molstar-only -- NGL has no
    // equivalent effect.
    ambientOcclusion: true,
    currentFile: null,
    timelineStep: globals.timeline.step,
    removeClip: {
        status: false,
        name: null
    },
    // no longer read nor kept up to date (2026-10-28): the remove button follows the selection alone (removeClip, set by
    // useTimeline.js when what is selected can be removed). It went off when the last description, or all clips but one,
    // were removed, for everything else too, and undo / redo and project files carried it along. Still written in the
    // project file, as it was.
    removeClipEnabled: false,
    kfPair: null,
    saved: true,
    statusBar: true,
    lastSaved: 'Remember to save your project!',
    theme: 'dark',
    projecTitle: null,
    initAsAProject: false,
    isTraj: false,
    // the structure shown as its biological assembly (Mol*'s default: the file's first assembly, when it has one), not as
    // deposited (molstar/useComponents.js structureParams): chosen when the project is made (the start screen's box
    // under a structure code, createProject's `assembly`), saved with it; projects saved before 0.10.0 have none and were
    // made with the assembly (setStructureSettings)
    assembly: false,
    fitFrames: true,
    controlFrames: {
        frameCount: 0,
        currentTimelineFrame: 0,
        currentTimelineClip: null,
        currentTrajectoryFrame: 1,
        currentTrajectoryRange: [0, 0]
    },
    viewTools: true
})

let timelineModel = reactive({
    rows: JSON.parse(JSON.stringify(globals.timeline.model.rows))
})

let timeline = reactive({
    object: new Timeline()
})

// structureStorage.js can't be imported here (it already imports this module, so a
// static import back would cycle) -- structureStorage.js instead registers a resolver
// (its own getKeyframeInfo) once, letting setKeyframe/setClip below keep
// currentKeyframeKind in sync without ever needing to parse currentKeyframe's id string
let keyframeKindResolver = null
const registerKeyframeKindResolver = (fn) => {
    keyframeKindResolver = fn
}
const resolveKeyframeKind = (kf) => (kf && keyframeKindResolver) ? keyframeKindResolver(kf) : null

// navigation for settings module
export default function structureSettings() {

    const setLoading = (val) => {
        loading.value = val
    }

    // shared helpers for the "push new keyframes / clamp adjacent keyframes" idiom
    // repeated across useTransitions.js/useRepresentations.js/useCaptions.js.
    // not memoized: timelineModel.rows is replaced wholesale on project load
    // (see setStructureSettings below), so a cached row reference could go stale.
    const getTimelineRow = (rowId) => {
        return timelineModel.rows.filter(item => item.id === rowId)[0]
    }

    const pushKeyframesToRow = (rowId, keyframes) => {
        getTimelineRow(rowId).keyframes.push(...keyframes)
    }

    const setKeyframeBound = (rowId, kfId, bound, val) => {
        getTimelineRow(rowId).keyframes.filter(item => item.id === kfId)[0][bound] = val
    }

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
        settings.currentKeyframeKind = resolveKeyframeKind(kf)
        if(kf)
            timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
                .filter(item => item.id === kf)[0].selected = true
    }

    const setKeyframeC = (kf) => {
        settings.currentKeyframeC = kf
        if(kf)
            timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0].keyframes
                .filter(item => item.id === kf)[0].selected = true
    }

    // sets two keyframes at the same time when selecting clip in timeline
    const setClip = (c, kf1) => {
        // ???????????
        settings.currentKeyframe = kf1
        settings.currentKeyframeKind = resolveKeyframeKind(kf1)
        settings.currentClip = c
        //settings.currentKeyframeC = null // ???????????
        //settings.currentCaption = null // ???????????
        // ???????????
        timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
            .filter(item => item.clip === c)
            .map((item) => { 
                item.selected = true; 
                return item
              });

        //console.log(timelineModel)
    }

    // sets two keyframes at the same time when selecting caption in timeline
    const setCaption = (c, kf1) => {
        // ???????????
        settings.currentKeyframeC = kf1
        settings.currentCaption = c
        //settings.currentKeyframe = null // ???????????
        //settings.currentClip = null // ???????????
        // ???????????
        timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0].keyframes
            .filter(item => item.caption === c)
            .map((item) => { 
                item.selected = true; 
                return item
              });

        //console.log(timelineModel)
    }

    const setCurrentClip = (clip) => {
        settings.currentClip = clip
       //settings.currentCaption = null // ???????????
    }

    const setCurrentCaption = (caption) => {
        settings.currentCaption = caption
        //settings.currentClip = null // ???????????
    }

    const unsetClip = () => {
        settings.currentClip = null
    }

    const unsetCaption = () => {
        settings.currentCaption = null
    }

    const deselectAllKeyFrames = () => {
        timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
        .filter(item => item.clip !== undefined)
        .map((item) => { 
            item.selected = false; 
            return item
        });

        //console.log(timelineModel)
    }

    const deselectAllKeyFramesC = () => {
        timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0].keyframes
        .filter(item => item.caption !== undefined)
        .map((item) => { 
            item.selected = false; 
            return item
        });

        //console.log(timelineModel)
    }

    const getFirstKeyframe = () => {

        const row = timelineModel.rows.filter(item => item.id === settings.currentFile)[0]
        if(!row || !row.keyframes.length) {
            console.error(`getFirstKeyframe: no row/keyframes found for currentFile ${settings.currentFile}`)
            return null
        }

        const selected = row.keyframes.filter(item => item.selected === true)[0]
        if(selected) return selected.id

        // if no KF selected, select first one
        row.keyframes[0].selected = true
        return row.keyframes[0].id
    }

    const getKeyframe = () => {
        return settings.currentKeyframe
    }

    const getKeyframeC = () => {
        return settings.currentKeyframeC
    }

    const isReprKeyframe = () => {
        return (settings.currentKeyframe !== null && settings.currentKeyframe !== undefined) ? settings.currentKeyframeKind === 'clip' : null
    }

    /*const keyPairSelected = () => {
        return 
    }*/

    const setProperty = (prop, val) => {
        settings[prop] = val
    }

    const getProperty = (prop) => {
        return settings[prop]
    }

    const setSaved = (val) => {
        settings.saved = val
        document.title = `${getProperty('projecTitle')}${(val) ? '' : ' ●'}`
    }

    /*watch(timelineModel, (tml, prevTml) => {
        setSaved(false)
    })*/

    const getTimeline = () => {
        //console.log(timelineModel)
        return timelineModel
    }

    const getSettings = () => {
        return settings
    }

    const getControlFrames = (param = null) => {
        if(!param) return settings.controlFrames
        else return settings.controlFrames[param]
    }

    const setControlFrames = (val, param = null) => {
        if(!param) settings.controlFrames = val
        else settings.controlFrames[param] = val
    }

    const setStructureSettings = (_settings, _timelineModel, _timelineGroups) => {

        // update settings property by property in order to preserve the reactivity of settings object
        /*Object.keys(settings).forEach(key => {
            settings[key] = _settings[key];
        });*/
        settings.initOrientation = _settings.initOrientation
        settings.selectedKeyframe = null
        settings.currentKeyframe = null
        settings.currentKeyframeKind = null
        settings.currentKeyframeC = null
        settings.currentClip = null
        settings.multipleKFs = []
        settings.multipleKFsPush = []
        settings.multipleKFsPushC = []
        // firstCaption/currentCaption are deliberately hardcoded rather than
        // restored from _settings: several UI conditions (see Controls.vue) rely
        // on currentCaption always being truthy at this point, and different saved
        // projects have genuinely different saved values here (some falsy) -- so
        // restoring them varies this UI behavior per-project in a way that isn't
        // this fix's job to redesign. The actual bug this was chasing -- a stale
        // currentCaption crashing createNewCaption -- is fixed directly at
        // getRowKeyframesC/createNewCaption instead, which now degrade to a
        // warning instead of crashing regardless of what currentCaption holds.
        settings.firstCaption = false
        settings.currentCaption = 'caption_1'
        settings.bgColor = _settings.bgColor
        settings.stageTooltips = false
        settings.cameraType = _settings.cameraType
        // `?? true` rather than a bare assignment: every project file saved before
        // this setting existed has no such key, and `undefined` would silently read
        // as "off" and turn the effect off on reopen for all of them.
        settings.ambientOcclusion = _settings.ambientOcclusion ?? true
        settings.currentFile = _settings.currentFile
        settings.timelineStep = globals.timeline.step
        settings.removeClip = {
            status: false,
            name: null
        }
        settings.removeClipEnabled = _settings.removeClipEnabled
        settings.kfPair = null
        settings.saved = true
        settings.projecTitle = _settings.projecTitle
        settings.initAsAProject = false
        settings.isTraj = _settings.isTraj
        // a project saved before 0.10.0 showed its structure as the assembly
        settings.assembly = _settings.assembly ?? true
        settings.fitFrames = _settings.fitFrames
        settings.controlFrames = {
            frameCount: _settings.controlFrames.frameCount,
            currentTimelineFrame: _settings.controlFrames.currentTimelineFrame,
            currentTimelineClip: _settings.controlFrames.currentTimelineClip,
            currentTrajectoryFrame: _settings.controlFrames.currentTrajectoryFrame,
            currentTrajectoryRange: _settings.controlFrames.currentTrajectoryRange
        }

        // update _timelineModel with _timelineGroups from JSON file (it must be done because it loses reactivity when loading from JSON)
        const currentFileRow = _timelineModel.rows.filter(item => item.id === settings.currentFile)[0]
        const captionsRow = _timelineModel.rows.filter(item => item.id === globals.timeline.captions)[0]
        if(!currentFileRow || !captionsRow) {
            throw new Error(`This project file looks corrupted or was saved with an incompatible version (missing timeline row for "${settings.currentFile}").`)
        }

        Object.keys(_timelineGroups).forEach(key => {
            currentFileRow.keyframes
                                .filter(item => item.clip === key)
                                .forEach(item => {
                                    item.group = _timelineGroups[key].group
                                })
            captionsRow.keyframes
                                .filter(item => item.caption === key)
                                .forEach(item => {
                                    item.group = _timelineGroups[key].group
                                })
        });

        // update timeline ????
        // timeline.object = new Timeline()

        // update timelineModel
        timelineModel.rows = null
        timelineModel.rows = _timelineModel.rows
       
    }

    const resetStructureSettings = () => {

        // as settings is a reactive object, it must be resetted property by property
        settings.initOrientation = null
        settings.selectedKeyframe = null
        settings.currentKeyframe = null
        settings.currentKeyframeKind = null
        settings.currentKeyframeC = null
        settings.currentClip = null
        settings.multipleKFs = []
        settings.multipleKFsPush = []
        settings.multipleKFsPushC = []
        settings.firstCaption = false
        settings.currentCaption = 'caption_1'
        settings.bgColor = 'f1f1f1'
        settings.stageTooltips = false
        settings.cameraType = 'perspective'
        settings.ambientOcclusion = true
        settings.currentFile = null
        settings.timelineStep = globals.timeline.step
        settings.removeClip = {
            status: false,
            name: null
        }
        settings.removeClipEnabled = false
        settings.kfPair = null
        settings.saved = true
        settings.statusBar = true
        settings.lastSaved = 'Remember to save your project!'
        settings.projecTitle = null
        settings.initAsAProject = false
        settings.isTraj = false
        settings.assembly = false
        settings.fitFrames = true
        settings.controlFrames = {
            frameCount: 0,
            currentTimelineFrame: 0,
            currentTimelineClip: null,
            currentTrajectoryFrame: 1,
            currentTrajectoryRange: [0, 0]
        }

        // update timeline
        timeline.object = new Timeline()

        // update timelineModel
        timelineModel.rows = []
        timelineModel.rows = JSON.parse(JSON.stringify(globals.timeline.model.rows))
       
    }

    return {
        loading,
        settings,
        timeline,
        registerKeyframeKindResolver,
        timelineModel,
        setLoading,
        getTimelineRow,
        pushKeyframesToRow,
        setKeyframeBound,
        setKeyframe,
        setKeyframeC,
        setClip,
        setCaption,
        setCurrentClip,
        setCurrentCaption,
        unsetClip,
        unsetCaption,
        deselectAllKeyFrames,
        deselectAllKeyFramesC,
        getFirstKeyframe,
        getKeyframe,
        getKeyframeC,
        isReprKeyframe,
        setProperty,
        getProperty,
        getTimeline,
        getSettings,
        setSaved,
        getControlFrames,
        setControlFrames,
        setStructureSettings,
        resetStructureSettings
    }

}