import { ref, reactive } from 'vue'
let currentRepresentation = ref(null)
let currentRepresentationName = ref(null)

export default function useRepresentations() {

    const setCurrentRepresentation = (value) => {
        currentRepresentation.value = value
        currentRepresentationName.value = currentRepresentation.value.name
    }

    const createNewRepresentation = () => {
        console.log("New representation")

        /*
        0) FIRST OFF, CHANGE REPRESENTATIONS NAMES TO A NAME COMPATIBLE WITH GROUPS OF REPRESENTATIONS (SEE globals.js). THEN, CHANGE EVERYTHING (KEYFRAMES AND SO ON)

        1) get all representations name and calculate new name from the last representation
        
        2) const newRepr = component.addRepresentation( "licorice", { name: repr_name, sele: "*",  color:'sstruc' } )

        3) stage.autoView() IF NECESSARY

        4) calculate new orientation from the second keyframe of the last representation

        5) storeNewRepresentation(repr_name, newRepr, newOrientation)
        
        6) let's see what happens here

        */
    }

    return { 
        currentRepresentation,
        currentRepresentationName,
        setCurrentRepresentation,
        createNewRepresentation
    }

}