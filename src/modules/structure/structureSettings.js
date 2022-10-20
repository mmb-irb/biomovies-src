import { reactive } from 'vue'

const settings = reactive({
    currentKeyframe: null//'kf_repr_1_1'
})

// navigation for settings module
export default function structureSettings() {

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
    }

    const getKeyframe = () => {
        return settings.currentKeyframe
    }

    return {
        settings,
        setKeyframe,
        getKeyframe
    }

}