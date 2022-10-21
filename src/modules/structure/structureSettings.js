import { reactive } from 'vue'

const settings = reactive({
    currentKeyframe: null,
    bgColor: 'f1f1f1',
    cameraType: 'perspective'
})

// navigation for settings module
export default function structureSettings() {

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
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
        settings,
        setKeyframe,
        getKeyframe,
        setProperty,
        getProperty
    }

}