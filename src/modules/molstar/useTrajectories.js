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
// Per model node (a new trajectory/structure gets a new ref). The frame a node shows is read from the state tree (its
// modelIndex param), not remembered here: a node is also moved by setFramesTogether below.
const seeks = new Map()

// Several models moved to the same frame TOGETHER (roadmap item 19: the two sides of a transition playing the
// trajectory through, and the shared model of the measurements). Moved one by one, the side updated first showed its
// new frame while the other still showed the old one: two different frames cross-fading, a double image while the
// cursor was dragged or the timeline played over the transition (the export waits for every seek, so its videos were
// right). Now ONE state update moves them all, and with `hold` the stage is not drawn while it runs -- Molstar draws
// between the representations it rebuilds, which showed one side rebuilt and the other not -- and is drawn as soon as
// it is done, as the export does for each frame. Coalesced like the seeks above, per group of models.
const groups = new Map()

// The render loop is not touched while something else runs it (the video export stops it and draws by itself).
let loopControlledElsewhere = false
export const setLoopControlledElsewhere = (value) => { loopControlledElsewhere = !!value }

// true when no frame update is running or waiting (the video export waits for it before capturing a frame)
export const seeksIdle = () => [...seeks.values(), ...groups.values()].every(seek => !seek.running)

// the frame a model node shows (or is being moved to), undefined when the node is gone
const modelIndexOf = (plugin, modelRef) => plugin.state.data.tree.transforms.get(modelRef)?.params?.modelIndex

const nextFrames = (n) => new Promise(resolve => {
    const step = (left) => left <= 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(n)
})

export const setFramesTogether = (plugin, modelRefs, frameIndex, { hold = false } = {}) => {
    const refs = [...new Set((modelRefs || []).filter(Boolean))]
    if(!refs.length) return Promise.resolve()
    const key = refs.join('|')
    let group = groups.get(key)
    if(!group) {
        group = { wanted: null, running: null }
        groups.set(key, group)
    }
    group.wanted = frameIndex
    if(group.running) return group.running
    const live = () => refs.filter(ref => modelIndexOf(plugin, ref) !== undefined)
    const pending = () => live().filter(ref => modelIndexOf(plugin, ref) !== group.wanted)
    if(!pending().length) return Promise.resolve()
    const run = async () => {
        let todo
        while((todo = pending()).length) {
            const target = group.wanted
            const update = plugin.build()
            todo.forEach(ref => update.to(ref).update((old) => { old.modelIndex = target }))
            const loop = plugin.animationLoop
            const held = hold && !loopControlledElsewhere && !!loop?.isAnimating
            if(held) loop.stop({ noDraw: true })
            try {
                await update.commit()
            } catch (e) {
                // a node is gone (trajectory removed, project closed)
                groups.delete(key)
                throw e
            } finally {
                if(held && !loopControlledElsewhere) loop.start({ immediate: true })
            }
            // let the result be drawn before the next update holds the stage again
            if(held && pending().length) await nextFrames(2)
        }
        if(!live().length) groups.delete(key)
    }
    group.running = run().finally(() => { group.running = null })
    return group.running
}

export default function useTrajectories() {

    const getModelRef = (plugin) => {
        const structure = plugin.managers.structure.hierarchy.current.structures[0]
        return structure?.model?.cell.transform.ref
    }

    // resolves when the frame shown is the last one asked for
    const setFrame = (plugin, modelRef, frameIndex) => {
        let seek = seeks.get(modelRef)
        if(!seek) {
            seek = { wanted: null, running: null }
            seeks.set(modelRef, seek)
        }
        seek.wanted = frameIndex
        if(seek.running) return seek.running
        // already there (a node created on that frame, the own models of clips / transition sides, useComponents.js)
        if(modelIndexOf(plugin, modelRef) === frameIndex) return Promise.resolve()
        const run = async () => {
            let shown
            while((shown = modelIndexOf(plugin, modelRef)) !== undefined && shown !== seek.wanted) {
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
            }
            if(shown === undefined) seeks.delete(modelRef)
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
