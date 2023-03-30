import { ref, reactive, computed } from 'vue'

const player = reactive({
    object: null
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

    return { 
        checkTrajectory,
        setTrajectoryPlayer,
        getTrajectoryPlayer,
        resetTrajectories,
        playTrajectory, 
        pauseTrajectory
    }

}