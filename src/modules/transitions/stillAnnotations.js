// Labels and measurements that skip transitions and fades (the user, 2026-11-23: a checkbox per label, distance and
// angle in their lists, checked by default). A clip's label or measurement whose properties say `transitions: false`
// shows only while its clip does: its copies in the transitions and fades next to the clip are kept at zero
// (transitionControls.js), so it appears at once when its clip starts and goes at once when it ends. Absent (every
// project before 0.11.6) or true: it fades with the clip, as always. Pure: checked in node.

// whether a label or measurement of a clip fades in its transitions and fades
export const fadesWithClip = (properties) => properties?.transitions !== false

// the ids of the clips' labels and measurements that do not (their copies are kept hidden), from the project's
// representations (structureStorage.js getAllRepresentations: clips and transitions, with `labels` and `others`)
export const stillSources = (entries) => {
    const ids = new Set()
    for(const entry of entries || []) {
        if(entry.type !== 'clip') continue
        for(const item of [...(entry.labels || []), ...(entry.others || [])]) {
            if(!fadesWithClip(item.properties)) ids.add(item.id)
        }
    }
    return ids
}

// the fade factor of a copy in a transition or fade (`copyOf`: the clip's label or measurement it is a copy of)
export const copyFactor = (copyOf, still, factor) => (copyOf && still.has(copyOf) ? 0 : factor)
