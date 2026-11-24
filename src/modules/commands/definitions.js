// The editor's commands (roadmap item 9, phase 0): their names, what they do and the JSON schema of their input. The
// same definitions are the assistant's tools (phase 1: the Messages API's `tools`, name / description / input_schema)
// and the MCP adapter's (phase 3); the script runner checks every command against them (commands/validate.js). No
// imports: the main process and node load this file as it is.
//
// Conventions (the descriptions say them too):
// - times and durations in seconds, rounded to the timeline's step of 0.04 s (25 frames per second);
// - a clip is named by its number in time order (1 = the first) or by its id ("id_7", which every command that makes
//   one returns); a representation by its number in its clip or its id; a description by its number in time order or
//   its id; any item (setDuration, removeItem) by its id or as "clip 2", "transition 1", "fade 1", "description 3";
// - `structure`, optional on every command that acts on one, is the structure's name (describeTimeline). A project has
//   one structure for now; with several (roadmap item 8) the argument becomes meaningful and scripts written now keep
//   working;
// - selections are those of the representation panel: a keyword or custom text (SELECTION below);
// - every object lists its properties (additionalProperties: false), as the API's strict tool use needs. Numeric bounds
//   and patterns are checked by commands/validate.js; strict tool use does not take them (phase 1 leaves them out of
//   what it sends).

// the keywords of the representation panel's selection list (molstar/useSelections.js KEYWORD_TO_QUERY)
export const SELECTION_KEYWORDS = ['*', 'protein', 'nucleic', 'ligand', 'ion', 'lipid', 'water', 'sugar', 'polymer', 'backbone', 'sidechain', 'sidechainAttached', 'helix', 'sheet', 'ring']

// what a command of a script can need (its "needs", commands/scriptFormat.js; roadmap item 27, the templates): a keyword
// that must match some atoms of the structure, or the command is skipped
export const NEEDS = SELECTION_KEYWORDS.filter(keyword => keyword !== '*')
// the panel's styles drawn by Mol* (molstar/drawRepresentation.js), and their Radius slider (globals.js style)
export const STYLES = ['cartoon', 'ball+stick', 'licorice', 'spacefill', 'surface', 'backbone', 'line']
// the panel's colour schemes drawn by Mol* (molstar/useRepresentations.js COLOR_SCHEME_BY_ID)
export const COLOR_SCHEMES = ['sstruc', 'chainid', 'chainindex', 'element', 'resname', 'residueindex', 'hydrophobicity', 'bfactor', 'plddt', 'atomindex', 'modelindex', 'uniform']
// descriptions (globals.js captions, captions/captionEffects.js)
export const FONTS = ['Arial', 'Figtree', 'Anton', 'Caveat', 'Merriweather', 'Quicksand']
export const POSITIONS = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br']
export const APPEAR_EFFECTS = ['fade', 'slide-left', 'slide-right', 'slide-top', 'slide-bottom', 'grow', 'typewriter', 'highlight']
export const DISAPPEAR_EFFECTS = ['fade', 'slide-left', 'slide-right', 'slide-top', 'slide-bottom', 'shrink']
// how a description that changes between its keyframes goes from one to the other (captions/captionAnimation.js)
export const EASINGS = ['linear', 'ease-in', 'ease-out', 'ease-in-out']

