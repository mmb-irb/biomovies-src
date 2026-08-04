import structureHistory from '@/modules/structure/structureHistory'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import useModals from '@/modules/common/useModals'
import useMeasurements from '@/modules/structure/useMeasurements'

export default function useStructureHistory() {

    const { history, getIndex, incIndex, decIndex, addItemToHistory } = structureHistory()
    const { timeline, setStructureSettings, setSaved } = structureSettings()
    const { setStructureStorage, getAllRepresentations, setKeyframeValue } = structureStorage()
    const {
        cloneListOfRepresentations,
        cloneAllMeasurements,
        cloneAllLabels,
        cloneAllTransLabels,
        deleteRepresentation,
        deleteAllLabels,
        drawAllCaptions,
        removeAllCaptions
    } = commonRepresentations()
    const { closeModal } = useModals()
    const { setMeasurements } = useMeasurements()

    const initHistory = (structure) => {
        addItemToHistory(structure, 'first', {})
        //console.log(history)
    }

    const getCurrent = () => {

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const getPrevious = () => {

        decIndex()

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const getNext = () => {

        incIndex()

        const index = getIndex()

        const item = history.stack[index]

        return item

    }

    const redrawStage = async (stage) => {

        const project_representations = getAllRepresentations()

        const repr_msrs = []
        const trans_msrs = []
        const repr_labels = []
        const trans_labels = []

        // for each clip / transition
        // DRAW REPRESENTATIONS & GET MEASUREMENTS / LABELS
        project_representations.forEach(clp => {

            // clone all representations for this clip
            cloneListOfRepresentations(clp, stage)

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
        cloneAllMeasurements(repr_msrs, stage, 'clip')

        // then create transition measurements
        cloneAllMeasurements(trans_msrs, stage, 'trans')

        // DRAW LABELS
        // first create representation labels
        cloneAllLabels(repr_labels, stage)

        // then create transition labels (we need info from representation labels)
        cloneAllTransLabels(trans_labels, stage)

        // autoView
        stage.autoView()

    }

    const loadAndDraw = (str, stage) => {

        closeModal('labels')

        // update whole structure
        setStructureSettings(str.settings, str.timeline, str.timelineGroups)
        setStructureStorage(
          str.representations, 
          str.storedRepresentations, 
          str.representationNames, 
          str.transitionNames, 
          str.mappedKeyframes, 
          str.mappedFrames, 
          str.captions,
          str.storedCaptions,
          str.captionNames,
          str.mappedKeyframesC,
          str.mappedFramesC,
          str.timelineGroups)

        //console.log(str)

        // delete all representations
        const reti = new RegExp(`.*`, 'gm')
        deleteRepresentation(stage, reti)

        // clean measurements
        setMeasurements({
            distances: [],
            angles: []
        })

        // delete all labels
        deleteAllLabels(stage)

        // redraw everything
        redrawStage(stage)

        // DRAW CAPTIONS
        removeAllCaptions()
        if(str.captions.length > 0) drawAllCaptions(str.captions)

        // settings
        document.querySelector("#viewport").style.backgroundColor = '#' + str.settings.bgColor
        stage.setParameters({ cameraType: str.settings.cameraType })

        // redraw timeline just in case
        timeline.object.redraw()

        // dirty trick for updating frame actions
        var ct = timeline.object.getTime()
        timeline.object.setTime(ct + 1)
        setTimeout(() => timeline.object.setTime(ct), 1 )

    }

    const undo = async (stage) => {

        const index = getIndex()

        const itemC = getCurrent()

        if(index === 0 && itemC.action === 'first') {
            console.log('already at the begginning of history')
            return false
        }

        const itemP = getPrevious()

        //console.log(itemP)

        // get prev structure 
        //const str = history.structure.filter(item => item.id === itemP.id)[0]

        const str = JSON.parse(history.structure.filter(item => item.id === itemP.id)[0].obj)

        //console.log(str)

        loadAndDraw(str, stage)

        setSaved(false)

    }

    const redo = async (stage) => {

        const index = getIndex()

        if(index === history.stack.length - 1 ) {
            console.log('already at the end of history')
            return false
        }

        const itemN = getNext()

        // get next structure 
        //const str = history.structure.filter(item => item.id === itemN.id)[0]

        const str = JSON.parse(history.structure.filter(item => item.id === itemN.id)[0].obj)

        loadAndDraw(str, stage)

        setSaved(false)

    }


    return { 
        //pushToHistory,
        initHistory,
        undo,
        redo
    }

}