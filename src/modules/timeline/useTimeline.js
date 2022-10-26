import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import animationControls from '@/modules/ngl/animationControls'
import useComponents from '@/modules/ngl/useComponents'
import useRepresentations from '../representations/useRepresentations'

export default function useTimeline() {

    const { mappedKeyframes, mappedFrames, getKeyframeOrientation, getFrameOrientation } = structureStorage()
    const { setStageOrientation } = animationControls()
    const { setComponentVisibility } = useComponents()
    const { setRepresentationsVisibility } = useRepresentations()

    const checkTimer = (t) => {
        if(mappedKeyframes[t]) {
            // CURRENT REPRESENTATION VISIBLE AND ABILITY TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / keyframe / repr: ${mappedKeyframes[t].match(globals.timeline.kf_regex)[1]}`)
            return { type: 'kf', frame: mappedKeyframes[t], representation: mappedKeyframes[t].match(globals.timeline.kf_regex)[1] }
        } else if(mappedFrames[t]) {
            // CURRENT REPRESENTATION VISIBLE, BUT NOT ABLE TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / frame / repr: ${mappedFrames[t].match(globals.timeline.f_regex)[1]}`)
            return { type: 'fr', representation: mappedFrames[t].match(globals.timeline.f_regex)[1] }
        } else { 
            // ALL REPRESENTATIONS .setVisible(false)
            //console.log(`time: ${t} / blank`)
            return { type: 'bk' }
        }
    }

    const setFrameActions = (moment, stage, timer, currRepr) => {
        let orientation
        //console.log(moment.representation)
        switch(moment.type) {
          case 'kf':  // set current component to visible
                      setComponentVisibility(true, stage)
                      // makes representation associated to this KF visible and invisible the rest
                      setRepresentationsVisibility(moment.representation, true)
                      // set keyframe to orientation according to storage
                      orientation = getKeyframeOrientation(moment.frame)
                      setStageOrientation(stage, orientation)
                      break;
          case 'fr':  // set current component to visible
                      setComponentVisibility(true, stage)
                      // set frame to orientation according to I don't know what :___(
                      orientation = getFrameOrientation(timer, moment.representation)
                      setStageOrientation(stage, orientation)
                      break;
          case 'bk':  // set current component to invisible
                      setComponentVisibility(false, stage)
                      break;
        }
    }

    return { 
        checkTimer,
        setFrameActions
    }

}