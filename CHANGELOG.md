# Changelog

All notable changes to biomovies. Versions follow the policy in `docs/plans/enhancements-roadmap.md` ("Versioning policy"):
PATCH = fixes and UI, no project-file change; MINOR = features, project-file changes only additive or migrated (every 0.x
from 0.6.0 stays compatible); MAJOR = breaking project-file change, with a one-way migration.

## [0.12.0] - 2026-11-24

biomovies' own format for projects and templates, and smooth trajectories. A minor version: the project and template
files change container (0.12.0 reads both; versions before it cannot read the new one), and clips get a new trajectory
setting (off by default: projects open as they were).

### Added
- Projects (.biomovies) and templates (.tbiomovies) in biomovies' own format instead of renamed zips: a header (the
  signature `0x89 BIOMOVIES CR LF 0x1A LF`, the container version, an index with its CRC-32), then project.json, the
  structure and the trajectory, each compressed with zstd in 32 MB frames (an XTC trajectory, compressed already, is
  stored as it is) with its own CRC-32: project.json is read without the trajectory, and a damaged file says which
  part is damaged. Written to a temporary file renamed over the target (a failed save leaves the file as it was); a
  save that did not change the structure or the trajectory copies them as stored (fast with a large trajectory).
- Files of earlier versions (zips) open as before; saving one over itself converts it, after a notice.
- *Project > Export Project Contents…*: project.json (the project as it is now), the structure and the trajectory in a
  new folder inside the one chosen.
- *Smooth between frames*, in a clip's trajectory window (and setTrajectory's `smooth`; describeTimeline says it): while
  the clip holds a frame (a timeout above 1), the atoms move towards the next frame on straight lines instead of
  waiting, then jumping; on the stage and in the videos. Every model is made by a transform of biomovies' own that
  takes a fractional frame (Mol*'s rounds it); whole frames are as before.

### Changed
- The keyframe maps are checked against the timeline before every save, as they are when a project opens: a file is
  never written with a keyframe out of step (the warning says whether it happened at opening or at saving).
- 0.11.5 and 0.11.6 say that a newer biomovies is needed for the new files; 0.11.4 and before say the file is not a
  valid zip.

## [0.11.6] - 2026-11-23

Tours inside the app, labels and measurements that can skip transitions, and bug fixes for 0.11.5. Projects open
unchanged, in both directions. One addition to the project file, kept in this patch by the user's choice (2026-11-23):
a label, distance or angle can say it does not fade (`transitions: false`; absent, it fades as before); 0.11.5 ignores
it.

### Added
- Tours (*Help > Tours…*, or *Tours* on the start screen; offered once at the first launch): six, one per video
  tutorial (*Your first movie*, *Point at what matters*, *A simulation movie from a template*, *Ask the assistant*,
  *The representation options*, *The timeline at a glance*). Each step lights up what it is about and says what to do;
  *Show me* does it; a step done is ticked and waits for *Next*; *Back*, *Skip*, *Exit* (Esc). A tour starts from the
  start screen (a project open is closed first, after asking), most with a small project made from files shipped with
  the app (1HSG, the TRA000005 simulation), offline; finished tours are ticked. Closing a tour's project ends it.
- *Fade*, a checkbox for each label, distance and angle in the *Labels* and *Measurements* tools, ticked by default:
  untick it and the item shows only while its clip does, appearing when the clip starts and going when it ends, with
  no fade in the transitions and fades next to it. The editor's commands take it too (`transitions` in addLabel,
  updateLabel, addMeasurement, updateMeasurement; describeTimeline says `transitions: false`).
- *Run Script…* with a script whose structure or trajectory file is gone (moved, renamed, another computer): the start
  screen asks for another one (a file, a structure code or an MDposit simulation), as a template does, and runs the
  script with it.

### Changed
- A PDB file with no chain names (often from a simulation) gets them as it opens: the first letters the file does not
  use, a new one where the residue numbering starts again. The file is not changed; labels and measurements saved on
  an unnamed chain go to its new name.
- A label in both clips of a transition is drawn once, fully shown, sliding from its place in the first clip to its
  place in the second; another text or colour fades into the new one there.
- *Assistant > Connection…*, *Add* (Claude Code, VS Code): says *Done* only when the app really has biomovies in its
  settings; otherwise what it answered.
