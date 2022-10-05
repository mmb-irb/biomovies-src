import { ref, computed } from 'vue'
let currentRepresentation = ref(null)

export default function useRepresentations() {

    // NAVIGATION

    const setCurrentRepresentation = async (value) => {
        currentRepresentation.value = value
    }

    return { 
        currentRepresentation,
        setCurrentRepresentation
    }

}