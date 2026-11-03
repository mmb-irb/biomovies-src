// The ready-made templates (roadmap item 27): scripts of the editor's commands (src/templates/*.json, commands/
// scriptFormat.js) run on a new project right after its structure is loaded (templateRun.js), chosen in the templates
// window (ModalTemplates.vue) with a preview of each: a video of the template made on an example structure
// (src/templates/<id>.mp4, the export window's Preview), none until it is there. A new template: its script, its video
// and an entry here.
import structureScript from '@/templates/structure.json'
import trajectoryScript from '@/templates/trajectory.json'

const PREVIEWS = import.meta.glob('../../templates/*.mp4', { eager: true, query: '?url', import: 'default' })
const previewOf = (id) => PREVIEWS[`../../templates/${id}.mp4`] || null

// `skipNotes`: what the movie leaves out when commands needing a keyword are skipped ("needs", runner.js)
export const READY_TEMPLATES = [
    {
        id: 'structure',
        name: 'Structure',
        trajectory: false,
        summary: 'The whole structure turning under a title, a close-up of the ligands with the residues around them, the whole structure again and a fade out.',
        length: 'About 18 s (10 s without ligands)',
        madeOn: 'PDB 1HSG',
        notes: 'Proteins, DNA and RNA as cartoons by chain. Without ligands, the close-up is left out. The texts are placeholders to replace.',
        skipNotes: { ligand: 'The structure has no ligands: the close-up of the ligands was left out.' },
        script: structureScript,
        preview: previewOf('structure')
    },
    {
        id: 'trajectory',
        name: 'Structure and trajectory',
        trajectory: true,
        summary: 'A still overview under a title, the whole trajectory played while the camera turns, an ending played backwards and a fade out.',
        length: 'About 13 s',
        madeOn: 'MDposit MD-A00008',
        notes: 'The trajectory clip plays every frame in at most 5 s (a long trajectory skips frames). The texts are placeholders to replace.',
        skipNotes: {},
        script: trajectoryScript,
        preview: previewOf('trajectory')
    }
]

export const readyTemplate = (id) => READY_TEMPLATES.find(entry => entry.id === id) || null