- Hints and tooltips name the keys of the system they run on (⌘ and ⌥ on macOS, Ctrl and Alt elsewhere).
- Development: the build tools on Node 24 (Electron 43's); GitHub Actions plays every tour to the end with *Show me*
  (Linux, Windows) and fails a build whose menus have the *Debugging* menu.

### Fixed
- Selecting residues in the sequence of a structure with no chain names gave an error ("16-245:" is not a valid
  selection).
- A label in both clips of a transition showed twice during it, the second one moved below the first.
- *Assistant > Save the Assistant's Commands as Script…* on the start screen, after closing the project, saved that
  project's commands; it says no assistant has run any command on this project.
- Linux: the hidden *Debugging* menu showed in the menu bar.

## [0.11.5] - 2026-11-12

Bug fixes for 0.11.4, and the assistants' connection on Windows. Projects open unchanged, in both directions (nothing
new in the project file); this version also recognises the files of 0.12.0, which will have a format of their own.

### Added
- A project or template saved by biomovies 0.12.0 or later (its own format, not a zip; signature `0x89 BIOMOVIES CR LF
  0x1A LF`) is recognised: a window says a newer biomovies is needed, with *Check for Updates*, instead of "Invalid or
  unsupported zip format".
- Coarse-grained models (SIRAH, Martini) in the structure the assistant reads (describeStructure): their chains listed,
  with selections (":A") and residue numbers, instead of their residues as thousands of ligands, and a note: select by
  chain or residue numbers, not by keyword; draw with spacefill or surface.

### Changed
- Opening a project no longer makes the window as big as the screen: it keeps the size and place it had.
- A label made with Alt+Shift+click takes the name of its residue (*ASP 25 A*).

### Fixed
- *Assistant > Save the Assistant's Commands as Script…* saved the commands of every project of the session, so a
  script with a second movie stopped at its *createProject* ("A project is open"); it saves the project worked on now.
- Windows, the assistants' connection (*Assistant > Connection…*, *Other apps (MCP)*): VS Code's *Add* ran its command
  line through cmd, which broke the quotes of what it passes (now VS Code's own command, without cmd); the Claude Code
  command to copy had Linux / macOS quotes (now `claude mcp add` with double-quoted paths, for cmd and PowerShell);
  Claude Code and opencode installed with npm were not found; Claude Desktop from the Microsoft Store keeps its settings
  in its own folder, which was not used.

## [0.11.4] - 2026-11-11

The first beta: the assistant inside biomovies. A panel in the editor (and beside the start screen) asks a model of the
user's choice to build or change the movie, with the user's own key (Google AI Studio, Anthropic, OpenRouter, DeepSeek,
Groq, any OpenAI-style server) or a model on the computer (LM Studio, Ollama); a new icon for macOS 26; the debugging
tools out of the menus; the documentation rewritten. Projects open unchanged, in both directions (nothing new in the
project file).

### Added
- The assistant panel: the Assistant tab of the editor's right column, *New project with the assistant* on the start
  screen, *Assistant > Assistant Panel* (Cmd/Ctrl+L). A request builds or changes the movie in the editor while the user
  watches (each step listed), as one undo step (*Undo all of it*); *Preview the movie*; the calls and tokens of each
  request; Stop or Esc stops it. The conversation lasts the session.
- Its settings, in *Assistant > Connection…*, tab *In biomovies*: the provider, its address, the key (encrypted by the
  system: macOS Keychain, Windows DPAPI, the Linux keyring; never in the project), the model from the provider's list,
  *Test*, and whether the model sees pictures of the movie. Anthropic's models through Anthropic's own API.
- *Before your first request*: what is sent to the provider and what is not, once a session until *Do not show this
  again*.
- The provider's errors in words: a wrong key, no credit left (with the provider's credits page), a free tier's limits
  and waits, a busy model, a model not available in the user's region, a request too big for a free tier.
- *Assistant > Run Script…* and *Assistant > Save the Assistant's Commands as Script…* (from the Debugging menu).
- The macOS 26 icon (Icon Composer, compiled into Assets.car), shown in its own shape instead of a small icon on a grey
  tile; older macOS keep icon.icns.
- The offline manual (*Help > Offline Documentation*) made from the new documentation.