const STRUCTURE = {
    type: 'string',
    description: 'The structure to act on, by its name (as describeTimeline gives it). Optional: a project has a single structure for now.'
}
const ref = (description) => ({ anyOf: [{ type: 'integer', minimum: 1 }, { type: 'string' }], description })
const CLIP = ref('A clip: its number in time order (1 = the first) or its id.')
const SELECTION = {
    type: 'string',
    description: 'Atoms, as in the representation panel: a keyword (* all atoms, protein, nucleic, ligand, ion, lipid (membrane lipids), water, sugar, polymer, backbone, sidechain, sidechainAttached, helix, sheet, ring) or custom text: a residue "10" (negative "-5", with an insertion code "52A:H"), a range "10-20" ("-7--6"), a chain ":A", residues in a chain "10-20:A", one atom "10:A.CA", a keyword in one chain "water:A" / "ligand:B", several separated by commas (keywords too: "ligand, 25:A"), "not " in front to invert. Residue numbers and chain names are the file\'s; describeStructure gives ready selections (chains, ligands).'
}
const COLOR = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }
// a label's look (molstar/labelsAndMeasurements.js DEFAULT_LABEL_PROPS: white on grey, size 100)
const LABEL_PROPERTIES = {
    text: { type: 'string', description: 'What it says: short, e.g. "Asp25", "Cys145".' },
    size: { type: 'number', minimum: 10, maximum: 200, description: 'Its size, 10 to 200 (100 by default). A callout keeps its size on the picture (100: about 1/40 of its height); a 3D label scales with the zoom, as the atoms do.' },
    color: { ...COLOR, description: 'Its text colour, "#rrggbb" (white by default).' },
    background: { ...COLOR, description: 'Its background colour (grey by default).' },
    backgroundVisible: { type: 'boolean', description: 'Whether the background is drawn (true by default).' },
    callout: { type: 'boolean', description: 'true (the default for a new label): a callout, its text set apart from the atom, with a line from a ring on the atom; it travels with the atom as the structure turns. false: the text in 3D at the atom.' },
    placement: { type: 'string', enum: ['auto', 'fixed'], description: 'Where a callout\'s text goes. "auto" (the default): by itself, just outside the structure as the picture shows it, on the side of its atom, as the structure turns. "fixed": at "offset" from its atom.' },
    gap: { type: 'number', minimum: 0, maximum: 0.5, description: 'An "auto" callout: how far outside the structure its text goes, in heights of the picture (0.03 by default).' },
    transitions: { type: 'boolean', description: 'Whether it fades in and out with its clip in the transitions and fades next to it (true, the default). false: it shows only while its clip does, appearing when the clip starts and going when it ends, with no fade.' },
    offset: {
        type: 'object',
        additionalProperties: false,
        properties: {
            x: { type: 'number', minimum: -1, maximum: 1, description: 'To the right (negative: to the left).' },
            y: { type: 'number', minimum: -1, maximum: 1, description: 'Down (negative: up).' }
        },
        required: ['x', 'y'],
        description: 'A "fixed" callout\'s text, from its atom, in heights of the picture (e.g. {"x": 0.1, "y": -0.1}: up and to the right); giving it makes the callout "fixed". Put it where it covers nothing the clip shows.'
    }
}
// a measurement's look (molstar/labelsAndMeasurements.js DEFAULT_DISTANCE_PROPS, DEFAULT_ANGLE_PROPS)
const MEASUREMENT_PROPERTIES = {
    size: { type: 'number', minimum: 0, maximum: 10, description: 'The size of its value, 0 to 10 (2 by default; 0: the line without its value).' },
    color: { ...COLOR, description: 'Its colour, "#rrggbb": the line and the background of its value, white text (black by default for a distance, which a dark background hides; green-grey for an angle).' },
    transitions: { type: 'boolean', description: 'Whether it fades in and out with its clip in the transitions and fades next to it (true, the default). false: it shows only while its clip does, appearing when the clip starts and going when it ends, with no fade.' }
}
const KEYFRAME = {
    type: 'string',
    enum: ['start', 'end', 'both'],
    description: 'Which camera of the clip: at its first keyframe ("start"), at its last ("end") or both. During the clip the camera moves from the first to the last.'
}

