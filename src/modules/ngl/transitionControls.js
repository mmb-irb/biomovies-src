import { computed } from 'vue'
import useLabels from '@/modules/structure/useLabels'
import commonUtils from '@/modules/utils/common'

const { getLabels } = useLabels()
const { hex2rgba } = commonUtils()

const labels = computed(() => getLabels())

export default function transitionControls() {

    const setRepresentationsOpacity = function(stage, trans_id, trans_types, opacity, sector) {

        //console.log(trans_id, opacity)

        // anchor on trans_id followed by a literal '.' (or end of string) so e.g. "trans_1"
        // doesn't also match "trans_10.1", "trans_11.2", etc.
        const escaped_trans_id = trans_id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const re = new RegExp(`^${escaped_trans_id}(\\..*)?$`)
        for(const item of stage.getRepresentationsByName(re).list) {

            //console.log(item.name)
            //console.log(trans_types)

            var type = trans_types.filter(o => o.id === item.name)[0].initial ? 'init' : 'end'
            var repr_opacity = trans_types.filter(o => o.id === item.name)[0].opacity

            if(!item.name.includes('dist') && !item.name.includes('angle'))
                item.setParameters( { opacity: repr_opacity * opacity[type]} )
            else {
                // for now, the measurements are visible until / from the middle of the transition
                if(type == sector) item.setVisibility(true)
                else item.setVisibility(false)
                //item.setParameters( { labelBackgroundOpacity: repr_opacity * opacity[type], labelColor: `rgba(255,255,255,${repr_opacity * opacity[type]})` } )
            }

            // DISTANCES / ANGLES
            // It doesn't work because of the problem of THREE.Color with opacity. See ES6 implementation here:
            // https://stackoverflow.com/questions/28016890/how-to-make-a-color-similar-to-another-color-by-percentage-in-javascript
            // this approach may work with a mix of two colors (color to color transition), but not when the transition is from color to transparent
            //item.setParameters( { labelBackgroundOpacity: repr_opacity * opacity[type]/*, labelColor: `rgba(255,255,255,${repr_opacity * opacity[type]})` */} )
            
        }

        // LABELS (NOT WORKING PROPERLY WHEN CHANGES TEXT, SIZE, ETC)
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                if(annotation.repr === trans_id) {

                    var label = labels.value.filter(item => item.name === annotation.id)[0]

                    //console.log(label)

                    var tp = label.initial ? 'init' : 'end'
                    var opacity_bg = label.props.opaque ? opacity[tp] * .5 : 0;
                    //annotation.position = component.getCenterUntransformed(label.selection)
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

                }
            })
        })

    }

    return {

        setRepresentationsOpacity

    }

}