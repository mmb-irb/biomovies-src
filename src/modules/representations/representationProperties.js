// A representation's properties as the storage keeps them (structureStorage.js: in a clip's `list`, each item is
// { id, name, show, visible, properties }), for a new representation and a copy. Pure (globals only): the commands'
// inputs are worked out on them in node (commands/representationInput.js).
import globals from '@/globals'

// the properties of a representation, as the storage writes them
const KEYS = ['selection', 'selectionText', 'style', 'radius', 'colorScheme', 'color', 'opacity', 'distBased', 'distance', 'distSelection', 'wholeRes', 'showInteractions']

// A new representation (the panel's + button, the addRepresentation command): every atom in ball+stick, coloured by
// secondary structure. globals.representations.initSettings has the style 'licorice', which Mol* has no mapping for:
// it is stored and drawn as ball+stick, as the first clip of a project and New Clip do. Its own copy of every value.
export const newRepresentationProperties = () => {
    const init = globals.representations.initSettings
    const style = globals.style.find(item => item.id === 'ball+stick')
    return JSON.parse(JSON.stringify({
        selection: init.selection,
        selectionText: '',
        style,
        radius: style.radius.def,
        colorScheme: init.colorScheme,
        color: init.color,
        opacity: init.opacity,
        distBased: init.distBased,
        distance: init.distance,
        distSelection: '',
        wholeRes: init.wholeRes,
        showInteractions: init.showInteractions
    }))
}

// a copy of a representation's properties (the panel's clone button), with its own copy of every value
export const copyRepresentationProperties = (properties) => JSON.parse(JSON.stringify(Object.fromEntries(KEYS.map(key => [key, properties[key]]))))
