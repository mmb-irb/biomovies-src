import { ref, computed } from 'vue'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useComponents from '@/modules/ngl/useComponents'

export default function commonRepresentations() {

    const { drawNewRepresentation } = drawRepresentation()
    const { currentComponentName/*, currentComponent*/ } = useComponents()

    const currCompName = computed(() => currentComponentName.value)

    // change name to cloneStageRepresentation????
    const cloneRepresentation = (stage, repname, style, props) => {

        //console.log(currentRepresentationName.value)

        // get current component
        const comp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        drawNewRepresentation(comp, style, repname, props)

    }

    const cloneListOfRepresentations = (clip, stage) => {

        clip.list.forEach(o => {
            let sele = ''
            if(o.properties.selection.id === 'custom') {
                sele = (o.properties.distBased) ? o.properties.distSelection : o.props.selectionText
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

    return {
        cloneRepresentation,
        cloneListOfRepresentations,
        removeClipRepresentations
    }

}