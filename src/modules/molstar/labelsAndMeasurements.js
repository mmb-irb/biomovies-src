// The labels and measurements (distances, angles) of a clip, made, changed and removed: shared by the Alt-clicks on the
// stage (molstar/mouseObserver.js), the Labels and Measurements windows (LabelsList.vue, utils/useMeasurementEditor.js)
// and the editor's commands (commands/annotationCommands.js), so they all do the same. Each change reaches the storage,
// the copies in the clip's transitions and fades (structureStorage.js checkTransAnd*), and Mol*; saving and the undo
// step are the caller's. They live on the shared structure (molstar/useComponents.js), stored as single atoms
// ("145:A.SG/0", compactLociLabel) and drawn again from them when the project is reopened or a change undone
// (structure/commonRepresentations.js cloneAllMeasurements, cloneAllLabels). For the commands, the atoms of a selection
// too: the closest pair of two groups (a distance), the atom nearest a group's centre (a label).
import { Loci } from 'molstar/lib/mol-model/loci'
import { StructureElement, StructureProperties, StructureSelection, QueryContext } from 'molstar/lib/mol-model/structure'
import { OrderedSet } from 'molstar/lib/mol-data/int'
import { Vec3 } from 'molstar/lib/mol-math/linear-algebra'
import structureStorage from '@/modules/structure/structureStorage'
import vector3Utils from '@/modules/utils/vector3'
import useRepresentations from '@/modules/representations/useRepresentations'
import useMeasurements, { translateMeasurementProps, translateLabelProps } from '@/modules/molstar/useMeasurements'
import useEntityRefs from '@/modules/molstar/useEntityRefs'
import useSelections from '@/modules/molstar/useSelections'
import useStage from '@/modules/molstar/useStage'
import { getCurrentStructureRef } from '@/modules/molstar/useComponents'
import { calloutOffsetFor, lastCalloutOffsets } from '@/modules/molstar/calloutLabels'

// Sizes confirmed by the user's own manual testing against a real Molstar-rendered
// measurement/label (Phase 7e-iii follow-up) -- the original 5/5/20 defaults (a
// straight carry-over of NGL's own values, never itself visually verified against
// Molstar's differently-scaled text geometry) rendered distances/angles too large
// and labels too small.
export const DEFAULT_DISTANCE_PROPS = { labelSize: 2, color: '#000000', labelBackgroundColor: '#000000', labelBorderColor: '#000000' }
export const DEFAULT_ANGLE_PROPS = { labelSize: 2, color: '#5e826b', labelBackgroundColor: '#5e826b', labelBorderColor: '#5e826b' }
// `size` retuned again, 50 -> 100 (LabelsList.vue's own max raised 80 -> 200 to
// match) -- confirmed by the user's own manual testing that the earlier 50
// default looked small once scaleByRadius:false (translateLabelProps,
// useMeasurements.js) stopped amplifying it by the picked atom's own bounding-
// sphere radius; the ratio itself (LABEL_SIZE_SCALE) is unchanged, only this
// NGL-facing input value.
// `callout`: the text set apart from its atom, with a line (molstar/calloutLabels.js; roadmap item 24): new labels are
// callouts, those saved before 0.10.0 have none and stay 3D text at their atom.
// A callout places its text by itself just outside the structure (`placement` 'auto', with `turn` and `gap` once
// dragged), or where it was dragged ('fixed', `offset`).
export const DEFAULT_LABEL_PROPS = { text: 'LABEL', background: '#7d7d7d', size: 100, opaque: true, color: '#ffffff', callout: true, placement: 'auto' }

