import structureStorage from '@/modules/structure/structureStorage'
import animationControls from '@/modules/ngl/animationControls'
import useComponents from '@/modules/ngl/useComponents'

export default function useTimeline() {

    const { mappedKeyframes, mappedFrames, getKeyframeOrientation, getFrameOrientation } = structureStorage()
    const { setStageOrientation } = animationControls()
    const { setComponentVisibility } = useComponents()

    const checkTimer = (t) => {
        if(mappedKeyframes[t]) {
            // CURRENT REPRESENTATION VISIBLE AND ABILITY TO INTERACT WITH THE STAGE
            console.log(`time: ${t} / keyframe`)
            return { type: 'kf', frame: mappedKeyframes[t] }
        } else if(mappedFrames[t]) {
            // CURRENT REPRESENTATION VISIBLE, BUT NOT ABLE TO INTERACT WITH THE STAGE
            console.log(`time: ${t} / frame`)
            return { type: 'fr' }
        } else { 
            // ALL REPRESENTATIONS .setVisible(false)
            console.log(`time: ${t} / blank`)
            return { type: 'bk' }
        }
    }

    const setFrameActions = (moment, stage, timer, currRepr) => {
        let orientation
        switch(moment.type) {
          case 'kf':  setComponentVisibility(true, stage)
                      // set keyframe to orientation according to storage
                      orientation = getKeyframeOrientation(moment.frame)
                      setStageOrientation(stage, orientation)
                      break;
          case 'fr':  setComponentVisibility(true, stage)
                      // set frame to orientation according to I don't know what :___(
                      orientation = getFrameOrientation(timer, currRepr)
                      setStageOrientation(stage, orientation)
                      break;
          case 'bk':  setComponentVisibility(false, stage)
                      break;
        }
    }

    return { 
        checkTimer,
        setFrameActions
    }

}