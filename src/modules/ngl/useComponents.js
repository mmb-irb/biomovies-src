import { ref } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
let currentComponent = ref(null)
let currentComponentName = ref(null)

// Stage interactions
export default function useComponents() {

    const { storeNewRepresentation } = structureStorage()

    const loadFileToStage = (stage, blob, ext, id, repr_name, repr_id) => {
        
        const extension = (ext === undefined) ? 'pdb' : ext
        //console.log(stage, blob, extension, id)
        return stage.loadFile(blob, { defaultRepresentation: false, ext: extension, name: id })
            .then(function (component) {
                // representation name
                const rname = `${repr_name}.${repr_id}`

                //console.log(component)

                //component.addRepresentation( "ball+stick", { sele: "*",  radius: .2 } )
                //component.addRepresentation( "cartoon", { sele: "*",  opacity:0.7, color:'sstruc' } )

                // create 1st representation for this component
                const newRepr = component.addRepresentation( "licorice", { name: rname, sele: "*",  color:'sstruc' } )
                // autoView
                stage.autoView()

                // get default keyframes
                const kfs_time = [globals.representations.kf_min, globals.representations.kf_gap]
                // store new representation into storedRepresentations structure
                storeNewRepresentation(repr_name, newRepr, stage.viewerControls.getOrientation(), kfs_time)

                // set visibility to false until all structures are loaded
                //component.setVisibility(false)

                // save current component
                currentComponent.value = component
                currentComponentName.value = id

                return component
            })

    }

    const setComponentVisibility = (state, stage) => {
        stage.getComponentsByName(currentComponentName.value).list[0].setVisibility(state)
    }

    return {
        currentComponent,
        currentComponentName,
        loadFileToStage,
        setComponentVisibility
    }

}