### Changed
- Beta release: the Debugging menu (the developer tools) is hidden; Cmd+Alt+Shift+D (Ctrl+Alt+Shift+D) shows or hides
  it.
- *Assistant > Connection…* has two tabs: *In biomovies* and *Other apps (MCP)* (Claude Code, Claude Desktop, opencode,
  VS Code's Copilot).
- The representation card's *Mol. Representation* is now *Representation* (one line in a narrow panel).
- The tools strip sits near the top of the stage again; the *Preparing…* note of a clip being drawn is at the top right.
- The custom selection's (?) opens the documentation on custom selections.

### Fixed
- In animated GIFs, a description's box blinked from frame to frame.
- Esc did not close the connection window after its switch had been used.
- A settings folder with a long path broke the assistants' connection without saying why.
- Quitting the app with its console output gone (started by another program) showed an "Unhandled Error" (EPIPE).

## [0.11.3] - 2026-11-06

Linux and Windows, lipids and licorice, and a slow selection fixed. biomovies is built for Linux (.deb) and Windows
(.exe) too, and draws on computers without a graphics card; "Lipid" joins the selections and "Licorice" the
representations; a custom selection starting with "not" no longer slows a trajectory down. Projects open unchanged;
0.11.2 opens projects saved with 0.11.3, without drawing a "Lipid" selection or a "Licorice" representation.

### Added
- Linux (x64, .deb) and Windows (x64, .exe) installers, built and checked on GitHub's machines (a smoke test of each
  packaged app: it starts, its menus and licences, a movie built by a script, its frames exported).
- "Lipid" in the selection list (membrane lipids, known by their residue names: POPC, DPPC, cholesterol...), in custom
  selections ("lipid", "not lipid", "lipid:M") and for the assistants.
- "Licorice" in the representations: bonds as smooth tubes with round joints, every atom the same size (0.25 Å by
  default, Radius from 1 to 12).
- Lint of the styles (stylelint) and logic tests (Vitest, `npm test`), run on every push.

### Changed
- On a computer without a usable graphics card (a virtual machine, a remote desktop) biomovies draws on the processor
  instead of failing to open any project.
- The start screen writes the shortcuts as each system does (Ctrl+Shift+N on Windows and Linux, ⇧⌘N on macOS); the
  labels' hint says Shift on Windows and Linux.
- The start screen's dialog scrolls when its forms make it taller than a small window.
- The .exe and the .deb are named as the .dmg (biomovies-version-arch).
- Unused GitHub workflows and the old Playwright tests removed.

### Fixed
- A custom selection starting with "not" took seconds to compute on a big structure (2.7 s on a 79 000-atom membrane),
  again at every frame of a trajectory: the cursor almost hung and an export took about an hour. Now about a
  millisecond.
- On Linux and Windows, starting the app with an option (such as --no-sandbox) showed an "Incorrect extension" warning.
- `npm run electron:serve` (development) showed a blank editor after a new Mol* module was imported.

## [0.11.2] - 2026-11-06

Licences, a free font and a smaller app. The app carries its licences and those of everything it is built on, Avenir
(a commercial font) is replaced by Figtree, the app is about a third smaller, and the representation cards look as they
should again. Projects open unchanged, except that descriptions in Avenir take Figtree; 0.11.1 opens projects saved with
0.11.2, showing their Figtree descriptions in its default font.

### Added
- Help > Third-Party Licenses: the licence of every package and font the app ships (THIRD_PARTY_LICENSES.txt, written
  at build time), in the app's resources with biomovies' own licence (GPL-3.0) and Electron's and Chromium's.
- A short no-warranty line in the About panel.

### Changed
- Help > License opens the licence shipped with the app instead of the GitHub page.
- Figtree (SIL Open Font License) replaces Avenir, a commercial font, in the interface and in the descriptions' font
  list; descriptions saved in Avenir open in Figtree (a migration), and the assistants get Figtree.
- Only the packages the main process loads at run time are copied into the app: 499 MB to 320 MB (the .dmg 181 MB to
  138 MB). The packages the bundles hold are listed in the third-party licences.

### Fixed
- The representation cards of the right panel had lost their background and coloured border (0.11.1).

## [0.11.1] - 2026-11-06

