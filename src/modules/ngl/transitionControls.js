import { computed } from 'vue'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'
import useEntityRefs from '@/modules/ngl/useEntityRefs'

const { getLabels } = structureStorage()
const { hex2rgba } = commonUtils()

const labels = computed(() => getLabels())

export default function transitionControls() {

    const { getRef } = useEntityRefs()

    // runs every timeline tick during a transition -- trans_types/labels.value already
    // give the exact ids involved, so this looks each one up directly instead of
    // regex-sweeping every live representation/annotation on the stage
    const setRepresentationsOpacity = function(stage, trans_id, trans_types, opacity, sector) {

        trans_types.forEach(o => {
            const item = getRef(o.id)
            if(!item) return

            var type = o.initial ? 'init' : 'end'
            var repr_opacity = o.opacity

            if(!o.id.includes('dist') && !o.id.includes('angle'))
                item.setParameters( { opacity: repr_opacity * opacity[type]} )
            else {
                // for now, the measurements are visible until / from the middle of the transition
                if(type == sector) item.setVisibility(true)
                else item.setVisibility(false)
            }
        })

        // LABELS (NOT WORKING PROPERLY WHEN CHANGES TEXT, SIZE, ETC)
        labels.value.filter(label => label.repr === trans_id).forEach(label => {
            const annotation = getRef(label.name)
            if(!annotation) return

            var tp = label.initial ? 'init' : 'end'
            var opacity_bg = label.props.opaque ? opacity[tp] * .5 : 0;
            annotation.element.innerHTML = `<div id="${label.name}"
            style="color: ${hex2rgba(label.props.color, opacity[tp])};
            background-color: ${hex2rgba(label.props.background, opacity_bg)};
            padding: 15px;
            font-size: ${label.props.size}px;
            font-family: Arial;
            text-shadow: ${hex2rgba("#000000", opacity[tp])} -1px 1px 0px,
                         ${hex2rgba("#000000", opacity[tp])} 1px 1px 0px,
                         ${hex2rgba("#000000", opacity[tp])} 1px -1px 0px,
                         ${hex2rgba("#000000", opacity[tp])} -1px -1px 0px;">
                ${label.props.text}
            </div>`
        })

    }

    return {

        setRepresentationsOpacity

    }

}