import { reactive, ref, watch } from 'vue'
import { Timeline } from 'animation-timeline-js'
import globals from '@/globals'

const loading = ref(false)

let settings = reactive({
    currentKeyframe: null,
    currentClip: null,
    bgColor: 'f1f1f1',
    stageTooltips: false,
    cameraType: 'perspective',
    currentFile: null,
    timelineStep: globals.timeline.step,
    removeClip: {
        status: false,
        name: null
    },
    removeClipEnabled: false,
    kfPair: null,
    saved: true,
    projecTitle: null,
    initAsAProject: false
})

let timelineModel = reactive(globals.timeline.model)

let timeline = reactive(new Timeline())

// navigation for settings module
export default function structureSettings() {

    const setLoading = (val) => {
        loading.value = val
    }

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
        if(kf)
            timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
                .filter(item => item.id === kf)[0].selected = true
    }

    // sets two keyframes at the same time when selecting group in timeline
    const setClip = (c, kf1) => {
        // ???????????
        settings.currentKeyframe = kf1
        settings.currentClip = c
        // ???????????
        timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
            .filter(item => item.group === c)
            .map((item) => { 
                item.selected = true; 
                return item
              });

        //console.log(timelineModel)
    }

    const setCurrentClip = (clip) => {
        settings.currentClip = clip
    }

    const unsetClip = () => {
        settings.currentClip = null
    }

    const deselectAllKeyFrames = () => {
        timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
        .filter(item => item.group !== undefined)
        .map((item) => { 
            item.selected = false; 
            return item
        });

        //console.log(timelineModel)
    }

    const getFirstKeyframe = () => {

        let fkf

        try {
            fkf = timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
                                    .filter(item => item.selected === true)[0].id
        } catch (e) {
            // if no KF selected, select first one
            fkf = timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes[0].id
            timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes[0].selected = true
        }

        return fkf
    }

    const getKeyframe = () => {
        return settings.currentKeyframe
    }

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

    // ***************
    // DESACTIVAT PER NO SÉ QUÈ DE LA FUNCIÓ DE SOTA....
    // TODO: MODIFICAR AIXÒ A TOOOOOT ARREU (tornar a mirar si a Home.vue puc computar el puntet a partir del saved?):
    // Tools, timeline, reopresentations...
    // ***************
    watch(timelineModel, (tml, prevTml) => {
        //console.log("changes in timeline")
        setSaved(false)
        //document.title = `${getProperty('projecTitle')} ●`
    })
    // ***************

    const getTimeline = () => {
        console.log(timelineModel)
        return timelineModel
    }

    const getSettings = () => {
        return settings
    }

    const setStructureSettings = (_settings = null, _timelineModel = null) => {

        // update settings property by property in order to preserve the reactivity of settings object
        Object.keys(settings).forEach(key => {
            settings[key] = _settings[key];
        });

        timelineModel.rows = _timelineModel.rows

        //console.log(timelineModel)
       
    }

    return {
        loading,
        settings,
        timeline,
        timelineModel,
        setLoading,
        setKeyframe,
        setClip,
        setCurrentClip,
        unsetClip,
        deselectAllKeyFrames,
        getFirstKeyframe,
        getKeyframe,
        setProperty,
        getProperty,
        getTimeline,
        getSettings,
        setSaved,
        setStructureSettings
    }

}