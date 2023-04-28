import { ref, reactive, computed } from 'vue'

const player = reactive({
    object: null,
    frame: 0
})
// create a different player for each clip??????

export default function useTrajectories() {

    let sleep = ms => new Promise(r => setTimeout(r, ms) )
    let waitFor = async function waitFor(f){
        while(!f()) await sleep(1000)
        return f()
    }

    // check if trajectory settings are fully loaded
    const checkTrajectory = async (t) => {

        await waitFor(() => t.frameCount > 0 )

        return t
    }

    const setTrajectoryPlayer = (p) => {
        player.object = p
    }

    const getTrajectoryPlayer = () => {
        return player.object
    }

    const resetTrajectories = () => {
        player.object = null
    }

    const playTrajectory = () => {
        player.object.play()
    }
    
    const pauseTrajectory = () => {
        player.object.pause()
    }

    const updateCurrentFrame = (f) => {
        player.frame = f
    }

    const setCurrentFrame = (t, f) => {
        //player.object.player.frame = f
        try { 
            t.setFrame(f)
        } catch(e) { console.log(e) }
        
        updateCurrentFrame(f)
    }

    const getCurrentFrame = () => {
        //console.log(player.object)
        //console.log(player.frame)

        return player.frame
        //return player.object.traj.currentFrame
        //return currentFrame.value
        //return currentFrame.filter(item => item.str === str)[0].frame
    }

    /*const setCurrentFrame = (f) => {
        player.object.frame = f
        //updateCurrentFrame(f)
    }*/

    const updatePlayerSetting = (k, v) => {
        const params = player.object.parameters
        //console.log(params)
        params[k] = v
        player.object.setParameters(params)
        //console.log(player.object)
    }

    return { 
        checkTrajectory,
        setTrajectoryPlayer,
        getTrajectoryPlayer,
        resetTrajectories,
        playTrajectory, 
        pauseTrajectory,
        updateCurrentFrame,
        setCurrentFrame,
        getCurrentFrame,
        updatePlayerSetting
    }

}