Copying representations, pLDDT colours, exporting a part of the movie, and big projects. A representation is copied to
other clips; AlphaFold models are coloured by their confidence; a part of the movie is exported; projects of hundreds of
clips or of a million atoms open and export, and a closed project frees its memory. The repos moved to the mmb-irb
organization. The project file only gains the pLDDT colour scheme: 0.11.0 opens projects saved with 0.11.1, without the
representations coloured by pLDDT.

### Added
- Copy to other clips: a button on each representation's card copies it to the biomovies clipboard; a paste button
  next to + (while something is copied) adds it to the clip on screen, one undo step; a clip that already has an
  identical one is skipped with a warning.
- pLDDT (confidence) in the colour list: AlphaFold's confidence colours (very high dark blue, confident light blue, low
  yellow, very low orange), from the file's own scores (AlphaFold DB, AlphaFold 3, ModelArchive) or its B-factor column
  (AlphaFold, ColabFold or ESMFold .pdb files). Greyed out, with why, when the file declares an experimental structure
  (its method: _exptl.method in an mmCIF, EXPDTA in a .pdb) or has no B-factors. The assistants get it too.
- Export a part of the movie: a switch in the export window (off by default) shows the clips' row in small with two
  handles (snapping to the clips' edges, Alt to move freely, the moment shown on the stage while dragged), click and
  Shift+click on blocks, zoom, and From / To fields taking a clip number or seconds. Kept while the project is open.
- Add to Claude Desktop in Assistant > Connection: the biomovies helper written into Claude Desktop's configuration
  (with Claude Desktop closed, a backup kept; the lines to paste otherwise), for its chats, Cowork and Code tab.
- Memory saving mode, for big projects (more than 200 representations, or more than 5 million atoms counted over every
  copy of the structure the clips draw in): only the clips, transitions and fades near the cursor are kept on the stage,
  the others drawn when the cursor gets near them (playing, exporting and the assistants wait for them: "Preparing..."
  on the stage). Said in a message when a project opens that big or grows that big.

### Changed
- Clips are named as the assistants name them, in the timeline's tooltip and the right panel: Clip N, Transition N
  (clip A to clip B), Fade N.
- The frame counter on a transition with a trajectory shows its place among the frames it goes through, instead of N / 0.
- Callout labels that meet move round each other smoothly instead of jumping; a label placed by itself let go inside
  the structure becomes a fixed callout there, with a notice; the text no longer shifts inside its box.
- The tools strip starts lower, below the stage's notes.
- The repos moved from gbayarri to the mmb-irb organization (github.com/mmb-irb/biomovies-app, the website at
  mmb-irb.github.io/biomovies): the Help menu, error reports and Check for Updates use the new addresses; 0.11.0
  keeps finding new releases through GitHub's redirect.

### Fixed
- A project of about a hundred clips took minutes to open, and exporting a project with a structure of a million atoms
  failed ("Array buffer allocation failed").
- A closed project kept its memory until the next one was opened.
- The first frame of an exported video could show the camera of where the cursor was instead of the movie's start.
- The saving dialog's text could show in another font.

## [0.11.0] - 2026-11-03

Templates and updates. Ready-made templates make a movie of any structure, with a preview of each, from the start screen
or on the open project; the app tells when a new version is out and downloads it. The project file is unchanged: projects
from 0.6.x to 0.10.x open unchanged, and 0.10.0 opens projects and templates saved with 0.11.0.

### Added
- Ready-made templates: New project from template (the start screen's button and menu) opens a templates window with
  two templates inside the app, Structure (an overview, a close-up of the ligands with the residues around them, the
  whole again, a fade out) and Structure and trajectory (an overview, the trajectory played in at most 5 s, an ending),
  each with a looping preview video. They are scripts of commands built on keywords and framed on the structure loaded:
  once the structure is chosen the movie is built in the editor, one undo step, with a notice of what was left out (no
  ligands: no close-up). Placeholder texts to replace.
- A template file in the same window (From a file...): what it holds (clips, transitions, fades, descriptions, length,
  the version that made it) and what may not work on another structure (selections naming residues, chains or atoms;
  labels and measurements; the trajectory length it was made with), or why it cannot be used.
- Project > Apply Template...: the templates of the open project's kind; a new project from its structure (and
  trajectory, and assembly setting) with the template, the open one saved first if asked.
- Updates: biomovies > Check for Updates..., and a new version announced on the start screen and as a pill in the
  editor's status bar; the update window shows the release notes, downloads the file for this computer to the Downloads
  folder (progress, checksum) and quits to install it (Quit and install opens the disk image).
- Scripts and assistants: a command can say what it needs ("needs": "ligand"), skipped when the structure has none;
  setTrajectory takes maxDuration (the step chosen so the clip plays its frames in at most that long).

### Changed
- Import template is now New project from template, through the templates window.
- A template file opened with a trajectory of another length has its clips' frames fitted to it (ranges past the end
  cut there), with a notice; before, only a warning on the start screen.
