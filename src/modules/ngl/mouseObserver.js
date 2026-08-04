import { computed } from 'vue'
import globals from '@/globals'
import useLegend from '@/modules/viewport/useLegend'
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import vector3Utils from '@/modules/utils/vector3'
import useComponents from '@/modules/ngl/useComponents'
import useMeasurements from '@/modules/structure/useMeasurements'
import useLabels from '@/modules/structure/useLabels'
import useRepresentations from '@/modules/representations/useRepresentations'
import matrixUtils from '@/modules/utils/matrix'

export default function mouseObserver() {

    const { flags, setFlagStatus } = useFlags()
    const { updateLegend } = useLegend()
    const { getKeyframe, setSaved, getProperty } = structureSettings()
    const { setKeyframeOrientation, addNewDistance, checkTransAndInsertDist, addStorageLabel, checkTransAndInsertLbl } = structureStorage()
    const { pushToHistory } = structureHistory()
    const { calculateDistance, calculateAngle } = vector3Utils()
    const { currentComponentName } = useComponents()
    const { addMeasurement, createDistance, createAngle } = useMeasurements()
    const { createLabel, addLabel, createLabelInTransition } = useLabels()
    const { currentRepresentationName } = useRepresentations()
    const { decomposeMatrix4, composeMatrix4 } = matrixUtils()
    
    const currCompName = computed(() => currentComponentName.value)
    const currReprName = computed(() => currentRepresentationName.value)
    //const isKeyFrame = computed(() => getKeyframe() !== null)

    let atomPair = []
    let atomTriple = []

    let timeOutOr

    const saveOrientation = (orientation) => {

        const kf = getKeyframe()

        if(kf) {
            //console.log(orientation)
            console.log(`saving orientation for ${kf}`)
            setKeyframeOrientation(kf, orientation)

            // set saved to false & update history
            clearTimeout(timeOutOr)
            timeOutOr = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'orientation', action: 'modify' })
            }, globals.timeOutHistory)
        }

    }

    const saveOrientationMultiple = (orientation) => {

        //console.log(getProperty('multipleKFs'))

        //const kfs = getProperty('multipleKFs').map((item) => (item.id))
        const kfs = getProperty('multipleKFs').map((item) => ({ id: item.id, orientation: item.orientation } ))

        //console.log(kfs)

        //console.log(`saving orientation for ${kfs.toString()}`)

        const new_translation = decomposeMatrix4(orientation).translation
        // DO THAT OPTIONAL????
        //const new_scale = decomposeMatrix4(orientation).scale
        //console.log(new_translation)

        kfs.forEach(kf => {

            // get current frame orientation!!
            const decomp_or = decomposeMatrix4(kf.orientation)

            //console.log(kf.orientation)
            
            const new_orientation = composeMatrix4(new_translation, decomp_or.rotation, decomp_or.scale)

            //console.log(kf.id, new_orientation)

            setKeyframeOrientation(kf.id, new_orientation)
        });

    }
    
    const chainImpostor = (ch) => {
        if(ch === '') {
            /*if(getChains(currReprVal.value).length > 1) return '@'
            else return 'A'*/
            // TODO: MUST PROCESS STRUCTURE? TEST WITH SOME WEIRD PDBs
            return 'unnamed'
        } else return ch
    }

    const drawLegend = (pickingProxy) => {
        // atoms
        if (pickingProxy && pickingProxy.atom && flags.legendEnabled) {
            //const model = pickingProxy.atom.modelIndex
            //const chain = chainImpostor(pickingProxy.atom.chainname)
            //const chain = pickingProxy.atom.chainname
            const resname = pickingProxy.atom.resname
            //const resnum = pickingProxy.atom.resno
            //const atomname = pickingProxy.atom.atomname
            const aminoacid = globals.aminoacids[resname.toLowerCase()]
            let residue_name = resname
            if(pickingProxy.atom.isProtein() ||
                pickingProxy.atom.isNucleic()) {
                    const aminoacid_name = (aminoacid !== undefined) ? aminoacid.name : 'modified residue'
                    residue_name = resname + ' (<span class="lowercase-legend">' + aminoacid_name + '</span>)'
            }
            updateLegend({
                model: pickingProxy.atom.modelIndex,
                chainname: chainImpostor(pickingProxy.atom.chainname),
                //chainname: pickingProxy.atom.chainname,
                resname: residue_name,
                resno: pickingProxy.atom.resno,
                atomname: pickingProxy.atom.atomname
            })
        }
        // bonds
        if (pickingProxy && pickingProxy.bond && flags.legendEnabled) {
            const resname = pickingProxy.bond.atom1.resname
            const aminoacid = globals.aminoacids[resname.toLowerCase()]
            let residue_name = resname
            if(pickingProxy.bond.atom1.isProtein() ||
                pickingProxy.bond.atom1.isNucleic()) {
                    const aminoacid_name = (aminoacid !== undefined) ? aminoacid.name : 'modified residue'
                    residue_name = resname + ' (<span class="lowercase-legend">' + aminoacid_name + '</span>)'
            }
            updateLegend({
                model: pickingProxy.bond.atom1.modelIndex,
                chainname: chainImpostor(pickingProxy.bond.atom1.chainname),
                //chainname: pickingProxy.bond.atom1.chainname,
                resname: residue_name,
                resno: pickingProxy.bond.atom1.resno,
                atomname: pickingProxy.bond.atom1.atomname + '-' + pickingProxy.bond.atom2.atomname
            })
        }
    }

    const checkMouseSignals = (stage) => {

        // on hover actions: show atoms / bonds in legend
        stage.signals.hovered.add((pickingProxy) => { 
            drawLegend(pickingProxy)
        })

        // on drag / scroll actions: save orientation
        stage.mouseObserver.signals.dragged.add((delta) => {
            saveOrientation(stage.viewerControls.getOrientation())
        })

        stage.mouseObserver.signals.scrolled.add((scroll) => {
            saveOrientation(stage.viewerControls.getOrientation())
        })

        stage.mouseObserver.signals.doubleClicked.add((scroll) => {
            saveOrientation(stage.viewerControls.getOrientation())
        })

    }

    // creates a distance measurement everywhere it needs to exist: the NGL
    // representation, the central store, structureStorage.js, and (if the clip has an
    // associated transition) the same three for the transition clone.
    const createDistanceEverywhere = (stage, ap) => {
        // get current component
        const component = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        const nd = createDistance(ap, component, currReprName.value)
        addNewDistance(currReprName.value, nd.name, nd.props, 'dist', ap.dist)
        addMeasurement('distances', ap)

        // check if associated transition
        const trans = checkTransAndInsertDist(currReprName.value, nd.props, 'dist')
        if(trans.in) {
            const ap_in = {
                id: trans.in.match(globals.timeline.mt_regex)[3],
                repr: trans.in.match(globals.timeline.mt_regex)[1],
                sele: ap.sele,
                dist: ap.dist,
                color: ap.color,
                type: 'trans',
                size: ap.size
            }
            createDistance(ap_in, component, trans.in.match(globals.timeline.mt_regex)[1])
            addMeasurement('distances', ap_in)
        }
        if(trans.out) {
            const ap_out = {
                id: trans.out.match(globals.timeline.mt_regex)[3],
                repr: trans.out.match(globals.timeline.mt_regex)[1],
                sele: ap.sele,
                dist: ap.dist,
                color: ap.color,
                type: 'trans',
                size: ap.size
            }
            createDistance(ap_out, component, trans.out.match(globals.timeline.mt_regex)[1])
            addMeasurement('distances', ap_out)
        }

        return nd
    }

    const getDistance = (stage, pickingProxy) => {
        if (currReprName.value && pickingProxy && pickingProxy.atom) {

            const model = pickingProxy.atom.modelIndex
            const chain = chainImpostor(pickingProxy.atom.chainname)
            //const chain = pickingProxy.atom.chainname
            const resnum = pickingProxy.atom.resno
            const atomname = pickingProxy.atom.atomname

            atomPair.push({
                //sele: `${resnum}:${(chain === '@' ? '' : chain)}.${atomname}/${model}`,
                sele: `${resnum}:${chain}.${atomname}/${model}`,
                coords: {
                    x: pickingProxy.atom.x,
                    y: pickingProxy.atom.y,
                    z: pickingProxy.atom.z
                }
            })

            if(atomPair.length === 2) {

                //console.log(atomPair)

                const atom1 = atomPair[0]
                const atom2 = atomPair[1]

                const dist = calculateDistance(atom1.coords, atom2.coords)
                const uuid = Math.random().toString(36).slice(-6)
                const ap = {
                    id: uuid,
                    repr: currReprName.value,
                    sele: [ atom1.sele, atom2.sele ],
                    dist: dist,
                    color: '#000000',
                    type: 'clip',
                    size: 5
                }

                const nd = createDistanceEverywhere(stage, ap)

                atomPair = []

                // set saved to false & update history
                setSaved(false)
                pushToHistory('stage', { item_type: 'dist', action: 'add', item_name: nd.name, clip: currReprName.value })
            }

        }
    }

    // creates an angle measurement everywhere it needs to exist, mirroring
    // createDistanceEverywhere above.
    const createAngleEverywhere = (stage, at) => {
        // get current component
        const component = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        const nd = createAngle(at, component, currReprName.value)
        addNewDistance(currReprName.value, nd.name, nd.props, 'angle', at.angle)
        addMeasurement('angles', at)

        // check if associated transition
        const trans = checkTransAndInsertDist(currReprName.value, nd.props, 'angle')
        if(trans.in) {
            const at_in = {
                id: trans.in.match(globals.timeline.mt_regex)[3],
                repr: trans.in.match(globals.timeline.mt_regex)[1],
                sele: at.sele,
                angle: at.angle,
                color: at.color,
                type: 'trans',
                size: at.size
            }
            createAngle(at_in, component, trans.in.match(globals.timeline.mt_regex)[1])
            addMeasurement('angles', at_in)
        }
        if(trans.out) {
            const at_out = {
                id: trans.out.match(globals.timeline.mt_regex)[3],
                repr: trans.out.match(globals.timeline.mt_regex)[1],
                sele: at.sele,
                angle: at.angle,
                color: at.color,
                type: 'trans',
                size: at.size
            }
            createAngle(at_out, component, trans.out.match(globals.timeline.mt_regex)[1])
            addMeasurement('angles', at_out)
        }

        return nd
    }

    const getAngle = (stage, pickingProxy) => {
        if (currReprName.value && pickingProxy && pickingProxy.atom) {

            const model = pickingProxy.atom.modelIndex
            const chain = chainImpostor(pickingProxy.atom.chainname)
            //const chain = pickingProxy.atom.chainname
            const resnum = pickingProxy.atom.resno
            const atomname = pickingProxy.atom.atomname

            atomTriple.push({
                //sele: `${resnum}:${(chain === '@' ? '' : chain)}.${atomname}/${model}`,
                sele: `${resnum}:${chain}.${atomname}/${model}`,
                coords: {
                    x: pickingProxy.atom.x,
                    y: pickingProxy.atom.y,
                    z: pickingProxy.atom.z
                }
            })

            if(atomTriple.length === 3) {

                const atom1 = atomTriple[0]
                const atom2 = atomTriple[1]
                const atom3 = atomTriple[2]

                const angle = calculateAngle(atom1.coords, atom2.coords, atom3.coords)
                const uuid = Math.random().toString(36).slice(-6)
                const at = {
                    id: uuid,
                    repr: currReprName.value,
                    sele: [ atom1.sele, atom2.sele, atom3.sele ],
                    angle: angle,
                    color: '#5e826b',
                    type: 'clip',
                    size: 5
                }

                const nd = createAngleEverywhere(stage, at)

                atomTriple = []

                // set saved to false & update history
                setSaved(false)
                pushToHistory('stage', { item_type: 'angle', action: 'add', item_name: nd.name })

            }

        }
    }

    // creates a label everywhere it needs to exist, mirroring createDistanceEverywhere
    // and createAngleEverywhere above.
    const createLabelEverywhere = (stage, clip, selection) => {
        const component = stage.getComponentsByName(currCompName.value).list[0]
        const lb = createLabel(selection, component, clip)
        lb.type = 'clip'

        addLabel(lb)
        addStorageLabel(lb)

        // check if associated transition
        const trans = checkTransAndInsertLbl(clip, lb)
        if(trans.in) {
            console.log('trans in')
            const nlbin = createLabelInTransition(trans.in, lb, component, 'in')
            addLabel(nlbin)
            //addStorageLabel(nlbout)
        }
        if(trans.out) {
            console.log('trans out')
            const nlbout = createLabelInTransition(trans.out, lb, component, 'out')
            addLabel(nlbout)
            //addStorageLabel(nlbout)
        }

        return lb
    }

    const addNewLabel = (stage, pickingProxy) => {
        if (currReprName.value && pickingProxy && pickingProxy.atom) {
            const model = pickingProxy.atom.modelIndex
            const chain = chainImpostor(pickingProxy.atom.chainname)
            //const chain = pickingProxy.atom.chainname
            const resnum = pickingProxy.atom.resno
            const atomname = pickingProxy.atom.atomname

            var selection = `${resnum}:${chain}.${atomname}/${model}`
            const lb = createLabelEverywhere(stage, currReprName.value, selection)

            // set saved to false & update history
            setSaved(false)
            pushToHistory('stage', { item_type: 'label', action: 'add', item_name: lb.name })

        }
    }

    const selectAtom = (stage, pickingProxy) => {
        if (pickingProxy && pickingProxy.atom && flags.selectingAtom) {

            const model = pickingProxy.atom.modelIndex
            const chain = chainImpostor(pickingProxy.atom.chainname)
            const resnum = pickingProxy.atom.resno

            var component = stage.getComponentsByName(currCompName.value).list[0]

            component.autoView(resnum + ':' + (chain === '@' ? '' : chain) + '/' + model, 500)

            setTimeout(() => {
                saveOrientation(stage.viewerControls.getOrientation())
                setFlagStatus('selectingAtom', false)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('stage', { item_type: 'center', action: 'modify' })
            }, 500)

        }
    }

    return {
        checkMouseSignals,
        saveOrientation,
        saveOrientationMultiple,
        getDistance,
        getAngle,
        addNewLabel,
        createDistanceEverywhere,
        createAngleEverywhere,
        createLabelEverywhere,
        selectAtom
    }

}