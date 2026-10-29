// What the assistant is told about making movies in biomovies (roadmap item 9): INSTRUCTIONS, short, given when Claude
// Code connects (the MCP server's instructions, src/mcp/biomovies-mcp.js), and GUIDE, the whole of it, which the
// getGuide tool returns (later, the in-app panel's system prompt). The commands' own descriptions say how each one works
// (commands/definitions.js); this says how a movie is put together with them. No imports: the MCP helper bundles it.

export const INSTRUCTIONS = `biomovies is a desktop editor of molecular movies (built on Mol*). These tools act live on the project open in it: the user watches the movie being built.
- Before you build or change a movie for the first time, call getGuide: how movies are made here, with a complete example.
- Whenever the user asks for something that changes the movie, call beginRequest first: what you change until endRequest is one undo step for the user, who cannot use the editor meanwhile. Call endRequest when you are done, or stop to ask the user something, before you answer.
- Look before you build: describeStructure (what the structure holds, with ready selections) and describeTimeline (the movie as it is).
- Build with runScript (a list of commands in one call); correct with single commands. A command that cannot run says why (e.g. a selection that matches no atoms): read it and correct.
- createProject works only from the start screen: when a project is open, ask the user to save and close it; never assume they want it gone.
- Times are seconds on a 0.04 s grid. Files: absolute paths.`

// a complete movie (tests/scripts/examples/mpro-n3.json, from a structure code instead of the test file)
const EXAMPLE = [
    { name: 'createProject', input: { code: '6LU7' } },
    { name: 'setScene', input: { background: '#101820' } },
    { name: 'updateRepresentation', input: { clip: 1, representation: 1, selection: ':A', style: 'cartoon', colorScheme: 'residueindex' } },
    { name: 'addRepresentation', input: { clip: 1, selection: '1-6:C', style: 'spacefill', color: '#ff9f1c' } },
    { name: 'setDuration', input: { item: 1, duration: 5 } },
    { name: 'frameSelection', input: { clip: 1, selection: ':A' } },
    { name: 'orbit', input: { clip: 1, degrees: 90 } },
    { name: 'addDescription', input: { clip: 1, text: 'The main protease of SARS-CoV-2', position: 'mc', size: 60, appear: 'fade', fadeIn: 1, disappear: 'fade', fadeOut: 0.5, atLastKeyframe: { position: 'tc', size: 36 } } },
    { name: 'addClip', input: { duration: 5, copy: true } },
    { name: 'addTransition', input: { from: 1, duration: 1.5 } },
    { name: 'updateRepresentation', input: { clip: 2, representation: 1, opacity: 0.3 } },
    { name: 'updateRepresentation', input: { clip: 2, representation: 2, style: 'ball+stick', colorScheme: 'element' } },
    { name: 'addRepresentation', input: { clip: 2, selection: '1-6:C', within: { distance: 5, wholeResidues: true }, style: 'ball+stick', colorScheme: 'element', radius: 2 } },
    { name: 'frameSelection', input: { clip: 2, selection: '1-6:C', margin: 6 } },
    { name: 'orbit', input: { clip: 2, degrees: 60 } },
    { name: 'addDescription', input: { clip: 2, text: 'The inhibitor N3 in the active site', appear: 'typewriter', fadeIn: 1.5, disappear: 'fade', fadeOut: 0.5 } },
    { name: 'addClip', input: { duration: 4, copy: true } },
    { name: 'addTransition', input: { from: 2, duration: 1 } },
    { name: 'updateRepresentation', input: { clip: 3, representation: 2, interactions: true } },
    { name: 'orbit', input: { clip: 3, degrees: 45 } },
    { name: 'zoom', input: { clip: 3, factor: 1.3 } },
    { name: 'addDescription', input: { clip: 3, text: 'N3 is bound to Cys145, which cuts viral proteins', size: 36, appear: 'fade', fadeIn: 0.6 } },
    { name: 'addFade', input: { clip: 3, side: 'out', duration: 1 } },
    { name: 'screenshot', input: { time: 2.5 } },
    { name: 'screenshot', input: { time: 9 } },
    { name: 'screenshot', input: { time: 14.5 } }
]

