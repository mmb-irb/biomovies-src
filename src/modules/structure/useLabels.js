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

        // Phase 7g-ii: this is the gap the user's own manual testing of "Clone Clip"
        // hit (see molstar-migration plan) -- everything below is NGL-only (DOM
        // annotation cloneNode, component.getCenterUntransformed/addAnnotation), so
        // it crashed outright under the Molstar backend instead of silently no-oping
        // like the transition-clone gap already logged elsewhere (LabelsList.vue's
        // applyMolstarLabelProps). `newParentId` isn't threaded into the Molstar
        // branch -- unlike NGL's `ann.repr`, nothing here reads it back; storage
        // already carries the new label's parent (cloneRepresentationFromClip /
        // useTransitions.js's own equivalent already wrote it before this runs), and
        // the clip/transition-visibility sweep (Phase 7g-i) resolves purely by id via
        // getMolstarRef, same as every other cloned entity.
        //
        // Made `async` (not a bare `.then()` + immediate `return`) for the exact same
        // reason 7g-i's own follow-up made `cloneRepresentation` async: callers that
        // clone a whole clip (`useRepresentations.js`'s `cloneClip`) run
        // orientation-setting code right after, which a still-in-flight, fire-and-
        // forget Molstar label creation could visibly disturb moments later -- the
        // exact "zoomed" race already root-caused for representations. Existing
        // fire-and-forget callers (`useTransitions.js`) are unaffected -- a returned-
        // but-unawaited promise behaves exactly like the old fire-and-forget call did
        // for them.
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
