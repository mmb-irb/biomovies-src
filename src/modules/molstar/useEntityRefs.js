// Live, non-persisted map from an entity's structureStorage.js `id` (the opaque
// `id_N` produced by Phase 7b-ii-c) to its live Molstar state-tree ref string --
// mirrors src/modules/ngl/useEntityRefs.js's shape/API exactly, but the value is a
// plain ref string rather than a live object: every mutation in
// src/modules/molstar/useRepresentations.js already operates via
// `plugin.build().to(ref)...`, so there's no NGL-style Representation instance to
// hold onto here, just the string Molstar's own state tree already tracks by. See
// the molstar-migration plan, Phase 7c-ii-a.
//
// Purely additive at this point -- drawRepresentation.js's drawNewRepresentation
// registers here when given a persisted id; nothing consumes it yet (that's real
// UI-wiring work for a later 7c checkpoint, once the seam/dev-route question is
// resolved).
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