export const GUIDE = `# Making a movie in biomovies

## What a movie is
- A timeline of **clips**. A clip shows **representations** (atoms in a style and a colour: the protein as a cartoon, a ligand in ball+stick) under a **camera** that moves from the view at its first keyframe to the view at its last during the clip: orbit and zoom on the last keyframe make the camera turn or come closer while the clip plays.
- A **transition** between two clips fades the first clip's representations into the second's while the camera flies from where the first ends to where the second starts: it is how a movie goes from the whole protein to its pocket.
- A **fade** in (out) goes from (to) an empty stage.
- **Descriptions** are texts over the movie, with their own times (usually those of a clip), effects to appear and disappear, and a place and size that can change along their time.
- **Scene**: the background colour, the camera's projection, ambient occlusion: for the whole movie.
- A new project has one clip of 1 s, every atom in ball+stick. A movie usually starts by making that clip longer, changing its representation and adding others.
- **addClip with copy: true** gives a clip with the same representations, whose camera starts where the copied clip ends: change what differs, then a transition between them animates the change. It is the usual way to go on.
- Adding or lengthening something pushes what follows later; removing or shortening pulls it earlier (descriptions too).

## How to work
1. **beginRequest** (each request of the user that changes the movie): the editor is locked for the user until endRequest.
2. A new movie: **createProject** (from the start screen: a PDB code, an AlphaFold or UniProt id, an MDposit simulation, or a file). A change to the movie open: **describeTimeline** first.
3. **describeStructure**: chains, ligands, ions, with selections ready to use. Residue numbers and chain names are the file's: a paper's or the user's numbering may differ, and an error that a selection matches no atoms is often that; check with describeStructure, and tell the user when you had to map one numbering to the other.
4. **Plan** before building: 2 to 5 clips, one idea each, 3 to 6 s each, transitions of 1 to 2 s, 10 to 40 s in all unless asked otherwise. Say the plan in a few lines when the request is open; just build when it is precise.
5. **Build** with one **runScript**. When a command fails, the result says which and why; what ran before it stays: fix that command and go on from there (another runScript, or single commands).
6. **Check**: describeTimeline (times, what each clip shows), and **screenshot** at a moment inside each clip (you get the picture: look at the framing, at whether a text covers the molecule, at whether what matters is visible). Correct with single commands.
7. **endRequest**, then **tell the user** what you made: each clip with its times and what it shows, and what they could ask next. They can change anything in the editor too, and undo your whole request with one Cmd+Z. When you have to ask the user something before you can go on (e.g. to close a project), call endRequest first too.

## What makes a good molecular movie
- From the whole to the detail: first the whole structure (cartoon), then fly to what the movie is about (a pocket, a ligand, a mutation, an interface).
- One focus per clip. Keep the context, faded: the rest of the protein at opacity 0.2 to 0.4 while the focus is opaque.
- The camera: frameSelection points it at what matters and brings it to the right distance (margin: room around it, in Å; more when a text is in the middle of the frame). orbit 30 to 90 degrees during a clip gives the sense of 3D; zoom 1.2 to 1.5 makes a slow push in. Keep moves gentle: under 120 degrees per clip.
- Colour: residueindex (a rainbow along the chain), sstruc or chainid for an overview; element for ball+stick (grey carbons); one strong colour (e.g. "#ff9f1c") for what the movie is about. A dark background (e.g. "#101820") makes colours stand out; a light one suits print.
- Pockets and sites: a representation with within (e.g. 5 Å, wholeResidues: true) shows the residues around a ligand; interactions: true shows its hydrogen bonds, salt bridges and stacking as dashed lines.
- Text: short, a title under 8 words, a description under 12. A title can start in the middle, big (position mc, size 60), and move to the top while it shrinks (atLastKeyframe: position tc, size 36). Descriptions at the bottom centre (the default); appear with a fade of 0.5 to 1 s; typewriter for one key sentence. One text at a time.
- Trajectories: setTrajectory with play: true and fit: true plays a range of frames in a clip of the right length; step makes it faster; reverse plays it backwards.
- End with a fade out of about 1 s.

## Rules of the commands
- Times and durations in seconds, on the timeline's grid of 0.04 s.
- Clips by number (in time order, 1 = the first) or by id (which the commands that make one return); representations by their number in the clip or their id; descriptions by number or id; any item, for setDuration and removeItem, as "clip 2", "transition 1", "fade 1", "description 3". Numbers follow time order: after addClip with before, use ids.
- frameSelection, orbit and zoom act on a clip's keyframes: "start", "end" or "both". orbit and zoom change the last ("end", by default: a move during the clip); frameSelection both (by default).
- addRepresentation and updateRepresentation also change the transitions and fades next to the clip.
- Selections: a keyword (*, protein, nucleic, ligand, ion, water, sugar, polymer, backbone, sidechain, helix, sheet, ring...) or text: a residue "145", a range "10-20", a chain ":A", residues in a chain "10-20:A", one atom "145:A.SG", several separated by commas, "not " in front to invert.
- A project has one structure: movies that compare structures (with and without a drug, normal and mutant) are not possible yet; say so. There are no labels, distances or sound yet.
- createProject only from the start screen (no project open). If one is open, ask the user to save and close it (Project > Close Project).

## A complete example
The main protease of SARS-CoV-2 with the inhibitor N3 (PDB 6LU7: the protease is chain A, N3 is residues 1-6 of chain C, bound to Cys145), 17.7 s: the whole protease turning under a title that rises, a flight to N3 in its pocket, its interactions, a fade out; three pictures to check it. As one runScript:

${JSON.stringify({ commands: EXAMPLE }, null, 1)}

The selections are those of this structure: for another one, take them from describeStructure.`
