// mirrors src/modules/ngl/useTrajectories.js's shape, but frame-stepping is just a
// single state-tree param update -- confirmed via reading Molstar's built-in
// AnimateModelIndex animation in full (node_modules/molstar/lib/mol-plugin-state/
// animation/built-in/model-index.js): every ModelFromTrajectory node has a
// modelIndex param, and setting it directly is the real "seek to frame" primitive
// underneath auto-play. No TrajectoryPlayer-style abstraction needed.
//
// Seeks are COALESCED: every timeline tick asks for a frame, and with big systems one frame update (Molstar rebuilds
// every representation of the structure) can take seconds; Molstar runs the updates one after the other, so a drag
// over n frames queued n updates that kept playing (and slowing the app down) long after the mouse was released, and
// ticks that did not even change the frame sent one too. Now, while an update runs, later requests only remember the
// LAST frame wanted, which is applied when the running one ends; a request for the frame already shown does nothing.
// Per model node (a new trajectory/structure gets a new ref).
const seeks = new Map()

// true when no frame update is running or waiting (the video export waits for it before capturing a frame)
export const seeksIdle = () => [...seeks.values()].every(seek => !seek.running)

export default function useTrajectories() {

    const getModelRef = (plugin) => {
        const structure = plugin.managers.structure.hierarchy.current.structures[0]
        return structure?.model?.cell.transform.ref
    }

    // resolves when the frame shown is the last one asked for
    const setFrame = (plugin, modelRef, frameIndex) => {
        let seek = seeks.get(modelRef)
        if(!seek) {
            seek = { applied: null, wanted: null, running: null }
            seeks.set(modelRef, seek)
        }
        seek.wanted = frameIndex
        if(seek.running) return seek.running
        // a node created on that frame (the own models of clips / transition sides, useComponents.js) needs no update
        if(seek.applied === null && plugin.state.data.tree.transforms.get(modelRef)?.params?.modelIndex === frameIndex) seek.applied = frameIndex
        if(seek.applied === frameIndex) return Promise.resolve()
        const run = async () => {
            while(seek.wanted !== seek.applied) {
                const target = seek.wanted
                const update = plugin.build()
                update.to(modelRef).update((old) => { old.modelIndex = target })
                try {
                    await update.commit()
                } catch (e) {
                    // the node is gone (trajectory removed, project closed): forget it
                    seeks.delete(modelRef)
                    throw e
                }
                seek.applied = target
            }
        }
        seek.running = run().finally(() => { seek.running = null })
        return seek.running
    }

    const getFrameCount = (plugin, trajectoryRef) => {
        return plugin.state.data.cells.get(trajectoryRef)?.obj?.data.frameCount
    }

    return {
        getModelRef,
        setFrame,
        getFrameCount
    }

}