// what a representation can be given (addRepresentation, updateRepresentation)
const REPRESENTATION_PROPERTIES = {
    selection: SELECTION,
    within: {
        type: 'object',
        additionalProperties: false,
        properties: {
            distance: { type: 'number', minimum: 1, maximum: 50, description: 'In Ångströms.' },
            wholeResidues: { type: 'boolean', description: 'Whole residues instead of single atoms (false by default).' }
        },
        required: ['distance'],
        description: 'Instead of the selection itself, the atoms within this distance of it, the selection excluded: the pocket around a ligand, the residues near a site.'
    },
    style: {
        type: 'string',
        enum: STYLES,
        description: 'cartoon (secondary structure of proteins and nucleic acids), ball+stick (atoms and bonds), licorice (bonds as smooth tubes, atoms the same size), spacefill (atoms as spheres), surface (molecular surface), backbone (a trace through the backbone), line (bonds as lines).'
    },
    colorScheme: {
        type: 'string',
        enum: COLOR_SCHEMES,
        description: 'sstruc: secondary structure; chainid: by chain name; chainindex: by chain; element: by element (grey carbons); resname: by residue name; residueindex: a rainbow along the sequence; hydrophobicity; bfactor: B-factor (uncertainty); plddt: AlphaFold confidence (very high dark blue, confident light blue, low yellow, very low orange), for predicted structures (pLDDT in the file or in the B-factor column), not experimental ones (describeStructure says when it is not available); atomindex; modelindex; uniform: one colour (see color).'
    },
    color: { ...COLOR, description: 'One colour for the whole representation ("#rrggbb"); the colour scheme becomes uniform.' },
    opacity: { type: 'number', minimum: 0, maximum: 1, description: 'From 0 (invisible) to 1 (opaque).' },
    radius: {
        type: 'number',
        description: 'The panel\'s Radius: backbone 1-10 (4 by default), ball+stick 1-6 (3), cartoon 1-10 (4), spacefill 10-30 (15). line and surface have none.'
    },
    visible: { type: 'boolean', description: 'Shown on the stage (true by default).' },
    interactions: {
        type: 'boolean',
        description: 'Shows the non-covalent interactions of these atoms (hydrogen bonds, salt bridges, pi-stacking, ...) as dashed lines, with the residues involved in ball+stick.'
    }
}

// what a description can be given (addDescription, updateDescription)
const DESCRIPTION_PROPERTIES = {
    text: { type: 'string', description: 'The text shown on the stage.' },
    position: {
        type: 'string',
        enum: POSITIONS,
        description: 'Where on the frame: tl top left, tc top centre, tr top right, ml, mc, mr (middle), bl, bc, br (bottom). bc by default.'
    },
    size: { type: 'number', minimum: 20, maximum: 80, description: 'Font size (50 by default).' },
    font: { type: 'string', enum: FONTS, description: 'Arial by default.' },
    color: { ...COLOR, description: 'Text colour, "#rrggbb" (white by default).' },
    background: { ...COLOR, description: 'Background colour, "#rrggbb" (black by default, drawn at 60 % opacity).' },
    backgroundVisible: { type: 'boolean', description: 'Whether the background is drawn (true by default).' },
    opacity: { type: 'number', minimum: 0, maximum: 1, description: 'Of the whole description (1 by default).' },
    appear: {
        type: 'string',
        enum: APPEAR_EFFECTS,
        description: 'How it appears, over fadeIn seconds: fade, slide-left / -right / -top / -bottom (from that side), grow, typewriter, highlight (the background sweeps in; needs a visible background).'
    },
    fadeIn: { type: 'number', minimum: 0, description: 'Seconds the appear effect takes (0 by default: it is there at once).' },
    disappear: {
        type: 'string',
        enum: DISAPPEAR_EFFECTS,
        description: 'How it disappears, over fadeOut seconds: fade, slide-left / -right / -top / -bottom (to that side), shrink.'
    },
    fadeOut: { type: 'number', minimum: 0, description: 'Seconds the disappear effect takes (0 by default).' },
    atLastKeyframe: {
        type: 'object',
        additionalProperties: false,
        properties: {
            position: { type: 'string', enum: POSITIONS },
            size: { type: 'number', minimum: 20, maximum: 80 },
            opacity: { type: 'number', minimum: 0, maximum: 1 }
        },
        description: 'Makes the description change along its time: its place, size and opacity at its last keyframe, which it goes to from those at its first (position, size, opacity), eased by easing. E.g. a title that goes from the centre to the top while it shrinks. What is not given stays as it is (as at the first keyframe, for a description that did not change).'
    },
    easing: {
        type: 'string',
        enum: EASINGS,
        description: 'How a description that changes (atLastKeyframe) speeds up and slows down: linear, ease-in (starts slowly), ease-out (ends slowly), ease-in-out (both; the default).'
    }
}

