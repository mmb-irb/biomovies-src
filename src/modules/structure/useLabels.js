import commonUtils from '@/modules/utils/common'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
import structureStorage from '@/modules/structure/structureStorage'
//import vector3Utils from '@/modules/utils/vector3'

export default function useLabels() {

    const { hex2rgba } = commonUtils()
    const { registerRef, getRef, removeRef } = useEntityRefs()
    const { getLabelById, nextEntityId } = structureStorage()
    //const { arrayToVector3 } = vector3Utils()

    const createLabel = (selection, component, repr, has_name = null, has_props = null) => {

        const name = has_name === null ? `id_${nextEntityId()}` : has_name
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

    const createLabelInTransition = (transition, label, component, trans_type, trans) => {

        // get atom position from the component (getCenterUntransformed does not work)
        const ap = getRef(label.name)?.position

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

    }

    const cloneLabel = (component, oldFullId, newFullId, newParentId) => {

        var oldlb = getLabelById(oldFullId)
        //console.log(oldlb)

        const oldAnn = getRef(oldFullId)
        const old_width = oldAnn._clientRect.width
        const old_height = oldAnn._clientRect.height
        const old_offset = { offsetY: oldAnn.offsetY, offsetX: oldAnn.offsetX }

        // ******************
        // TODO: CHECK THAT????
        const ap = component.getCenterUntransformed(oldlb.selection)
        // ******************

        // clone old label div
        const elm = document.getElementById(oldFullId).cloneNode(true);
        // set new id
        elm.setAttribute('id', newFullId)

        const ann = component.addAnnotation(ap, elm)

        ann.id = newFullId
        ann.repr = newParentId
        registerRef(ann.id, ann)

        //console.log(old_offset)

        // calculate offset depending on old annotation size and new annotacion size (doesn't working at all, check when instead of increasing
        // text / size of the label, I'm decreasing)
        ann.offsetY = old_offset.offsetY === 0 ? (ann._clientRect.width - old_width) / 2 : old_offset.offsetY
        ann.offsetX = old_offset.offsetX === 0 ? (old_height - ann._clientRect.height) / 2 : old_offset.offsetX

        //console.log(ann)

    }

    const updateLabelProperty = (stage, label) => {
        const annotation = getRef(label.name)
        if(!annotation) return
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

    const deleteLabel = (stage, id) => {
        stage.eachComponent( ( component ) => {
            const annotation = getRef(id)
            if(annotation) component.removeAnnotation(annotation)
        })
        removeRef(id)
    }

    return {
        createLabel,
        createLabelInTransition,
        cloneLabel,
        updateLabelProperty,
        deleteLabel
    }

}