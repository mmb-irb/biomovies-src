import { ref } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useLabels from '@/modules/structure/useLabels'
//import * as NGL from 'ngl'

let currentComponent = ref(null)
let currentComponentName = ref(null)

// Stage interactions
export default function useComponents() {

    const { ipcRenderer } = window.require("electron");

    const { storeNewRepresentation/*, loadProjectRepresentations*/, getAllRepresentations } = structureStorage()
    const { drawNewRepresentation } = drawRepresentation()
    const { createLabel, addLabel, createLabelInTransition } = useLabels()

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

                // get all representations from JSON input and put it into NGL
                if(isProject == 'true') {
                    const project_representations = getAllRepresentations()

                    // fir each clip / transition
                    project_representations.forEach(clp => {

                        // for each representation
                        clp.list.forEach(rpr => {
                            var newProps = {
                                sele: (rpr.properties.selection.id === 'custom') ? rpr.properties.selectionText : rpr.properties.selection.id,
                                radius: rpr.properties.radius / 10,
                                opacity: rpr.properties.opacity,
                                visible: rpr.visible,
                                color: (rpr.properties.colorScheme.id === 'uniform') ? rpr.properties.color : rpr.properties.colorScheme.id,
                            }
                            drawNewRepresentation(component, rpr.properties.style.id, rpr.name, newProps)
                        })
                        // TODO: LABELS & DISTANCES!!!
                        clp.labels.forEach(lbl => {
                            //console.log(lbl.properties.selection, lbl.name.match(globals.timeline.rt_regex)[1], lbl.name)
                            //console.log('initial' in lbl)
                            let nlb
                            if('initial' in lbl) {
                                // REDO ALL THAT PART, BECAUSE I NEED THE POSITION OF THE ORIGINAL LABEL (SEE useLabels.createLabelInTransition) 
                                // SO I NEED TO CREATE FIRST ALL THE "COMMON" LABELS AND THEN CREATE THE TRANSITIONS WITH THE copy_of PARAMETER
                                console.log(lbl)
                                //createLabelInTransition = (transition, label, component, trans_type)
                                var lab = {
                                    name: lbl.name,
                                    repr: lbl.name.match(globals.timeline.rt_regex)[1],
                                    selection: lbl.properties.selection,
                                    props: lbl.properties
                                }
                                addLabel(lab)
                                //{ name, repr, selection, props }
                                nlb = createLabelInTransition(lbl.id, lab, component, 'in')
                            } else {
                                nlb = createLabel(lbl.properties.selection, component, lbl.name.match(globals.timeline.rt_regex)[1], lbl.name)
                                console.log(nlb)
                                addLabel(nlb)
                            }

                        })

                        // autoView
                        stage.autoView()

                    })

                } else {
                    // create 1st representation for this component (in case it's a new project)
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
                    // store new representation into storedRepresentations structure (only if new project)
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