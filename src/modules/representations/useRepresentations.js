import { ref, reactive } from 'vue'
let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const setCurrentRepresentation = (value) => {
        currentRepresentation.value = value
        currentRepresentationName.value = currentRepresentation.value.name
    }

    return { 
        currentRepresentation,
        currentRepresentationName,
        setCurrentRepresentation
    }

}