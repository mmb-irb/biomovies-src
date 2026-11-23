// The editor's commands on a clip's labels and measurements (commands/definitions.js): addLabel, updateLabel,
// removeLabel, addMeasurement (a distance: two atoms; an angle: three), updateMeasurement and removeMeasurement. The
// clip changes as with the Alt-clicks on the stage and the Labels and Measurements windows
// (molstar/labelsAndMeasurements.js), its transitions and fades with it, on the stage: the cursor goes to the clip first
// (context.js showClip), so the atoms are where the clip shows them (a trajectory's frame). Where they go is a
// selection: one atom ("189:A.OD1"), or a group, of which a label takes the atom nearest its centre and a distance the
// closest pair of atoms of its two groups (heavy atoms first); the result says which atoms. They are saved as single
// atoms, so an atom whose name is there more than once (a biological assembly's copies) is refused. Every change is in
// the command's undo step (commands/runner.js).
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import { askedSelection } from '@/modules/commands/representationInput'
import { describeLabel, describeMeasurement } from '@/modules/commands/describeTimeline'
import { CommandError, requireProject, checkStructure, prepareEdit, resolveClip, showClip } from '@/modules/commands/context'

const settingsApi = structureSettings()
const storage = structureStorage()
const { pushToHistory } = structureHistory()

// loaded when first used, as the editor's Mol* modules (commands/context.js getMolstar)
let coresPromise = null
const getCores = () => coresPromise || (coresPromise = import('@/modules/molstar/labelsAndMeasurements'))

const done = (itemType, action, id) => {
    settingsApi.setSaved(false)
    pushToHistory('stage', { item_type: itemType, action, ...(id ? { item_name: id } : {}) })
}

const clipEntry = (clip) => storage.getAllRepresentations().find(entry => entry.id === clip.id)
const clipLabels = (clip) => (clipEntry(clip)?.labels || []).map((item, i) => describeLabel(item, i + 1))
const clipMeasurements = (clip) => (clipEntry(clip)?.others || []).map((item, i) => describeMeasurement(item, i + 1))

// a label or measurement of `clip`: its number in the clip (1 = the first) or its id
const resolveIn = (clip, ref, what, described) => {
    const found = typeof ref === 'number' ? described[ref - 1] : described.find(item => item.id === ref)
    if(!found) {
        const list = described.length ? described.map(item => `${item.number} (${item.id})`).join(', ') : 'none'
        throw new CommandError(`Clip ${clip.number} has no ${what} ${JSON.stringify(ref)}. Its ${what}s: ${list}.`)
    }
    return found
}

const shown = (stored) => stored.replace(/\/\d+$/, '')

// an atom as stored names exactly that atom (not one per copy of an assembly, nor none)
const checkNamesOne = (c, pick) => {
    const named = c.atomsNamedBy(pick.label)
    if(named === 1) return
    if(named > 1) {
        throw new CommandError(`The atom ${shown(pick.label)} is there ${named} times: the structure is shown as its biological assembly, whose copies share chain names and residue numbers, and a label or a measurement is saved as one atom. One copy can be labelled or measured only in a project of the structure as deposited.`)
    }
    throw new CommandError(`The atom ${shown(pick.label)} cannot be found again by its name (the file's atom names differ in this case): choose another atom.`)
}

// the atoms of a selection asked for (checked: one that matches nothing says so)
const atomsOf = (c, asked) => c.atomsOfSelection(askedSelection(asked))

const LABEL_CHANGES = { text: 'text', size: 'size', color: 'color', background: 'background', backgroundVisible: 'opaque', callout: 'callout', placement: 'placement', gap: 'gap', offset: 'offset' }
const labelChanges = (input) => {
    const changes = {}
    for(const [key, prop] of Object.entries(LABEL_CHANGES)) {
        if(input[key] !== undefined) changes[prop] = input[key]
    }
    // an offset is where a fixed callout's text goes
    if(changes.offset && changes.placement === undefined) changes.placement = 'fixed'
    if(changes.offset && changes.placement === 'auto') throw new CommandError('"offset" places a "fixed" callout; an "auto" one places itself ("gap": how far out of the structure).')
    if(changes.text !== undefined && !String(changes.text).trim()) throw new CommandError('"text" is empty: a label says something (to remove it, removeLabel).')
    // whether it fades in the clip's transitions and fades: stored only when it does not (false), absent by default
    if(input.transitions !== undefined) changes.transitions = input.transitions === false ? false : undefined
    return changes
}

