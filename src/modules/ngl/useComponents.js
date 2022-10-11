//import { computed } from 'vue'
import structureStorage from "@/modules/structure/structureStorage"

// Stage interactions
export default function useComponents() {

    const { storeNewRepresentation } = structureStorage()

    const loadFileToStage = (stage, blob, ext, id, repr_name) => {
        
        const extension = (ext === undefined) ? 'pdb' : ext
        //console.log(stage, blob, extension, id)
        return stage.loadFile(blob, { defaultRepresentation: false, ext: extension, name: id })
            .then(function (component) {

                //console.log(component)

                //component.addRepresentation( "ball+stick", { sele: "*",  radius: .2 } )
                //component.addRepresentation( "cartoon", { sele: "*",  opacity:0.7, color:'sstruc' } )
                const newRepr = component.addRepresentation( "licorice", { name: repr_name, sele: "*",  color:'sstruc' } )

                storeNewRepresentation(repr_name, newRepr, stage.viewerControls.getOrientation())

                stage.autoView()

                // set visibility to false until all structures are loaded
                //component.setVisibility(false)

                return component
            })

    }

    return {
        loadFileToStage
    }

}