// Phase 7e-iii: reconstructs the same NGL-shaped `properties` object
// src/modules/structure/useMeasurements.js's own createDistance/createAngle would
// have produced -- structureStorage.js compatibility only, so getMeasurements()'s
// accessor keeps working when listing a Molstar-created measurement. Only
// atomPair/atomTriple, labelSize, color and labelBackgroundColor are read back to
// draw (commonRepresentations.js). `sele` entries are the compact
// `resnum:chain.atom/model` string of compactLociLabel below.
const buildDistanceProperties = (id, sele, props) => ({
    name: id,
    atomPair: [ [ sele[0], sele[1] ] ],
    labelSize: props.labelSize,
    labelColor: 0xffffff,
    color: props.color,
    labelBorder: true,
    labelBorderColor: props.labelBorderColor,
    labelBorderWidth: .3,
    labelBackground: true,
    labelBackgroundColor: props.labelBackgroundColor,
    labelBackgroundMargin: 2,
    labelBackgroundOpacity: .5,
    labelUnit: 'angstrom',
    labelAttachment: 'middle-right',
    linewidth: 10
})

const buildAngleProperties = (id, sele, props) => ({
    name: id,
    atomTriple: [ [ sele[0], sele[1], sele[2] ] ],
    labelSize: props.labelSize,
    labelColor: 0xffffff,
    color: props.color,
    labelBorder: true,
    labelBorderColor: props.labelBorderColor,
    labelBorderWidth: .3,
    labelBackground: true,
    labelBackgroundColor: props.labelBackgroundColor,
    labelBackgroundMargin: 2,
    labelBackgroundOpacity: .5,
    labelAttachment: 'middle-right',
    arcVisible: true,
    linewidth: 10
})

// An atom as stored: `resnum:chain.atomname/model` (and `@operator` on a structure with copies), the convention NGL's own mouseObserver.js used (the file's own,
// "author", residue number, chain and atom name). The model is always 0: the structure is one model, and for a
// trajectory `model_num` is the frame the atom was picked on, which made the selector match nothing on any other frame
// (useSelections.js createAtomSelectorQuery, which reads it back).
export const compactLociLabel = (loci) => {
    const loc = StructureElement.Loci.getFirstLocation(loci)
    if(!loc) return ''
    const resno = StructureProperties.residue.auth_seq_id(loc)
    const chain = StructureProperties.chain.auth_asym_id(loc)
    const atomName = StructureProperties.atom.auth_atom_id(loc)
    // on a structure with several copies of its unit (a biological assembly), the copy it is on (useSelections.js
    // parseAtomSelector): drawn again from the file, it stays on its atom, not midway between the copies
    const copies = loci.structure.units.some(unit => unit.invariantId === loc.unit.invariantId && unit.id !== loc.unit.id)
    return `${resno}:${chain}.${atomName}/0${copies ? `@${StructureProperties.unit.operator_name(loc)}` : ''}`
}

const sharedStructure = () => useStage().getStage()?.state?.data?.cells?.get(getCurrentStructureRef())?.obj?.data

// Picked atoms belong to the structure of the clip whose representation was clicked (each clip has its own model +
// structure, molstar/useComponents.js); measurements and labels live on the SHARED structure (Molstar's measurement
// manager ties them to the structure of their loci, and the redraw paths build them there), so the loci is remapped
// to it -- same atom, same indices. Done again right before creating (below): the shared structure is a new object
// after every frame change, and a distance/angle takes several clicks -- an atom picked before a frame update finished
// pointed to a structure no longer in the state tree, and Molstar's manager returned nothing ("Failed to create
// distance measurement").
export const toSharedStructure = (loci) => {
    const shared = sharedStructure()
    if(!shared || loci.structure === shared) return loci
    try {
        const remapped = StructureElement.Loci.remap(loci, shared)
        return StructureElement.Loci.isEmpty(remapped) ? loci : remapped
    } catch (e) {
        return loci
    }
}

// an atom to measure or label: { loci, label (as stored), center } (Loci.getCenter: the atom's position)
export const pickOf = (raw) => {
    const loci = toSharedStructure(raw)
    return { loci, label: compactLociLabel(loci), center: Loci.getCenter(loci) }
}

const xyz = (v) => ({ x: v[0], y: v[1], z: v[2] })

// a measurement's value at its atoms: a distance (Å, 2 decimals) or an angle (degrees, 1 decimal)
const valueOf = (picks) => {
    const { calculateDistance, calculateAngle } = vector3Utils()
    return picks.length === 2
        ? calculateDistance(xyz(picks[0].center), xyz(picks[1].center))
        : calculateAngle(xyz(picks[0].center), xyz(picks[1].center), xyz(picks[2].center))
}

