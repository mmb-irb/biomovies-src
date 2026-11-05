// The representation commands' inputs (commands/definitions.js: selection, within, style, colorScheme, color, opacity,
// radius, visible, interactions) in the storage's terms (representations/representationProperties.js), and the
// representations they name. What cannot be is a CommandError naming it. Pure (globals and the definitions): checked in
// node. Whether a selection matches atoms is checked on the structure, by the commands (representationCommands.js).
import globals from '@/globals'
import { SELECTION_KEYWORDS, STYLES } from '@/modules/commands/definitions'
import { CommandError } from '@/modules/commands/errors'
import { schemeUnavailable } from '@/modules/structure/colorSchemeAvailability'

const CUSTOM = globals.selection.find(item => item.id === 'custom')
const UNIFORM = globals.colorScheme.find(item => item.id === 'uniform')
const GIVEN = ['selection', 'within', 'style', 'colorScheme', 'color', 'opacity', 'radius', 'visible', 'interactions']

const styleEntry = (id) => globals.style.find(item => item.id === id)
const schemeEntry = (id) => globals.colorScheme.find(item => item.id === id)

// A keyword of the selection list (SELECTION_KEYWORDS) in any case, or "all" for "*": its entry in the panel's list
// (globals.selection). null for anything else (custom text).
export const selectionKeyword = (text) => {
    const asked = text.trim().toLowerCase()
    const id = asked === 'all' ? '*' : SELECTION_KEYWORDS.find(keyword => keyword.toLowerCase() === asked)
    return id ? globals.selection.find(item => item.id === id) : null
}

const nonEmpty = (selection) => {
    const text = selection.trim()
    if(!text) throw new CommandError('"selection" is empty: give a keyword or custom text ("*" for all atoms).')
    return text
}

// a selection as useSelections.js checkSelection takes it (frameSelection): a keyword's id, or the custom text
export const askedSelection = (selection) => {
    const text = nonEmpty(selection)
    return selectionKeyword(text)?.id ?? text
}

// The storage's selection properties for a selection (a keyword or custom text) and `within` ({ distance,
// wholeResidues } or null: the selection itself). With a distance a keyword is stored as custom text, which takes the
// keywords too (molstar/useSelections.js resolveSelectionQuery): in the panel only custom text has a distance. The
// descriptor of a distance-based selection goes with it (structure/stageDiff.js reprSelection draws it).
export const selectionProperties = (selection, within) => {
    const text = nonEmpty(selection)
    const keyword = selectionKeyword(text)
    if(within) {
        const base = keyword ? keyword.id : text
        const wholeRes = !!within.wholeResidues
        return { selection: CUSTOM, selectionText: base, distBased: true, distance: within.distance, wholeRes, distSelection: { distBased: true, base, distance: within.distance, wholeRes } }
    }
    if(keyword) return { selection: keyword, distBased: false, distSelection: '' }
    return { selection: CUSTOM, selectionText: text, distBased: false, distSelection: '' }
}

// a stored representation's selection and within, as the commands take them (describeTimeline.js describeRepresentation)
export const commandSelection = (properties) => {
    if(properties.selection.id !== 'custom') return { selection: properties.selection.id, within: null }
    const text = (properties.selectionText || '').trim()
    if(!text) return { selection: '*', within: null }
    return { selection: text, within: properties.distBased ? { distance: properties.distance, wholeResidues: !!properties.wholeRes } : null }
}

const sameSelection = (a, b) => {
    const atoms = (text) => selectionKeyword(text)?.id ?? text.trim()
    if(atoms(a.selection) !== atoms(b.selection)) return false
    if(!a.within || !b.within) return !a.within && !b.within
    return a.within.distance === b.within.distance && !!a.within.wholeResidues === !!b.within.wholeResidues
}

// the radius asked for a style, in the range of the panel's slider (globals.js style)
const checkedRadius = (style, radius) => {
    if(!style.radius) {
        const withRadius = STYLES.filter(id => styleEntry(id).radius).join(', ')
        throw new CommandError(`"radius": ${style.id} has none (only ${withRadius} have one).`)
    }
    const { min, max } = style.radius
    if(radius < min || radius > max) throw new CommandError(`"radius" of ${style.id} goes from ${min} to ${max} (got ${radius}).`)
    return radius
}

