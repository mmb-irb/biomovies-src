import { computed } from 'vue'
import globals from '@/globals'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useComponents from '@/modules/ngl/useComponents'
import useMeasurements from '@/modules/structure/useMeasurements'
import useLabels from '@/modules/structure/useLabels'
import commonUtils from '@/modules/utils/common'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
export default function commonRepresentations() {

    const { drawNewRepresentation } = drawRepresentation()
    const { currentComponentName } = useComponents()
    const { createDistance, createAngle, getMeasurements, addMeasurement } = useMeasurements()
    const { createLabel, setLabels, addLabel, deleteClipLabels, createLabelInTransition, getLabelById } = useLabels()
    const { hex2rgba } = commonUtils()
    const { getRef, removeRef, clearRefs } = useEntityRefs()

    const currCompName = computed(() => currentComponentName.value)

    // change name to cloneStageRepresentation????
    const cloneRepresentation = (stage, repname, style, props) => {

        //console.log(currentRepresentationName.value)

        // get current component
        const comp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        drawNewRepresentation(comp, style, repname, props, props.visible)

    }

    const cloneListOfRepresentations = (clip, stage) => {

        clip.list.forEach(o => {
            let sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.properties.selectionText
            } else {
                sele = o.properties.selection.id
            }

            var newProps = {
                //sele: (o.properties.selection.id === 'custom') ? o.properties.selectionText : o.properties.selection.id,
                sele: sele,
                radius: o.properties.radius / 10,
                opacity: o.properties.opacity,
                visible: o.visible,
                color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
            }
            cloneRepresentation(stage, o.name, o.properties.style.id, newProps)
        })

    }

    const removeClipRepresentations = (clip, stage) => {
        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        const re = new RegExp(`.*\\b${clip}\\b.*`, 'gm')
        for(const item of stage.getRepresentationsByName(re).list) {
            currComp.removeRepresentation(item)
        }
    }

    const cloneListOfMeasurements = (clip, stage, clip_name, typed, type = 'c') => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        clip.others.forEach(o => {
            if(o.id.indexOf('dist') !== -1) {
                // console.log("It's a distance")
                var nid = type === 'c' ? o.id.match(globals.timeline.m_regex)[3]: o.id.match(globals.timeline.mt_regex)[3]
                var ap = getMeasurements('distances', typed).filter(item => item.id === nid)[0]
                const nd = createDistance(ap, currComp, clip_name)
            } else {
                // console.log("It's an angle")
                var nia = type === 'c' ? o.id.match(globals.timeline.m_regex)[3]: o.id.match(globals.timeline.mt_regex)[3]
                var at = getMeasurements('angles', typed).filter(item => item.id === nia)[0]
                const nd = createAngle(at, currComp, clip_name)
            }
        })

    }

    const cloneAllMeasurements = (repr_msrs, stage, type) => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        repr_msrs.forEach(msr => {
            const re = type === 'clip' ? globals.timeline.m_regex : globals.timeline.mt_regex
            if(msr.id.indexOf('dist') !== -1) {
                var ap = {
                    id: msr.id.match(re)[3],
                    repr: msr.id.match(re)[1],
                    sele: [ msr.properties.atomPair[0][0], msr.properties.atomPair[0][1] ],
                    dist: msr.dist,
                    color: msr.properties.color,
                    type: type,
                    size: msr.properties.labelSize
                }
                createDistance(ap, currComp, msr.id.match(re)[1])
                addMeasurement('distances', ap)
            } else {
                var at = {
                    id: msr.id.match(re)[3],
                    repr: msr.id.match(re)[1],
                    sele: [ msr.properties.atomTriple[0][0], msr.properties.atomTriple[0][1], msr.properties.atomTriple[0][2] ],
                    angle: msr.angle,
                    color: msr.properties.color,
                    type: type,
                    size: msr.properties.labelSize
                }
                createAngle(at, currComp, msr.id.match(re)[1])
                addMeasurement('angles', at)
            }
        })
    }

    const cloneAllLabels = (labels, stage) => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        labels.forEach(lbl => {
            var prps = {
                text: lbl.properties.text,
                background: lbl.properties.background,
                size: lbl.properties.size,
                opaque: lbl.properties.opaque,
                color: lbl.properties.color
            }
            var nlb = createLabel(lbl.properties.selection, currComp, lbl.name.match(globals.timeline.rt_regex)[1], lbl.name, prps)
            addLabel(nlb)
        })
    }

    const cloneAllTransLabels = (labels, stage) => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        labels.forEach(lbl => {
            var tp = lbl.initial ? 'out' : 'in'
            var nlb = createLabelInTransition(lbl.id, getLabelById(lbl.copy_of), currComp, tp)
            addLabel(nlb)
        })
    }

    const removeLabelsFromClip = (clip, stage) => {
        deleteClipLabels(stage, clip)
    }

    const deleteRepresentation = (stage, repname) => {
        const item = getRef(repname)
        if(!item) return
        item.dispose()
        removeRef(repname)
    }

    // bulk teardown for a full stage rebuild (undo/redo, project reload) -- disposes
    // every live representation (molecular reps and distance/angle measurements alike,
    // since NGL treats both as `Component.reprList` entries) via NGL's own
    // `removeAllRepresentations`, then wipes the whole ref map so the redraw that
    // follows starts from empty instead of re-registering over stale entries
    const deleteAllRepresentations = (stage) => {
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        currComp.removeAllRepresentations()
        clearRefs()
    }

    const deleteAllLabels = (stage) => {
        setLabels([])
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                component.removeAnnotation(annotation)
            })
        })
    }

    const drawAllCaptions = (captions) => {
        captions.forEach(caption => {
            const elm = document.createElement("div")
            elm.setAttribute('id', caption.id)
            elm.classList.add('caption', `caption-${caption.props.position}`);
            elm.innerText = caption.props.text
            elm.style.color = caption.props.color
            var opacity = caption.props.opaque ? 0.6 : 0
            elm.style.backgroundColor = hex2rgba(caption.props.background, opacity)
            elm.style.fontSize = `${caption.props.size}px`
            elm.style.fontFamily = caption.props.font
            elm.style.padding = '15px'

            document.querySelector("#stage").appendChild(elm)
        })
    }

    const removeAllCaptions = () => {
        const nodes = document.querySelectorAll(`.caption`)
        nodes.forEach(node => node.parentNode.removeChild(node))
    }

    return {
        cloneRepresentation,
        cloneListOfRepresentations,
        removeClipRepresentations,
        cloneListOfMeasurements,
        cloneAllMeasurements,
        cloneAllLabels,
        cloneAllTransLabels,
        removeLabelsFromClip,
        deleteRepresentation,
        deleteAllRepresentations,
        deleteAllLabels,
        drawAllCaptions,
        removeAllCaptions
    }

}