export const ANNOTATION_HANDLERS = {

    addLabel: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const props = labelChanges(input)
        if(props.text === undefined) throw new CommandError('Give the label\'s "text".')
        await showClip(clip)
        const c = await getCores()
        const atoms = atomsOf(c, input.at)
        const atom = atoms.length === 1 ? atoms[0] : c.centralAtom(atoms)
        const pick = c.pickOfAtom(atom)
        checkNamesOne(c, pick)
        const id = await c.addLabelToClip(clip.id, pick, props)
        done('label', 'add', id)
        return {
            clip: clip.number,
            label: clipLabels(clip).find(item => item.id === id),
            ...(atoms.length > 1 ? { placed: `on ${shown(pick.label)}, the atom of "${input.at}" nearest its centre` } : {})
        }
    },

    updateLabel: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const label = resolveIn(clip, input.label, 'label', clipLabels(clip))
        const asked = labelChanges(input)
        const stored = clipEntry(clip).labels.find(item => item.id === label.id).properties
        const changes = Object.fromEntries(Object.entries(asked).filter(([prop, value]) => JSON.stringify(stored[prop]) !== JSON.stringify(value)))
        if(Object.keys(changes).length) {
            await showClip(clip)
            const c = await getCores()
            await c.changeLabel(clip.id, label.id, changes)
            done('label', 'modify')
        }
        return {
            clip: clip.number,
            label: clipLabels(clip).find(item => item.id === label.id),
            ...(Object.keys(changes).length ? {} : { unchanged: 'It already was as asked.' })
        }
    },

    removeLabel: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const label = resolveIn(clip, input.label, 'label', clipLabels(clip))
        await showClip(clip)
        const c = await getCores()
        await c.removeLabelFromClip(clip.id, label.id)
        done('label', 'remove')
        return { clip: clip.number, removed: `label ${label.number} (${label.id}, "${label.text}")`, labels: clipLabels(clip) }
    },

    addMeasurement: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        await showClip(clip)
        const c = await getCores()
        const groups = input.atoms.map(asked => atomsOf(c, asked))
        let atoms
        let chosen = null
        if(groups.length === 3) {
            const many = groups.findIndex(group => group.length > 1)
            if(many >= 0) throw new CommandError(`An angle takes three single atoms: "${input.atoms[many]}" matches ${groups[many].length} atoms. Give one atom, e.g. "25:A.CG".`)
            atoms = groups.map(group => group[0])
        } else if(groups.every(group => group.length === 1)) {
            atoms = groups.map(group => group[0])
            if(atoms[0].unit === atoms[1].unit && atoms[0].index === atoms[1].index) throw new CommandError(`"${input.atoms[0]}" and "${input.atoms[1]}" are the same atom.`)
        } else {
            atoms = c.closestPair(groups[0], groups[1])
            if(!atoms) throw new CommandError(`"${input.atoms[0]}" and "${input.atoms[1]}" have no two different atoms to measure.`)
            chosen = true
        }
        const picks = atoms.map(atom => c.pickOfAtom(atom))
        picks.forEach(pick => checkNamesOne(c, pick))
        const made = await c.addMeasurementToClip(clip.id, picks, { labelSize: input.size, color: input.color })
        if(input.transitions === false) await c.changeMeasurement(clip.id, made.id, { transitions: false })
        done(made.kind, 'add', made.id)
        const measurement = clipMeasurements(clip).find(item => item.id === made.id)
        return {
            clip: clip.number,
            measurement,
            ...(chosen ? { chosen: `the closest atoms of "${input.atoms[0]}" and "${input.atoms[1]}": ${picks.map(pick => shown(pick.label)).join(' and ')}` } : {})
        }
    },

    updateMeasurement: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const measurement = resolveIn(clip, input.measurement, 'measurement', clipMeasurements(clip))
        const changes = {}
        if(input.size !== undefined && input.size !== measurement.size) changes.labelSize = input.size
        if(input.color !== undefined && input.color.toLowerCase() !== String(measurement.color).toLowerCase()) changes.color = input.color
        if(input.transitions !== undefined && (input.transitions !== false) !== (measurement.transitions !== false)) changes.transitions = input.transitions === false ? false : undefined
        if(Object.keys(changes).length) {
            await showClip(clip)
            const c = await getCores()
            await c.changeMeasurement(clip.id, measurement.id, changes)
            done(measurement.kind === 'angle' ? 'angle' : 'dist', 'modify')
        }
        return {
            clip: clip.number,
            measurement: clipMeasurements(clip).find(item => item.id === measurement.id),
            ...(Object.keys(changes).length ? {} : { unchanged: 'It already was as asked.' })
        }
    },

    removeMeasurement: async (input) => {
        requireProject()
        checkStructure(input.structure)
        await prepareEdit()
        const clip = resolveClip(input.clip)
        const measurement = resolveIn(clip, input.measurement, 'measurement', clipMeasurements(clip))
        await showClip(clip)
        const c = await getCores()
        await c.removeMeasurementEverywhere(clip.id, measurement.id)
        done(measurement.kind === 'angle' ? 'angle' : 'dist', 'remove')
        return { clip: clip.number, removed: `measurement ${measurement.number} (${measurement.id}, the ${measurement.kind} ${measurement.atoms.join(' - ')})`, measurements: clipMeasurements(clip) }
    }

}