// colorScheme and color: color is the colour of the uniform scheme, and makes it uniform
const colorProperties = (input) => {
    if(input.color !== undefined && input.colorScheme !== undefined && input.colorScheme !== 'uniform') {
        throw new CommandError(`"color" is the colour of the uniform scheme: leave "colorScheme" out, or make it "uniform" (got "${input.colorScheme}").`)
    }
    const unavailable = input.colorScheme !== undefined && schemeUnavailable(input.colorScheme)
    if(unavailable) throw new CommandError(`"colorScheme": "${input.colorScheme}" does not suit this structure: ${unavailable.reason}.`)
    const properties = {}
    if(input.colorScheme !== undefined) properties.colorScheme = schemeEntry(input.colorScheme)
    if(input.color !== undefined) Object.assign(properties, { colorScheme: UNIFORM, color: input.color })
    return properties
}

// addRepresentation: the new representation's properties, on `defaults` (representationProperties.js
// newRepresentationProperties), and whether it is shown
export const addedRepresentation = (input, defaults) => {
    const style = styleEntry(input.style)
    const properties = { ...defaults, style, radius: style.radius ? style.radius.def : null }
    Object.assign(properties, selectionProperties(input.selection === undefined ? '*' : input.selection, input.within || null))
    if(input.radius !== undefined) properties.radius = checkedRadius(style, input.radius)
    Object.assign(properties, colorProperties(input))
    if(input.opacity !== undefined) properties.opacity = input.opacity
    if(input.interactions !== undefined) properties.showInteractions = input.interactions
    return { properties, visible: input.visible !== false }
}

// updateRepresentation: what changes on representation `item` (as stored: { properties, visible }), only what differs
// from what it has: the selection's properties (representations/useRepresentations.js changeSelectionRepresentation;
// null when its atoms stay) and the others (changeRepresentation). Nothing given is an error; given, but as it already
// is, is not.
export const updatedRepresentation = (input, item) => {
    if(!GIVEN.some(key => input[key] !== undefined)) throw new CommandError(`Nothing to change: give at least one of ${GIVEN.join(', ')}.`)
    const p = item.properties
    let selection = null
    if(input.selection !== undefined || input.within !== undefined) {
        const now = commandSelection(p)
        const asked = {
            selection: input.selection !== undefined ? input.selection : now.selection,
            within: input.within !== undefined ? input.within : now.within
        }
        if(!sameSelection(now, asked)) selection = selectionProperties(asked.selection, asked.within)
    }
    const changes = {}
    const style = input.style !== undefined ? styleEntry(input.style) : p.style
    if(style.id !== p.style.id) changes.style = style
    if(input.radius !== undefined) {
        const radius = checkedRadius(style, input.radius)
        // a new style starts at its default radius
        if(radius !== (changes.style ? style.radius.def : p.radius)) changes.radius = radius
    }
    const colors = colorProperties(input)
    if(colors.colorScheme && colors.colorScheme.id !== p.colorScheme.id) changes.colorScheme = colors.colorScheme
    if(colors.color !== undefined && colors.color !== p.color) changes.color = colors.color
    if(input.opacity !== undefined && input.opacity !== p.opacity) changes.opacity = input.opacity
    if(input.interactions !== undefined && input.interactions !== !!p.showInteractions) changes.showInteractions = input.interactions
    if(input.visible !== undefined && input.visible !== (item.visible !== false)) changes.visible = input.visible
    return { selection, changes }
}

// a representation as the messages name it: "representation 2 (id_9, 1-6:C within 5 Å in ball+stick)"
export const nameRepresentation = (item, number) => {
    const { selection, within } = commandSelection(item.properties)
    return `representation ${number} (${item.id}, ${selection}${within ? ` within ${within.distance} Å` : ''} in ${item.properties.style.id})`
}

const NAMED = /^\s*representation\s+(\d+)\s*$/i

// A representation of a clip (an item of commands/context.js timelineItems): its number in the clip (1 = the first, as
// describeTimeline numbers them), its id, or "representation 2". { item, number }
export const resolveRepresentation = (clip, ref) => {
    const list = clip.entry.list || []
    const named = typeof ref === 'string' ? ref.match(NAMED) : null
    const number = typeof ref === 'number' ? ref : (named ? Number(named[1]) : null)
    const index = number !== null ? number - 1 : list.findIndex(item => item.id === ref)
    if(index < 0 || index >= list.length) {
        const all = list.map((item, i) => nameRepresentation(item, i + 1)).join(', ')
        throw new CommandError(`Clip ${clip.number} has no representation ${JSON.stringify(ref)}. Its representations: ${all}.`)
    }
    return { item: list[index], number: index + 1 }
}
