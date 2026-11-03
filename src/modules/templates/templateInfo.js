// What a template file holds (roadmap item 27: the templates window, ModalTemplates.vue, shows it before it is used),
// and what may not work on another structure: selections naming residues, chains or atoms; labels and measurements,
// which are on atoms; a trajectory of another length. Pure: checked in node.
import projectMigrations from '@/modules/structure/projectMigrations'
import { describeTimelineData } from '@/modules/commands/describeTimeline'
import { SELECTION_KEYWORDS } from '@/modules/commands/definitions'

const KEYWORDS = new Set(SELECTION_KEYWORDS.map(keyword => keyword.toLowerCase()))
// keywords only ("protein", "not water", "ligand, ion"): they fit any structure
const isGeneral = (text) => text.split(',').map(term => term.trim().replace(/^not\s+/i, '').toLowerCase()).every(term => KEYWORDS.has(term))

// { version, trajectory, frames (those it was made with), duration (s), clips, transitions, fades, descriptions,
// labels, measurements, specific: the selections that are not keywords only, as written }
export const templateFileInfo = (json) => {
    const { runMigrations } = projectMigrations()
    const data = describeTimelineData(runMigrations(JSON.parse(JSON.stringify(json))))
    const { clips, transitions, fades, frames } = data.structures[0]
    const specific = []
    let labels = 0
    let measurements = 0
    clips.forEach(clip => {
        clip.representations.forEach(item => {
            const text = String(item.selection)
            if(!isGeneral(text) && !specific.includes(text)) specific.push(text)
        })
        labels += clip.labels?.length || 0
        measurements += clip.measurements?.length || 0
    })
    return {
        version: json.version || null,
        trajectory: 'trajectory' in json,
        frames,
        duration: data.duration,
        clips: clips.length,
        transitions: transitions.length,
        fades: fades.length,
        descriptions: data.descriptions.length,
        labels,
        measurements,
        specific
    }
}
