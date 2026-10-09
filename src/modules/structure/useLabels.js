import structureStorage from '@/modules/structure/structureStorage'

// Lazily loaded, not statically imported: this file is imported by always-mounted
// code, and every molstar/* module transitively pulls in the real `molstar` package.
let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useMeasurements')
        ]).then(([entityRefsMod, stageMod, measurementsMod]) => ({
            getMolstarRef: entityRefsMod.default().getRef,
            getMolstarStage: stageMod.default().getStage,
            cloneMolstarLabel: measurementsMod.default().cloneLabel
        }))
    }
    return molstarModulesPromise
}

export default function useLabels() {

    const { getLabelById } = structureStorage()

    const cloneLabel = async (oldFullId, newFullId) => {

        // Clones a label's live Molstar node. The new label's parent isn't needed here:
        // storage already carries it (cloneRepresentationFromClip / useTransitions.js
        // wrote it before this runs), and the clip/transition-visibility sweep resolves
        // purely by id via getMolstarRef, like every other cloned entity.
        //
        // `async` so that callers cloning a whole clip (`useRepresentations.js`'s
        // `cloneClip`) can await it before setting the camera orientation: a
        // still-in-flight creation could visibly disturb the view moments later (the
        // "zoomed" race already fixed for representations). Fire-and-forget callers
        // (`useTransitions.js`) are unaffected.
        const m = await getMolstarModules()
        const ref = m.getMolstarRef(oldFullId)
        if(!ref) {
            console.warn(`No Molstar representation registered for label "${oldFullId}" yet -- skipping clone`)
            return
        }
        try {
            await m.cloneMolstarLabel(m.getMolstarStage(), ref, getLabelById(oldFullId).props, newFullId)
        } catch (e) {
            console.warn(e.message)
        }
    }

    return {
        cloneLabel
    }

}
