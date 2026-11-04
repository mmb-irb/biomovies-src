// A representation copied with a card's "Copy to other clips" button (DynamicRepresentation.vue), pasted into the clip
// on screen with the panel's Paste button next to + (Controls.vue), as many times as wanted. biomovies' own clipboard,
// not the system's; kept for the session and emptied when the project closes (Home.vue). A clip that already has an
// identical representation is not given another one (sameRepresentation). Pure but for Vue's reactive: checked in node.
import { reactive } from 'vue'
import globals from '@/globals'
import { copyRepresentationProperties } from '@/modules/representations/representationProperties'

// { properties, visible, label } of the representation copied, or null
export const representationClipboard = reactive({ copied: null })

// how a representation is named in the buttons' tooltips and the notices: "ligand · Ball and stick"
export const representationLabel = (properties) => {
    const selection = properties.selection?.id === 'custom'
        ? (properties.selectionText || 'Custom').trim()
        : (globals.selection.find(item => item.id === properties.selection?.id)?.name || properties.selection?.id || '')
    return `${selection} · ${properties.style?.name || properties.style?.id || ''}`
}

export const copyRepresentation = (item) => {
    const properties = copyRepresentationProperties(item.properties)
    representationClipboard.copied = { properties, visible: item.visible !== false, label: representationLabel(properties) }
}

export const clearRepresentationClipboard = () => { representationClipboard.copied = null }

// what a representation draws, without what its settings keep but do not use (a custom text under a keyword, the
// distance of a selection that is not distance-based, the colour of a scheme that is not uniform, the radius of a style
// without one), to tell two representations that draw the same apart from two that only look alike in the storage
const drawn = (p) => {
    const custom = p.selection?.id === 'custom'
    const within = custom && !!p.distBased
    return JSON.stringify({
        selection: p.selection?.id,
        text: custom ? (p.selectionText || '').trim() : null,
        within: within ? { distance: p.distance, wholeRes: !!p.wholeRes } : null,
        style: p.style?.id,
        radius: p.style?.radius ? p.radius : null,
        colorScheme: p.colorScheme?.id,
        color: p.colorScheme?.id === 'uniform' ? String(p.color || '').toLowerCase() : null,
        opacity: p.opacity,
        interactions: !!p.showInteractions
    })
}

// whether two representations' properties draw the same atoms the same way (shown or hidden aside)
export const sameRepresentation = (a, b) => drawn(a) === drawn(b)
