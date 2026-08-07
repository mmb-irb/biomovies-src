// Live, non-persisted map from an entity's id string (today, the same string used
// as its structureStorage.js `id`/NGL `name`; a real opaque id once Phase 7b-ii-c
// switches the persisted id format) to its live NGL object -- a Representation for
// clips/transitions/distances/angles, an Annotation for labels. Replaces the
// regex-based `stage.getRepresentationsByName(...)`/`component.eachAnnotation(...)`
// bulk-selection pattern with a direct O(1) lookup. See the molstar-migration plan,
// Phase 7b-ii.
//
// Phase 7b-ii-a: purely additive -- every creation site registers its ref here.
// Phase 7b-ii-b (this pass): the direct-id consumers (a setter/deleter that already
// holds the exact registered key) now read/remove through this map instead of a
// regex-based `stage.getRepresentationsByName(...)`/`component.eachAnnotation(...)`
// sweep. The group-enumeration consumers (clip/transition-wide visibility toggles,
// bulk removal on clip/transition delete, the per-tick transition opacity crossfade)
// still use the old regex sweep -- they need a persisted-data enumeration to supply
// the id list, which is real new plumbing deferred to 7b-ii-b-cont.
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