// A distance (two picks) or an angle (three) in `clip` (its storage id), with its copies in the clip's transitions and
// fades; `style`: { labelSize, color } over the defaults (the color is the line's and the value's background). The clip
// keeps its measurements shown, the other clips' hidden. Resolves to { id, kind: 'dist' | 'angle', value }.
//
// Phase 7g-iii follow-up: found by the user's own manual testing -- a measurement/label added to a clip that already
// has an associated transition never showed up in that transition: checkTransAndInsertDist only does the storage
// bookkeeping, so the copies are drawn here from the new measurement's live node (cloneDistance / cloneAngle).
export const addMeasurementToClip = async (clip, picks, style = {}) => {
    const { addNewDistance, checkTransAndInsertDist, nextEntityId } = structureStorage()
    const { createDistance, createAngle, cloneDistance, cloneAngle } = useMeasurements()
    const { getRef } = useEntityRefs()
    const plugin = useStage().getStage()
    const kind = picks.length === 2 ? 'dist' : 'angle'
    const defaults = kind === 'dist' ? DEFAULT_DISTANCE_PROPS : DEFAULT_ANGLE_PROPS
    const color = style.color ?? defaults.color
    const props = { ...defaults, labelSize: style.labelSize ?? defaults.labelSize, color, labelBackgroundColor: color, labelBorderColor: color }
    const value = valueOf(picks)
    const id = `id_${nextEntityId()}`
    const loci = picks.map(pick => toSharedStructure(pick.loci))
    const labels = picks.map(pick => pick.label)
    const options = { labelParams: translateMeasurementProps(props, kind) }
    const properties = kind === 'dist' ? buildDistanceProperties(id, labels, props) : buildAngleProperties(id, labels, props)
    if(kind === 'dist') await createDistance(plugin, loci[0], loci[1], options, id)
    else await createAngle(plugin, loci[0], loci[1], loci[2], options, id)
    addNewDistance(clip, id, properties, kind, value)
    const trans = checkTransAndInsertDist(clip, properties, kind)
    const ref = getRef(id)
    if(ref) {
        for(const target of [trans.in, trans.out].filter(Boolean)) {
            if(kind === 'dist') await cloneDistance(plugin, ref, props, target.representation)
            else await cloneAngle(plugin, ref, props, target.representation)
        }
    }
    // the copies in the clip's transitions are drawn visible: only the clip on the stage keeps its measurements shown
    useRepresentations().setRepresentationsVisibility(clip, true)
    return { id, kind, value }
}

// A label at one pick in `clip`, with its copies in the clip's transitions and fades; `props`: { text, size, color,
// background, opaque, callout, offset } over the defaults. A callout's text goes away from the structure's middle as the
// stage shows it, unless `offset` says where. Resolves to its id.
export const addLabelToClip = async (clip, pick, props = {}) => {
    const { addStorageLabel, checkTransAndInsertLbl, nextEntityId } = structureStorage()
    const { createLabel, cloneLabel } = useMeasurements()
    const { getRef } = useEntityRefs()
    const plugin = useStage().getStage()
    const labelProps = { ...DEFAULT_LABEL_PROPS, ...props }
    if(labelProps.callout && !labelProps.offset) labelProps.offset = calloutOffsetFor(plugin, pick.center)
    const id = `id_${nextEntityId()}`
    await createLabel(plugin, toSharedStructure(pick.loci), { labelParams: translateLabelProps(labelProps) }, id)
    addStorageLabel({ name: id, repr: clip, selection: pick.label, props: { ...labelProps } })
    const trans = checkTransAndInsertLbl(clip, { name: id, props: labelProps })
    const ref = getRef(id)
    if(ref) {
        for(const target of [trans.in, trans.out].filter(Boolean)) {
            await cloneLabel(plugin, ref, labelProps, target.representation)
        }
    }
    // the copies in the clip's transitions are drawn visible: only the clip on the stage keeps its labels shown
    useRepresentations().setLabelsVisibility(clip, true)
    return id
}

