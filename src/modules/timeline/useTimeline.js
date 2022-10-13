import structureStorage from '@/modules/structure/structureStorage'

export default function useTimeline() {

    const { mappedKeyframes, mappedFrames } = structureStorage()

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

    return { 
        checkTimer
    }

}