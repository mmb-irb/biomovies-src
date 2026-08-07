import { ref } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useLabels from '@/modules/structure/useLabels'
import useMeasurements from '@/modules/structure/useMeasurements'
import useStage from '@/modules/ngl/useStage'
import useTrajectories from '@/modules/ngl/useTrajectories'
import matrixUtils from '@/modules/utils/matrix'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
//import vector3Utils from '@/modules/utils/vector3'

let currentComponent = ref(null)
let currentComponentName = ref(null)

// Stage interactions
export default function useComponents() {

    const ipcRenderer = window.ipcRenderer

    const { 
        storeNewRepresentation,
        // loadProjectRepresentations, 
        getAllRepresentations, 
        //setTrajectorySettingsProp, 
        setTrajectorySettingsFit, 
        setTrajectorySettingsPropFit, 
        getAllKeyframes,
        setKeyframeOrientation,
        setAllFrameCount,
        getLabelById
    } = structureStorage()
    const { setProperty, getProperty, setControlFrames, getControlFrames } = structureSettings()
    const { drawNewRepresentation } = drawRepresentation()
    const { createLabel, addLabel, createLabelInTransition } = useLabels()
    const { createDistance, createAngle, addMeasurement } = useMeasurements()
    const { createTrajectory, createTrajectoryPlayer } = useStage()
    const { setTrajectoryPlayer, updateCurrentFrame } = useTrajectories()
    const { decomposeMatrix4, composeMatrix4 } = matrixUtils()
    const { registerRef } = useEntityRefs()
    //const { subVector, arrayToVector3 } = vector3Utils()

    const loadFileToStage = async (stage, blob, ext, id, repr_name, repr_id, isProject, isTraj, isTemplate) => {
        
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

                    const repr_msrs = []
                    const trans_msrs = []
                    const repr_labels = []
                    const trans_labels = []

                    // for each clip / transition
                    // DRAW REPRESENTATIONS & GET MEASUREMENTS / LABELS
                    project_representations.forEach(clp => {

                        // for each representation
                        let sele = ''
                        clp.list.forEach(rpr => {
                            if(rpr.properties.selection.id === 'custom') {
                                sele = (rpr.properties.distBased) ? rpr.properties.distSelection : rpr.properties.selectionText
                            } else {
                                sele = rpr.properties.selection.id
                            }
                            var newProps = {
                                //sele: (rpr.properties.selection.id === 'custom') ? rpr.properties.selectionText : rpr.properties.selection.id,
                                sele: sele,
                                radius: rpr.properties.radius / 10,
                                opacity: rpr.properties.opacity,
                                visible: rpr.visible,
                                color: (rpr.properties.colorScheme.id === 'uniform') ? rpr.properties.color : rpr.properties.colorScheme.id,
                            }
                            drawNewRepresentation(component, rpr.properties.style.id, rpr.name, newProps, rpr.visible)
                        })

                        // separate representation measurements from transition measurements
                        repr_msrs.push(...clp.others.filter(item => item.id.includes('repr')))
                        trans_msrs.push(...clp.others.filter(item => item.id.includes('trans')))

                        // separate representation labels from transition labels
                        repr_labels.push(...clp.labels.filter(item => item.id.includes('repr')))
                        trans_labels.push(...clp.labels.filter(item => item.id.includes('trans')))

                    })

                    //console.log(repr_msrs, trans_msrs)

                    // DRAW MEASUREMENTS
                    // first create representation measurements
                    repr_msrs.forEach(msr => {
                        if(msr.id.indexOf('dist') !== -1) {
                            var ap = {
                                id: msr.id.match(globals.timeline.m_regex)[3],
                                repr: msr.id.match(globals.timeline.m_regex)[1],
                                sele: [ msr.properties.atomPair[0][0], msr.properties.atomPair[0][1] ],
                                dist: msr.dist,
                                color: msr.properties.color,
                                type: 'clip',
                                size: msr.properties.labelSize
                            }
                            createDistance(ap, component, msr.id.match(globals.timeline.m_regex)[1])
                            addMeasurement('distances', ap)
                        } else {
                            var at = {
                                id: msr.id.match(globals.timeline.m_regex)[3],
                                repr: msr.id.match(globals.timeline.m_regex)[1],
                                sele: [ msr.properties.atomTriple[0][0], msr.properties.atomTriple[0][1], msr.properties.atomTriple[0][2] ],
                                angle: msr.angle,
                                color: msr.properties.color,
                                type: 'clip',
                                size: msr.properties.labelSize
                            }
                            createAngle(at, component, msr.id.match(globals.timeline.m_regex)[1])
                            addMeasurement('angles', at)
                        }
                    })
                    // then create transition measurements
                    trans_msrs.forEach(msr => {
                        if(msr.id.indexOf('dist') !== -1) {
                            console.log(msr)
                            var ap = {
                                id: msr.id.match(globals.timeline.mt_regex)[3],
                                repr: msr.id.match(globals.timeline.mt_regex)[1],
                                sele: [ msr.properties.atomPair[0][0], msr.properties.atomPair[0][1] ],
                                dist: msr.dist,
                                color: msr.properties.color,
                                type: 'trans',
                                size: msr.properties.labelSize
                            }
                            createDistance(ap, component, msr.id.match(globals.timeline.mt_regex)[1])
                            addMeasurement('distances', ap)
                        } else {
                            var at = {
                                id: msr.id.match(globals.timeline.mt_regex)[3],
                                repr: msr.id.match(globals.timeline.mt_regex)[1],
                                sele: [ msr.properties.atomTriple[0][0], msr.properties.atomTriple[0][1], msr.properties.atomTriple[0][2] ],
                                angle: msr.angle,
                                color: msr.properties.color,
                                type: 'trans',
                                size: msr.properties.labelSize
                            }
                            createAngle(at, component, msr.id.match(globals.timeline.mt_regex)[1])
                            addMeasurement('angles', at)
                        }
                    })

                    // DRAW LABELS
                    // first create representation labels
                    repr_labels.forEach(lbl => {
                        var prps = {
                            text: lbl.properties.text,
                            background: lbl.properties.background,
                            size: lbl.properties.size,
                            opaque: lbl.properties.opaque,
                            color: lbl.properties.color
                        }
                        var nlb = createLabel(lbl.properties.selection, component, lbl.name.match(globals.timeline.rt_regex)[1], lbl.name, prps)
                        addLabel(nlb)
                    })
                    // then create transition labels (we need info from representation labels)
                    trans_labels.forEach(lbl => {
                        var tp = lbl.initial ? 'out' : 'in'
                        var nlb = createLabelInTransition(lbl.id, getLabelById(lbl.copy_of), component, tp)
                        addLabel(nlb)
                    })

                    // autoView
                    stage.autoView()

                    if(isTemplate == 'true') {

                        // if template, fit orientation (camera position changes depending on the structure)

                        const allKfs = getAllKeyframes(true)
                        //saveOrientationMultipleInit(allKfs, stage.viewerControls.getOrientation())
                        const orientation = stage.viewerControls.getOrientation()
                        const init_orientation = getProperty('initOrientation')

                        const new_translation = decomposeMatrix4(orientation).translation
                        
                        // DO THAT OPTIONAL????
                        const new_scale = decomposeMatrix4(orientation).scale
                        //console.log(new_translation)
                        const init_scale = decomposeMatrix4(init_orientation).scale
                        
                        const diff_scale = new_scale.sub(init_scale)

                        allKfs.forEach(kf => {

                            // get current frame orientation!!
                            const decomp_or = decomposeMatrix4(kf.orientation)

                            const nscale = decomp_or.scale
                            nscale.add(diff_scale)

                            const new_orientation = composeMatrix4(new_translation, decomp_or.rotation, nscale)

                            setKeyframeOrientation(kf.id, new_orientation)
                        });

                    }

                } else {
                    // create 1st representation for this component (in case it's a new project)
                    const newRepr = component.addRepresentation( globals.representations.initRepresentation.style, {
                        name: rname,
                        sele: globals.representations.initRepresentation.properties.sele,
                        radius: globals.representations.initRepresentation.properties.radius,
                        color: globals.representations.initRepresentation.properties.color
                    } )
                    registerRef(rname, newRepr)
                    // autoView
                    stage.autoView()
                    setProperty('initOrientation', stage.viewerControls.getOrientation())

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

                if(isTraj == 'true') {
                    console.warn("IT's TRAJ!!!")

                    // get trajectory from FS
                    let trj
                    try {
                        trj = await ipcRenderer.invoke('traj-content')
                        blob_trj = new Blob([trj.content], { type: "application/octet-stream" })
                    } catch(error) {
                        console.error(`Could not load trajectory: ${error.message}`)
                        window.alert(`Could not load trajectory: ${error.message}`)
                        return
                    }

                    // load trajectory to NGL component
                    let t
                    try {
                        t = await createTrajectory(component, blob_trj, trj.extension)
                    } catch(error) {
                        console.error(`Could not load trajectory: ${error.message}`)
                        window.alert(`Could not load trajectory: ${error.message}`)
                        return
                    }

                    // create trajectory player
                    // *******************
                    // *******************
                    // CHECK IF PROJECT AND PASS CORRECT DATA
                    const player_settings = JSON.parse(JSON.stringify(globals.representations.trajSettings))
                    // *******************
                    // *******************
                    player_settings.range[1] = t.frameCount
                    player_settings.frameCount = t.frameCount
                    let p = createTrajectoryPlayer(t, player_settings)

                    // if template & traj, check frameCount
                    if(isTemplate == 'true') {
                        // if frameCount doesn't fit, show warning and modify all settingsFit.frameCount in representations.value
                        if(t.frameCount !== getControlFrames('frameCount')) {
                            ipcRenderer.send("warning-frames", { current: t.frameCount, old: getControlFrames('frameCount') });
                            setAllFrameCount(t.frameCount)
                        }
                    }

                    // update new frameCount
                    setControlFrames(t.frameCount, 'frameCount')

                    // update properties in representations
                    //setTrajectorySettingsProp(repr_name, 'range', player_settings.range)
                    //setTrajectorySettingsProp(repr_name, 'frameCount', player_settings.frameCount)

                    if(isProject == 'true') {
                        const project_representations = getAllRepresentations()
    
                        // for each clip / transition
                        // DRAW REPRESENTATIONS & GET MEASUREMENTS / LABELS
                        project_representations.forEach(clp => {

                            var clip_id = clp.id

                            if(clip_id.includes('repr')) {
                                setTrajectorySettingsFit(clip_id, clp.trajectory.settingsFit)
                            }

                        })

                    } else {

                        setTrajectorySettingsPropFit(repr_name, 'range', player_settings.range)
                        setTrajectorySettingsPropFit(repr_name, 'frameCount', player_settings.frameCount)

                    }

                    // TODO FOR ALL SETTINGS AND ALL CLIPS
                    

                    //p.play()
                    
                    // save trajectory player
                    setTrajectoryPlayer(p)

                    // ****************************
                    /*t.signals.frameChanged.add((f) => {
                        //console.log(f)
                        updateCurrentFrame(f)
                    })*/
                    // ****************************

                }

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