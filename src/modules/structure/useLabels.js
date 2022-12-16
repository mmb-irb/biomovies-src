import { reactive } from 'vue'
import commonUtils from '@/modules/utils/common'
//import { selection } from '../../globals'
//import vector3Utils from '@/modules/utils/vector3'

let annotations = reactive({
    labels: []
})

export default function useLabels() {

    const { hex2rgba } = commonUtils()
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

    const addLabel = (v) => {
        annotations.labels.push(v)
        //console.log(labels)
    }

    const updateLabels = (v) => {
        annotations.labels = v
        //console.log(annotations.labels)
    }

    const createLabel = (selection, component, repr) => {

        const uuid = Math.random().toString(36).slice(-6)
        const name = `${repr}.label.${uuid}`
        //const ap = representation.label.position === null ? component.getCenterUntransformed(selection) : arrayToVector3(representation.label.position)
        const ap = component.getCenterUntransformed(selection)

        // dynamic properties
        const props = {
            text: "LABEL",
            background: "#7d7d7d",
            size: 20,
            opaque: true,
            color: "#ffffff"
        }

        const elm = document.createElement("div")
        elm.setAttribute('id',`${repr}.label.${uuid}`)
        elm.innerText = props.text
        elm.style.color = props.color
        elm.style.backgroundColor = hex2rgba(props.background, .5)
        elm.style.padding = "15px"
        elm.style.fontSize = `${props.size}px`
        elm.style.fontFamily = "Arial"
        elm.style.textShadow =  '-1px 1px 0 #000, 1px 1px 0 #000, 1px -1px 0 #000, -1px -1px 0 #000'

        const ann = component.addAnnotation(ap, elm)
        ann.id = name
        ann.repr = repr

        return { name, repr, selection, props }

    }

    const cloneLabel = (component, prev_clip, new_clip, old_id, initial = null) => {

        var oldlb = annotations.labels.filter(item => item.name === `${prev_clip}.label.${old_id}`)[0]
        // ******************
        // TO CHECK THAT!!!!!
        const ap = component.getCenterUntransformed(oldlb.selection)
        // ******************

        const uuid = Math.random().toString(36).slice(-6)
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
            selection: oldlb.selection
        }

        // in case is a label for transition
        if(initial !== null) newLbl.initial = initial

        addLabel(newLbl)

        // clone old label div
        const elm = document.querySelector(`#${prev_clip}\\.label\\.${old_id}`).cloneNode(true);
        // set new id
        elm.setAttribute('id',`${new_clip}.label.${uuid}`)

        //console.log(ap)
        //console.log(document.querySelector(`#${prev_clip}\\.label\\.${old_id}`).parentNode)

        const ann = component.addAnnotation(ap, elm)
        console.log(ann)
        //const ann = component.addAnnotation(ap, elm, {offsetX: 30, offsetY: 30})
        ann.id = `${new_clip}.label.${uuid}`
        ann.repr = new_clip

        // TODO: CLONING NOT WORKING 100%: LABEL MOVES AN OFFSET WHEN SIZE / TEXT HAVE BEEN MODIFIED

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
    }

    return {
        setLabels,
        getLabels,
        getLabelsByClip,
        addLabel,
        updateLabels,
        createLabel,
        cloneLabel,
        updateLabelProperty,
        deleteLabel,
        deleteClipLabels
    }

}