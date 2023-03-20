import { computed } from 'vue'
import globals from '@/globals'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useComponents from '@/modules/ngl/useComponents'
import useMeasurements from '@/modules/structure/useMeasurements'

export default function commonRepresentations() {

    const { drawNewRepresentation } = drawRepresentation()
    const { currentComponentName/*, currentComponent*/ } = useComponents()
    const { createDistance, createAngle, getMeasurements } = useMeasurements()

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

    const cloneListOfMeasurements = (clip, stage, clip_name) => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        clip.others.forEach(o => {
            if(o.id.indexOf('dist') !== -1) {
                // console.log("It's a distance")
                var nid = o.id.match(globals.timeline.m_regex)[3]
                var ap = getMeasurements('distances', 'clip').filter(item => item.id === nid)[0]
                const nd = createDistance(ap, currComp, clip_name)
            } else {
                // console.log("It's an angle")
                var nia = o.id.match(globals.timeline.m_regex)[3]
                var at = getMeasurements('angles', 'clip').filter(item => item.id === nia)[0]
                const nd = createAngle(at, currComp, clip_name)
            }
        })

    }

    const cloneListOfLabels = () => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        var lbls = getLabelsByClip(clip)
        if(lbls.length) {
            lbls.forEach(o => {
                var nil = o.name.match(globals.timeline.m_regex)[3]
                // pass new label id (previously cerated in representations)
                // TODO!!! REMOVE labelsOldNew FOR HISTORY!!!!! THINK WHAT TO DO???
                cloneLabel(currComp, clip, clip_name, nil, labelsOldNew.filter(item => item.old === nil)[0].new)
            })
        }

    }

    return {
        cloneRepresentation,
        cloneListOfRepresentations,
        removeClipRepresentations,
        cloneListOfMeasurements
    }

}