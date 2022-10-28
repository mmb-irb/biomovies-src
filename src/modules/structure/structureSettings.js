import { reactive, ref } from 'vue'
import { Timeline } from 'animation-timeline-js'
import globals from '@/globals'

const loading = ref(false)

const settings = reactive({
    currentKeyframe: null,
    bgColor: 'f1f1f1',
    cameraType: 'perspective',
    currentFile: null,
    timelineStep: globals.timeline.step
})

const timelineModel = reactive(globals.timeline.model)

const timeline = reactive(new Timeline())

// navigation for settings module
export default function structureSettings() {

    const setLoading = (val) => {
        loading.value = val
        console.log(loading.value)
    }

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
        if(kf)
            timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
                .filter(item => item.id === kf)[0].selected = true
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

    return {
        loading,
        settings,
        timeline,
        timelineModel,
        setLoading,
        setKeyframe,
        getFirstKeyframe,
        getKeyframe,
        setProperty,
        getProperty
    }

}