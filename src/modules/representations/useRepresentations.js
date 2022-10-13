import { ref, computed } from 'vue'
let currentRepresentation = ref(null)

export default function useRepresentations() {

    const setCurrentRepresentation = (value) => {
        currentRepresentation.value = value
        //console.log(currentRepresentation.value.name)
    }

    return { 
        currentRepresentation,
        setCurrentRepresentation
    }

}