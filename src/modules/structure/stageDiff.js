// What a redraw from storage (undo/redo, project load) has to change on the stage. Pure: no Molstar, no Vue, so the
// plan can be checked on its own (node).
//
// Undo/redo used to tear every representation of the project down and build them all again, measurements and labels
// included. A surface is expensive to build (and a transition or a fade has its own copy of every representation of
// the clips next to it): one undo in a project with a clip, a fade and a transition with a surface took more than 2 s,
// whatever the undo changed. Most undos change one thing, or only the timeline. Now the storage before the undo is
// compared with the storage after it, and only what differs is rebuilt:
// - a representation is rebuilt when its style, selection or owner (clip / transition side) changed, removed when it
//   is gone, created when it is new; colour, opacity, radius, hidden and interactions are changed in place, as the
//   controls do;
// - a measurement or a label is rebuilt when anything of it changed (they are cheap); a transition's copy of a label
//   also when its source label changed (it is cloned from it);
// - everything else stays on the stage as it is.

// The selection a stored representation is drawn with (molstar/useSelections.js resolveRepresentationSelection): its
// keyword id, its custom text or, for a distance-based selection, the stored descriptor
// { distBased: true, base, distance, wholeRes }. The one place this is worked out (the panel's clone and style change and
// the clip clone had copies of it).
export const reprSelection = (properties) => {
    if(properties.selection.id !== 'custom') return properties.selection.id
    const descriptor = properties.distSelection
    return (properties.distBased && descriptor && typeof descriptor === 'object') ? descriptor : properties.selectionText
}

// The selection that changed properties ask for (representations/useRepresentations.js changeSelectionRepresentation):
// the same shapes, with the descriptor of a distance-based selection made from the custom text, the distance and the
// whole residues switch. An empty custom text is the whole structure (as reprSelection draws it), never a distance.
export const selectionOfProperties = (properties) => {
    if(properties.selection.id !== 'custom') return properties.selection.id
    const text = properties.selectionText || ''
    if(properties.distBased && text.trim()) return { distBased: true, base: text, distance: properties.distance, wholeRes: properties.wholeRes }
    return text
}

// the props cloneRepresentation (commonRepresentations.js) draws a representation of the storage with
export const reprDrawProps = (o) => {
    return {
        sele: reprSelection(o.properties),
        radius: o.properties.radius / 10,
        opacity: o.properties.opacity,
        visible: o.visible,
        color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
        showInteractions: o.properties.showInteractions,
    }
}

// the props changed in place on a representation kept on the stage
export const IN_PLACE_PROPS = ['color', 'opacity', 'radius', 'visible', 'showInteractions']

// clip id, or `${transitionId}:init` / `${transitionId}:end` (structureStorage.js getRepresentationOwnerKey)
const ownerKey = (entry, o) => entry.type === 'trans' ? `${entry.id}:${o.initial ? 'init' : 'end'}` : entry.id

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// everything drawn from a storage (structureStorage.js representations), by id
export const indexStage = (representations) => {
    const reprs = new Map()
    const msrs = new Map()
    const labels = new Map()
    const owners = new Set()
    const labelProps = new Map()
    for(const entry of representations || []) for(const l of entry.labels || []) labelProps.set(l.id, l.properties)
    for(const entry of representations || []) {
        for(const o of entry.list || []) {
            const owner = ownerKey(entry, o)
            const props = reprDrawProps(o)
            owners.add(owner)
            reprs.set(o.name, { item: o, parentId: entry.id, owner, style: o.properties.style.id, props, rebuildKey: JSON.stringify([owner, o.properties.style.id, props.sele]) })
        }
        for(const o of entry.others || []) {
            msrs.set(o.id, { item: o, parentId: entry.id, isTrans: entry.type !== 'clip', key: JSON.stringify([o.kind, o.properties]) })
        }
        for(const l of entry.labels || []) {
            // a transition's labels are copies of a clip's (cloneAllTransLabels): drawn with the source's props
            const copyOf = entry.type !== 'clip' ? l.copy_of : null
            const source = copyOf ? labelProps.get(copyOf) : null
            labels.set(l.id, { item: l, parentId: entry.id, copyOf, sourceMissing: !!copyOf && !source, key: JSON.stringify([l.properties, source || null]) })
        }
    }
    return { reprs, msrs, labels, owners }
}

export const EMPTY_STAGE = indexStage([])

// The part of an index the stage holds with only the items `ids` near the cursor (structure/stageWindow.js): their
// representations and owners; the measurements and labels, all of them (cheap, they stay on the stage).
export const restrictStage = (index, ids) => {
    const reprs = new Map([...index.reprs].filter(([, r]) => ids.has(r.parentId)))
    const owners = new Set([...reprs.values()].map(r => r.owner))
    return { reprs, msrs: index.msrs, labels: index.labels, owners }
}

// `prev`: what is on the stage (the storage it was drawn from); `next`: the storage to draw; `live`: the ids with a
// live node. An id is kept only when it has a live node and the same key on both sides.
export const planStageUpdate = (prev, next, live) => {
    const remove = []
    const createReprs = []
    const updateReprs = []
    const createMsrs = []
    const createLabels = []
    const createCopies = []
    for(const id of live) {
        if(!next.reprs.has(id) && !next.msrs.has(id) && !next.labels.has(id)) remove.push(id)
    }
    for(const [id, r] of next.reprs) {
        const p = prev.reprs.get(id)
        if(live.has(id) && p && p.rebuildKey === r.rebuildKey) {
            const changes = IN_PLACE_PROPS.filter(key => !same(p.props[key], r.props[key]))
            if(changes.length) updateReprs.push({ id, changes })
        } else {
            if(live.has(id)) remove.push(id)
            createReprs.push(id)
        }
    }
    for(const [id, o] of next.msrs) {
        const p = prev.msrs.get(id)
        if(live.has(id) && p && p.key === o.key) continue
        if(live.has(id)) remove.push(id)
        createMsrs.push(id)
    }
    for(const [id, l] of next.labels) {
        const p = prev.labels.get(id)
        if(live.has(id) && p && p.key === l.key) continue
        if(live.has(id)) remove.push(id)
        if(l.copyOf) createCopies.push(id)
        else createLabels.push(id)
    }
    return { remove, createReprs, updateReprs, createMsrs, createLabels, createCopies }
}