export const COMMANDS = [
    {
        name: 'createProject',
        description: 'Starts a new project from a structure: a code downloaded from the PDB ("1CRN"), the AlphaFold DB ("AF-P69905-F1") or a UniProt accession ("P69905"); an MDposit simulation, with its trajectory; or a file on this computer, with an optional trajectory. Give exactly one of code, mdposit or file. The structure is shown as deposited, or as its biological assembly with assembly: true (describeEntry tells whether they differ). Only from the start screen: a project open in the editor has to be closed first. The project starts with one clip of 1 s showing every atom in ball+stick; the command ends when the editor has it open. Returns the structure\'s name, how it is shown, its frames (with a trajectory) and the first clip.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                code: { type: 'string', description: 'A PDB ID, an AlphaFold DB ID or a UniProt accession.' },
                mdposit: {
                    type: 'object',
                    additionalProperties: false,
                    properties: {
                        accession: { type: 'string', description: 'E.g. "MD-A00001".' },
                        replica: { type: 'integer', minimum: 1, description: 'Which replica (1 by default).' },
                        frames: { type: 'string', description: '1-based frames: ranges "1-100", steps "1:5000:25", several separated by commas. By default all frames, or about 200 evenly spaced for longer simulations.' },
                        atoms: { type: 'string', description: 'An NGL selection of the atoms to download, e.g. "protein and not hydrogen" (all by default). One that matches no atoms is an error (MDposit would give the whole system).' }
                    },
                    required: ['accession']
                },
                file: { type: 'string', description: 'A structure file on this computer (.pdb, .cif, .mmcif, .mcif); relative to the script\'s folder when it is not absolute.' },
                trajectory: { type: 'string', description: 'With file: a trajectory of that structure (.xtc, .dcd, .nc, .netcdf).' },
                assembly: { type: 'boolean', description: 'With code or file (no trajectory): show the biological assembly (the first one the file defines) instead of the structure as deposited (the default). An assembly may hold several copies of a chain, with the same chain names and residue numbers: a selection then takes every copy.' }
            }
        }
    },
    {
        name: 'describeEntry',
        description: 'Before createProject with a PDB code: what the entry holds, chain by chain, as deposited and as its biological assembly (the first one the file defines), and whether they differ. E.g. 6LU7: one protease with its inhibitor as deposited, two of each as its assembly (the same chain names: a selection takes both); 1AKE: two copies (chains A and B) as deposited, one as its assembly; 1HSG: the same. Downloads the entry once (createProject then uses that download). Changes nothing; with or without a project open.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: { code: { type: 'string', description: 'A PDB ID, e.g. "6LU7".' } },
            required: ['code']
        }
    },
    {
        name: 'describeStructure',
        description: 'Describes the structure of the open project: its title, size, chains (with what they are and their residue numbers), ligands, ions, water, secondary structure, how many atoms each selection keyword matches, and the trajectory\'s frames. Each chain and ligand comes with a selection to use in the other commands. A coarse-grained model is said so (coarseGrained), with what can draw it. Call it before choosing what to show.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: { structure: STRUCTURE }
        }
    },
    {
        name: 'describeTimeline',
        description: 'Describes the movie as it is: its length, its clips in time order (number, id, start, end, representations, how the camera turns and zooms, trajectory), the transitions and fades between them, the descriptions (texts) and the scene settings. Ids and numbers are those the other commands take.',
        input_schema: { type: 'object', additionalProperties: false, properties: {} }
    },
    {
        name: 'addClip',
        description: 'Adds a clip after a given clip (by default after the last one) or before one, one step (0.04 s) from it, beyond its fade if it has one; not between two clips joined by a transition. A new clip shows every atom in ball+stick; a copy (copy: true) has the representations, labels, measurements and trajectory settings of the clip it is placed next to. Its camera is where that clip ends (after) or starts (before), at both its keyframes. Everything after it moves later, descriptions included. Returns its id, number, start and end.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                after: { ...CLIP, description: 'The clip to place it after (by default the last one).' },
                before: { ...CLIP, description: 'Or the clip to place it before.' },
                duration: { type: 'number', minimum: 0.2, description: 'Seconds (by default as long as the clip it is placed next to).' },
                copy: { type: 'boolean', description: 'A copy of the clip it is placed next to (false by default).' }
            }
        }
    },
    {
        name: 'addTransition',
        description: 'Adds a transition from a clip to the next one: the first clip\'s representations fade into the second\'s while the camera moves from where the first ends to where the second starts. Neither may have a fade on that side. The second clip and everything after it move so that the transition has its length. Returns its id, start and end.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                from: { ...CLIP, description: 'The clip it starts from; it goes to the next clip.' },
                duration: { type: 'number', minimum: 0.36, description: 'Seconds (1 by default).' }
            },
            required: ['from']
        }
    },
    {
        name: 'addFade',
        description: 'Adds a fade in before a clip (from an empty stage) or a fade out after it (to an empty stage), on a side with no transition. The camera holds the clip\'s first (or last) view meanwhile. When there is no room for it, everything after it moves later. Returns its id, start and end.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                side: { type: 'string', enum: ['in', 'out'], description: 'in: before the clip; out: after it.' },
                duration: { type: 'number', minimum: 0.36, description: 'Seconds (0.4 by default).' }
            },
            required: ['clip', 'side']
        }
    },
    {
        name: 'setDuration',
        description: 'Changes how long a clip, transition or fade lasts: its end moves, and everything after it moves later (longer) or earlier (shorter), descriptions included (one that would be left shorter than 0.08 s goes). For a description, only its own end moves, at most to one step before the next description.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                item: ref('The item: its id, or "clip 2", "transition 1", "fade 1", "description 3" (numbers in time order); a bare number is a clip.'),
                duration: { type: 'number', minimum: 0.08, description: 'Seconds.' }
            },
            required: ['item', 'duration']
        }
    },
    {
        name: 'removeItem',
        description: 'Removes a clip (with its transitions and fades), a transition or a fade, and everything after it moves earlier to close the gap, descriptions included (those shown only in the time removed go). Or removes a description, which leaves its time empty. The last clip cannot be removed.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                item: ref('The item: its id, or "clip 2", "transition 1", "fade 1", "description 3" (numbers in time order); a bare number is a clip.')
            },
            required: ['item']
        }
    },
    {
        name: 'addRepresentation',
        description: 'Adds a representation to a clip: some atoms in a style and colour. A clip shows all of its representations at once (e.g. the protein in cartoon and a ligand in ball+stick). By default: all atoms, coloured by secondary structure (sstruc), opaque, with the style\'s default radius, shown. The transition or fade on each side of the clip gets it too. A selection that matches no atoms is an error. Returns it as describeTimeline gives it (its number in the clip and its id) and how many atoms it shows.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                ...REPRESENTATION_PROPERTIES,
                selection: { ...SELECTION, description: `${SELECTION.description} All atoms by default.` }
            },
            required: ['clip', 'style']
        }
    },
    {
        name: 'updateRepresentation',
        description: 'Changes a representation of a clip: only what is given changes, in the clip and in the transition or fade on each side of it. A new style starts at its default radius (unless radius is given); color makes the colour scheme uniform; selection and within change separately (a new selection keeps the representation\'s within). A selection that matches no atoms is an error, and then nothing changes. Returns the representation as it is now, and how many atoms it shows when its selection changed.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                representation: ref('A representation of the clip: its number in the clip (1 = the first) or its id.'),
                ...REPRESENTATION_PROPERTIES,
                within: {
                    anyOf: [REPRESENTATION_PROPERTIES.within, { type: 'null' }],
                    description: `${REPRESENTATION_PROPERTIES.within.description} null makes it the selection itself again.`
                }
            },
            required: ['clip', 'representation']
        }
    },
    {
        name: 'removeRepresentation',
        description: 'Removes a representation from a clip, and from the transition or fade on each side of it. A clip keeps at least one. The representations after it are renumbered: returns those left.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                representation: ref('A representation of the clip: its number in the clip (1 = the first) or its id.')
            },
            required: ['clip', 'representation']
        }
    },
    {
        name: 'addLabel',
        description: 'Adds a label (a short text naming an atom: by default a callout, set apart from it with a line; or 3D text at it) to a clip, and to the transition or fade on each side of it, where it fades with the clip. "at": one atom ("25:A.CG"), or a residue, ligand or any selection, whose atom nearest its centre takes it (the result says which). Shown while the clip is on screen. Returns the label with its number in the clip.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                at: { ...SELECTION, description: `Where the label goes: one atom ("25:A.CG") or a group. ${SELECTION.description}` },
                ...LABEL_PROPERTIES
            },
            required: ['clip', 'at', 'text']
        }
    },
    {
        name: 'updateLabel',
        description: 'Changes a label of a clip (and its copies in the transitions next to it): its text, size, colours. To move it, remove it and add another. Returns the label.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                label: ref('A label of the clip: its number in the clip (1 = the first) or its id.'),
                ...LABEL_PROPERTIES
            },
            required: ['clip', 'label']
        }
    },
    {
        name: 'removeLabel',
        description: 'Removes a label from a clip, and from the transitions next to it. The labels after it are renumbered: returns those left.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                label: ref('A label of the clip: its number in the clip (1 = the first) or its id.')
            },
            required: ['clip', 'label']
        }
    },
    {
        name: 'addMeasurement',
        description: 'Adds a measurement to a clip, and to the transition or fade on each side of it, where it fades with the clip: a distance (two atoms: a dashed line with its length in Å) or an angle (three atoms, the vertex second: an arc with its degrees). A distance between two groups (a ligand and a residue: "902:B" and "25:A") takes their closest pair of atoms, hydrogens only when there is nothing else (the result says which); an angle takes three single atoms. The value is Mol*\'s, live: on a trajectory it follows the frame. Returns the measurement with its number in the clip.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                atoms: {
                    type: 'array',
                    minItems: 2,
                    maxItems: 3,
                    items: { ...SELECTION, description: `One atom ("25:A.OD1") or, for a distance, a group. ${SELECTION.description}` },
                    description: 'Two (a distance) or three (an angle, the vertex second).'
                },
                ...MEASUREMENT_PROPERTIES
            },
            required: ['clip', 'atoms']
        }
    },
    {
        name: 'updateMeasurement',
        description: 'Changes a measurement of a clip (and its copies in the transitions next to it): the size of its value, its colour. Returns the measurement.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                measurement: ref('A measurement of the clip: its number in the clip (1 = the first) or its id.'),
                ...MEASUREMENT_PROPERTIES
            },
            required: ['clip', 'measurement']
        }
    },
    {
        name: 'removeMeasurement',
        description: 'Removes a measurement (a distance or an angle) from a clip, and from the transitions next to it. The measurements after it are renumbered: returns those left.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                measurement: ref('A measurement of the clip: its number in the clip (1 = the first) or its id.')
            },
            required: ['clip', 'measurement']
        }
    },
    {
        name: 'frameSelection',
        description: 'Points a clip\'s camera at some atoms and brings it to the distance that fits them in the frame, keeping the direction it looks from. With keyframe "end" only, the camera travels to them during the clip. On a trajectory, each keyframe frames the atoms where they are in the frame it shows. A selection that matches no atoms is an error. Returns how many atoms it framed, the radius of the sphere around them (Å) and how the clip\'s camera now moves (as describeTimeline).',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                selection: { ...SELECTION, description: `${SELECTION.description} All atoms by default.` },
                keyframe: { ...KEYFRAME, description: `${KEYFRAME.description} Both by default.` },
                margin: { type: 'number', minimum: 0, description: 'Ångströms of room around the atoms (4 by default).' }
            },
            required: ['clip']
        }
    },
    {
        name: 'orbit',
        description: 'Turns a clip\'s camera around the point it looks at, about an axis of the view: "vertical" takes it left or right, "horizontal" over or under, "view" rolls the picture. Turning the last keyframe makes the camera orbit during the clip; turning both changes the view of the whole clip. Between its first and last keyframe a clip turns less than 180 degrees (the camera takes the shortest way): an orbit that would make it turn more is an error, and a longer one needs several clips (e.g. copies of the clip, each turning on). Returns how the clip\'s camera now moves (as describeTimeline).',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                degrees: { type: 'number', minimum: -179, maximum: 179, description: 'Positive: the camera goes to the right (vertical) or down (horizontal), so the molecule seems to turn the other way; with "view" the picture turns clockwise.' },
                axis: { type: 'string', enum: ['vertical', 'horizontal', 'view'], description: 'vertical by default.' },
                keyframe: { ...KEYFRAME, description: `${KEYFRAME.description} The last ("end") by default.` }
            },
            required: ['clip', 'degrees']
        }
    },
    {
        name: 'zoom',
        description: 'Brings a clip\'s camera closer (factor above 1) or further (below 1) from the point it looks at. Zooming the last keyframe makes the camera zoom during the clip. Returns how the clip\'s camera now moves (as describeTimeline).',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                factor: { type: 'number', minimum: 0.05, maximum: 20, description: '2: twice as close; 0.5: twice as far.' },
                keyframe: { ...KEYFRAME, description: `${KEYFRAME.description} The last ("end") by default.` }
            },
            required: ['clip', 'factor']
        }
    },
    {
        name: 'addDescription',
        description: 'Adds a description: a text over the movie, shown while a clip is (clip) or from a start time for a duration (start, duration). Descriptions do not overlap each other, and are 0.04 s apart at least: a time taken by another one is an error. By default: white Arial text of size 50 on a black background, at the bottom centre, there at once. An appear (disappear) effect given without fadeIn (fadeOut) takes 0.5 s; fadeIn and fadeOut together fit in its length. Returns it as describeTimeline gives it (its number in time order, its id, start and end).',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                clip: { ...CLIP, description: 'Shown while this clip is (instead of start and duration).' },
                start: { type: 'number', minimum: 0, description: 'Seconds from the beginning of the movie.' },
                duration: { type: 'number', minimum: 0.08, description: 'Seconds (1 by default).' },
                ...DESCRIPTION_PROPERTIES
            },
            required: ['text']
        }
    },
    {
        name: 'updateDescription',
        description: 'Changes a description: only what is given changes (its time: setDuration; removing it: removeItem). A new position puts it on that place of the frame, dropping where it was dragged to. On a description that changes between its keyframes (atLastKeyframe, as describeTimeline gives it), position, size and opacity are those of its first keyframe. Returns it as it is now.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                description: ref('A description: its number in time order (1 = the first) or its id.'),
                ...DESCRIPTION_PROPERTIES,
                atLastKeyframe: {
                    anyOf: [DESCRIPTION_PROPERTIES.atLastKeyframe, { type: 'null' }],
                    description: `${DESCRIPTION_PROPERTIES.atLastKeyframe.description} null: it stays as at its first keyframe all along again.`
                }
            },
            required: ['description']
        }
    },
    {
        name: 'setTrajectory',
        description: 'How a clip plays the trajectory (projects with a trajectory only): from the first to the last frame of its range, step frames every timeout timeline steps. A clip shorter than that ends before the last frame, a longer one stays on it at the end ("playback" in the result says which); with fit, the clip gets the length that plays its range exactly (everything after it moves). Only what is given changes. The result also names the transitions next to the clip in which the trajectory changes speed, with the ranges that would keep it.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                structure: STRUCTURE,
                clip: CLIP,
                play: { type: 'boolean', description: 'Whether the clip plays the trajectory (false, as a new clip: it shows the first frame of its range all along).' },
                range: {
                    type: 'array',
                    items: { type: 'integer', minimum: 1 },
                    minItems: 2,
                    maxItems: 2,
                    description: '[first, last] frame, 1-based, the first not after the last (all frames on a new clip); reverse plays it backwards.'
                },
                step: { type: 'integer', minimum: 1, maximum: 500, description: 'Frames advanced at each step (1 on a new clip).' },
                timeout: { type: 'integer', minimum: 1, maximum: 500, description: 'Timeline steps (0.04 s) between steps (1 on a new clip): it plays 25 x step / timeout frames per second.' },
                reverse: { type: 'boolean', description: 'Plays the range from its last frame to its first.' },
                smooth: { type: 'boolean', description: 'Smooth between frames (false by default): when the clip shows a frame for several movie frames (timeout above 1, or a long clip for few frames), the atoms move between one frame and the next instead of holding, then jumping. In straight lines: best with frames close in time, and with molecules made whole across periodic boundaries.' },
                fit: { type: 'boolean', description: 'Gives the clip the length that plays its range exactly, longer or shorter (everything after it moves, as with setDuration). The clip must play its trajectory.' },
                maxDuration: { type: 'number', minimum: 0.08, description: 'Seconds: sets the step, the smallest that plays the range in at most this long (instead of giving step; with fit, the clip gets that length). For a movie that works on trajectories of any length.' }
            },
            required: ['clip']
        }
    },
    {
        name: 'setScene',
        description: 'Changes the settings of the whole movie: the background colour, a perspective or orthographic camera, ambient occlusion (soft shadows in crevices). Only what is given changes.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                background: { ...COLOR, description: '"#rrggbb" (#f1f1f1 on a new project).' },
                camera: { type: 'string', enum: ['perspective', 'orthographic'] },
                ambientOcclusion: { type: 'boolean' }
            }
        }
    },
    {
        name: 'screenshot',
        description: 'A picture of the movie at a time, as the video will show it (descriptions included): to look at a moment closely (previewMovie shows the whole movie). The cursor goes to that time. Returns the picture (PNG), what is on the timeline then (a clip, a transition or a fade, and the descriptions), and with focus how that selection sits in the picture (see previewMovie); a script saves it next to it, as <script>.screenshot-<n>.png (n: the command\'s number), the console shows it.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                time: { type: 'number', minimum: 0, description: 'Seconds from the beginning of the movie.' },
                width: { type: 'integer', minimum: 160, maximum: 1920, description: 'Pixels (640 by default); 16:9.' },
                focus: { ...SELECTION, description: `What the picture is about, to measure in it. ${SELECTION.description}` }
            },
            required: ['time']
        }
    },
    {
        name: 'previewMovie',
        description: 'The whole movie in one picture, to check it after building or changing it: its key moments as small numbered frames in a grid, each with its time and what it shows, as the video shows them (descriptions included). By default each clip at its start, middle and end (fewer when there are many clips) and the middle of each transition, at most 12. With focus (what each clip is about), biomovies measures that selection in each frame of the clip: how much of it is in the frame (inFrame), its height and width (fractions of the frame), its centre (0 to 1 from the top left), and the issues in words (cut at an edge, small, under a description), also listed together in `issues`; measured on the atoms\' centres. Look at the picture too: the story, the colours, what the texts say. The cursor is put back where it was.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                focus: {
                    type: 'array',
                    description: 'What each clip is about (usually what its frameSelection framed): the whole protein in an overview, a ligand in a close-up.',
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            clip: CLIP,
                            selection: SELECTION
                        },
                        required: ['clip', 'selection']
                    }
                },
                times: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'number', minimum: 0 }, description: 'Seconds: these moments instead of the default ones.' }
            }
        }
    }
]