// Mol* again for a label and its copies, from their properties as stored (written before: checkTransAndModifyLbl)
const drawLabelProps = async (ids) => {
    const { updateMeasurement } = useMeasurements()
    const { getRef } = useEntityRefs()
    const { getLabelById } = structureStorage()
    const plugin = useStage().getStage()
    for(const id of ids) {
        const ref = getRef(id)
        if(!ref) {
            console.warn(`No Molstar representation registered for label "${id}" yet -- skipping live update`)
            continue
        }
        await updateMeasurement(plugin, ref, translateLabelProps(getLabelById(id).props))
    }
}

// A label of `clip` changed: `changes` { text, size, color, background, opaque, callout, placement, offset, turn, gap,
// transitions } (any of them), in its copies too (transitions: whether it fades in the clip's transitions and fades,
// transitions/stillAnnotations.js). A callout made fixed without an offset stays where it was last drawn.
export const changeLabel = async (clip, id, changes) => {
    const { updateStorageLabel, checkTransAndModifyLbl } = structureStorage()
    if(changes.placement === 'fixed' && !changes.offset && lastCalloutOffsets.has(id)) changes = { ...changes, offset: lastCalloutOffsets.get(id) }
    let trans = {}
    for(const [prop, value] of Object.entries(changes)) {
        updateStorageLabel(clip, id, prop, value)
        trans = checkTransAndModifyLbl(clip, id, prop, value)
    }
    await drawLabelProps([id, trans.in, trans.out].filter(Boolean))
}

// A measurement of `clip` changed: `changes` { labelSize, color, transitions } (any of them; the color is the line's and
// the value's background; transitions: whether it fades in the clip's transitions and fades, stored only:
// transitions/stillAnnotations.js), in its copies too
export const changeMeasurement = async (clip, id, changes) => {
    const { updateDistance, checkTransAndModifyDist, getAllRepresentations } = structureStorage()
    // false: it does not fade; undefined (checked again): back to absent, the default
    if('transitions' in changes) updateDistance(clip, id, 'transitions', changes.transitions === false ? false : undefined)
    const kind = getAllRepresentations().find(entry => entry.id === clip)?.others?.find(item => item.id === id)?.kind || 'dist'
    const stored = {}
    if(changes.labelSize !== undefined) stored.labelSize = changes.labelSize
    if(changes.color !== undefined) Object.assign(stored, { labelBackgroundColor: changes.color, labelBorderColor: changes.color, color: changes.color })
    // nothing to draw again (only whether it fades)
    if(!Object.keys(stored).length) return
    let trans = {}
    for(const [prop, value] of Object.entries(stored)) {
        updateDistance(clip, id, prop, value)
        trans = checkTransAndModifyDist(clip, id, prop, value)
    }
    const { updateMeasurement } = useMeasurements()
    const { getRef } = useEntityRefs()
    const plugin = useStage().getStage()
    for(const target of [id, trans.in, trans.out].filter(Boolean)) {
        const ref = getRef(target)
        if(!ref) {
            console.warn(`No Molstar representation registered for measurement "${target}" yet -- skipping live update`)
            continue
        }
        await updateMeasurement(plugin, ref, translateMeasurementProps(stored, kind))
    }
}

// Mol*'s nodes of a label or measurement and its copies: the selection node over each (Molstar's measurement manager
// makes one per label or measurement) goes with it, as when a clip is removed (useRepresentations.js
// removeMolstarEntities)
const removeDrawn = async (ids) => {
    const { getRef, removeRef } = useEntityRefs()
    const plugin = useStage().getStage()
    for(const id of ids) {
        const ref = getRef(id)
        if(!ref) continue
        const parent = plugin.state.data.cells.get(ref)?.transform?.parent
        const update = plugin.build()
        update.delete(parent && parent !== plugin.state.data.root.ref ? parent : ref)
        await update.commit()
        removeRef(id)
    }
}