- The releases check asks GitHub without a token.

### Fixed
- The app never announced a new version (the check had stopped working with the move to electron-vite).
- The start screen's listeners piled up a little more at each project closed (a MaxListenersExceededWarning in the
  console after a dozen).

## [0.10.0] - 2026-11-03

AI assistants and the editor. Claude Code, opencode and VS Code's Copilot make and change movies in the running editor;
a sequence strip shows and edits what each representation draws; labels can stand apart from their atom with a line. The
project file gains optional settings (the structure shown as deposited or as its biological assembly, the callout labels,
the copy an atom of a label or a distance is on, new terms in custom selections): projects from 0.6.x to 0.9.x open
unchanged, as they were made (a PDB entry as its biological assembly). Older versions open 0.10.0 projects after a warning:
callout labels as 3D labels on their atom, and a selection or a label using the new terms or a copy is not drawn.

### Added
- AI assistants in the editor (Assistant > Connection): Claude Code, opencode (with the model of your choice) and VS
  Code's Copilot (Agent mode) connect to the running app through a helper shipped with it and build or change the open
  movie: clips, representations, transitions and fades, descriptions, labels and measurements, the camera, the
  trajectory, the scene. What the assistant does for one request is one undo step; the editor is locked while it works
  (Esc lets it go). It checks what it built on a preview of the key moments and corrects it. Claude Code commands
  /biomovies:movie (a movie of a structure) and /biomovies:paper (a movie from a paper: a storyboard first).
  Debugging > Run Script... runs a list of commands; Debugging > Save the Assistant Commands as Script saves the last ones.
