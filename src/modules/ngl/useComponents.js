import { ref } from 'vue'

let currentComponent = ref(null)
let currentComponentName = ref(null)

// Stage interactions
export default function useComponents() {

    const setComponentVisibility = (state, stage) => {
        stage.getComponentsByName(currentComponentName.value).list[0].setVisibility(state)
    }

    return {
        currentComponent,
        currentComponentName,
        setComponentVisibility
    }

}