export const COMMAND_NAMES = COMMANDS.map(command => command.name)
export const getCommandDefinition = (name) => COMMANDS.find(command => command.name === name) || null

// The assistant's own tools, beside the commands (roadmap item 9): the Claude Code connection's (src/mcp, with its
// getGuide; main-process/claudeCode.js) and later the in-app panel's. They are not commands: a script cannot run them.
export const ASSISTANT_TOOLS = [
    {
        name: 'beginRequest',
        description: 'Call it first whenever the user asks for something that changes the movie: everything you change from then on, until endRequest, is one undo step for the user (one Cmd+Z undoes it all), and the user cannot use the editor meanwhile (they watch it being built). It changes nothing itself.',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                title: { type: 'string', description: 'What the user asked, in a few words.' }
            }
        }
    },
    {
        name: 'endRequest',
        description: 'Call it when you have finished a request (built and checked), or stop to ask the user something, before you answer: it gives the user the editor back and ends the undo step. Without it the editor stays locked for a minute after your last call.',
        input_schema: { type: 'object', additionalProperties: false, properties: {} }
    },
    {
        name: 'runScript',
        description: 'Runs several commands in order and stops at the first that fails: a whole movie, or a part of it, in one call. Returns each command\'s result, or which one failed and why (what ran before it stays). Use it to build; single commands to correct. A command with "needs" (a selection keyword) is skipped when the structure has no atoms matching it (for a template that works on any structure).',
        input_schema: {
            type: 'object',
            additionalProperties: false,
            properties: {
                commands: {
                    type: 'array',
                    minItems: 1,
                    items: {
                        type: 'object',
                        additionalProperties: false,
                        properties: {
                            name: { type: 'string', enum: COMMAND_NAMES, description: 'A command (one of the other tools; not runScript, beginRequest or endRequest).' },
                            input: { type: 'object', description: 'Its input, as that tool takes it.' },
                            needs: { type: 'string', enum: NEEDS, description: 'Run it only when the structure has atoms matching this keyword (e.g. "ligand"), else skip it.' }
                        },
                        required: ['name']
                    }
                }
            },
            required: ['commands']
        }
    }
]
export const ASSISTANT_TOOL_NAMES = ASSISTANT_TOOLS.map(tool => tool.name)