export const removeLabelFromClip = async (clip, id) => {
    const { removeStorageLabel, checkTransAndDelLbl } = structureStorage()
    removeStorageLabel(clip, id)
    const trans = checkTransAndDelLbl(clip, id)
    await removeDrawn([id, trans.in, trans.out].filter(Boolean))
}

export const removeMeasurementEverywhere = async (clip, id) => {
    const { removeMeasurementFromClip, checkTransAndDelDist } = structureStorage()
    removeMeasurementFromClip(clip, id)
    const trans = checkTransAndDelDist(clip, id)
    await removeDrawn([id, trans.in, trans.out].filter(Boolean))
}

// ---- atoms from a selection, for the commands

// The atoms of `selection` (the panel's: a keyword id or custom text; "145:A.SG" is one atom) on the shared structure:
// [{ unit, index, position, heavy }]. A selection that matches nothing throws a SelectionError naming it
// (useSelections.js checkSelection).
export const atomsOfSelection = (selection) => {
    const plugin = useStage().getStage()
    const structureRef = getCurrentStructureRef()
    const { checkSelection, resolveRepresentationSelection } = useSelections()
    checkSelection(plugin, structureRef, selection)
    const structure = sharedStructure()
    if(!structure) throw new Error('The structure is not loaded yet.')
    const loci = StructureSelection.toLociWithSourceUnits(resolveRepresentationSelection(selection).query(new QueryContext(structure)))
    const atoms = []
    const location = StructureElement.Location.create(structure)
    const p = Vec3()
    for(const { unit, indices } of loci.elements) {
        OrderedSet.forEach(indices, (index) => {
            const element = unit.elements[index]
            location.unit = unit
            location.element = element
            const symbol = StructureProperties.atom.type_symbol(location)
            unit.conformation.position(element, p)
            atoms.push({ unit, index, position: [p[0], p[1], p[2]], heavy: symbol !== 'H' && symbol !== 'D' })
        })
    }
    return atoms
}

// hydrogens only when there is nothing else
const heavyFirst = (atoms) => {
    const heavy = atoms.filter(atom => atom.heavy)
    return heavy.length ? heavy : atoms
}

// one atom as a pick (pickOf), on the shared structure
export const pickOfAtom = (atom) => pickOf(StructureElement.Loci(sharedStructure(), [{ unit: atom.unit, indices: OrderedSet.ofSingleton(atom.index) }]))

// the closest two atoms of two groups (heavy atoms first), not the same atom: [a, b], or null
export const closestPair = (groupA, groupB) => {
    const a = heavyFirst(groupA)
    const b = heavyFirst(groupB)
    let best = null
    let bestDistance = Infinity
    for(const atomA of a) {
        for(const atomB of b) {
            if(atomA.unit === atomB.unit && atomA.index === atomB.index) continue
            const d = Vec3.squaredDistance(atomA.position, atomB.position)
            if(d < bestDistance) {
                bestDistance = d
                best = [atomA, atomB]
            }
        }
    }
    return best
}

// the atom of a group nearest its centre (heavy atoms first)
export const centralAtom = (group) => {
    const atoms = heavyFirst(group)
    const centre = Vec3()
    for(const atom of atoms) Vec3.add(centre, centre, atom.position)
    Vec3.scale(centre, centre, 1 / atoms.length)
    let best = atoms[0]
    let bestDistance = Infinity
    for(const atom of atoms) {
        const d = Vec3.squaredDistance(atom.position, centre)
        if(d < bestDistance) {
            bestDistance = d
            best = atom
        }
    }
    return best
}

// How many atoms a stored atom ("145:A.SG/0") names on the shared structure: more than one when the structure is shown
// as an assembly with copies (the same chain names and residue numbers in each), and then a label or a measurement
// drawn again from it would sit between them
export const atomsNamedBy = (label) => {
    const { getLociForAtomSelector } = useSelections()
    try {
        return StructureElement.Loci.size(getLociForAtomSelector(useStage().getStage(), getCurrentStructureRef(), label))
    } catch (e) {
        return 0
    }
}
