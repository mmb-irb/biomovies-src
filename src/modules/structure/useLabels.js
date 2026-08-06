import { reactive } from 'vue'
import commonUtils from '@/modules/utils/common'
import globals from '@/globals'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
//import vector3Utils from '@/modules/utils/vector3'

let annotations = reactive({
    labels: []
})

export default function useLabels() {

    const { hex2rgba } = commonUtils()
    const { registerRef } = useEntityRefs()
    //const { arrayToVector3 } = vector3Utils()

    const setLabels = (lbs) => {
        annotations.labels = lbs
    }

    const getLabels = () => {
        return annotations.labels
    }

    const getLabelsByClip = (clip) => {
        return annotations.labels.filter(item => item.repr === clip)
    }

    const getLabelById = (label_id) => {
        return annotations.labels.filter(item => item.name === label_id)[0]
    }

    const addLabel = (v) => {
        annotations.labels.push(v)
        console.log(annotations.labels)
    }

    const updateLabels = (v) => {
        annotations.labels = v
        //console.log(annotations.labels)
    }

    const createLabel = (selection, component, repr, has_name = null, has_props = null) => {

        const uuid = Math.random().toString(36).slice(-6)
        const name = has_name === null ? `${repr}.label.${uuid}` : has_name
        //const ap = representation.label.position === null ? component.getCenterUntransformed(selection) : arrayToVector3(representation.label.position)
        const ap = component.getCenterUntransformed(selection)

        // dynamic properties
        const props = has_props === null ?
                        {
                            text: "LABEL",
                            background: "#7d7d7d",
                            size: 20,
                            opaque: true,
                            color: "#ffffff"
                        } :
                        has_props

        const elm = document.createElement("div")
        elm.setAttribute('id',`${name}`)
        elm.innerText = props.text
        elm.style.color = props.color
        var opacity = 0.5
        if (has_props && !has_props.opaque) opacity = 0
        elm.style.backgroundColor = hex2rgba(props.background, opacity)
        elm.style.padding = "15px"
        elm.style.fontSize = `${props.size}px`
        elm.style.fontFamily = "Arial"
        elm.style.textShadow =  '-1px 1px 0 #000, 1px 1px 0 #000, 1px -1px 0 #000, -1px -1px 0 #000'

        const ann = component.addAnnotation(ap, elm)
        ann.id = name
        ann.repr = repr
        registerRef(name, ann)

        return { name, repr, selection, props }

    }

    const createLabelInTransition = (transition, label, component, trans_type) => {
    
        const trans = transition.match(globals.timeline.mt_regex)[1]

        // get atom position from the component (getCenterUntransformed does not work)
        let ap
        component.eachAnnotation( (annotation) => {
            if(annotation.id === label.name) ap = annotation.position
        })

        // dynamic properties
        const props = label.props

        // draw label
        const elm = document.createElement("div")
        elm.setAttribute('id', transition)
        elm.innerText = props.text
        elm.style.color = props.color
        elm.style.backgroundColor = hex2rgba(props.background, .5)
        elm.style.padding = "15px"
        elm.style.fontSize = `${props.size}px`
        elm.style.fontFamily = "Arial"
        elm.style.textShadow =  '-1px 1px 0 #000, 1px 1px 0 #000, 1px -1px 0 #000, -1px -1px 0 #000'

        const ann = component.addAnnotation(ap, elm)
        ann.id = transition
        ann.repr = trans
        registerRef(transition, ann)

        // new label for adding to annotations.labels
        const newLbl = {
            name: transition,
            props: props,
            repr: trans,
            selection: transition.selection,
            type: 'trans',
            initial: (trans_type !== 'in') ? true: false
        }

        return { ...newLbl }

    }

    const cloneLabel = (component, prev_clip, new_clip, old_id, trans_id = null, initial = null) => {

        var oldlb = annotations.labels.filter(item => item.name === `${prev_clip}.label.${old_id}`)[0]
        //console.log(oldlb)

        let old_width, old_height, old_offset
        component.eachAnnotation( (annotation) => {
            if(annotation.id === `${prev_clip}.label.${old_id}`) {
                old_width = annotation._clientRect.width
                old_height = annotation._clientRect.height
                old_offset = { offsetY: annotation.offsetY, offsetX: annotation.offsetX }
            }
        })

        // ******************
        // TODO: CHECK THAT????
        const ap = component.getCenterUntransformed(oldlb.selection)
        // ******************

        const uuid = (trans_id !== null) ? trans_id : Math.random().toString(36).slice(-6)
        const new_props = {
            text: oldlb.props.text,
            background: oldlb.props.background,
            size: oldlb.props.size,
            opaque: oldlb.props.opaque,
            color: oldlb.props.color
        }
        const newLbl = {
            name: `${new_clip}.label.${uuid}`,
            props: new_props,
            repr: new_clip,
            selection: oldlb.selection,
            type: (initial !== null) ? 'trans': oldlb.type
        }

        // in case is a label for transition
        if(initial !== null) newLbl.initial = initial

        addLabel(newLbl)

        // clone old label div
        const elm = document.querySelector(`#${prev_clip}\\.label\\.${old_id}`).cloneNode(true);
        // set new id
        elm.setAttribute('id',`${new_clip}.label.${uuid}`)

        const ann = component.addAnnotation(ap, elm)

        ann.id = `${new_clip}.label.${uuid}`
        ann.repr = new_clip
        registerRef(ann.id, ann)

        //console.log(old_offset)

        // calculate offset depending on old annotation size and new annotacion size (doesn't working at all, check when instead of increasing
        // text / size of the label, I'm decreasing)
        ann.offsetY = old_offset.offsetY === 0 ? (ann._clientRect.width - old_width) / 2 : old_offset.offsetY
        ann.offsetX = old_offset.offsetX === 0 ? (old_height - ann._clientRect.height) / 2 : old_offset.offsetX

        //console.log(ann)

    }

    const updateLabelProperty = (stage, label) => {
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                if(annotation.id === label.name) {
                    var opacity = label.props.opaque ? .5 : 0;
                    // ???? NECESSARY ????
                    //annotation.position = component.getCenterUntransformed(label.selection)
                    // *****
                    annotation.element.innerHTML = `<div id="${label.name}"
                    style="color: ${label.props.color}; background-color: ${hex2rgba(label.props.background, opacity)}; 
                    padding: 15px; font-size: ${label.props.size}px; font-family: Arial;
                    text-shadow: rgb(0, 0, 0) -1px 1px 0px, rgb(0, 0, 0) 1px 1px 0px, rgb(0, 0, 0) 1px -1px 0px, rgb(0, 0, 0) -1px -1px 0px;">
                        ${label.props.text}
                    </div>`
                }
            })
        })
    }

    const deleteLabel = (stage, id) => {
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                //console.log(annotation.id, id)
                if(annotation.id === id) component.removeAnnotation(annotation)
            })
        })
    }

    const deleteClipLabels = (stage, clip) => {
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                if(annotation.repr === clip)  component.removeAnnotation(annotation)
            })
        })
        // also remove this clip's labels from the central store, not just NGL's DOM annotations
        annotations.labels = annotations.labels.filter(item => item.repr !== clip)
    }

    const resetLabels = () => {
        annotations.labels = []
    }

    return {
        setLabels,
        getLabels,
        getLabelsByClip,
        getLabelById,
        addLabel,
        updateLabels,
        createLabel,
        createLabelInTransition,
        cloneLabel,
        updateLabelProperty,
        deleteLabel,
        deleteClipLabels,
        resetLabels
    }

}