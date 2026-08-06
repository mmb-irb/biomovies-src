// mirrors src/modules/ngl/useTrajectories.js's shape, but frame-stepping is just a
// single state-tree param update -- confirmed via reading Molstar's built-in
// AnimateModelIndex animation in full (node_modules/molstar/lib/mol-plugin-state/
// animation/built-in/model-index.js): every ModelFromTrajectory node has a
// modelIndex param, and setting it directly is the real "seek to frame" primitive
// underneath auto-play. No TrajectoryPlayer-style abstraction needed.
export default function useTrajectories() {

    const getModelRef = (plugin) => {
        const structure = plugin.managers.structure.hierarchy.current.structures[0]
        return structure?.model?.cell.transform.ref
    }

    const setFrame = async (plugin, modelRef, frameIndex) => {
        const update = plugin.build()
        update.to(modelRef).update((old) => { old.modelIndex = frameIndex })
        await update.commit()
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