- Sequence strip (the tools strip's Sequence button): every chain's sequence under the stage, two chains high, with
  ligands and waters as blocks and a Go to field. A representation selected in the panel (a click on its card) shows its
  residues in a lane; a click adds or removes a residue, a drag a range, and the selection becomes a custom list.
  Hovering a letter lights the residue on the stage and the other way round.
- Callout labels: a label set apart from its atom, with a line from a ring on the atom, placed by itself beside the
  structure at its atom's height (crossing over the structure as it turns), or where it is dragged; in the videos too.
  Labels Style list: callout placed by itself, callout where dragged, or 3D text at the atom.
- A template opened with a downloaded structure: after Import template, a structure code (PDBe, AlphaFold DB) or an
  MDposit simulation besides local files, only the sources that fit the template.
- PDB entries shown as deposited by default, with a Biological assembly box on the start screen; the choice is saved
  with the project.
- Custom selections: a keyword among the terms and in one chain (ligand, water:A), negative residue numbers (-7--6:I)
  and insertion codes (52A:H). A text with a term that matches no atoms says which one.
- The trajectory window draws what the clip shows of its range (green: all of it; yellow: the part a short clip shows;
  orange: how long it then stays on its last frame).
- Labels, distances and angles added with the cursor resting on a clip, with no keyframe selected.
- A double click on a clip or a description selects it whole; Cmd+click on macOS as Ctrl+click.
- Fit the clip to the trajectory, when the next item is in the way, offers to move everything after the clip later.

### Changed
- Undo and redo first take the cursor to where the change was made, and leave it where it was before (undo) or after
  (redo) the change.
- The timeline's frame counter reads the cursor's place among the frames the clip shows (10 / 89), the trajectory frame
  in its tooltip.
- Project > Load Trajectory from MDposit removed from the editor (New Project from MDposit stays).
- A selection is checked before it is stored: one that matches no atoms is refused with a message naming it.

### Fixed
- A custom selection that matched no atoms was stored, and the representation was lost at the next redraw; a
  distance-based selection disappeared when the project was reopened or a change undone.
- Labels and distances on a structure shown as its biological assembly were drawn midway between the copies after
  reopening the project or undoing a change.
- The Rotations tool stored the camera from before the click; Center and Center in atom made two undo steps.
- Hide all / Show all changed the panel but not the stage.
- Editing a label changed the defaults of the next one, and removing a label could not be undone.
- Closing a project, the window or the app with Save did not wait for the save.

## [0.9.0] - 2026-10-22

3D videos and animated descriptions. The project file gains optional settings for descriptions (how they appear and
disappear, where they were dragged, their opacity and how they change between their keyframes): projects from 0.6.x to
0.8.x open unchanged, and older versions open 0.9.0 projects with a warning, showing the descriptions without these
settings.

### Added
- 3D videos: a 3D option in the export window (Movie and Preview, not GIF): side by side (half or full width), top and
  bottom, or red / cyan anaglyph, with Depth and Screen plane settings and a 3D still of a moment of the timeline to
  tune them before the video is made. Descriptions and the logo stay on the screen plane. The file name says the layout
  (no 3D metadata is written).
- Appear and disappear effects for descriptions, each with its own duration: Fade, Slide from / to a side, Grow /
  Shrink, Typewriter (letters one by one) and Highlight (the background sweeps in behind the text). The description's
  timeline bar shows them as ramps.
- Animated descriptions: with Animate on, a description's position, size and opacity are set at its first and at its
  last keyframe (First keyframe / Last keyframe buttons in the panel) and change in between, with an easing (Linear,
  Ease in, Ease out, Ease in and out).
- Descriptions dragged on the stage to any place, and an Opacity setting.
- Cloned descriptions, after or before the selected one (New menu and Timeline > New).
- Split a description in two at the cursor, and join two consecutive descriptions into one (the toolbar's split and
  join buttons, as for clips): nothing changes when playing, and joining the two parts of a split gives the
  description back.

### Changed
- The description panel: Font size moved down next to Position and Opacity; the description being edited is outlined
  on the stage, where it can be dragged.
- Timeline > Split Clip at Cursor and Join Clips are now Split Clip or Description at Cursor and Join Clips or
  Descriptions.

### Fixed
- On a Retina screen, or with the app zoomed in, the stage stopped redrawing after a video was made, and the timeline
  cursor did not go back to where it was.

## [0.8.0] - 2026-10-21

Editing and trajectories. No change to the project file: projects open in 0.6.x, 0.7.x and 0.8.0 alike (the stored
"Fit clip in timeline" setting is simply no longer used).

### Added
- Edit a clip by placing the timeline cursor on it: with no keyframe selected, the right panel shows the
  representations and the trajectory settings of the clip under the cursor once it stops. On a transition, a fade, an
  empty part of the timeline or while the timeline plays, it says so. A selected keyframe still decides what is edited,
  and changing the camera still needs one.
- Exploration mode (the Explore tool, or View > Explore Stage): look around the stage freely without changing any
  keyframe's camera, while the timeline waits under a veil. Labels, distances and representation changes go to the clip
  under the cursor. Back to timeline (or Esc) puts the timeline's camera back; Use this view copies the explored camera
  into the keyframe under the cursor.
- Trajectory settings in a floating window, opened by "Play trajectory for this clip" (which stays at the bottom of the
  right panel): range (dragging a handle shows that frame on the stage), step, timeout and reverse, with the clip's
  length, the time the trajectory needs and its speed at a glance. The window follows the clip being edited, can be
  moved, and remembers where it was.
- Trajectories keep playing through a transition between two clips that play them, from the frame the first clip ends
  on to the one the second starts on, easing from one clip's speed to the other's. A "!" on the timeline marks a
  transition where the trajectory stops, clearly slows down or speeds up, or starts again; a notice (also on a click on
  the transition) explains it and offers one-click fixes (start the second clip, or end the first, at the frame that
  keeps the speed).
- New project from a structure code: a PDB ID, an AlphaFold DB ID or a UniProt accession, checked before downloading
  (replaces New project from PDB code).
- Split a clip in two at the cursor, and join two consecutive clips into one.
- New description before the selected one; until the first description exists, the New button shows a single
  Description entry.
- The frame range of a clip that plays its trajectory, when the mouse rests on it in the timeline.
- Move selected keyframes to the left or right also with a single keyframe (the cursor goes along with it).

### Changed
- Undo and redo redraw only what changed: much faster in projects with surfaces.
- New timeline look: clips in tones of one colour per structure, solid rounded bars, gradient transitions and fades,
  stripes on clips that play their trajectory, and a white outline on any whole selected item.
- Notices: those of the timeline appear as a bar at the bottom of the stage, the others as toasts in the app's colours.
- "Fit clip in timeline" is now the button "Fit the clip to the trajectory": it fits the clip once, or says what is
  needed when the next item is too close (the switch stayed on and kept resizing the clip).
- Removed: the representation name field, and Align to First / Align to Last (first or last keyframe of the selection;
  Align All to First / Last / Cursor keyframe remain).

### Fixed
- Undo and redo while the timeline played left it playing; they now stop it.
- Undo and redo could fail with errors in projects with labels in transitions.
- Fade In and Fade Out could fail when the keyframe selected before had been moved or removed.
- Keyframe drag limits are rebuilt when a project is opened: an older version could save wrong ones.

## [0.7.0] - 2026-10-19

New way of making videos. No change to the project file: projects open in 0.6.x and 0.7.0 alike.

### Added
- Create Video (New Preview / New Movie / New GIF) opens an export window inside the editor: size (720p, Full HD, QHD
  and 4K for videos; 480 to 1024 px wide for GIFs, all 16:9), frame rate and quality, a live preview of the frames
  being made, progress and time left, Cancel, then a player and Save. Quitting during an export asks first.
- Videos are made frame by frame, off screen, at the chosen size: the result no longer depends on the window, the
  screen or the computer's speed (no more dropped frames), and no temporary image files are written.
- The video frame tool (formerly letterboxing) darkens the sides of the stage that a video leaves out; videos keep
  the full height of the stage whatever its shape.
- Timeline: new clip and cloned clip before the selected one (when there is room), from the New button and the
  Timeline menu.
- Timeline: align all the selected keyframes with the first one, the last one or the one under the cursor.
- Timeline: smoother Ctrl/⌘ + wheel zoom that keeps the time under the pointer in place; trackpad pinch zoom;
  sideways swipe scrolls the timeline.
- Status bar: hints for multiple selection (Shift + click), dragging a selection and zooming the timeline.

### Changed
- The recorder windows (screen recording for Preview and GIF, PNG files joined by ffmpeg for HD) are gone; the app
  no longer needs screen-recording permission and is about 55 MB smaller.

### Fixed
- Switching between the dark and light themes reset the timeline zoom.
- The stage hint described the mouse controls when a whole clip or several keyframes were selected (the stage only
  responds to a single clip keyframe).

## [0.6.1] - 2026-10-16

### Fixed
- A keyframe dragged alone kept its old time internally when another keyframe had been selected before: nothing shown
  on the stage at that keyframe, errors when editing its representations. Projects saved with the problem are repaired
  when opened.
- A trajectory clip could show its last frame for one frame when the cursor entered it (in playback and in videos).

## [0.6.0] - 2026-10-15

First release on the Mol* (Molstar) viewer. Baseline of the project file format: projects from versions older than 0.6.0
are not supported.

### Changed
- 3D viewer migrated from NGL to Mol* (representations, measurements, labels, captions, transitions and fades,
  trajectories, camera, video export); NGL removed.
- Start screen inside the editor window (new / open / recent projects, help), instead of a separate home page.
- Opening a project whose version is newer than the app's warns; unsupported older versions are refused.
- The timeline can be made much taller; a corner handle resizes stage, representations and timeline at once.

### Added
- New project from a PDB code (downloaded from the PDBe).
- New project from an MDposit simulation, and Project > Load Trajectory from MDposit (frames, replica and atom
  selection; estimated download size).
- Project > Load Trajectory / Remove Trajectory for an open project, with a topology/trajectory consistency check.
- Keyframe glyphs for transitions and fades in the timeline.
- Timeline: multiple selection and dragging of keyframes, multiple removal, keyboard shortcuts; "Associate transition
  to clip" checks; Align keyframes works with fades.
- Recent projects list; release check once per session.

### Fixed
- Many fixes found during the migration (see `docs/plans/melodic-frolicking-naur.md`), among them: projects zipped with
  Finder, closing a project while playing, editing after undo/redo, video preview quality, template camera fitting,
  measurements/labels of trajectory projects not redrawn on reopening, fit-to-trajectory growing a clip over a fade.
