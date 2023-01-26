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
    projecTitle: null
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
        return timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
        .filter(item => item.selected === true)[0].id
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

    // ***************
    // DESACTIVAT PER NO SÉ QUÈ DE LA FUNCIÓ DE SOTA....
    // TODO: MODIFICAR AIXÒ A TOOOOOT ARREU
    // ***************
    watch(timelineModel, (tml, prevTml) => {
        //console.log("changes in timeline")
        setProperty('saved', false)
        document.title = `${getProperty('projecTitle')} ●`
    })
    // ***************

    const getTimeline = () => {
        return timelineModel
    }

    const getSettings = () => {
        return settings
    }

    const setStructureSettings = (_settings = null, _timelineModel = null/*, _timeline = null*/) => {

        settings = _settings ?
            _settings :
            {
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
                projecTitle: null
            }

        timelineModel = _timelineModel ?
            _timelineModel :
            globals.timeline.model

        /*timeline = _timeline ?
            _timeline :
            new Timeline()*/

        //timeline = null
       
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
        setStructureSettings
    }

}