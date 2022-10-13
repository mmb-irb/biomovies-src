import { reactive } from 'vue'

const settings = reactive({
    // THAT'S TRICKY!!!!!
    currentKeyframe: 'kf_repr_1_1'
})

// navigation for settings module
export default function structureSettings() {

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
    }

    const getKeyframe = (kf) => {
        return settings.currentKeyframe
    }

    return {
        settings,
        setKeyframe,
        getKeyframe
    }

}