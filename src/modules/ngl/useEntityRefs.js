// Live, non-persisted map from an entity's id string (today, the same string used
// as its structureStorage.js `id`/NGL `name`; a real opaque id once Phase 7b-ii-c
// switches the persisted id format) to its live NGL object -- a Representation for
// clips/transitions/distances/angles, an Annotation for labels. Replaces the
// regex-based `stage.getRepresentationsByName(...)`/`component.eachAnnotation(...)`
// bulk-selection pattern with a direct O(1) lookup. See the molstar-migration plan,
// Phase 7b-ii.
//
// Phase 7b-ii-a (this pass): purely additive -- every creation site registers its
// ref here, but nothing reads from this map yet, so this cannot change any existing
// behavior. Removal wiring (at every NGL removeRepresentation/removeAnnotation call
// site) and consumption (replacing the regex-based lookups themselves) are deferred
// to 7b-ii-b, once removal correctness actually matters.
let refs = new Map()

export default function useEntityRefs() {

    const registerRef = (id, ref) => {
        refs.set(id, ref)
    }

    const getRef = (id) => {
        return refs.get(id)
    }

    const removeRef = (id) => {
        refs.delete(id)
    }

    const clearRefs = () => {
        refs = new Map()
    }

    return {
        registerRef,
        getRef,
        removeRef,
        clearRefs
    }

}
