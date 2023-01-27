import { ref } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
//import * as NGL from 'ngl'

let currentComponent = ref(null)
let currentComponentName = ref(null)

// Stage interactions
export default function useComponents() {

    const { ipcRenderer } = window.require("electron");

    const { storeNewRepresentation, loadProjectRepresentations } = structureStorage()

    const loadFileToStage = (stage, blob, ext, id, repr_name, repr_id, isProject) => {
        
        let blob_trj

        const extension = (ext === undefined) ? 'pdb' : ext
        //console.log(stage, blob, extension, id)
        return stage.loadFile(blob, { defaultRepresentation: false, ext: extension, name: id })
            .then(async (component) => {
                // representation name
                const rname = `${repr_name}.${repr_id}`

                //console.log(component)

                //component.addRepresentation( "ball+stick", { sele: "*",  radius: .2 } )
                //component.addRepresentation( "cartoon", { sele: "*",  opacity:0.7, color:'sstruc' } )

                // create 1st representation for this component
                const newRepr = component.addRepresentation( globals.representations.initRepresentation.style, { 
                    name: rname, 
                    sele: globals.representations.initRepresentation.properties.sele, 
                    radius: globals.representations.initRepresentation.properties.radius,
                    color: globals.representations.initRepresentation.properties.color
                } )
                // autoView
                stage.autoView()

                // get default keyframes
                const kfs_time = [globals.representations.kf_min, globals.representations.kf_gap]
                // store new representation into storedRepresentations structure

                console.log('is it a project? ' + isProject)
                
                if(isProject == 'true')
                    loadProjectRepresentations()
                else {
                    storeNewRepresentation(repr_name, stage.viewerControls.getOrientation(), kfs_time)
                }

                // set visibility to false until all structures are loaded
                //component.setVisibility(false)

                // save current component
                currentComponent.value = component
                currentComponentName.value = id

                
                // **************************************
                // **************************************
                // TRAJECTORY
                // TODO NEW FUNCTION loadFileAndTrajToStage????
                // THIS NEW FUNCTION COULD RECEIVE TWO BLOBS (ONE FOR THE STRUCTURE AND THE OTHER FOR THE TRAJECTORY) AND LOAD THEM WITH THIS CODE BELOW
               /*await (async () => {
                    // send / on in one instruction
                    //var hardcoded_path = 'ligSAS.traj.dcd'
                    var hardcoded_path = 'md.imaged.rot.xtc'
                    //var hardcoded_path = 'TRA000005_traj.trr'
                    //var hardcoded_path = 'TRA000005_traj.netcdf'
                    const content = await ipcRenderer.invoke('traj-content', hardcoded_path)
                    //console.log(content.length)
                    blob_trj = new Blob([content], { type: "application/octet-stream" })
                    //console.log(blob_trj)                    
                })();

                var framesPromise = NGL.autoLoad( blob_trj, { ext: "xtc" })
                    .then( function( frames ){
                        var traj = component.addTrajectory( frames ).trajectory;
                        var totalFrames = traj.frames.length;
                        console.log(traj)
                        traj.player.play();
                    })*/
                
                // see BCE for the rest of the trajectories code
                // **************************************
                // **************************************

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