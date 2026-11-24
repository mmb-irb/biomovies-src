# biomovies — enhancement roadmap (post Molstar migration)

## Context
The Molstar migration is merged into `master` and the main bugs are fixed. The user listed 9 wished enhancements and asked for
an order (easiest → hardest, grouping the ones that touch the same code), plus feasibility notes. Workflow per enhancement:
branch from `master` → implement → user tests → fix → merge → next. Each one keeps the usual cycle (eslint → electron-vite build
→ electron:build:mac → codesign → dated entry in `docs/plans/melodic-frolicking-naur.md` → commit on "commit").

## Step 0 — keep the roadmap in the repo
This file (`docs/plans/enhancements-roadmap.md`, next to the migration log) is the roadmap, committed on `master` (2026-10-13). Each enhancement then gets its own dated log section in that file (status, decisions, what was tested), the same way
`melodic-frolicking-naur.md` tracked the migration; the roadmap table is updated as items are done or reordered.

## Versioning policy (decided 2026-10-14, applies from now on)

**Baseline:** `0.6.0` (the Molstar app) is the first version of the current project file format. Files from older versions
(0.2–0.5, NGL era) are refused with a clear message (`MIN_SUPPORTED_VERSION` in `main-process/common.js`); not worth
fixing them (they open with nothing on stage).

**Which number to bump** (`MAJOR.MINOR.PATCH` in `package.json`, chosen at RELEASE time from the biggest change merged since
the previous release, not on every merge; each release gets an entry in `CHANGELOG.md`):
- **PATCH** (0.6.1, 0.6.2…): bug fixes and small UI/internal changes, **no change to the project file**. Files go both ways
  between any two patches.
- **MINOR** (0.7.0, 0.8.0…): new features. The file format may change only **additively** (new optional fields with a
  default, or reshaping covered by a migration in `src/modules/structure/projectMigrations.js`). A newer app opens every
  older file of the same major (≥ 0.6.0); an older app opens a newer file of the same major with a warning (unknown things
  ignored). So all of 0.6.x, 0.7.x, … stay compatible.
- **Container** (amended 2026-11-12, item 13): a change of the file's container (not of what project.json holds) is a
  MINOR when the new app reads both containers; older apps cannot open the new one (from 0.11.5 they say a newer
  biomovies is needed). First: 0.12.0.
- **MAJOR** (1.0.0): a breaking change of the file format that an older app cannot read (the planned candidate:
  several structures per project, enhancement 8). The new major still opens the previous major's files through a
  one-way migration (0.x → 1.0, e.g. wrapping the single structure); the old major refuses the new major's files
  (`checkVersion`: newer major → error asking to update). `MIN_SUPPORTED_VERSION` only moves up if an old format is
  ever dropped on purpose.

**Rules of thumb while developing:**
- Any change to what `generateStructure` writes (or to how a stored field is interpreted) ⇒ at least MINOR, with a default
  or a migration (shape-gated, idempotent, tested on a file of the previous version).
- Removing/renaming a stored field ⇒ migration; if old apps would misread the file ⇒ MAJOR.
- Pure rendering/UI/bug-fix work ⇒ PATCH.
- Each roadmap item states the bump it implies in its log entry.

**Planned bumps for the roadmap items:** 1 glyphs → minor-level feature but no file change (ships in 0.7.0 with the
other features) · 2 this policy → patch · 3 start screen → minor · 4 PDBe → minor · 5/6 trajectories → minor (file:
trajectory added to an existing project) · 7 updates → **0.10.0** (decided 2026-10-21) · 8 several structures → **1.0.0** ·
9 assistant → **0.10.0** (decided 2026-10-21, before 8; was a minor of 1.x) ·
10 export pipeline → **0.7.0** (minor: new feature; export settings, if stored in the project, are additive) · 11 stereo → **0.9.0** ·
12 VR player → minor of 1.x (new output; no project-file change) · 13 file container → part of **1.0.0** (old apps cannot
read it; 1.0 still opens 0.x zips) · 14 descriptions with several structures → minor of 1.x (additive track / structure field
with a default) · 15 animated descriptions → **0.9.0** (additive per-keyframe properties with defaults) · 16 exploration mode, 17 editing with the
cursor over a clip, 18 trajectory window, 19 trajectories through transitions → **all in 0.8.0** (decided by the user
2026-10-20; none changes the project file: with 18's button, the stored `fit` flag is simply no longer read).

**Release plan (decided by the user 2026-10-21):** every improvement that does not need several structures ships in
0.x releases before 8, so a complete version is out and in use while 8 (the longest item) is built.
- **0.8.0 (released 2026-10-21, tag `v0.8.0`):** 17, 16, 18, 19, plus what is on `master` since 0.7.0 (faster undo / redo, new project from a structure code,
  split and join clips, the new timeline look, notices, descriptions before / after). 0.8.x: fixes to 0.8.0 only.
- **0.9.0 (released 2026-10-22, tag `v0.9.0`):** 11 stereoscopic export, 15 animated descriptions (appear / disappear
  effects, position / size / opacity at the first and last keyframe), plus cloned, split and joined descriptions.
- **0.10.0:** 9 the assistant, on the single-structure data model (see item 9 for what that implies for 8), 21 (option 2),
  and the user's list of 2026-10-30: 22, 23, 24, 25, 26, 28.
- **0.11.0:** 7 updates and 27 templates (decided 2026-10-30).
- **1.0.0:** 8 several structures + 13 the own file container (the one format break). Then minors of 1.x: 14, 12, and 9's
  commands extended to several structures.
- `0.10.0` is safe: versions are compared as numbers (`compareVersions`, main-process/common.js, since item 2) in the
  release check (updates.js) and when opening a file (`checkVersion`), not as strings.

## Recommended order

| # | Enhancement | Size | Release | Why here |
|---|---|---|---|---|
| 1 | Custom keyframe glyphs (transitions/fades) | S | 0.6.0 | Isolated (timeline drawing only), warm-up |
| 2 | Retrocompatibility of project versions | S–M | 0.6.0 | Every later change alters the JSON; the migration pipeline must exist first |
| 3 | Start screen in the stage (Blender-like modal, no Home) | M | 0.6.0 | Rewrites the start flow that 4 plugs into |
| 4 | New project from PDBe (download by PDB id) | S | 0.6.0 | A button of the new start modal + menu; first network feature |
| 5 | Load a trajectory into an open project | M | 0.6.0 | Trajectory plumbing reused by 6 |
| 6 | Trajectory from MDposit | S–M | 0.6.0 | = 5 + a download step (same network helper as 4) |
| 10 | Export pipeline: Preview, GIF and HD without PNG files (decided 2026-10-16: next, before 7) | L | 0.7.0 | The slowest everyday step; independent of the data model; 11 builds on it |
| 17 | Edit a clip's representations with the cursor over it, no keyframe selection needed (added 2026-10-20) | S–M | 0.8.0 | Everyday editing; independent; 16 reuses its "clip under the cursor" as what is being edited |
| 16 | Exploration mode: the stage detached from the timeline (added 2026-10-20) | S–M | 0.8.0 | Independent of 8 (decided by the user); after 17 |
| 18 | Trajectory settings in a floating window; the fit switch fixed (added 2026-10-20) | M | 0.8.0 | Independent of 8; the window is where 19's transition preview goes |
| 19 | Trajectories that keep playing through transitions (added 2026-10-20) | M | 0.8.0 | Its core (A + B) does not need 18; after it because the optional preview (C) would live in 18's window |
| 11 | Stereoscopic export (3D movies) | M | 0.9.0 | One more output of 10's compositing step (Mol* already has a stereo camera); independent of 8. Was right after 10 (decided 2026-10-16); moved after 19 (decided 2026-10-21) |
| 15 | Animated descriptions: fades, position and opacity per keyframe (added 2026-10-20) | M | 0.9.0 | Additive (MINOR) and independent of 8, so before it (decided 2026-10-21); 14 later builds on its description data |
| 7 | Updates | M | 0.10.0 | Independent; can be moved anywhere; needs a packaging decision |
| 9 | LLM authoring: in-app assistant (+ MCP adapter) | L | 0.10.0 | Before 8 (decided 2026-10-21; was last): commands take an optional structure from the start, so 8 only adds to them, and phase 0's scripts become 8's regression tests |
| 8 | Several structures in one project | XL | 1.0.0 | Data-model refactor (JSON v1.0) on top of 2's migrations and 5's trajectory per structure; after every improvement that does not need it (decided 2026-10-21) |
| 13 | Project file v1: own container, as light as possible (added 2026-10-20) | M | 1.0.0 | Not readable by 0.x apps, so it goes with 8's 1.0.0 (one break, not two) |
| 14 | Descriptions with several structures (added 2026-10-20) | M | 1.x | Needs 8's rows; decides how many description rows and what they belong to |
| 12 | VR player: the movie played live in a headset (WebXR) | L–XL | 1.x | Reads the project file, so after 8; a read-only build of the app's own playback |
| 20 | Fades inside the clips, as the descriptions' (added 2026-10-22) | M | to decide | Proposed; the user decides later what becomes of the Fade In / Fade Out items |

---

## 1. Custom keyframe glyphs — feasible
- Today: clips use the library default rhomb; transitions `rect` (h30/w10); fades `circle` + `rect`; set per keyframe in
  `src/modules/structure/structureStorage.js` (`storeNewTransition` ~:465, `storeNewFade` ~:530, `storeNewRepresentation`),
  stored in the project JSON.
- `animation-timeline-js` only knows `none|rhomb|circle|rect` and has no image hook, but `_renderKeyframes` is a per-instance
  property: wrap it on `timeline.object` (set in `structureSettings.js`) and, for keyframes with a custom marker
  (e.g. `style.glyph: 'transition-in' | 'fade-in' | ...`), draw a pre-loaded SVG (`Image` from data URL, `ctx.drawImage`) or an
  emoji (`ctx.fillText`) inside `keyframeViewModel.size`; keep `shape: 'rect'|'circle'` so hit-testing/rectangle selection still work.
- Glyphs derived at draw time from `getKeyframeInfo` (kind + position), not stored → old projects get them for free.
- Preload images before the first `redraw()`. Decide with the user: SVG set (I can draft) vs emoji.

## 2. Retrocompatibility — feasible
- `main-process/common.js` `checkVersion` rejects any major.minor difference. Change to: same MAJOR → accepted (older minor →
  run migrations; newer minor → open with a warning), different MAJOR → refuse (or migrate if a migration exists).
- Wire `src/modules/molstar/useProjectMigration.js` (pure, shape-gated, idempotent; currently unused) into the open paths
  (`background.js` open-project / import-template / direct open, `menu.js`) — run in the renderer on the parsed JSON before
  `setStructureSettings`/`setStructureStorage` (Home.vue `file-open`), with a registry `[{ appliesTo, migrate }]`.
- Fix `main-process/updates.js` version comparison (string sort is wrong for 0.10 vs 0.9) with a semver compare.
- Needs old sample files (0.3/0.4/0.5) to test; list what changed between minors to write the migrations.

## 3. Start screen inside the stage — feasible
- Replace the Home route with Main opened empty: `Main.vue` gets a "no structure" state (empty stage/timeline, Tools/Controls/
  Timeline disabled — already gated on `flags.stageLoaded`), plus a modal (PrimeVue Dialog) with Home's content: New project,
  New with trajectory, Open project, Import template, (4) From PDBe, recent files, version/update banner.
- Reuse Home.vue's `file-open` / `file-path` / `get-saved-status` / template handlers (move them to a composable) so the main
  process IPC stays unchanged; `MolstarViewport` mounts once a structure arrives (route param change or reactive store instead
  of route params — this also prepares 5, where `isTraj` must become reactive).
- Window: no more small Home window (`windows-module.resizeWindow` type 2) — open full size; Close Project returns to the empty
  state instead of `$router.push('Home')` (`MolstarViewport.vue` project-close handler, `background.js` is-saved-project).
- Menus: `menu_init` vs `template_in` collapse to one with items enabled/disabled by `projectStarted`.
- Recent files: today only the OS list (`app.addRecentDocument`, macOS menu). Add an app-stored list (electron `app.getPath('userData')`
  JSON) to show in the modal.

## 4. New project from PDBe — feasible
- Modal field "PDB id" → main process downloads `https://www.ebi.ac.uk/pdbe/entry-files/download/{id}.cif` with `net.fetch`
  into a temp folder (same pattern as `fs-module` `app.getPath('temp')`), then follows the `new-project` path
  (`openSingleFile` equivalent: `file-open(path)`, `file-path(name)`, `projectStarted`).
- Validate id (`^[0-9][A-Za-z0-9]{3}$`), check connectivity (`net.isOnline()` / failed fetch → clear error), progress/blocking UI.
- Use lowercase `{id}.cif` (check large entries; fall back to `_updated.cif` if needed). Temp file removed by `removeTmpFolder`.

## 5. Load a trajectory into an open project — feasible, medium
- Main: new trajectory-only dialog (`openTrajectoryFiles` requires 2 files) → set `shared.isTraj/trajPath` → notify renderer.
- Renderer: `isTraj` must be reactive (today a frozen route param read by `Main.vue`, `Controls.vue` `TrajectoryControls`,
  `Timeline.vue`, `LoaderProject`) → use `getProperty('isTraj')`.
- Molstar: new `attachTrajectory` in `molstar/useComponents.js`: build `TrajectoryFromModelAndCoordinates` on the existing model
  data (reuse `loadTrajectoryToStage`'s code), recreate the structure, update `currentStructureRef/currentModelRef`, then
  `redrawStage()`; `setControlFrames(frameCount)` and backfill `trajectory.settingsFit` for EVERY clip (today only the first).
- Atom count must match the structure (refuse with a clear error otherwise). Undo of the attachment: not undoable (warn).
- Saving: `save-project` only rewrites `project.json` in an existing zip → force a full rebuild when a trajectory was added.
- Also allow `trr`/`nctraj` (Molstar already supports them; dialog filter doesn't).

## 6. Trajectory from MDposit — feasible, with one caveat
- Dialog: accession, format (xtc/netcdf/dcd), optional frames (`1-5,11-15`) and selection → main downloads
  `…/api/rest/v1/projects/{acc}/trajectory?format=&frames=&selection=` (URL-encoded) to temp, then reuses 5.
- Caveat: a trajectory with an atom **selection** only matches a structure with the same atoms. So with a selection the
  structure must come from MDposit too (`/projects/{acc}/structure?selection=…`, same server) → offer "new project from MDposit"
  (structure + trajectory, both with the same selection); attaching to an existing structure only without selection.
- Confirm base URL (dev `mdposit-dev.mddbr.eu` vs production) and the structure endpoint/format.
- **Settled (2026-10-15, from the server's OpenAPI description):** production `https://mdposit.mddbr.eu/api/rest/v1` (302 to the node holding
  the data); trajectory formats are `bin`/`mdcrd`/`xtc`/`trr` (no netcdf/dcd) -> XTC; structure is PDB (`/structure?selection=`);
  replicas are `ACCESSION.N`. Both entry points were built: "New project from MDposit" (structure + trajectory, any selection) and
  "Load Trajectory from MDposit" (trajectory only; a selection is allowed, the item-5 consistency check guards it). See the Log.

## 7. Updates — partially feasible on macOS
- `electron-updater` works unsigned on Windows (NSIS) and Linux (AppImage). On macOS, Squirrel.Mac requires a signed (and
  notarized) app → impossible without an Apple Developer ID ($99/yr).
- Recommended now: in-app updater without signing — check GitHub releases (public API, no token; remove the token from
  `.env` usage and revoke it, it should never ship), show the modal "new version X", download the right asset (dmg/exe/deb)
  to Downloads with progress, open it (`shell.openPath`) and quit; user drags to Applications. Add `publish` config to
  electron-builder so releases carry the assets.
- Later, if an Apple Developer ID is obtained: switch macOS to `electron-updater` auto-update.
- **Version:** 0.10.0 (decided 2026-10-21, with 9; minor, no project-file change).
- Built 2026-11-03 for 0.11.0 (log seventeenth entry): GitHub's public API (no token; Octokit and dotenv removed; the
  check had stopped working with electron-vite, which does not load `.env`), Check for Updates... in the biomovies menu,
  the update window (notes, download to Downloads with progress and checksum, Quit and install, Later), the start
  screen's line and a pill in the editor's status bar. The token: to be revoked by the user, `.env` to be deleted.

## 8. Several structures per project — feasible but the largest change
- Single-structure assumptions everywhere: `settings.currentFile` doubles as the timeline row id (~43 refs), `globals.timeline`
  two fixed rows, module-level singletons in `structureStorage.js`, `currentStructureRef/currentModelRef` in
  `molstar/useComponents.js`, one structure/trajectory in `shared-vars` and in the saved zip.
- Design: project JSON v1.0 with `structures: [{ id, file, trajectory?, rows… }]`; every clip/transition/caption-free entity gets
  `structureId`; timeline rows = N structure rows + Descriptions; Molstar: one model/structure per entry (Map by id); the
  per-tick visibility/opacity sweeps work per structure; saving zips N structure (+trajectory) files; migration 0.x → 1.0 (from 2)
  wraps the old single structure.
- Open questions to settle before starting: are cameras/keyframes global (one camera, structures in the same scene — likely)
  while clips are per structure? Superposition/alignment between structures? I'd split it in phases (data model + migration,
  then rendering, then UI to add/remove structures).
- Timeline with more rows (noted 2026-10-15): the timeline can now be made taller (up to 65 % of the window), but it does not scroll vertically yet
  (`#tml` and its scroll container have `overflow-y: hidden`, and the outline column `.tml-outline-scroll-container` is not synced
  with the canvas' vertical scroll). With N structure rows that must be enabled, keeping the outline names aligned with the rows.

### Brainstorm (2026-10-20): where do the structures go?
- **What Mol\* allows.** One stage (canvas) has one camera, and Mol\* cannot draw several views into one canvas.
  - *Shared scene:* several structures in one stage share that camera and the same 3D space. Two conformations of one protein (wild type vs mutant, two simulations) land on top of each other; unrelated PDB files land wherever their coordinates put them.
  - *Moving a structure:* a rigid move per structure exists (`TransformStructureConformation`), as does superposition by sequence alignment. There is no drag handle: one would be built like the camera's mouse bindings.
  - *Several cameras:* several stages, each with its own WebGL context (browsers allow ~16 per page; a 2×2 or 3×3 grid is fine).
- **Two models:**
  - *Matrix (panels):* the frame is split into cells (1, 1+1, 2×2, 3×3), each a stage with one structure (and optionally a trajectory), its own camera and its own timeline rows. No overlap problem, and today's semantics are kept: a panel is exactly today's project, so the 0.x → 1.0 migration is "the project becomes panel 1". Good for comparisons (WT vs mutant, two simulations, overview plus close-up). Costs N contexts, and the export renders N stages per frame and assembles them (the export already composes the frame with captions and logo).
  - *Mixed (one scene):* all structures in one stage under one camera. Good for storytelling (docking, a complex assembling, a ligand arriving). The camera can no longer live in the clip keyframes: clips of two structures can overlap in time, and then whose keyframe drives the camera is undefined. It needs a camera row of its own (a redesign of the timeline's meaning), plus placement (side by side, superposed, or moved by hand) and structure positions per keyframe.
- **Proposed plan: Movie → Panels → Structures.**
  - *Phase 1, panels:* a layout fixed for the whole movie, one structure (+ trajectory) per panel, each with its own rows and camera as today, a shared time axis, descriptions over the whole frame (see 14), and an "active" panel for editing (click it; the controls show its clip). Option of linked cameras (panel B follows panel A's camera: two structures rotating together, the usual need of a comparison).
  - *Phase 2, several structures inside a panel (shared scene):* a camera row per panel (clips keep the representations), automatic placement (next to the others or superposed), a "move structure" mode (drags move the structure instead of the camera), and structure positions per keyframe (moving during the movie: docking).
  - *Phase 3, the layout over time:* a panel growing to full screen, picture-in-picture, a zoom into part of the frame. Drawn when the frame is assembled, so the 3D cameras and their keyframes are untouched.
- *Looking around without changing the keyframes while editing* is not part of 8: it is item 16 (exploration mode).
- **Open questions for the user:**
  - which use cases come first (comparisons point to panels, docking / assembly to the mixed scene);
  - the largest layout needed (3×3 at Full HD gives 640×360 panels);
  - whether a panel may show the same structure as another with a different camera (overview plus close-up);
  - whether a layout fixed for the whole movie is enough for phase 1 (the alternative is layout changes during the movie, which is phase 3).

## 9. LLM authoring: in-app assistant on the live editor, MCP as an adapter — feasible (redesigned 2026-10-16)
- Goal (user, 2026-10-16): the user writes what the movie should show in a text box inside the app, and the app builds the
  project (from a PDB code, an MDposit simulation or the open structure) with no other interaction; the user then refines it
  by writing more or in the editor.
- Replaces the earlier recommendation (a standalone MCP server writing `.biomovies` files): it had to reimplement structure
  parsing and camera framing outside Mol*, and nothing could be seen while it was built. In the app, Mol* is there for both.
- Three layers:
  1. **Command layer (the core)**, in the renderer, acting on the live editor: e.g. `createProject({ pdb | mdposit | file })`,
     `describeStructure()` (chains, residues, ligands, secondary structure, size), `describeTimeline()`, `addClip({ duration, after })`,
     `setRepresentation({ clip, selection, style, colour })`, `addTransition`, `addFadeIn/Out`, `addCaption`,
     `frameSelection(selection)`, `orbit(axis, degrees)`, `zoom(factor)`, `setTrajectory({ clip, frames, fit })`, `screenshot(time)`.
     They call the same functions as the editor's UI (useRepresentations, useTransitions, useCaptions, structureStorage, ...),
     so the result is a normal project. Each one validates its input and returns a result or a clear error (a selection that
     matches no atoms says so, as the editor's own errors do). Their JSON-schema definitions are also the tool definitions.
     By-product: a JSON script of commands builds a movie (tests, reproducible bug reports, templates).
  2. **In-app assistant**: a panel (editor and start screen) with a text box and the conversation. The main process calls the
     Anthropic Messages API with the commands as tools (`@anthropic-ai/sdk`), forwards each tool call to the renderer over IPC
     (request/reply), returns the result, and loops until the model is done. The user watches the movie being built; a
     generation can be cancelled and is one undo step (history paused while it runs, one entry at the end).
  3. **MCP adapter** (later, optional): a small local MCP server (stdio) for Claude Desktop / Claude Code that forwards the same
     commands to the running app (local socket). Same definitions, nothing reimplemented.
- **Credentials:** an Anthropic API key from the Claude Console (console.anthropic.com), billed per use, separate from any
  Claude.ai subscription: third-party apps may not sign in with a Claude.ai (Pro/Max) account unless Anthropic approves it.
  Stored with Electron `safeStorage` (system keychain), used only in the main process; never in the renderer, the project
  file or the app bundle (cf. the `.env` GitHub token, "Separate finding" below). Settings: key, model, "test key" button.
- **Cost:** shown per request (token counts from the API response); prompt caching for the tool definitions and the
  structure summary. Measured with the first prototype.
- **Quality:** language models are good at the story and at choosing selections and representations, poor at camera maths,
  so the camera commands are high level and computed by Mol* (`frameSelection` = Mol*'s focus on a selection, `orbit` =
  rotation about the view axes); the model never writes orientation matrices. `screenshot` results (a small image of the
  stage at a time) let it check the framing (Claude reads images). Expect a good first draft, not a finished movie.
- **Privacy:** the text, the structure summary and the screenshots go to the provider; the panel says so on first use
  (unpublished structures). Later: other providers, or a local model (e.g. Ollama: free and offline, weaker), behind the
  same command layer.
- **Phases** (status on 2026-10-26):
  - **Phase 0, the commands** (done 2026-10-28): the editor's actions as commands (make a project, clips, transitions,
    fades, representations, camera, descriptions, trajectory, scene, screenshot), run from scripts
    (Debugging > Run Script...) and the DevTools console. No AI yet: built and tested by hand. Done: describe,
    timeline, representations, camera, descriptions (with moving or growing), trajectory and scene, createProject,
    screenshot, example scripts (`tests/scripts/examples/`).
  - **Phase 1, the assistant panel**: a panel (editor and start screen) where the user writes what the movie should
    show and sees the conversation. The app sends it to Claude (Anthropic's API, from the main process) with the
    commands as tools, runs each command Claude asks for, sends back the result, and goes on until Claude is done; the
    user watches the movie being built. A request is one undo step and can be cancelled. Settings: the API key (kept
    in the system keychain, safeStorage), the model, a "test key" button; the cost of each request shown.
    **A movie from a paper** (added 2026-10-28, user: "yes, add it to the roadmap"): the user attaches a PDF (the API
    reads it, figures included) and asks for a movie of it; the example `tests/scripts/examples/mpro-n3.json` is that
    kind of movie (the paper behind 6LU7). Two steps, so the story is decided before anything is built and the paper
    is not sent again at every step of the loop:
    - **storyboard**: Claude reads the paper once and proposes a short plan: the structure (the PDB code or MDposit
      simulation the paper names; the user gives the file when it is unpublished), then each clip with what it shows
      and its text (e.g. "clip 1: the protease, 'The main protease of SARS-CoV-2'; clip 2: N3 in the active site;
      clip 3: the bond to Cys145"). The user corrects it in the panel;
    - **build**: Claude builds the movie from the approved plan with the commands (createProject first), the plan in
      the conversation instead of the paper (cost: a paper is tens of thousands of tokens, a build dozens of steps;
      prompt caching for what is sent again).
    What it cannot do yet, said by the assistant: movies that compare structures (with and without the drug, normal and
    mutant) need item 8; the paper's numbering may differ from the file's (the empty-selection errors show it, and
    describeStructure lists what the file holds); the texts are scientific claims the user checks (phase 2's pictures
    catch framing, not a wrong claim); the paper goes to the provider (the privacy note below; a paper under review is
    the case it is for).
  - **Phase 2, self-checks**: Claude takes small pictures of the movie (the screenshot command) and looks at them to
    correct what it built (framing, a text over the molecule).
    As built (2026-10-29, the Claude Code connection's part 2): previewMovie, the movie's key moments in one picture,
    and, given what each clip is about (its focus), that selection measured in each frame with the picture's own camera
    and the descriptions' boxes (in the frame, size, centre, under a text), the issues said in words; the guide's check
    step corrects them and what only the picture shows (colours, texts), at most two rounds.
  - **Phase 3, MCP adapter** (optional, later): Claude Desktop or Claude Code drive the running app through the same
    commands.
  - 0.10.0 = item 9 and item 7, updates (release plan); whether phase 3 goes in 0.10.0 is not decided.
  - **Order changed 2026-10-28 (user): the Claude Code connection first** (phase 3, MCP, before phase 1). The user has
    a Claude Enterprise seat and no API key: the seat gives no key for the API (a separate product and bill), and
    Anthropic's terms do not let a third-party app use a claude.ai login ("Unless previously approved, Anthropic does
    not allow third party developers to offer claude.ai login or rate limits for their products"); Claude Code,
    Anthropic's own app, signed in with the seat, may drive biomovies through MCP. So: the connection first, testable
    with the seat (no per-use bill); then the in-app panel (phase 1) for users with an API key, its commands,
    instructions and examples already tuned. Launching Claude Code from inside biomovies to back a panel is close to
    "offering claude.ai login in a product": not without Anthropic's approval.
  - **The Claude Code connection as decided (2026-10-28, log of that day):**
    - Assistant > Claude Code Connection... turns it on (off by default; remembered); the app listens on a private
      socket in its user-data folder (a named pipe on Windows), mode 600, only while on. Its window gives the setup:
      "Add to Claude Code" runs Claude Code's own `claude mcp add-json --scope user` (the command line on the PATH or
      the VS Code extension's), or the command is copied to run in a terminal. One name, `biomovies`, and one socket for
      the packaged app and the one run from the sources (2026-10-29: two names gave Claude Code two sets of tools, one
      of them always "not open"): one of them on at a time;
    - a helper (`src/mcp/biomovies-mcp.js`, the official MCP library, bundled into one file shipped in the app's
      resources) that Claude Code runs with the app's own binary as node (ELECTRON_RUN_AS_NODE): it lists the tools
      even with the app closed, and a call then says to open it;
    - tools: the commands, plus `beginRequest` (a request's start), `runScript` (several commands in one call) and
      `getGuide` (how a movie is made, with the mpro-n3 example: `src/modules/commands/guide.js`, also the in-app
      panel's later); the MCP instructions say to call getGuide first, beginRequest at each request, build with
      runScript;
    - undo (user: "one undo"): what Claude changes for a request is one undo step: its changes join the step it has
      open (structureHistory.js `openGroup`) until beginRequest, a change of the user's, an undo or redo, or a new
      project closes it; the editor stays free (undo / redo wait while a command runs); when biomovies is closed a
      call says so (user); during a video export a call waits for it to end;
    - Debugging > Save Claude Code's Commands as Script... (what worked, replayable);
    - parts: 1 the connection (with screenshots back to Claude as images); 2 Claude looking at them to correct
      itself (phase 2); 3 labels and distances, the `movie` and `paper` prompts (a PDF read by Claude Code, the
      storyboard in the chat, then the build); 4 the in-app panel.
    - Part 3's labels and measurements as decided (2026-10-30, the user: "yes"): six commands (addLabel, updateLabel,
      removeLabel, addMeasurement for a distance or an angle, updateMeasurement, removeMeasurement) on cores shared with
      the Alt-clicks and the Labels and Measurements windows (`molstar/labelsAndMeasurements.js`); a place is an atom or
      a group (a distance: the closest atoms of two groups; a label: the atom nearest a group's centre), saved as single
      atoms as before (no file change); the label's text required; refused on an assembly's copies (log, third entry
      of 2026-10-30).
    - Part 3's prompts as built (2026-10-30, log fifth entry): Claude Code's commands /biomovies:movie <structure> and
      /biomovies:paper <PDF path or link>, one word each (Claude Code splits what is typed on spaces and drops the rest);
      a plan (a storyboard for a paper: each clip's text from the paper, with its figure or section) proposed in the chat
      and approved before the build; the build from the storyboard, not the paper again.
    - **A second assistant, opencode** (2026-10-30, user: "leave the panel postponed by now. Let's try to diversify the
      current assistant"; log eighth entry): opencode (any model it reaches: the user's DeepSeek, Qwen, GLM) runs the same
      MCP helper; Add to opencode writes its global configuration (with a backup); one window, Assistant > Connection...,
      with the sessions by assistant; for opencode the pictures are replaced by a note (the measurements stay) unless the
      Pictures switch is on. The in-app panel (part 4) is postponed.
    - **Other assistants** (2026-10-30): VS Code's Copilot added (log tenth entry: `code --add-mcp`, its chat in Agent
      mode; works, tested by the user 2026-11-09 after a macOS update). Proposed and left for later (the user: "leave the rest for a future"): Claude Desktop (no terminal; needs
      a newer macOS on the user's machine; an Enterprise admin may turn off local tools), a generic "other app" section
      with the standard lines (`mcpServers`: Cursor, Windsurf, Gemini CLI...) and the Pictures switch for any app, LM
      Studio (local models with a window), Gemini CLI, Codex (OpenAI's local way in; ChatGPT's own connectors are remote
      only); nothing for Ollama (a model server, through opencode).
    - The connection's window is the app's own (user, 2026-10-29, "a modal similar to the one of the exporting
      videos"): a switch and the sessions connected, kept up to date; the setup (Add to Claude Code, the terminal
      command if that fails) only while Claude Code does not have the tools (read from its configuration); with part 4
      it can take the API key and the local server too.
    - While Claude works on a request the editor and its menu are locked (user, 2026-10-29: "avoid any interaction
      with the timeline until claude is finished"): a dim layer with a card at the top (the request, the step), from
      beginRequest until the tool endRequest, the user stopping Claude Code during a call (MCP cancellation: a script
      stops before its next command), or a minute without a call. No button to unlock it (user: Claude is stopped from
      Claude Code); stopped between two calls (Claude Code does not tell), the card counts down and Esc in biomovies
      unlocks; a message says why it unlocked.
    - Found with it (2026-10-29): a structure is shown as Mol*'s default assembly (6LU7: a dimer); describeStructure
      merges the copies and a selection matches all of them (a flight to N3 framed both sites): item 21, to decide.
  - **A local model for the in-app panel** (user, 2026-10-28: "I have access to a local deepseek, could we use it for
    the in-app part?"): the panel talks to two kinds of server: Anthropic's API (a key) or an OpenAI-compatible one
    (Ollama, LM Studio, vLLM, llama.cpp: a local DeepSeek; also DeepSeek's own API), chosen in its settings. Free and
    private (a paper under review stays on the machine). What depends on the model: tool calling (needs a model and a
    server that support it; a large DeepSeek V3 does, small distilled ones are weak with 20 tools), reading a PDF (the
    app extracts its text: figures lost) and pictures (phase 2 needs a model that sees images).
  - **Part 4, the in-app panel, planned for 0.12.0** (2026-11-03, user: "describe the plan and we will start tomorrow").
    Providers found: the user has no API key, no access to the cluster's SGLang servers, and opencode's free DeepSeek is
    opencode's own service (opencode.ai, for opencode: not to be called by biomovies, as the claude.ai login is not).
    Claude's API: prepaid credits in the Console, separate from claude.ai plans (no upgrade needed), when the user buys
    them. Free for testing: Google AI Studio (Gemini; OpenAI-compatible address with tools and images; in the EEA the
    free quota is under the paid data terms; an app offered to EEA users must use paid services: every user brings their
    own key, biomovies ships none); OpenRouter (`:free` models, ~50 requests a day, ~1,000 after $10 of credit) as a
    backup; Groq probably too tight (third-party reports of 6-12K tokens a minute on the free tier, against ~18K tokens
    per request: the 30 tool definitions ~14K, the guide ~4K). One request per step, 10-30 steps a movie.
    Steps:
    0. Design and mockup first (an artifact, as for the sequence strip): where the panel sits (editor and start screen),
       its settings (provider presets: Google AI Studio, OpenRouter, Groq, DeepSeek, a local server (LM Studio, Ollama),
       Anthropic; or an address, an optional key and a model; a test button; the pictures switch), what it shows while it
       works (the steps, Stop), the privacy note on first use, what happens to the conversation (the session, not the
       project).
    1. Main process: the OpenAI-style client (chat completions with tools, streaming, net.fetch), the key in safeStorage
       (never in the renderer, the project or the bundle), the settings outside the project file; errors in words (key,
       quota, rate limit with its wait, no connection).
    2. The loop: the model's tool calls run through the same runner as the assistants' connection (one undo step per
       request, the editor locked while it works, Stop); the guide as the system prompt; pictures only when the switch
       is on and the model reads images; the token budget measured (~18K per step) and cut if needed (caching where the
       provider has it, shorter descriptions, the tools a request needs).
    3. The panel UI (from the mockup), tested with Gemini Flash on a free AI Studio key.
    4. Anthropic's Messages API as a second provider (its own format: tool_use blocks, images, prompt caching), tested
       when the user has credits; until then built and checked against its documentation only.
    Step 0 decided (2026-11-09, mockup https://claude.ai/artifact/5KHqE1hCHFb3T3cnfkEQ4J): a tab in the right column
    (Clips | Assistant); the settings an "In biomovies" tab of the Assistant > Connection window; the start screen's
    "New project with the assistant" (the panel beside the dialog; a request creates the project); ⌘L / Ctrl+L and
    Assistant > Assistant panel open it; pictures off by default; the request's calls and tokens shown when it is done.
- **Before 8, in 0.10.0** (decided by the user 2026-10-21, so that every improvement but 8 is out soon; it was the last
  item, decided 2026-10-16, because the commands must address several structures). What that implies:
  - the commands are built on the single-structure data model, through the same editor functions as the UI. 8 refactors
    those functions anyway, and the commands are updated with them: rework proportional to the number of commands (~15),
    not a rewrite;
  - to keep the tool definitions stable, every command that acts on a structure takes an optional `structure` argument
    from the start (only one is accepted in 0.x), and `describeTimeline` reports the rows per structure. In 1.x the
    argument becomes meaningful and new commands are added (panels, placement), so scripts and prompts written for 0.10
    keep working;
  - gain for 8: phase 0's command scripts (movies built with no LLM) become 8's regression tests: the same scripts must
    give the same projects before and after the refactor;
  - what cannot be done before 8: anything that needs two structures (comparisons, docking stories); the assistant says so.
- **Version:** 0.10.0 (minor: the assistant writes normal projects; no project-file change). Extended to several
  structures in a minor of 1.x.
- **Phase 0 as decided (2026-10-23, log of that day):**
  - commands: `createProject`, `describeStructure`, `describeTimeline`, `addClip`, `addTransition`, `addFade`,
    `setDuration`, `removeItem`, `addRepresentation` / `updateRepresentation` / `removeRepresentation`,
    `frameSelection`, `orbit`, `zoom`, `addDescription` / `updateDescription`, `setTrajectory`, `setScene`,
    `screenshot` (labels and distances later: the next commands, for a binding site's distances in a movie from a
    paper, phase 1);
  - conventions: seconds on the 0.04 s grid; clips, representations, descriptions by id or number; optional
    `structure`; errors naming what was asked; orbit / zoom computed on the stored keyframe matrices and
    frameSelection from the selection's sphere for the 16:9 frame (the same script gives the same project); a script
    is one undo step (a batch mode in the history);
  - each UI function that reads the timeline selection becomes a core with explicit arguments returning a result or
    an error, plus a thin UI wrapper (one implementation for the UI and the commands);
  - timing by ripple: lengthening or inserting pushes everything after it later (descriptions too), shortening or
    removing pulls it earlier;
  - scripts `{ "biomoviesScript": 1, "commands": [ { "name", "input" } ] }` (the API's tool-call shape), run from
    Debugging > Run Script... (start screen and editor) and a console handle; example scripts on `tests/files`
    structures, later item 8's regression tests;
  - code in `src/modules/commands/` (definitions with no imports, so the main process and node load them).

## 10. Export pipeline (Preview, GIF, HD) without PNG files — feasible, planned 2026-10-15/16
- Today: Preview records the screen of a separate recorder window (MediaRecorder, fullscreen, real-time playback: dropped frames,
  speed tied to the machine); HD writes one PNG per timeline step to disk and joins them with ffmpeg (slow, many GB of temp files).
- Plan: one pipeline for the three outputs. Deterministic frame stepping like HD (set the timeline time, wait until the frame is
  drawn, including trajectory seeks), shared compositing (refactor `saveRawFrame` to return a canvas: stage + captions + logo),
  frames encoded in memory with WebCodecs `VideoEncoder` (H.264, hardware; fallback VP9/WebM with `webm-muxer`) and muxed with
  `mp4-muxer`; GIF with `gifenc` (or ffmpeg palette from a small MP4). Lower frame rates for previews (12–15 fps) and GIFs (10–12 fps).
- UI: an in-stage modal (settings, progress, cancel, result player, save); no recorder window, no fullscreen, no desktop capture.
- Phases: 0 spike (encode N frames of the stage to MP4, measure speed and quality) · 1 `useExport` module · 2 modal ·
  3 remove the MediaRecorder path and the recorder window · 4 HD on the same pipeline (decided: same phase/release as Preview and GIF).
- **PNG export is kept, not removed** (user, 2026-10-16): `saveRawFrame`'s PNG writing (`save-image-hd`, fs-module.js) becomes one
  more consumer of the shared compositing (canvas -> PNG file), disabled in the UI for now. Later option: export the PNGs of all
  frames or of a range, once the new movie creation works.
- **Resolution:** today HD makes the window fullscreen and scales the on-screen canvas to the chosen size, so the real
  resolution depends on the screen (QHD is sharp on a Retina screen, upscaled on a 1080p one). The new pipeline renders each
  frame offscreen at the requested size (Mol*'s image pass, as its screenshot helper does), independent of the window and the
  screen; QHD stays, **4K (3840x2160) gets a try in the spike** (the commented entry in `globals.js` says 3860: a typo). Memory
  stays bounded if every `VideoFrame` is closed after encoding and the loop waits on `encodeQueueSize` (backpressure): about
  33 MB per 4K frame in flight, nothing accumulated. H.264 needs level 5.1 for QHD/4K (`avc1.640033`), checked with
  `VideoEncoder.isConfigSupported` before offering a size. Limits to measure: GPU memory at 4K with ambient occlusion and
  antialiasing, and time per frame.
- **Linux:** whether Electron's Chromium can encode H.264 there (no hardware encoder in general; a software one only if the build
  includes it) is unknown: the codec is chosen at runtime with `isConfigSupported` (H.264 MP4 -> VP9 WebM fallback). Test without
  a Linux workstation: (1) Docker on the Mac (installed): an Electron arm64 Linux container under `xvfb` running a small script
  that reports `isConfigSupported` for each codec/size and encodes a few frames (software WebGL); (2) a GitHub Actions
  `ubuntu-latest` job doing the same on x86_64, plus building the AppImage; (3) later, the user's Linux workstation for the real
  app (GPU drivers, hardware encoding).
- Wait for every asynchronous change before capturing a frame (trajectory frame seeks, representation visibility, caption
  drawing): the one-wrong-frame bug of 0.6.1 came from a capture that did not wait for a seek.
- **Version:** 0.7.0.

## 11. Stereoscopic export (3D movies) — feasible
- Mol* has a stereo camera (`canvas3d` props `camera.stereo: { name: 'on', params: { eyeSeparation, focus } }`, `mol-canvas3d/camera/stereo.js`):
  it draws the left and right eye side by side in one frame. Nothing else to add for side-by-side output.
- Formats, from cheapest: **half side-by-side** (each eye half the width, one frame of the normal size: 3D TVs, VR headsets,
  YouTube 3D); **full side-by-side** (double width: render at 2× width); **top-bottom** (render each eye separately and stack);
  **anaglyph** red/cyan (works on any screen with paper glasses: render each eye separately and mix the channels in the
  compositing step). Separate eyes need two renders per frame with an offset camera (twice the time).
- Captions and the logo: drawn in both halves at the same place (zero parallax, on the screen plane), so they stay readable.
- Settings: format, eye separation and focus (defaults scaled to the structure size, so the depth is comfortable); a
  preview in the stage (Mol*'s live stereo) to tune them before rendering.
- Depends on 10 (one more option of its compositing step); YouTube needs the 3D/VR metadata in the MP4 (or the upload setting).
- **Version:** 0.9.0 (decided 2026-10-21, after 19; minor: export option; if the stereo settings are saved in the project, additive).
- **Done 2026-10-21 (0.9.0, branch `feature/0.9.0-stereoscopic`, not yet tested by the user):** `modules/videos/stereo.js`
  (own eye cameras: Mol*'s stereo camera is not usable here, see the log; the layouts; Dubois' anaglyph), each eye rendered
  by the export's image pass (useExport.js), the 3D option with depth, screen plane and a 3D still of the current moment
  in the export window (instead of a preview on the stage), videos only. Settings kept per session like the other export
  settings, not in the project (no file change). No 3D metadata in the MP4: the file name says the layout. See the
  migration log, 2026-10-21 (eighth entry). 2026-10-22: the image pass no longer shrunk to 1 × 1 (it threw on Retina
  screens); descriptions with their own parallax tried and dropped (the user found them worse than on the screen plane).

## 12. VR player: the movie played live in a headset — feasible (discussed 2026-10-16)
- Not a video: a headset showing a video (item 11, or a 180°/360° video) gives depth but no interaction. To walk around the
  molecule while the movie plays, the headset has to render the scene live.
- Mol* 5.6 already supports WebXR (`mol-canvas3d/helper/xr-manager.js`): immersive VR, or AR with passthrough when the headset
  has it (`immersive-ar` first), gesture scaling, `sceneRadiusInMeters`, post-processing off by default.
- Proposal: an export that writes a web page with Mol*, the structure(s), trajectory and the timeline, plus a player of the
  timeline (representations, transitions, fades, trajectory, captions), opened in the headset's browser (Meta Quest Browser,
  Safari on Apple Vision Pro). The viewer walks around the molecule, scales it, pauses and scrubs with the controllers.
- Architecture: a read-only build of the app's own renderer code (the playback of `setFrameActions` & co., without the editor),
  not a second implementation; it reads the project file, hence after 8 (same reason as 9).
- Design decisions to make:
  - Camera: in VR the head is the camera; imposing the movie's camera moves causes motion sickness. Keyframe orientations
    become rotations/moves of the molecule in front of the viewer, or are ignored (free exploration). To choose.
  - Captions: the HTML overlays are not visible in immersive mode; they must become text panels in the 3D scene.
  - Hosting: WebXR needs a secure context, so the page is served over HTTPS (GitHub Pages, a lab server). It cannot run inside
    biomovies on macOS (no WebXR runtime for Electron/Chromium there).
  - Performance: standalone headsets have phone-class GPUs and need 72–90 fps; large systems, surfaces and long trajectories need
    lighter representations (a per-export quality setting).
- Not planned: 180°/360° video (Mol* has no 360° camera: several renders per frame and stitching, for a mostly empty background
  around one molecule).
- By-product: the same player without a headset = interactive movies on a web page or as a paper's supplementary material
  (rotate and zoom while it plays).
- Testing needs a headset (Meta Quest 3 or Apple Vision Pro).
- **Version:** minor of 1.x (new output, no project-file change).

## 13. Project file v1: an own container, as light as possible — feasible, with limits (added 2026-10-20)
- **Now:** a `.biomovies` file is a ZIP (deflate) renamed: `project.json`, the structure file and, if any, the trajectory.
  Anyone can unzip it, and the zip itself barely compresses a trajectory.
- **Measured on two sample projects (2026-10-20, Electron 43's zlib, Node 24):**

  | Project | Saved zip | Structure (raw → compressed) | XTC trajectory (raw → compressed) |
  |---|---|---|---|
  | mdposit.biomovies | 2.97 MB | 0.31 MB (PDB) → 0.06 deflate / 0.04 zstd -19 | 2.90 MB → 2.90 MB with every compressor |
  | sars-cov.biomovies | 38.6 MB | 4.05 MB (PDB) → 0.73 deflate / 0.69 brotli / 0.50 zstd -19 | 37.8 MB → 37.8 MB with every compressor |

  XTC is already compressed (precision-based bit packing): deflate, brotli and zstd gain nothing on it, and it is ~98 % of
  the file. A better general compressor saves only the structure part (~0.2 MB of 38.6 MB here). DCD / TRR / NetCDF
  trajectories are uncompressed floats and would gain more.
- **Where real savings are** (each one a choice for the user, not automatic):
  - *Only the atoms any representation uses.* Strip the trajectory to the union of the project's selections (e.g. no
    water / ions). Large for solvated systems; nothing for the two samples (MDposit downloads are protein only, and the
    representations use `*`).
  - *Only the frames the clips use* (their ranges and steps). Nothing for the samples (all 199-200 frames are used).
  - *Lower coordinate precision:* re-encode the XTC at 0.01 nm (0.1 Å, invisible on screen) instead of 0.001 nm. An
    estimated 25-35 % smaller; to measure. Lossy, so offered as "compact file" on save, with the original kept by default.
  - Structure as BinaryCIF (Mol*'s own binary format): smaller and faster to read, but the structure is a small part.
- **"Closed" file, to be opened only by biomovies:**
  - *Own container* (recommended): a header (magic "BIOMOVIES", container version, flags) followed by a zstd-compressed
    archive (Node's zlib has zstd since 22.15; Electron 43 has Node 24). Not openable by unzip or by renaming, versioned,
    fast to stream.
  - *Encryption:* not recommended. The key would ship inside the app (open source), so it stops only casual editing, and
    a damaged file could no longer be recovered by hand. A checksum in the header detects corruption instead.
  - File association, the icon and "open with" stay as they are.
- **Compatibility:** 0.x apps cannot read the new container, so it ships with 8's **1.0.0** (a single format break).
  1.0 still opens 0.x zips (read path kept, plus the 0.x → 1.0 migration).
- **Before deciding:** measure precision re-encoding on real trajectories (XTC, DCD), the save and open times of zstd
  levels on a 1-2 GB trajectory, and whether opening can stream (Mol* parses the trajectory from memory today).

- **Decided 2026-11-12 (the user): in 0.12.0, not 1.0.0** (no release candidate yet: still a beta). The only motivation:
  files that only biomovies opens (cleaner); the savings options stay a separate choice, later.
  - *Container:* the signature `0x89 "BIOMOVIES" CR LF 0x1A LF` (PNG-style; fixed in 0.11.5,
    main-process/projectFormat.js), the container version, a checksum; an index, then each entry on its own (project.json
    and the structure compressed with zstd, an XTC stored as it is, DCD / TRR compressed): project.json read without
    the trajectory, a damaged trajectory does not take the project with it. No encryption (open source: closed to unzip,
    not secret).
  - *Reading:* 0.12.0 tells the formats apart by the first bytes and reads both (project.json unchanged: no migration).
  - *Saving:* the new format; an old file is converted on its first save, after a notice (older versions will not open
    it). **No** "Save a copy for biomovies 0.11".
  - *Templates (.tbiomovies):* closed too.
  - *Older apps:* **0.11.5** recognises the signature and says a newer biomovies is needed, with Check for Updates;
    0.11.4 and before show the zip library's "Invalid or unsupported zip format".
  - *Escape hatch:* File > Export Project Contents... writes project.json, the structure and the trajectory to a
    folder (instead of unzip).
  - *Policy:* a container change is a MINOR when the new app reads both formats (Versioning policy, amended).
- **Done 2026-11-24** (branch feature/0.12.0-format-smooth): main-process/container.js (the index first, project.json
  first, zstd in 32 MB frames, XTC stored, CRC-32 each, written to a temporary file renamed over), read and written by
  fs-module.js / background.js, the notice on saving over a zip, templates, Project > Export Project Contents...; the
  smoke test saves twice. Log of that day.

## 14. Descriptions with several structures — to design (added 2026-10-20)
- Today: one Descriptions row; descriptions are stage overlays (text at one of nine positions), not tied to the
  structure, one at a time (a row cannot overlap itself).
- With several structures (item 8), one row is not enough: two descriptions are often wanted on stage at once (one per
  structure, or a title and a label). Options:
  - **A. Description tracks** (as text tracks in a video editor): N rows that belong to the movie, not to a structure. Two
    to start with, more added on demand; descriptions on different tracks may overlap in time. Simple model (`track`
    field, existing descriptions on track 0), and works the same with one structure or many.
  - **B. One description row per structure**: each structure row has its descriptions under it. It reads as "this text
    is about this structure", but a title for the whole movie belongs to none, and 3 structures mean 3 more rows.
  - **C. One row with automatic lanes**: overlapping descriptions stack into sub-lanes of the same row. The fewest
    rows, but dragging and selecting in stacked lanes is fiddly with the timeline library.
- Recommended: **A**, plus an optional structure tag on a description, used only to place it near that structure later
  if wanted. With two descriptions on stage at the same position, warn (or stack them) so they do not overlap.
- Export: captions are drawn from the DOM (`#stage .caption`), so several at once already work.
- **Version:** minor of 1.x (additive field with a default).

## 15. Animated descriptions — feasible (added 2026-10-20)
- Today a description appears and disappears at once, at a fixed position (nine places), with fixed opacity.
- Options, in growing order:
  - **Fades:** a fade in and a fade out per description (a duration each, or none), drawn as ramps at the ends of its
    timeline bar like clip fades. The cheapest, and most of the effect.
  - **Keyframed properties, like clips:** position (free x / y as % of the stage, dragged on the stage), opacity and size
    at its first and last keyframe, interpolated (linear or eased) in between: slide in, grow, drift.
  - **Presets:** slide in from a side, typewriter, highlight, built on the above.
- Rendering: descriptions are DOM overlays updated from the timeline's time (setFrameActionsC). The export draws them from
  the DOM frame by frame (useExport), so anything applied for a time in the editor is exported without extra work.
- Data: per-description fade durations and per-keyframe properties, with defaults that reproduce today's behaviour.
- Recommended order: fades first, then keyframed position / opacity / size, then presets if wanted.
- **Version:** 0.9.0 (decided 2026-10-21; minor: additive, with defaults); independent of 8, though it shares the
  description code with 14, which builds on it later.
- **Fades done 2026-10-22 (0.9.0, branch `feature/0.9.0-animated-descriptions`, not yet tested by the user):**
  `modules/captions/captionFades.js` (`fadeIn` / `fadeOut` in ms in the description's props, linear, shortened together
  when longer than the description), "Fade in (s)" / "Fade out (s)" in the panel, ramps on the description's bar, the
  export at the same opacity. See the migration log, 2026-10-22.
- **Position / size / opacity done 2026-10-22 (0.9.0, same branch, not yet tested by the user):**
  `modules/captions/captionAnimation.js` (values at the first keyframe, and with "Animate" at the last one too, eased
  in between), `captionDom.js`, descriptions placed from CSS variables, dragged on the stage (offset in stage heights),
  the panel's First / Last keyframe buttons, Opacity and Easing, the bar following the opacity, the export from the same
  state. See the migration log, 2026-10-22 (second entry).
- **Presets done 2026-10-22 (0.9.0, same branch, not yet tested by the user), as appear / disappear effects (the user's
  choice):** `modules/captions/captionEffects.js` (was captionFades.js): the fades' durations with an effect each, Fade,
  Slide from / to a side, Grow / Shrink, Typewriter, Highlight; Appear and Disappear rows in the panel. See the
  migration log, 2026-10-22 (third entry).
- **Also (user, 2026-10-22, same branch, not yet tested):** cloned descriptions after / before, and descriptions split at
  the cursor and joined, as clips (what plays does not change; a join gives a split description back). See the
  migration log, 2026-10-22 (fourth entry).

## 16. Exploration mode: the stage detached from the timeline — feasible (added 2026-10-20)
- **Need (user):** zoom and move freely to find something (e.g. where a residue is) without changing the keyframes'
  camera, then go back to the timeline's view. Independent of 8.
- **On:** a button in the Tools strip (and a shortcut). It is enabled when the timeline cursor is inside a clip; on a
  transition, a fade or an empty part of the timeline it is disabled (tooltip says why).
- **While on:**
  - The timeline is greyed out under an overlay ("Exploring: the timeline is paused") with a "Back to timeline"
    button. Playback, cursor moves, keyframe selection and New / Remove are disabled, and the status bar says so.
  - The stage is free: rotate, zoom, pan, center on a representation, hover for residue names. Camera moves are not
    saved to any keyframe (`bindOrientationSaving`'s autosave suspended).
  - Labels, distances, angles and representation changes are allowed and go to the clip under the cursor (and to its
    transitions, as today). They are normal edits, in the history.
  - With a trajectory, the stage stays on the frame shown at the cursor.
- **Off** (the button again, or Esc): the camera returns to the cursor's view (the keyframe orientation, or the
  interpolated one inside the clip; `applyOrientationToMolstar`), and the timeline comes back.
- **Optional:** "Use this view" when the cursor is on a keyframe, to copy the explored camera into it.
- **To decide:** undo while exploring. Proposed: it leaves the mode first, then undoes.
- **Pieces that exist:** the camera autosave to pause, `setInteractionEnabled` (stage interactive without a selected
  keyframe), the clip under the cursor as the edited clip (shared with 17), and putting the camera back.
- **Version:** minor (new feature, no project-file change).
- **Done 2026-10-21, tested by the user, released in 0.8.0:** `modules/timeline/exploration.js` (state, on / off, "Use this
  view"); the Explore tool (binoculars, first in the strip) and View > Explore Stage (Alt + Shift + E); a veil over the
  timeline with "Back to timeline" (and Esc); camera autosave, the timeline's camera and the timeline shortcuts paused;
  Center and Center in atom enabled (not saved); undo / redo, trajectory changes and the export window leave the mode
  first (as proposed). See the migration log, 2026-10-21 (third entry).

## 17. Edit a clip's representations with the cursor over it — feasible (added 2026-10-20)
- **Now:** the right panel (representations, trajectory controls) shows a clip only when one of its keyframes is selected.
- **Wanted (user):** the cursor over a clip is enough to edit its representations. On a transition, a fade or an empty
  part of the timeline, the panel shows nothing, as today without a selected keyframe.
- **While playing (the user's doubt):** a panel that changes with every clip would be noisy and costly (it is rebuilt
  per clip). Proposed:
  - while playing, or while the cursor is being dragged, the panel stays as it was (or shows a quiet "Playing…"
    placeholder);
  - when the cursor stops (playback paused or stopped, the drag released, a step with the arrow keys), it shows the
    clip under the cursor after a short delay (~150 ms), so stepping frame by frame does not rebuild it each time.
- **The stage and the camera:** a camera change still needs a keyframe (it is saved into one). With the cursor inside
  a clip but not on a keyframe, the stage stays read-only for the camera, as today. Picking atoms for labels and
  distances could work there (it is not a camera change). Free looking around is item 16.
- **Details:**
  - the "current clip" (`currentRepresentationName` / `setCurrentRepresentation`) follows the cursor's clip when the
    cursor rests, while a selected keyframe still takes precedence;
  - the status bar hints change ("Click a keyframe to edit it" becomes "Stop the cursor on a clip to edit it");
  - the trajectory controls follow the same rule.
- **Version:** minor (a visible change in how editing works; no project-file change).
- **Done 2026-10-21, tested by the user, released in 0.8.0:** `modules/timeline/cursorClip.js` keeps what is under the
  resting cursor (150 ms without a time change, not playing), worked out again on every timeline redraw; Controls.vue
  shows that clip with nothing selected (a selected keyframe still decides), shows a message while playing, and explains
  transitions / fades; status bar hints updated. The stage and the tools still need a keyframe (camera); picking for
  labels and distances is left to 16. See the migration log, 2026-10-21.

## 18. Trajectory settings in a floating window; the fit switch fixed — feasible (added 2026-10-20)
- **Now:** under the clip's representations, "Play trajectory for this clip" (switch) and a collapse button. Expanded:
  an explanation, range (inputs and slider), step, timeout, play in reverse, and "Fit clip in timeline" (switch, with a
  note of the length the clip will take).
- **Wanted (user):**
  - The switch stays in the controls panel, anchored at the bottom, separated by a border.
  - Switching it on opens a floating window with the settings (like the export window).
  - While it is on, a button in place of the collapse one reopens the window.
- **Proposals on top:**
  - *Not modal:* the export window blocks the editor, but this one should not. It stays open while the timeline is
    scrubbed and the stage is watched, follows the clip being edited (its name and colour in the title), can be moved,
    remembers where it was, and Esc closes it.
  - *The range shown on the stage:* while a range handle is dragged, the stage shows that frame, and goes back to the
    cursor's frame on release, so the start and end frames are chosen by sight (no extra preview needed when the window
    is not modal).
  - *Numbers that matter, at a glance:* how long the clip is, how long the settings need, and the playback speed
    (trajectory frames per second of video).
  - *The frame range on the timeline:* a tooltip on a striped clip (the stripes of the 2026-10-20 timeline look) with
    "frames 1–89, step 1".
- **The fit switch bug (user) -- minimal fix DONE 2026-10-20 (0.8.0):** switched off at once, the clip unchanged, and a
  notice of what is needed; also off when a fitted clip's keyframe is dragged by hand. The button below is still for 18.
  When the clip cannot grow enough (the next item is too close), it grew as far as it could,
  a notice says so, and the switch stays on. It is also saved, and keeps re-fitting the clip on every range or step change.
  - *Minimal fix:* switch it back off at once (a 1 s delay looks like a glitch), leave the clip as it was, and say what
    is needed: "the trajectory needs 8.0 s, there is room for 5.2 s: make room after the clip, shorten the range or raise
    the step". The same when a later range or step change no longer fits, or when the clip's keyframes are dragged by
    hand.
  - *Better (recommended):* replace the switch by a button, "Fit the clip to the trajectory", that acts once, plus the
    clip-length vs needed-length line above. An "on" switch that cannot keep its promise is the confusing part; a button
    either fits the clip or says why it cannot.
- **Version:** minor (UI; with the button, the stored `fit` flag is simply no longer read, so no file change).
- **Done 2026-10-21, tested by the user, released in 0.8.0:** `components/controls/TrajectoryWindow.vue` (not modal, follows
  the panel's clip, moved by its title and remembered, Esc / cross closes it; range with the dragged handle's frame on
  the stage, step, timeout, reverse; clip length, needed length and speed with a line on what happens; the one-shot
  "Fit the clip to the trajectory" button); the panel keeps only the switch and a button that opens the window;
  `timeline/trajectoryTooltip.js` (frame range on striped clips). See the migration log, 2026-10-21 (fourth entry).

## 19. Trajectories that keep playing through transitions — feasible, with a performance check (added 2026-10-20)
- **Now:** each side of a transition between two trajectory clips shows a fixed frame: the outgoing side the last frame
  of the clip before, the incoming side the first frame of the clip after (molstar/useComponents.js owner chains,
  `ownerFrame`). The trajectory stops for the transition's duration, and the cross-fade goes from one frame to the
  other. It was made so to avoid two different moving frames cross-fading (ghosting) and rebuilding both sides on every
  frame.
- **Wanted (user):** the trajectory goes on during the transition, adapting by itself when a clip's range changes, and a
  warning when the ranges do not allow it (e.g. clip 1 ends at frame 89 and clip 2 starts at 89: no frames left for the
  transition). Otherwise, a window with both clips' settings and a preview to adjust them.
- **Proposal (refined with the user, 2026-10-20): A and B make the item; C is optional, later.** The app never changes a
  clip's range by itself: the transition uses the frames the two ranges leave between them, and the user is warned when
  that will look odd.
  - *Speed:* a clip plays step ÷ timeout trajectory frames per video frame (`fitFrameAt`). Step 1 and timeout 1 means
    one trajectory frame per video frame (25 per second at 25 fps); timeout 2 shows each frame twice (half speed).
    Reverse playback counts as a negative speed.
  - *A. Both sides on the same frame, moving through the transition.* Both sides show one frame, going from the frame the
    first clip ends on (fA) to the frame the second starts on (fB). When the ranges leave the right number of frames
    for the speeds to join smoothly, the speed changes gradually from the first clip's to the second's (a linear ramp,
    which covers T × (s1 + s2) / 2 frames in a transition of T video frames). Otherwise the available frames are spread
    evenly. Worked out from the ranges each time, so it follows any range change. Since both sides show the same frame,
    there is no double image: only the representations cross-fade on moving coordinates. With fA = fB nothing moves, as
    today.
  - *B. A warning on a clear mismatch, with one-click fixes.* When the transition's speed differs clearly from the
    clips' (a full stop, about 2× slower or faster or more, or going backwards; the threshold to tune), a mark on the
    transition and a notice offer three choices:
    - start the second clip at fA + the matching number of frames;
    - end the first clip at fB − that number;
    - keep it as it is (the slow motion may be intended).

    Small differences pass silently.
  - *Examples:*
    - Clip 1 ends at 89, clip 2 starts at 93, a 1 s transition (25 video frames), both at speed 1. A spreads 4 frames
      over 25 video frames: slow motion at about 1/6 of the speed, then back to normal. B warns and proposes "start clip
      2 at 114" (89 + 25), "end clip 1 at 68" (93 − 25), or keep.
    - Clip 1 at speed 1 (timeout 1), clip 2 at speed 0.5 (timeout 2), a 1 s transition. A smooth slowdown from 1 to 0.5
      covers 25 × 0.75 ≈ 19 frames, so B proposes clip 2 starting at 108 (89 + 19). With 108 the motion eases down
      through the transition with no jump at either end. With 93: slow motion (~0.16), then up to 0.5, so B warns.
  - *C. The preview window (user's idea) -- not planned (2026-10-21: the user doubts it is useful; the trajectory window
    already shows a transition's frames, time, speed and fixes). Kept here in case it is needed:* in 18's window, when a transition between two trajectory
    clips is selected, both ranges side by side with the transition's frames between them, and a preview rendered off
    screen (as in the export window). Only if A and B turn out not to be enough.
- **Performance, to measure first:** both sides then change frame on every tick of a transition, and each frame change
  rebuilds that side's representations (heavy with surfaces). The export is not affected (it waits for each frame),
  but live playback may stutter. Since both sides show the same frame, they could share one model (one rebuild per tick
  instead of two). Measure on sars-cov.biomovies (surfaces, 52 k atoms).
- **Version:** minor (computed from the existing ranges, no file change).
- **Done 2026-10-21 (A and B), tested by the user, released in 0.8.0** (a video of sars-cov.biomovies came out well):
  `timeline/transitionFrames.js` (pure: the plan of the frames, the mismatch, the fixes; checked in node on the
  examples above: 89 → 93 gives "start clip 2 at 116 / end clip 1 at 66" with a span of 27 steps, 1 → 0.5 gives 109);
  both sides and the shared model follow the planned frame (useTimeline.js `ownerFrame`, `setFrameActions`); a "!" badge
  on mismatched transitions (timelineLook.js), a notice with the fixes when the cursor stops on one, the same in the
  trajectory window, and a tooltip. 'Backwards' (99 then 1; decided by the user 2026-10-21, option B): the old
  cross-fade is kept (no rewind through the transition), with the "!" and a notice saying the trajectory starts again
  (fixes offered only when they fit in the trajectory). See the migration log, 2026-10-21 (fifth entry).

## 20. Fades inside the clips — feasible, to decide (added 2026-10-22)
- **Wanted (user, after the descriptions' fades of item 15):** a clip's fade in / fade out inside the clip itself,
  drawn as a gradient on its bar, set in a new section at the bottom of the right panel (like the trajectory one).
- **Today:** a Fade In / Fade Out is an item of its own (a transition with one side) before / after the clip: it adds
  time, and during it the camera holds the clip's first / last view and a trajectory holds a frame.
- **Proposed (2026-10-22):** `fadeIn` / `fadeOut` on the clip (additive: minor); the clip's own representations,
  measurements and labels faded during its first / last seconds by the transitions' one-sided schedule, while the
  camera and a trajectory keep playing; ramps on the clip's bar; "Fade in (s)" / "Fade out (s)" at the bottom of the
  panel; at most the clip's length together; a fade out disabled before a transition (and a fade in after one); the
  clip whole on the stage while one of its keyframes is selected; split / join / clone carry them; nothing to add to
  the export.
- **To decide:** (A, recommended) replace the Fade In / Fade Out items -- no new ones, old projects keep theirs, with
  a "make it part of the clip" conversion; or (B) keep both (the item as a "still" fade that adds time). The user will
  decide later ("note this as an enhancement to decide in a future", 2026-10-22). See the migration log, 2026-10-22
  (fifth entry).

## 21. Copies of a biological assembly — option 2 built as deposited by default (2026-10-30); option 1 later (added 2026-10-29)
- **Found by Claude Code** making a movie of 6LU7 (log, second entry of 2026-10-29): biomovies shows Mol*'s default
  structure, the first biological assembly when the entry has one ('auto' in `createStructure`). 6LU7's file holds one
  protease (chain A) and one N3 (chain C); its assembly 1 is the dimer: two copies of each, with the same chain names
  and residue numbers. A selection matches every copy ("1-6:C": 98 atoms instead of 49; "145:A": 12 instead of 6).
  Some entries are the other way round: the file holds two copies and assembly 1 only one (the other is not shown; a
  selection of its chain matches no atoms).
- **What it breaks** (checked in node with biomovies' own selection code, log, fifth entry of 2026-10-29):
  1. framing, "within" and interactions around a selection take every copy (Claude's flight to N3 ended between the
     two pockets);
  2. describeStructure merges the copies ("chain A, 306 residues, 4734 atoms") and never says there are two;
  3. **an editor bug:** a label's or distance's saved atom ("145:A.SG/0") matches one atom per copy, and Mol* places
     it at the centre of them: about 20 Å off in 6LU7, once labels and distances are made again from the file (a
     project reopened, undo / redo). Not yet seen in the app.
- **To do in any case** (a fix, no file change): describeStructure says what is on screen ("the biological assembly,
  a dimer: 2 copies of chains A and C; a selection matches every copy").
- **To decide** (proposal of 2026-10-29; the user: "the decision can take a while"):
  - **Option 1, a selection names a copy:** "1-6:C copy 1", ":A copy 2", "145:A copy 1, 1-6:C copy 1"; without it,
    every copy (as now). In the panel's selection text, the commands, framing, within, interactions (Mol*'s operator
    names: ASM_1, ASM_2...). The saved atom of labels and distances gets its copy too (fixes 3; old ones without it:
    the first copy). For 6LU7: the dimer faded, the flight to one pocket. Minor (an older app refuses a selection
    with "copy"); small to medium.
  - **Option 2, the project chooses what is loaded:** at creation (start screen code form, createProject),
    "Biological assembly" (default, as now) / "As deposited" / another assembly when there are several; saved in the
    project file with a default (minor). Also covers huge assemblies (a virus shell of 60 copies) and the entries
    whose assembly leaves a copy out; not the dimer with one site in focus, nor bug 3 while the assembly is kept.
    Medium to large (the form, the command, the file, the five places a structure is created; not changeable in an
    open project).
  - **Recommended:** the description and option 1 in 0.10.0; option 2 later if asked, or with item 8 (which reworks
    loading). Also to decide: the wording ("copy 1", or e.g. "#1").
- **Decided (2026-10-30, the user):** option 2, with the structure **as deposited by default**. The user's idea: "download
  the Asymmetric Unit by default and add a checkbox (unchecked by default) ... for downloading the biological assembly";
  for the MCP, Claude asks which when both exist. The file downloaded already is the deposited entry (with the recipe
  of its assemblies): only what Mol* builds from it changes. Files opened from disk are shown as deposited too; done
  before part 3 of item 9.
- **As built (2026-10-30, log first entry):** `settings.assembly` (false: `createStructure(model, { name: 'model' })`;
  true: Mol*'s default, the first assembly) in the five places a structure is built (`useComponents.js`
  structureParams); saved in the project file; a file saved before has none and reopens as the assembly, as it was
  made (`setStructureSettings`, `?? true`: no migration needed). The start screen's code form: a "Biological
  assembly" box, unticked; createProject `assembly` (a code or a file, not with a trajectory or MDposit; its result says
  `shown`); **describeEntry** (new, read-only): an entry's chains as deposited and in its first assembly, from the
  file's recipe (`molstar/entryAssemblies.js`: 6LU7 two copies, 1AKE chain B left out, 1HSG the same), the download
  kept 10 minutes for the createProject after it; describeStructure says `shown` and the `copies`; the guide: describeEntry
  first, ask the user when they differ. Still open: option 1 (a copy named in a selection) for an assembly with copies,
  and bug 3 there (labels and distances between copies); another assembly than the first (not asked).
- **Decided (2026-11-03, the user): option B** (labels and distances keep their copy; selections still take every
  copy). Built: a stored atom on a structure with copies gets its Mol* operator, `145:A.SG/0@ASM_2`; one saved before
  without it takes the first copy (log, eleventh entry of 2026-11-03). Option 1 ("copy N" in a selection) not built;
  the sequence strip shows a chain's copies as one chain.

## 22. Select a clip with a double click; Cmd+click on macOS — small (added 2026-10-30)
- The user's list (2026-10-30): "Select a clip doing double click (the current ctrl+click can be left)". animation-timeline-js
  2.3.0 emits `doubleClick` (400 ms, 3 px) instead of the second mouse-down; on that click's mouse-up the library
  deselects all and moves the cursor (`_performClick`), so the selection is made after it. Found with it: only `ctrlKey`
  is checked (`useTimeline.js` onMouseDown), so Cmd+click does not select a clip on macOS. 0.10.0.

## 23. Fit a clip to its trajectory pushing what follows — small (added 2026-10-30)
- The user's list: "in trajectories, push all the timeline when there is no room for doing a fit clip. Warn or ask the
  user." The trajectory window's Fit button refuses when the next item is closer than the frames need
  (`useTimeline.js` fitToTimeline); the setTrajectory command already pushes what follows (`timelineCommands.js` ripple).
  The window asks first ("Make room by moving everything after 12 s later by 3.2 s?", with the descriptions left too short
  named), then ripples: one undo step. 0.10.0.

## 24. Labels set apart from their atom, with a line — medium to large (added 2026-10-30)
- The user's list: "labels are too much close to the atom they belong" (new-labels.png: the text out of the structure,
  a thin line to a small ring on the atom). Mol*'s labels are 3D text at the atom, so this is drawn as an overlay (as the
  descriptions), in the editor and in the export, from the atom's position projected every frame: the line follows
  the camera, the transitions and the trajectory. Decided (2026-10-30): the text dragged into place on the stage; one
  colour; the text travels with the atom (an offset from it on screen: a text placed beside the structure would see its
  line cross the structure when it turns 180 degrees); the 3D label stays as an option. The ring is drawn even when the
  atom is behind others. A new field in the project file with a default (minor). 0.10.0.
- Built 2026-11-02 (log, "callout labels"): callouts placed by themselves out of the structure (option C: 'auto' with
  `turn` and `gap`, the gap on the picture; crossing the middle, the text slides across with its atom) or where they
  were dragged ('fixed', `offset`); the Labels window's Style.
- Open, not to be built for now (the user, 2026-11-02): a label's position changed in a clip does not reach the labels
  of a clone of that clip (cloning copies them, unlinked). Options proposed: A, "Apply to the other clips" in the
  Labels window (the labels on the same atom take this one's style and position; small); B, a notice after a drag on
  the stage, "Also move it in N other clips? [Apply]" (small, shares A's code); C, clones linked as a transition's
  copies are, with an unlink (medium; changes in clips not on screen); D, copy and paste of a label's settings. Proposed:
  A, with B if labels are dragged on the stage a lot. To decide then: whether "the same label" is the same atom, or the
  same atom and text.

## 25. Project > Load Trajectory from MDposit removed — small (added 2026-10-30)
- The user's list: only the editor's Project > Load Trajectory from MDposit... goes (with its window, ModalMdposit.vue,
  and its IPC 'mdposit-load-trajectory'); Project > New Project from MDposit... (the start screen's menu) and the start
  screen's button stay. 0.10.0.

## 26. Sequences — medium (added 2026-10-30)
- The user's list: "Sequences. Molstar shows sequences, but I would need an UX proposal". Proposed (2026-10-30): our own
  strip (Mol*'s SequenceView is React, looks unlike the app, and its clicks go through the plugin's interaction
  behaviours that the app's picking uses), toggled from the tools strip, between the stage and the timeline: one row per
  chain, one letter per residue; it follows the clip under the cursor (residues tinted by the representations that show
  them, a mark per representation); both ways: hover a residue -> highlighted on the stage, a click keeps it; hover an
  atom -> its residue lit in the strip; "Center on it" with the Center tool's rules; a range dragged -> "Use as
  selection" for one representation (the one selected in the panel, or chosen from a list). Selecting in the strip
  changes no representation by itself. The user: a design draft before building the several-representations part.
  0.10.0.
- Design draft (2026-11-02, to be approved by the user before building):
  - The strip: a "Sequence" button in the tools strip (mirrored in EditorBackdrop.vue) shows it between the stage and
    the timeline. One row per chain: its name and kind at the left, one letter per residue, a number every 10; ligands
    and ions as named blocks after their chain, the waters as one block; scrolled sideways. Off by default.
  - It follows the clip under the cursor: under the letters, one thin lane per representation of the clip, a bar where
    it shows those residues, in its colour (a single colour) or a colour of its own (a scheme), with a legend at the
    left ("1 Cartoon · protein"); a hidden representation's lane faint; a click on a legend selects that representation
    in the panel. In a transition or a fade: the clip nearest the cursor, faint, nothing editable.
  - Both ways: hovering a residue lights it on the stage; hovering an atom on the stage lights its residue in the strip.
    A click selects a residue (Shift+click a range, a drag a range, Cmd+click adds), kept highlighted on the stage.
  - Selecting changes no representation. With a selection, a bar of actions: Center on it (the Center tool's rules);
    Show in ▾ (a representation of the clip); Hide from ▾ (those that show some of it); New representation (its
    selection as custom text); Clear.
  - Show in / Hide from edit that one representation's selection text (one undo step; the panel shows the new text).
    The custom grammar grows to allow it: keywords as terms ("ligand, 25:A") and an "except" part ("protein except
    25:A, 30-32:A"), which anyone can also type. A selection by distance cannot be edited from the strip (said).
  - No file format change (selections are already text). Not in videos. Two steps: 1, the strip, the lanes, the two-way
    hover and click, Center; 2, Show in / Hide from / New representation with the grammar.
  - The mockup (2026-11-02, with a working prototype): https://claude.ai/artifact/BnRDuknLtjoqUsjahFJZs5
  - Proposal 2 (2026-11-02, after the user found the first too complex; same mockup link, version 3): options 1.A,
    2.A / 2.B, 3.A. The strip lists every chain (its name and number of residues only, no molecule name), two chains
    high at most then scrolling, lower with one chain; a Go to field; no lane menus. Nothing but the sequences, and a
    hint, until a representation is selected in the clip panel (new: a click on its card, one at a time, not saved).
    Then one thin lane (half the old height) shows its residues (lighter and dashed where it draws part of a residue:
    backbone, side chains, an atom). Both ways: a panel change moves the lane; a click in the strip adds or removes a
    residue (a drag a range, Shift+click from the last), and the selection becomes Custom, the list of its residues as
    ranges by chain (never ":B", which takes the chain's ligands and waters too; with the waters in, "not ..."). A
    distance selection becomes a fixed list; the last residue is not removed; the waters are chosen in the panel. The
    Custom text learns negative residue numbers ("-7-7:I", "-7--6:J"; RANGE_CHAIN_PATTERN reads only positive ones).
    No file format change (minor). Steps: 1, button, strip, selecting a card, the lane, hover, Go to; 2, editing.
  - Decided by the user (2026-11-02), no new mockup:
    - Transitions and fades: 2.A (the nearest clip's selected representation, faint, read only).
    - The lane's room is always there, under every chain, with nothing selected too: selecting a representation
      fills it, with no jump in the strip's height.
    - A click anywhere on a representation's card selects it, its selection list and its Custom text included: starting
      to edit a second representation makes it the selected one at once (the mockup kept the first until the field
      was left).
    - Accepted by the user ("go", 2026-11-03): a representation can be selected only while the strip is shown (the frame means nothing
      without it); hiding the strip clears the selection. The selection belongs to its clip and is kept for the
      session: going back to a clip shows the representation selected there before, if it still exists; a clip
      without one shows the hint.
    - Decided 2026-11-03 (the user): the selection text gets a keyword limited to a chain, `water:A`, `ligand:B` (any
      keyword, with the other terms: `water:A, 25-27:A`), so that one chain's waters or ligands can be selected; with it
      step 2 edits the waters block from the strip (writing `water:A`). To build with step 2. The Sequence button's icon:
      fa-bars-staggered.
    - Step 2 tested (2026-11-03): an edit of a Backbone / Side chains representation turns it into a list of whole
      residues, side chains included (kept, option A); keeping the atom part (`backbone in 1-57:A, ...`) not built.

## 27. Ready-made templates; a template applied to the open project — large (added 2026-10-30)
- The user's list: templates by default (for a structure and for a structure with its trajectory); on the start screen
  an "Open template" window (as the export window) to choose the template and the structure (a file or a PDB code; a
  file and its trajectory or MDposit); and a template applied to an open project (asking to save it first; the
  structure kept; only templates of its kind offered). Found: a template today is a whole project without its
  structure (`.tbiomovies`: project.json); applied to another structure, nothing checks its selections, only the cameras
  are rescaled, and the frames check for a trajectory template was lost with NGL (`setAllFrameCount` unused).
  Decided (2026-10-30): the ready-made templates are scripts of commands (keywords such as protein and ligand, cameras
  framed on the structure loaded), kept inside the app; the user's own templates keep working. 0.11.0.
- Step 1 (2026-11-03, log thirteenth entry): the two templates written by Claude Code from a prompt and tested on five
  structures (`tests/scripts/templates/structure.json`, `trajectory.json`); with them, a script command's `"needs":
  "<keyword>"` (skipped when no atom matches: the ligand close-up on a structure without ligands; a mark, not "skip what
  fails", since a skipped addClip shifts the clip numbers) and setTrajectory `maxDuration` (the step chosen from the
  frames: the trajectory clip about as long on any trajectory). Left for later: several ligands far apart (the close-up
  frames them all). Next: the scripts inside the app, the "Open template" window, a template applied to the open project.
- Decided (2026-11-03): a window with a preview video of each ready-made template (the user: seeing beforehand how the
  movie looks matters); Apply Template makes a new project from the open one's structure (saved first if asked); both
  ready-made templates and files offered, with what may not work shown (especially for files).
- Step 2a (2026-11-03, log fourteenth entry): the window (ModalTemplates.vue) from the start screen's "New project from
  template", the scripts in `src/templates/` run on the new project, a file's contents and warnings, a file's frames
  fitted to another trajectory. Previews: `src/templates/structure.mp4`, `trajectory.mp4` (exported by the user).
  Next, 2b: Project > Apply Template... in the editor.
- Step 2b (2026-11-03, log fifteenth entry): Project > Apply Template...: the window with the templates of the
  project's kind; the project's files copied, asked to be saved, closed, and the template opened on the copies.

## 28. A template opened with a downloaded structure — small (added 2026-10-30)
- The user's request: Import template asks today for local files only (main-process/fs-module.js openTemplate: an info
  box, then a file dialog; a trajectory template asks for the structure and the trajectory). Once the template is
  chosen, show a reduced copy of the start screen's New column with the four sources: a structure file, a PDBe code, a
  structure and trajectory files, an MDposit entry.
- Found: the downloads exist (background.js new-project-code, mdposit-new-project; Home.vue's code form and
  MdpositForm.vue); only where their result goes changes (into the template's project.json instead of startNewProject).
- To decide: all four sources, or only the two that fit the template's kind (a structure template: file, code; a
  trajectory template: files, MDposit). Decided (2026-10-30): only the two that fit. 0.10.0. Item 27 reuses this
  chooser. Built 2026-10-30 (main-process/templateImport.js, Home.vue).

## 29. Copy a representation to other clips — small (added 2026-11-04)
- The user's request (before 0.12.0, in 0.11.1): copy representations from one clip to another. Proposed: A, a "Copy
  to..." list of the clips on each card; B, copy and paste; C, dragging a card onto a clip. Decided (the user): B
  without Cmd+C: a "Copy to other clips" button on each card puts it in biomovies' clipboard; next to the panel's +, a
  paste button, only while something is copied, adds it to the clip on screen; a clip that already has an identical
  representation is skipped, with a warning. Patch (UI, no project-file change): 0.11.1.
- Built 2026-11-04 (log, first entry of 2026-11-04).

## TODO (open checks)
- **Trajectory check, warning case untested** (item 5, 2026-10-14): no topology/trajectory pair with the SAME atom count but a different system (or atom order) was at hand to test the geometric warning of `checkCoordinatesMatch`
  ("Continue anyway / Cancel"). Test both buttons when one is available (e.g. a trajectory of another system with the same atom count, or a structure whose atoms were reordered).

## Separate finding (security)
`/Users/gbayarri/projects/biomovies/electron/.env` contains a GitHub token used by `main-process/updates.js`; it should be
revoked and the releases check made unauthenticated (part of 7, or a quick standalone fix first). Done 2026-11-03: the
check is unauthenticated and nothing reads `.env`; the token was never committed nor packaged; revoking it and deleting
`.env` are left to the user.

## Verification (per enhancement)
Manual testing by the user in `npm run electron:serve` and the packaged `.app` (no Playwright); lint/build/package/codesign
cycle; for 2 and 8, open old sample projects of each version; for 4/6, test offline/invalid ids; for 7, a test release on GitHub.

## Log

(dated sections per enhancement are appended below)

### 2026-10-13 -- 1. Custom keyframe glyphs (branch `feature/keyframe-glyphs`)
**Decision (user):** SVG glyphs.
**Implementation:** new `src/modules/timeline/keyframeGlyphs.js` `installKeyframeGlyphs(timelineObject, resolveGlyph)`, installed in `Timeline.vue` right after `timeline.object.initialize(...)`.
It wraps the library's per-instance `_renderKeyframes`: the keyframes that get a glyph have `style.shape` set to an unknown value during the original call (the library draws nothing for them and still
restores its canvas state), then put back, and the glyphs are drawn at the same place, in the box the library computed for the real shape (rect: its box; circle: centre +/- radius). Hit-testing and the
rectangle selection keep the real rect/circle geometry. Glyphs are SVG path data in a 10x30 box drawn with `Path2D` in the keyframe's own colour (selected colour when selected), clipped below the header.
`resolveKeyframeGlyph` (Timeline.vue) derives the glyph from what the keyframe is, so old projects get them too: `transition-start` (bar + tip pointing into the transition) / `transition-end` (mirrored) for
the two ends of a transition and the clip side of a fade; `fade-in` (wedge growing from a point) on the outer keyframe of a fade in (`init === null`, first keyframe); `fade-out` (wedge shrinking to a point) on the
outer keyframe of a fade out (`end === null`, last keyframe). Clips and captions are unchanged.
**Status:** lint/build/package/codesign pass. Not yet tested by the user; the glyph shapes are a first draft to adjust.
**Second iteration (user feedback `new.png` vs `old.png`: glyphs overlapped the clip rhombs; fade ends should sit at the fade's border; transition glyphs without x-scale and without the bar):** every glyph is now
anchored on its keyframe's time position (rect: box centre; circle: its centre) and drawn on ONE side of it, inside its own item -- `transition-start` a 6 px tip pointing right, `transition-end` the mirror,
no bar -- or, for the outer end of a fade, a 8 px wedge at the fade's border pointing outwards (fade in: point to the left; fade out: point to the right). No horizontal scaling: paths are in pixels; only the height
follows the keyframe's box (30 px for rects, 16 px for the circle-shaped fade ends). Clip rhombs untouched.
**Third iteration (user: transition glyphs too narrow; want borders like the rhombs):** transition tips are now 8 px wide (same as the fade ends) and 28 px tall; every glyph gets a 1 px dark border (`strokeColor`, black like the
library's default rhomb border), with the path scaled instead of the context so the border keeps its width.
**Fourth iteration (user mock-up `timeline-ok.png`, `kf-border.png`):** the border is no longer black: like the library's rhombs it is a slightly heavier tone of the clip colour -- the glyph's own colour mixed 50/50 with the row background
(`rowsStyle.fillColor`, so it follows the theme). Fade ends are now ramps evoking the fade, full row height (30 px) like the transition tips: fade in = vertical edge at the keyframe and a slope down to the left (rising from nothing),
fade out = the mirror (falling to nothing).
**Fifth iteration (user `now.png` / `limit.png`: glyphs stood a couple of pixels above and below the clip bars):** the glyph's height and vertical centre now come from its group's bar (`viewModel.groupViewModel.size`, the clip/transition bar
the library draws), minus 1 px for the outer half of the border, instead of the keyframe's own 30 px box.

### 2026-10-14 -- 2. Retrocompatibility (branch `feature/version-compat`)
Glyphs (1) merged into `master` as `1fac0ed`.
**Survey:** sample files available: 0.2/0.5 (`tests/files/test.biomovies`, inner version 0.5.0), 0.4.0 (`tests/files/test.tbiomovies`, `tests/files/template.json`), 0.5.0 (`~/Downloads/t.tbiomovies`), 0.5.1 (`tests/files/project.json`), many 0.6.0.
A key-shape diff of their `project.json` against the 0.6.0 files shows only additive changes (captions/measurements/labels absent because those files have none; `showInteractions`, `ambientOcclusion`, `entityCounter`, `kind`,
`copy_of_parent` new and already defaulted or backfilled by the code) and one removed key (`representations[].count`, ignored). Ids of older files are `repr_N`/`trans_N` (disjoint from the new `id_N`, handled by `computeInitialEntityCounter`).
Keyframe orientations are NGL-format matrices in every version (the app still stores and interpolates them that way).
**Implementation:**
- `main-process/common.js` `checkVersion`: same MAJOR as the app -> accepted (older: migrated in the renderer; newer minor/patch: opens with a warning dialog); different major or no version -> refused. New `compareVersions` (numeric per part).
- `main-process/updates.js`: release tags sorted/compared with `compareVersions` (as strings, v0.10 sorted before v0.9).
- `src/modules/molstar/useProjectMigration.js` moved to `src/modules/structure/projectMigrations.js` and finally wired: `Home.vue` 'file-open' runs `runMigrations(json)` before `setStructureSettings` / `setStructureStorage` (projects, templates,
  direct opens). The obsolete NGL-matrix -> Molstar-snapshot camera migration was removed (it would have broken files: orientations stay matrices); the identity-fields backfill (`kind`, `copy_of_parent`) stays.
- Checked offline with node on the 0.4/0.5/0.6 samples: no errors, idempotent, 0.6 untouched, 0.4 template backfilled.
**Not yet tested by the user.**
**Revised (user, 2026-10-14):** old files (0.2–0.5) open with nothing on stage; not worth fixing. Instead: `0.6.0` is the baseline, older files are refused with a clear message (`MIN_SUPPORTED_VERSION`), and a versioning
policy (top of this file, "Versioning policy") defines what a patch/minor/major means for the file format from now on. `checkVersion`: >= 0.6.0 and same or older major -> opens (older -> migrations; newer minor/patch -> warning);
older than 0.6.0, newer major, or no version -> refused. Implied bump of this item: patch.

### 2026-10-14 -- 3. Start screen inside the stage (branch `feature/start-screen`)
Versioning (2) merged into `master` as `879e958`.
**Approach (lowest risk):** the Home route stays (it owns the IPC handlers for opening/saving and the reset on close), but it no longer looks like a separate page: `Home.vue` now draws a still picture of the editor (empty light stage with the
tools strip, dark controls panel, timeline toolbar/ruler/two rows) dimmed behind a Blender-like dialog. The real editor (`Main.vue`) still mounts only once a structure is loaded, so nothing can be done before.
- **Dialog:** banner (logo, name, version name, version); "New" (new project, new project with trajectory, import template, with their shortcuts), "Open" (open project), "Recent projects", "Help" (documentation, get started,
  create a video, tutorials, gallery), update notice, copyright.
- **Recent projects (new):** `main-process/recent.js` keeps the last 8 projects in `userData/recent.json` (the OS list cannot be read back and is macOS-only); added on open project, direct open/double click of a `.biomovies`, and on every
  successful save; missing files are dropped when listed. IPC: `get-recent` (handle) and `open-recent`, which goes through the same path as a double-clicked project (`openProjectFile`, extracted from `openDirectProject` in
  `background.js` so the window handlers are not registered again).
- **Window:** opens at full size (`openMainWindow`) and keeps it when a project is closed (`resizeWindow` type 2 only switches the menu now).
**Implied bump:** minor (UI feature, no project-file change). **Not yet tested by the user.**
**Round 2 (user feedback):**
- **`sars.biomovies` "Malformed project file" after a save -- a pre-existing bug:** the archive was made by Finder (it carries `__MACOSX/._project.json`, macOS metadata). Opening matched the project file with `files.find(item => item.includes('json'))`;
  saving through adm-zip rewrote the archive with its entries sorted, `__MACOSX/._project.json` came first and was taken as the project (not JSON -> error). Data intact (`unzip -t` OK). Fix (`fs-module.js`): `projectEntries`
  ignores `__MACOSX/` and `._*` entries, `findEntry` matches the exact file name (project.json, structure, trajectory) before falling back to "contains"; saving into an existing archive also deletes those metadata entries (`background.js`).
- **Logo:** `logo_white.png` is 40% transparent by itself; the banner now uses the opaque app icon `logo.png`.
- **Closing (Cmd+W) while playing -- pre-existing:** the playback interval outlived `Timeline.vue` and kept calling `setTime` on the shared `timeline.object` (console loop "Component should be initialized first" / "Context is not initialized"), then dragged the next
  project's cursor along (empty stage until reset). `Timeline.vue` `onBeforeUnmount` now clears every interval (play, auto-play, step, push frames) and the shared `playerStatus.playing`.
- **No blank page while a project loads:** `LoaderProject.vue` now shows the same editor picture (`EditorBackdrop.vue`, split out of Home) with a dialog (`StartBanner.vue` banner + spinner + "Loading project…", the trajectory note when there is one,
  "Closing project…" on close) instead of a white page with a spinner at the top left, both in Home (right after a file is chosen) and in Main (until the stage is ready), so the switch from Home to Main is hidden.
**Round 3:** banner logo = `logo_white_100.png` (opaque white logo provided by the user). macOS menu: closing the window (red button) with a project open left the app alive with the PROJECT menu (the window's close handler resets `shared` but never the menu),
which was still there when the dock icon opened a new window on the start screen; `window-all-closed` now sets `menu_init` (pre-existing bug, made visible by the start screen).
**Round 4 (pre-existing bug):** with the window closed but the app alive (macOS), opening a project from the dock menu or Project > Open Recent threw "Object has been destroyed" (`openDirectProject` used the destroyed `shared.mainWindow`).
`background.js`: `ensureMainWindow()` creates the window again when it is gone (start screen, handlers, release check) and waits until the start screen can receive 'file-open'; the window handlers (external links, ask before closing a
project) are registered once per window by `setMainWindowHandlers` (they were added again on every direct open).
Then: with `npm run electron:serve` the recreated window stayed on the start screen (the fixed 500 ms wait after load was too short for the dev server); now `Home.vue` sends `start-screen-ready` once mounted and `ensureMainWindow` waits for it (15 s give-up).

### 2026-10-14 -- 4. New project from PDBe (branch `feature/pdbe-download`)
Start screen (3) merged into `master` (`ae3c9f6`, `e8d5a4a`).
- `main-process/pdbe.js` `downloadPdbe(id)`: validates the code (`^[0-9][a-z0-9]{3}$`, case-insensitive), `net.isOnline()`, `net.fetch(https://www.ebi.ac.uk/pdbe/entry-files/download/{id}.cif)`; 404 -> "no entry" (checked: a missing code
  answers 404 with an HTML page; existing ones 200 with `data_XXXX`), other HTTP errors / network failures / a body that is not mmCIF or has no `_atom_site.` -> clear messages. Saved to `temp/biomovies-pdbe-XXXX/{id}.cif` and that folder becomes
  `settings.tmpPath`, so it is removed when the project is closed (`removeTmpFolder`); saving the project zips the cif as usual.
- `background.js` `new-project-pdbe` (handle): refuses while a project is open; on success sends `file-open` / `file-path` and starts the project exactly like "New project" (`openSingleFile`).
- Start dialog (`Home.vue`): "New project from PDB code" opens an inline form (code field, Open, error/note line, "Downloading…" while busy); menu Project > "New Project from PDB Code…" (Cmd/Ctrl+Shift+P, start-screen menu) opens the same form
  (`show-pdb-form`, removed with the other listeners on project close).
**Implied bump:** minor. **Not yet tested by the user.**
**Round 2 (pre-existing, same family as the Open Recent bug of item 3):** with the window closed but the app alive (macOS), the start-screen menu items New Project, New Project from PDB Code, New Project with Trajectory, Open Project
and Import Template threw "Object has been destroyed" (they used `shared.mainWindow`). They now get the window through `shared.ensureMainWindow()` (the same helper as Open Recent, exposed on `shared` because menu.js cannot import
background.js), which recreates the start screen and waits for it before the file dialog / form.
**Round 3:** the background log showed "Releases API rate limit exceeded for 84.88.74.213" -- the GitHub release check (`main-process/updates.js`), not the PDBe: unauthenticated GitHub API calls are limited to 60/hour per IP (shared by the whole
institute network) and `checkReleases` asked at start-up, at every project close (start screen back) and on window recreation. Now the latest release is fetched once per app session and reused; a failed check (offline, rate limit)
is retried at most every 30 minutes, and logged in one line ("Releases check skipped: ..."). The rest of the update work stays in item 7.

### 2026-10-14 -- 5. Load a trajectory into an open project (branch `feature/attach-trajectory`)
PDBe (4) merged into `master` (`b12f321`, plus the release-check fix `185ff59`).
**Topology/trajectory check (user question: can we warn when they do not match?):** `checkCoordinatesMatch(model, coordinates)` in `molstar/useComponents.js`, used by BOTH ways of loading a trajectory:
(1) atom count -- every frame must have exactly the structure's number of atoms, otherwise it cannot be used: error, nothing loaded; (2) geometry of the first frame -- pairs of consecutive atoms of the same residue are almost all within 4 A
in a real structure; if that fraction falls below 80% of the structure's own in the trajectory (same count, different system or atom order) -> warning with "Continue anyway / Cancel" (`confirm-warning`, a main-process dialog).
New project with trajectory / reopening one: error or Cancel -> message and back to the start screen. Cheap (one pass over the atoms), no false alarm expected for a minimised vs. production geometry, and unit-agnostic (nm vs A only shrinks distances).
**Load Trajectory (Project menu, Cmd/Ctrl+Shift+L, only without a trajectory):** main sets `shared.isTraj/trajPath` and sends `attach-trajectory`; `MolstarViewport.vue` reads it (`traj-content`), `attachTrajectory` parses it, runs the check, then
(`beforeSwap`) deletes every representation (`deleteAllRepresentations`), deletes the old structure, builds `TrajectoryFromModelAndCoordinates` on the existing model and a new structure, and the viewport redraws everything (`redrawStage`),
gives every clip/transition/fade the full frame range (`setAllTrajectoryRanges`), sets `isTraj`, restarts the history (an undo across the attachment would bring back a project without trajectory), marks the project unsaved, and re-applies the
current moment. Answer to the main process `trajectory-attached` (error -> dialog and `shared` reset). `Main.vue` now reads `isTraj` from the store, so the trajectory controls and the "Fit trajectory" switch appear without reopening;
the loader says "Loading trajectory…". Saving: a trajectory that is not in the existing archive yet is added (a plain Save used to rewrite only `project.json`); `Home.vue` keeps the new path for that (`attach-trajectory`).
**Implied bump:** minor (the project file can now gain a trajectory after creation; same format). **Not yet tested by the user.**
**Round 2 -- Remove Trajectory (user request):** Project > "Remove Trajectory…" (only with a trajectory; confirmation "cannot be undone"): `detachTrajectory` (`molstar/useComponents.js`) finds the trajectory node under the structure
(structure -> model -> `TrajectoryFromModelAndCoordinates`, whose `modelRef` is the plain model it was built on, kept alive in both ways of loading a trajectory), deletes the trajectory, its coordinates and their data node, and builds a
structure on the plain model again; the viewport redraws everything, `resetAllTrajectorySettings` puts every clip/transition/fade back to the no-trajectory defaults, `isTraj`/`fitFrames` off, history restarted, unsaved. Main resets
`shared.isTraj/trajPath` (`trajectory-detached`); saving into the existing archive deletes the trajectory file from it; `Home.vue` forgets the path. The untested geometric warning is listed under TODO.
**Round 3:** after Remove then Load Trajectory, "Trajectory auto-play without Fit clip in timeline is not supported" and the clip's "play trajectory" switch did nothing: Remove had switched `fitFrames` ("Fit trajectory") off, and the trajectory panel of a clip
(`TrajectoryControls.vue`, `v-if="show && fitFrames"`) and the per-tick playback only work with it on. Remove no longer touches it, and Load Trajectory switches it on (the only trajectory playback the Molstar viewer supports).

### 2026-10-15 -- Start screen: the editor picture behind it closer to the real editor (follow-up of item 4)

**Request (user):** make the `ss-editor` picture behind the start dialog (`EditorBackdrop.vue`, also behind the project loader) look more like the final editor: the tools strip with its buttons and real size, the timeline with its tones of grey, the ruler ticks, the 1 px lines between rows.
**Change (`src/components/common/EditorBackdrop.vue` rewritten):** every size and colour copied from the real component, through the same theme variables, compared with `paper/interface_paper.png` and with a headless Chrome render of the component:
tools strip as `Tools.vue`/`Handler.vue` (45 px panel, grip, the ten 2.2x2 rem grey buttons with their default icons); split.js gutters (7 px, with the grip images); controls panel (empty: its top bar with `+`, eye and collapse only appears once a keyframe is selected, so it was removed after the first review); timeline 160 px (what `Main.vue` sizes it to): toolbar with timer,
New pill, the buttons/separators (disabled ones as with nothing selected); outline column (15 %, header 45 px, 1 px lines); canvas as animation-timeline-js draws it with the options in `globals.js` (45 px header, major ticks dashed every 120 px with their
second, small ticks every 24 px, 25 px left margin, 35 px rows 2 px apart, cursor at 0 with its cap); status bar. The timeline canvas colours are not CSS, so they got theme variables (`--tml-fill`, `--tml-header`, `--tml-tick`, `--tml-row`, in `main.css`
and `globals.js` themeColors.css with the same dark/light values as themeColors.timeline), and the picture follows the theme.
**Keep in sync (user request):** the picture is a hand-made copy, nothing updates it. Any change to the tools strip (a new tool, an icon), the timeline toolbar, the timeline canvas options/colours or the editor layout must be
mirrored in `EditorBackdrop.vue`; its header comment lists what maps to what, and each source (`Tools.vue`, `Timeline.vue`, `Main.vue`, `globals.js` timeline options and themeColors.timeline) has a `KEEP IN SYNC` note pointing to it.
**Implied bump:** patch (UI only). Tested by the user (2026-10-15: "Perfect").

### 2026-10-15 -- Editor layout: start message, divider dragging, taller timeline, corner handle (branch `feature/editor-layout`)

**1. Message in the representations panel when a project opens (user):** a project (new or opened) starts with nothing selected and the panel was empty. `Controls.vue` had three independent conditions; the message's
(`!isKeyFrame && !isKeyFrameCaption && !currCaption || !currRepr`) is false with nothing selected because `currentCaption` keeps its default `'caption_1'` (deliberately set on every load, `structureSettings.js`); it only appeared after
clicking an empty time (which clears it). Now `showRepresentations` / `showCaption` as before, and `showMessage` = neither of them (so a selected transition keyframe gets it too).
**2. Stage colour flashing over the representations panel while dragging the divider (user, `separator1/2.png`, `separator.mov`):** Molstar sets the canvas size in px (`setCanvasSize`) and resizes it only from a ResizeObserver on its parent,
debounced 50 ms and throttled 100 ms (`mol-plugin/context.js`), so during the drag the canvas kept its old width and, nothing clipping it, painted over the panel. `#split-stg` now has `overflow: hidden`, and while any divider is dragged
both canvases are resized once per animation frame (`refreshCanvases` in `Main.vue`: `plugin.handleResize()` and the timeline's `rescale()` + `redraw()`; the timeline used to rescale only on window resize). At the end of a drag the tools strip is
moved back inside the stage if the stage shrank under it (it would be clipped now).
**3. Taller timeline (user, thinking of item 8):** the timeline stopped at 160 px (`MAX_TIMELINE_HEIGHT`, Split.js `maxSize`, and a window-resize rule that forced it back). It still opens at 160 px (`INIT_TIMELINE_HEIGHT`), but can grow until the stage
keeps 35 % of the window (`MIN_STAGE_FRACTION`; the stage minimum used to be 65 %). Vertical scrolling for more rows is noted under item 8.
**4. Corner handle (user):** a 15x15 px handle (`.gutter-corner`, `cursor: move`) where both dividers meet; dragging it moves both (`startCornerDrag`: `setSizes` on both Split.js instances, same limits and snapping, letterboxing off during the drag).
It is a child of the stage/representations divider at its bottom end, so it follows it; that divider got `z-index: 4` to be above the timeline divider. Status bar hint "Drag and drop to modify Stage, Representations and Timeline sizes at once".
**Round 2 -- message text cut in a narrow panel (user, `message.png`):** next to the 75 px image only `width - 157` px are left for the text (23 px at 180 px, the narrowest width before `Main.vue` swaps the message for the error image), so words
spilled out of the box. `#controls` is now a CSS size container; at 300 px or less (`@container`) the image goes on top, the text below, and the font follows the panel width, `clamp(12px, (100cqi - 66px) / 8.5, 16px)`
("representations", the longest word, is ~8.5 em wide); above 300 px the side-by-side layout at 16 px is kept. Checked with a headless Chrome render at 180/220/260/300/301/400/500 px: no cuts.
**Implied bump:** patch (UI only). **Not yet tested by the user.**

### 2026-10-15 -- Item 6: trajectory from MDposit (branch `feature/mdposit-trajectory`)

**API (checked against the server's OpenAPI description, `/api/rest/docs`, and by hand):** `https://mdposit.mddbr.eu/api/rest/v1/projects/{acc}` (data: `metadata.NAME/atomCount/frameCount`, `mds` = replicas), `/structure?selection=` (PDB),
`/trajectory?format=xtc&frames=&selection=` (chunked, no Content-Length). The global server 302s to the node with the data. Replicas: `MD-A001R6.2`. Frames: 1-based `a-b`, `start:end:step`, comma lists; out of range -> 400 with a message.
Findings that shaped the code: (a) a selection that matches nothing (or is invalid) is answered with the WHOLE system and the same status 200 as a real selection; (b) some requests got no answer for 25-200 s and the same request then answered in
0.5 s (transient, not reproducible on demand); (c) ~3.8 bytes per atom and frame in XTC.
**Main process (`main-process/mdposit.js`):** `getMdpositInfo` (accession also found inside a pasted URL), `downloadMdposit` (structure, then trajectory streamed to the project's temp folder with progress events; no answer in 30 s -> retry, 3 attempts; no data for 60 s
-> error; XTC magic number checked; 0-atom structure -> clear error), `cancelMdposit`. A selection that returns every atom asks "Continue with all atoms / Cancel" before the trajectory (native dialog, `background.js confirmWholeSystem`).
`background.js`: `mdposit-info`, `mdposit-new-project` (opens like "New project with trajectory": `shared.isTraj/trajPath`, `file-open`), `mdposit-load-trajectory` (attaches like Project > Load Trajectory: `attach-trajectory`, the item-5 check and
`trajectory-attached` answer apply), `mdposit-cancel`, progress on `mdposit-progress`.
**UI:** `src/components/common/MdpositForm.vue` (accession + Look up; then name, atoms, frames, replica, frames expression with a default of at most ~200 frames, atom selection (NGL syntax), estimated size with a warning above 500 MB, Create/Load,
progress text, Cancel). Start screen: "New project from MDposit" (⇧⌘M, also File menu of the start screen) opens it inline (`Home.vue`; the start dialog now scrolls when taller than the window). Editor: Project > "Load Trajectory from MDposit…"
(⌥⌘L) opens it in `ModalMdposit.vue` (closing it cancels a download). Files are named after the accession (`MD-A001R6-2.pdb/.xtc`) and saved into the project like any trajectory (item 5's save path).
**Tested here:** the main-process module against the real server through a Node stand-in for `electron` (info, pasted URL, missing accession, replica, structure + trajectory with selection, the whole-system confirmation, an out-of-range frame
error, cancel); the form rendered in headless Chrome. **Not yet tested by the user in the app.**
**Round 2 (user feedback):**
- *Paste in the PDB code / accession fields:* on macOS text fields only get Cmd+X/C/V/A and undo through menu items. The start-screen menu had no Edit menu, and the editor's Cut/Copy/Paste items used `selector` (an option Electron does not have), so they did
  nothing. Edit menu with roles added to the start-screen menu; the editor's items now use `role` (+ Select All). The editor keeps its own Undo/Redo (project history).
- *Nothing else can start a project during a download:* `MdpositForm` emits `busy`; `Home.vue` disables New/Open/Recent/Import and the PDB form while an MDposit or PDB download runs (Help stays). Main process: `isMdpositBusy()` blocks the start-menu items
  (`downloadInProgress` in menu.js), `openProjectFile` (Open Recent, files opened from the Finder/dock) and `new-project-pdbe`.
- *"non-invertible matrix" warnings on load:* MDposit XTC frames have an all-zero box; Molstar's `Cell.fromBasis` returns an EMPTY cell instead of none and `TrajectoryFromModelAndCoordinates` builds a symmetry from it for every frame, whose 0-size matrix
  cannot be inverted (console warning per frame; no other effect). `dropEmptyCells` (molstar/useComponents.js) removes 0-size cells right after parsing, in both trajectory paths (new project and Load Trajectory). Any XTC without a box benefits.
- *Downloaded data removed when closing without saving:* closing the project (Cmd+W, all three answers) and quitting already removed the temporary folder; closing the WINDOW did not (macOS keeps the app alive), so the files stayed until quitting and
  were orphaned when the next project replaced `settings.tmpPath`. Now removed on "Don't Save" and when already saved (not on "Save", whose save is still running when the window closes; quitting removes it then). Startup sweep of
  `biomovies-pdbe-*` / `biomovies-mdposit-*` temp folders older than two days (left by a crash or a forced quit).
- *Size estimate colours:* green up to 100 MB, yellow up to 500 MB, orange up to 5 GB (with "large download" note), red above (with "likely too much to load in memory").
- *Slow trajectories kept playing after a drag:* every time change committed a frame update; with big systems each one takes seconds and Molstar runs them in order, so dragging over n frames queued n updates (also ticks with the same frame sent one).
  `setFrame` (molstar/useTrajectories.js) now coalesces: while an update runs, later requests only keep the last frame wanted; a request for the frame shown does nothing. The time per frame itself is Molstar recomputing every representation of the structure.
- *New Preview/Movie/GIF: stage not filling the screen, first time only (regression of item 3):* `Main.vue` sized the timeline to 160 px "on the first window resize while loading" -- the resize that happened when the window grew from the start screen. Since item 3
  the window is already full size, so the first resize of the session was the full-screen switch of the video windows (which also sets the loading flag), and it put the stage back to "editor minus timeline". The timeline is now sized when the editor
  mounts; the first-resize rule is gone.
**Round 3 -- only what is on screen follows the trajectory (user: "take a look to the possible speed up"):**
Why a frame was so slow: every representation of the app (each with its own selection component, keyed by its id) hung off the one structure. A frame change updates model -> structure -> every node under it, and Molstar rebuilds every representation,
visible or not (`mol-state` never checks `isHidden`; `createOrUpdate` does not either) -- all clips and all transition copies (each transition holds copies of both clips' representations) paid for a frame while one clip is shown.
Change (`molstar/useComponents.js`): a custom transformer `biomovies.clip-holder` (Structure -> Structure, params `owner`, `frozen`) between the structure and the components of each clip/transition. A FROZEN holder answers updates with
`Unchanged` and keeps the structure it had, so below it nothing is recomputed (a component returns early when its source is the same object; a representation with the same data/props rebuilds no geometry or colour). `setActiveHolder(owner)`
unfreezes the holder on screen and freezes the others, committing only holders whose state changes; the timeline calls it at every tick before the frame seek (`followFrames` in `setFrameActions`; blank moment -> all frozen; only with a trajectory).
`getComponentParentRef` decides where a component goes: where it already is (a selection change updates in place only under the same parent), else under its owner's holder (created on demand, frozen unless on screen, one per owner even when
drawn in parallel), else on the structure as before (owner not found). Owners come from storage (`commonRepresentations.js` / `useRepresentations.js`, `ownerOfRepresentation`); the first representation of a new project goes under the first
clip's holder. `removeUntrackedNodes` sweeps what is under the holders (counted as leaks) and the holders themselves (not counted). Measurements and labels stay on the structure (measurement manager; cheap).
Expected effect: a frame costs the representations of the clip on screen only (plus a cheap no-op pass over the frozen ones); entering another clip/transition costs one recompute of that one. Not measured here (no way to drive the app); the user's
check is the timing of the same project before/after. Nothing is saved differently (the state tree is not part of the project file).
**Round 4 -- transitions after round 3 (user, `animation.gif`, `preview.mp4`, `mdposit.biomovies`):** in that project (clip 1 with ball+stick, a surface and a spacefill; transition to clip 2) the transition showed clip 1's copies at full opacity, the surface
vanishing, sticks jumping between frames and clip 2 popping in at the end; a fresh project (ball+stick only) was fine. The project data is consistent (checked: copies, `initial` flags, links). Cause, from round 3: a transition's holder was frozen
until the transition started; unfreezing it then recomputed all its copies (a surface included) at the frame of that moment, and the transition's opacity updates (queued behind that recompute in Molstar's update queue) arrived late, while
the copies showed the frame they had been frozen on. Cheap copies recompute instantly, hence the fresh project. Fix: (1) look-ahead -- the holders kept unfrozen are those on screen AND those on screen in `FOLLOW_AHEAD` = 500 ms
(`followingOwners`, useTimeline.js), so the transition follows the last half second of the clip before it and is current when it starts; (2) order -- `freezeOtherHolders` before the frame seek and `unfreezeHolders` after it (useComponents.js),
so a clip being entered is recomputed once, on its own frame (it was recomputed on the old frame first, then on its own). Cost: during the last 500 ms of a clip followed by a transition both follow the frames.
**Round 5 (user: round 4 changed nothing; frame by frame, or playing from the end of clip 1, the transition is right; removing the surface fixes it, disabling it does not):** a CPU-load effect, not a logic error. The phases seen in the GIF are
the designed coverage schedule (`transitionControls.js`: a translucent bulky layer -- the 13 % surface -- fades out first and alone, then the incoming side fades in over the opaque outgoing one, which fades out last); the cross-fade itself
is synchronous (`alphaFactor`). What breaks it is that, while clip 1 plays, Molstar computes its frames slower than the timeline asks for them, so when the timeline enters the transition the clip's last frames are still being computed:
they landed during the transition (the trajectory seemed to go on) and the canvas hardly redrew meanwhile. A disabled representation is still computed (Molstar ignores visibility for updates), hence no change when disabling the surface.
Changes: the round-4 look-ahead is removed (it doubled the work right before the transition); outside a clip (transition or blank) the frame waiting behind the running update is dropped (`dropPendingFrame`, useTrajectories.js),
so at most the update already running lands after the clip. The freeze -> seek -> unfreeze order of round 4 stays.
Possible further steps, not done: skip disabled representations entirely (delete their node while disabled and recreate it when enabled), or a lower surface quality while playing.
**Round 6 -- rounds 3 to 5 reverted (user decision):** after round 5 the user still saw, inside the transition, clip 1's copies and clip 2's copy at DIFFERENT frames (`overlap.png`). Cause: the shared-structure + frozen-holder design itself -- a
transition's copies sit frozen at an old frame (from project load) and catch up one representation after the other when the transition starts, and the canvas draws in between; with a surface that window covers most of the transition.
Options offered: (a) one frame per clip/transition (own model+structure per owner; transition copies fixed at the previous clip's last frame / the next clip's first frame; a clip with its trajectory off would show its range's first
frame) -- medium change; (b) hide a transition's copies until up to date; (c) back to before round 3. **The user chose (c).** Removed: the holder transformer and its helpers (useComponents.js), the owner lookup and parent choice
(commonRepresentations.js, representations/useRepresentations.js), the holder handling in `removeUntrackedNodes`, `followFrames`/look-ahead/`dropPendingFrame` (useTimeline.js, useTrajectories.js). Kept from round 2: coalesced frame
seeks and the empty-cell fix. Every representation follows every frame again: transitions are consistent, playback with heavy clips is as slow as before round 3. Option (a) stays a possible future improvement (it would also suit
item 8, several structures, where each structure needs its own model chain anyway).
**Round 7 -- one frame per clip / transition side (user: the overlap persisted, worse, after the revert -- `transition-overlap.mov`, two overlaps, one after clip 2 had started; "go with Own frame per clip"):** the revert proved the overlap is not
(only) the freezing: with ONE shared structure, every frame change rebuilds every representation one after another and the canvas draws in between, so with a surface in the queue two sets of sticks show different frames -- also right
after the jump to clip 2's first frame. Design (`molstar/useComponents.js`): every owner -- a clip, or a side of a transition (`${id}:init` copies of the clip before, `${id}:end` of the clip after; `getRepresentationOwnerKey`,
structureStorage.js) -- gets its own `ModelFromTrajectory` (own `modelIndex`) + structure, built from the same trajectory node as the shared model/structure (same transformers and params, copied from the tree), tagged `biomovies-owner-*`.
Selection components go under their owner's structure (`getComponentParentRef`: where the component already is, else the owner's chain, created on demand and once per owner, else the shared structure). The shared structure keeps the
measurements and labels; picked atoms are remapped to it (`mouseObserver.js toSharedStructure`) so that measurements/labels never hang off a clip's chain. Frames (useTimeline.js): `clipFrameAt` is frameFit's formula made pure (a clip
whose trajectory does not play shows its range's first frame); `ownerFrame(key)` gives a clip's current frame (or its start's), an outgoing side the last frame of its clip, an incoming side the first frame of its clip; it is
registered as the chains' creation frame (`setOwnerFrameResolver`). `frameFit` seeks the clip's own model and the shared one (both coalesced); in a transition both sides are set (a no-op: `setFrame` now skips a node already on that frame),
so nothing is rebuilt during a transition. `removeUntrackedNodes` deletes the chains (by tag) and counts what hangs off them. Load/Remove Trajectory: the chains go with the old trajectory / are swept before the redraw.
Behaviour changes: the cross-fade goes from clip 1's last frame to clip 2's first frame (both fixed, no jump at clip 2's start); a clip with its trajectory off shows the first frame of its range (it used to show whatever frame the previous
clip left). Playback cost: the clip on screen only (+ the shared structure for measurements). **Not yet tested by the user.**
**Implied bump:** minor (new feature; the project file format does not change).

### 2026-10-15 -- Measurements picked across a frame change (branch `fix/measurement-stale-structure`)

**Report (user):** "Uncaught (in promise) Error: Failed to create distance measurement" (useMeasurements.js createDistance <- mouseObserver.js createDistanceEverywhere <- getDistance), working on a later attempt.
**Cause:** Molstar's measurement manager (`addDistance`/`addAngle`/`addLabel`) starts by looking up the state node of the loci's structure (`substructureParent`) and returns nothing when there is none. The picked atoms were remapped to the
shared structure when CLICKED (item 6 round 7), but the shared structure is a new object after every frame change, and a distance takes two clicks (an angle three): an atom picked before a frame update finished pointed to a structure that
was no longer in the state tree. (The same race existed before round 7, with the loci of the shared structure itself.)
**Fix (`mouseObserver.js`):** the loci are remapped to the current shared structure again right before the measurement is created (`toSharedStructure` in the three `*Everywhere` functions; the lookup is synchronous with it). A failure is
no longer an uncaught promise: a toast says the distance/angle/label was not created and to pick the atoms again (nothing is stored when creation fails).
**Round 2 -- measurements/labels of a trajectory project not redrawn on reopening (user, `mdposit.biomovies`):** "cloneAllMeasurements: failed to redraw measurement ... Atom selector "230:A.O/87" matched 0 atoms" (and labels, and their
transition copies). The `/87` is the model part of the saved atom selector (`resnum:chain.atom/model`, NGL's format), filled from Molstar's `model_num` -- which, for a trajectory, is the FRAME the atom was picked on (Molstar numbers the frames
of TrajectoryFromModelAndCoordinates as models), and the selector query matched it (`modelIndex == model + 1`): on reopening, at frame 0, nothing matched. Older than item 6 (any measurement picked on a frame other than the first), made common
by MDposit trajectories. Every structure of the app is built from ONE model, so the model part never selects anything: `createAtomSelectorQuery` (useSelections.js) no longer matches it -- which also repairs saved projects like this one
(checked: its three selectors exist in its structure) -- and `compactLociLabel` (mouseObserver.js) writes `/0`.
**Implied bump:** patch (selectors keep their format; old ones are read as before, minus the model test). **Not yet tested by the user.**

### 2026-10-19 -- 10. Export pipeline, phase 0: spike (branch `feature/export-pipeline`)
Started from `master` at `70a6336` (0.6.1 released; the roadmap order puts 10 next, before 7).
**Library change from the plan:** `mp4-muxer` and `webm-muxer` are deprecated by their author in favour of **Mediabunny** (same author, MPL-2.0, compatible with the app's GPL-3). Mediabunny does the muxing AND drives
WebCodecs `VideoEncoder` (codec string/level chosen from the size, encoder backpressure, MP4 or WebM output), so the planned hand-written encoder loop is not needed. Installed `mediabunny@1.61.3` (two weeks old, not the latest
patch on purpose) and `gifenc@1.0.3`. Renderer bundle 6.66 -> 7.07 MB; the ~25 MB ffmpeg.wasm can go in phase 3.
**Measured here (standalone Electron 43 script, synthetic frames, not the app):**
- `VideoEncoder.isConfigSupported`: H.264 High 4.0 hardware+software up to 1080p only; **H.264 High 5.1 hardware+software at 720p, 1080p, QHD and 4K** (Mediabunny picks `avc1.640028` for 1080p, `.640032` QHD, `.640033` 4K by itself);
  HEVC hardware+software at every size; VP9 and AV1 software only. So 4K can be offered on this Mac; Linux/Windows still to check (plan above).
- Encoding alone: 1080p ~57 frames/s, QHD ~36, 4K ~34 (`CanvasSource.add` 15-24 ms per frame, awaited); GIF 800x450 (gifenc, one palette per frame) ~100 frames/s. Rendering will be the bottleneck, not encoding.
- Mediabunny's `Quality('high')` runs the encoder in **quantizer** (constant quality, CRF-like) mode, not a fixed bitrate: the file size follows the content.
**Spike (`src/modules/videos/exportSpike.js`, throwaway, loaded by `MolstarViewport.vue`; DevTools only):** `await __exportCodecs()` (table of codec/size support), `await __exportSpike({ width, height, fps, format, ... })`, `__exportSpikeCancel()`.
Per output frame: the timeline is put on the frame's time (40 ms grid; `fps` 25, 12.5, ... sample it), then `settle`: wait until Molstar's state tree is not updating and no trajectory seek is running (new `seeksIdle()` in
`molstar/useTrajectories.js`), twice in a row one macrotask apart, then ONE synchronous `canvas3d.commit(true)` -- which applies the queued representation visibility/alpha changes and the camera snapshot (`requestCameraReset`)
without any on-screen render (Molstar's render loop is stopped during the export). Then the frame is rendered OFFSCREEN with Mol*'s image pass (`canvas3d.getImagePass`, axes helper off, multi-sample `aa` level, the live
post-processing incl. ambient occlusion) and read back into one reused buffer; captions (read from the DOM: text, font, colours, position class) and the logo (20 % alpha, 15 % of the height; 20 % for GIF) are drawn on a 2D
canvas, which Mediabunny encodes (MP4) or gifenc quantizes (GIF). Result written to the Downloads folder (new `export-save-downloads` handler in `background.js`), stats in the console: ms per frame for settle / render /
composite / encode (mean and max), frames per second, size, encoder config.
**Framing:** the stage is scaled to COVER the requested size and the centre is kept (= the part between the letterboxing mattes, or the sides cut when the stage is wider than 16:9) -- what the old HD export got after going
fullscreen, but now independent of the window and the screen. Captions are scaled with the same factor by default (`captionScale: 'stage'`: same size relative to the frame as on the stage); `'screen'` reproduces the old
HD/preview size (relative to the screen height). To decide in phase 2.
**Implied bump:** none yet (DevTools spike); the item ships as 0.7.0.
**To test (user):** see the migration log entry of the same date for the list. **Not yet run in the app.**
**Round 2 -- the user's spike runs (2026-10-19), stage 1068x743 CSS px, packaged app:**

| Project | Output | aa | Frames | Time | Frames/s | Result |
|---|---|---|---|---|---|---|
| blink-structure | 1080p MP4 | 2 | 94 | 12.0 s | 7.8 | good |
| blink-structure | 4K MP4 | 2 | 94 | 52.5 s | 1.8 | good |
| blink-structure | 4K MP4 | 0 | 94 | 15.8 s | 5.9 | good, no visible difference with aa 2 |
| blink-structure | 4K MP4 | 3 | 94 | 101.1 s | 0.9 | no visible difference |
| blink-structure | GIF 800x450, 12.5 fps | 2 | 47 | 2.4 s | 19.6 | "amazing quality" |
| blink-structure | 1080p, Mol* readback, not saved | 2 | 94 | 13.4 s | 7.0 | (fast readback: 12.0 s) |
| sars-cov (trajectory, fresh start) | 4K MP4 | 0 | 588 | 97.2 s | 6.0 | "amazing quality" |

- **Black/white frames with only captions and logo (sars-cov after blink, then blink after sars-cov):** not memory and not trajectories. Every project creates a new Mol* plugin with its own WebGL context (`createStage`, the old one is
  disposed on close); the spike kept its image pass in a module variable, so after opening another project it rendered with the disposed context's pass and read back garbage; the captions and logo are drawn on the 2D canvas, hence only
  they were right. A fresh start worked because the pass was created on that project's plugin. Fix: one pass per canvas (`WeakMap` keyed by `plugin.canvas3d`); its render targets are still shrunk to 1x1 after each export. The real
  module must do the same (or create the pass per export).
- **Antialiasing:** the image pass applies the stage's post-processing, whose default antialiasing is SMAA (Mol* `postprocessing.antialiasing`, on in the app since nothing changes it), so `aa: 0` is already antialiased; multi-sampling
  on top (2: 4 samples, 3: 8) costs 3-6x the time for no visible gain at 4K. Default of the spike is now `aa: 0`; whether a "high quality" switch (multi-sampling) is worth offering, e.g. for 1080p or small outputs, is a phase-2 question.
- **Stage frozen during the export** (the timeline cursor moves, the stage keeps the frame it had): by design, Molstar's render loop is stopped and every frame is drawn only offscreen. The modal of phase 2 covers the stage (progress, and
  possibly a small preview of the frame being encoded).
- The `[OpenH264] ... bitrate can't be controlled ...` lines in the background console come from `__exportCodecs()`'s `prefer-software` probes (Chromium instantiates OpenH264 to answer them); harmless.
- Speed: ~6-8 frames/s at 1080p/4K without multi-sampling on these projects, against real-time capture or PNG files before; the render+readback dominates (per-step ms not pasted yet; the result line now prints them without expanding the object).
**Round 3 -- per-step times and framing (2026-10-19):** blink-structure 1080p (aa 0): 94 frames in 3.9-4.1 s (**~24 frames/s, about real time**), ms per frame settle 5.6-9.7, render 33.1, composite 0.3, encode 0.2-0.6, 1.41 MB.
sars-cov 1080p (aa 0, trajectory): 588 frames in 102 s (5.8 frames/s), settle **147.3**, render 25.5, composite 0.4, encode 0.2, 53 MB. Blink -> sars-cov -> blink in one session: all three right (the per-canvas pass fix holds).
Settle dominates with trajectories: it is Molstar recomputing the clip's representations at each trajectory frame (the same cost as playback, now simply waited for); rendering and encoding are cheap.
- **Framing depended on the stage's shape (user):** with DevTools taking 1/3 of the window (stage narrower than 16:9), the cover-fit framing cut the top and bottom of the video; with a narrower DevTools it was right. Cover-fit is what the old HD
  export and the letterboxing mattes do. New default in the spike, `framing: 'height'`: the frame is rendered directly at the output size; Mol*'s camera keeps its vertical field of view for any aspect (`camera.js`: perspective
  `top = near * tan(fov/2)`, `width = aspect * height`; orthographic `zoom = viewport.height / (2 tan(fov/2) distance)`), so the video always shows the height the stage shows, and only the sides change: a stage narrower than 16:9 gives
  more on the sides, a wider one loses its sides. The result depends only on the camera and the output size, not on the window. Captions follow the same factor (output height / stage height). `framing: 'cover'` keeps the old rule.
  Open for phase 2: what the stage shows of the frame (side mattes when the stage is wider than the video; nothing to show when it is narrower, or a stage always kept at the video's aspect, as video editors do), which replaces today's letterboxing tool.
**Phase 0 committed** (`2c7e6f9`, user: "both videos with different stage aspect ratio look the same").

### 2026-10-19 -- 10. Export pipeline, phases 1 and 2: `useExport` and the export window; side mattes instead of letterboxing
- **`src/modules/videos/useExport.js` (phase 1):** the spike made a module. `renderVideo({ format, width, height, every, quality }, onFrame)` renders the whole timeline (0 -> last keyframe) as in the spike (`setTimelineTime` ->
  `settle` -> image pass at the output size, `framing: 'height'` only -> captions + logo -> Mediabunny MP4 / gifenc GIF) and resolves with the file in memory; `cancelExport()`; `getEncodableSizes()` (Mediabunny
  `getFirstEncodableVideoCodec` per size, cached); `getFrameTimes(every)`; no multi-sampling (the stage's SMAA applies). Sizes: MP4 720p / Full HD / QHD / 4K (only those the computer can encode are offered), GIF 480/640/800/1024
  wide (16:9). Frame rates divide the timeline's 25 steps/s: MP4 25 and 12.5 fps; GIF 12.5, 8.3 and 5 fps (exact GIF delays); when the grid misses the last keyframe it is added as a last frame. Quality (MP4): medium / high / very
  high (Mediabunny's constant-quality levels). `window.__exportCodecs()` stays for checking other platforms. The spike file is deleted.
- **`ModalExport.vue` (phase 2), mounted in `Main.vue`:** Create Video > New Preview (⌘P, 720p 25 fps medium) / New Movie (⌘M, 1080p 25 fps high) / New GIF (⌘G, 800x450 12.5 fps) open it on that preset (`show-export`, menu.js `showExport`);
  tabs switch between the three, the settings of each are remembered while the app runs. Settings -> rendering (live preview of every frame drawn into a 480x270 canvas, progress bar, frames/s, time left, Cancel) -> result (player:
  `<video>` or `<img>` of a blob URL; size, fps, duration, file size, time taken; Save… -> native save dialog named after the project, `export-save`; "Show in folder"; New export; Close). Closing or starting again with an unsaved
  result asks first (`confirm-warning`). Same look as the MDposit window.
- **Blocking the editor while it renders:** the window keeps the keyboard (it is focused and stops keydown propagation, so the timeline's arrow keys do nothing); the main process disables every enabled menu item that is not a system
  role (undo/redo, save, close, the timeline shortcuts, another export...) on `export-busy` true and enables the same ones on false (`background.js`). If the project still went away, restoring the stage is best effort.
- **Old recorder kept for comparison** until phase 3: Create Video > "Old Recorder (until 0.7.0)" holds the three old entries (no shortcuts) and Close Video Window; the new entries refuse to open while an old recorder window is open.
- **Side mattes replace letterboxing** (user: "let's see how it looks what you recommend"): videos keep the stage's height, so only a stage wider than 16:9 has parts outside the video. The Tools button (now `grip-lines-vertical`, on:
  `arrows-left-right-to-line`; tooltip "Show the video frame…"; `EditorBackdrop.vue` updated) darkens those sides ("Not in the video", vertical text, clicks pass through); with a narrower stage it shows a toast saying the whole stage
  is in the video. The captions follow the mattes through a CSS variable (`--video-side-matte` on `#stage`, used by the caption rules in `main.css`) instead of rewriting rules of "the last stylesheet"; the old top/bottom mattes and
  their caption moves are gone. The old recorder's screen capture still hides the mattes while it films (preview/GIF).
- Also: `show-export` and `show-mdposit-trajectory` listeners are removed when a project closes (the second one piled up across projects before).
**Implied bump:** minor (0.7.0, with phases 3-4). **Checks:** eslint, build, package, codesign OK; the window's layout checked in headless Chrome (static copy). **Not yet tested by the user.**
**Tested by the user (2026-10-19): "Everything is working."** One request: ask before quitting during a render.
**Round 2 -- quitting or closing the window while a video is being made:** Quit (a system role) stays enabled during the export, and so does the window's close button. The main window's `close` handler (`background.js`) now asks first
when `shared.exporting` (set from `export-busy`): "A video is being made. Quit anyway? / Close the window anyway?" -- *Keep making it* (default; calls off the quit: `settings.quitting = false`) or *Stop and quit / Stop and close*:
the renderer gets `export-cancel` (registered once in `useExport.js`), the main process waits until `export-busy` false (the cancel lands after the frame being drawn; 15 s at most) and closes the window again, which continues with the
usual "save the project?" flow and quits if quitting. A second Cmd+Q while the question is shown does not open another one.
**Phases 1-2 committed** (`e4d5c80`).

### 2026-10-19 -- 10. Export pipeline, phase 3: the old recorder removed (phase 4 included)
User: "go ahead". Phase 4 (HD on the new pipeline) needed no work of its own: New Movie IS the HD export now (up to 4K).
**Removed:**
- Renderer: `src/modules/videos/useRecorder.js` (MediaRecorder screen capture, ffmpeg.wasm recipes, `saveRawFrame`, `generateHDVideo`, `recordingMarks`), `useVideos.js`, `src/views/VideoMenu.vue` and its `/video/:type` route; in `Timeline.vue` the
  prepare/rewind/start/stop-play-timeline, record-hd and reset-timeline handlers and `player_auto`; in `MolstarViewport.vue` ffmpeg loading, the `full-screen` layout switch and the start/stop-record, query-timeline-length and
  hd-raw-images handlers; the `full-screen` hide handlers of Tools, Legend, KFActions and LetterboxingMattes; `waitForMolstarRender`, `setMolstarAxesVisible` and `startsWithFadeIn` from `useTimeline.js` (only the recorder used them);
  `globals.js` `resolutions` / `framerate` / `videoHeader`.
- Main process: Create Video > Old Recorder submenu (and Close Video Window), `openLowResVideo` / `openGIFVideo` / `openHDVideo` (windows-module.js), `main-process/render.js` (desktopCapturer), the IPC handlers ask/answer-timeline-length,
  progress-video, video-save, start/stop-record-low(-timeline), start/stop-record-hd, save-image-hd, get-hd-folder, status-close-videowin (background.js), `saveImageHD` / `saveVideo` / `saveGIF` / `createHDFolder` /
  `createArrayOfImages` / `openFolder` (fs-module.js), `videowin` / `typeVideoWin` / `hd` (shared-vars.js), the recorder windows' sizes (settings.js).
- ffmpeg: `@ffmpeg/core`, `@ffmpeg/ffmpeg`, `public/ffmpeg_core_dist` (23 MB), the `SharedArrayBuffer` command-line switch (background.js) and the COOP/COEP headers of the dev server (electron.vite.config.js), all there only for ffmpeg.wasm.
**Kept / changed:** `backgroundThrottling: false` on the main window, now because the export waits with timers (throttled to 1/s in a background window). **PNG frames kept** (user decision 2026-10-16) as one more output of the
pipeline: `renderVideo({ format: 'png' })` writes `frame-NNNNN.png` (composed: stage + captions + logo) into a folder chosen with a native dialog (`export-png-folder`; `export-png-frame` only writes into that folder); no
menu entry yet, DevTools `await __exportPngFrames({ size: '1080p', every: 1 })`.
**Sizes:** renderer bundle 7.08 -> 7.00 MB; packaged app 530 -> 474 MB; dmg 193 -> 175 MB.
**Left for item 10:** Linux/Windows codec checks (plan above: Docker + GitHub Actions; `__exportCodecs()`), CHANGELOG at release (0.7.0).
**Checks:** eslint, build, package, codesign OK. **Tested by the user (2026-10-19): fine**, trajectory project included.
**Phase 3 committed** (`3d2d059`).

### 2026-10-19 -- 10. Export pipeline: Linux check, step 1 (Docker on the Mac)
Container `node:22-bookworm` (linux **arm64**, no GPU) + Electron 43.2.0 (Chrome 150) under Xvfb, running a standalone test page (no biomovies UI): WebCodecs support per codec/size, what `useExport.js` would choose, 100 synthetic frames
encoded with Mediabunny at 1080p and 4K, a GIF. (`xvfb-run` hung forever in the container waiting for Xvfb's ready signal -- no output at all; Xvfb is now started directly and the run has a 5-minute limit.)
- **WebGL2:** only with `--enable-unsafe-swiftshader` (no GPU: ANGLE on SwiftShader/Vulkan, max renderbuffer 8192, float colour buffers). That concerns Mol* itself, not the export: on a Linux machine without a usable GPU (VM, remote desktop)
  the app may need that switch to show anything. Not added to the app; to decide if a user hits it.
- **Encoders:** H.264 High 5.1 **software only (OpenH264), at 720p, 1080p, QHD and 4K** -> the export picks `avc` at every size, so all four sizes are offered; no HEVC; VP9 and AV1 software. No hardware encoder (no GPU/VA-API in the container).
- **Speed (encode only):** 1080p 76 frames/s, 4K 21 frames/s, GIF 800x450 72 frames/s -- the render stays the bottleneck.
- OpenH264 does not do Mediabunny's constant-quality mode, so it falls back to variable bitrate: ~5.9 Mbit/s at 1080p and ~21.6 Mbit/s at 4K with `Quality('high')` (on the Mac: constant quality, smaller files).
- Both MP4s read back with Mediabunny: H.264, 100 frames, 25 fps, 4.0 s.
**Next:** x86_64 Linux and Windows on GitHub-hosted runners (`ubuntu-latest`, `windows-latest`) -- needs a workflow pushed to GitHub (user's decision); later the user's Linux workstation with the real app (GPU drivers, VA-API hardware encoding).

### 2026-10-19 -- 10. Export pipeline: Linux x86_64 and Windows check on GitHub Actions
User: run the tests on GitHub-hosted runners, and switch the workflows from the self-hosted runner (not working now) to GitHub's. The repo is private: GitHub's runners use the account's Actions minutes (Windows counts double), and the
results cannot be read from here (no `gh`, private API), so the user reads them on the run's summary page.
- `scripts/export-codecs/` (run.js -> Electron main.js -> bench.mjs): the Docker test made a repo script. WebGL2 (with `--enable-unsafe-swiftshader`, test only), encoder support per codec/size (hardware/software), the codec `useExport.js`
  would choose per size, 100 synthetic frames encoded at 1080p and 4K with Mediabunny `Quality('high')` and read back, a GIF. Writes `summary.md`, `results.json` and the MP4s to `OUT_DIR`; 5-minute limit; a failed check
  exits 1. Checked locally on the Mac (same numbers as before).
- `.github/workflows/export-codecs.yaml`: `ubuntu-latest` and `windows-latest`, on push to `feature/export-pipeline` (paths `scripts/export-codecs/**` and the workflow) and manual runs; Xvfb started directly on Linux; the summary goes to
  the job's summary page, everything to an artifact `export-codecs-<os>`.
- Existing workflows (building, linting, releases, inactive_issues): `runs-on: self-hosted` -> `ubuntu-latest`; the self-hosted cleanup steps (`rm -rf *`, runner tool cache) removed; `actions/checkout`/`setup-node` v3 -> v4,
  `upload-artifact` v2 -> v4 (v2/v3 no longer run on GitHub's runners), `actions/stale` v5 -> v9. Their triggers stay manual only, as before.
**Results (2026-10-19, artifacts downloaded by the user; GitHub runners: 4-core VMs, no GPU):**

| | Linux x64 (ubuntu-latest) | Windows x64 (windows-latest) |
|---|---|---|
| H.264 High 5.1 | software at 720p/1080p/QHD/4K | software at 720p/1080p/QHD/4K |
| HEVC | none | none |
| VP9 / AV1 | software | software |
| export picks | avc at every size | avc at every size |
| encode 1080p / 4K | 41.8 / 9.7 frames/s | 32.6 / 8.2 frames/s |
| GIF 800x450 | 45 frames/s | 50 frames/s |
| WebGL2 | SwiftShader (with the switch), renderbuffer 8192 | same |

- All four sizes will be offered on Linux and Windows (software H.264, OpenH264, also bundled on Windows). Variable bitrate (no constant-quality mode with it): ~5.9 Mbit/s at 1080p and ~21.6 Mbit/s at 4K with `Quality('high')`.
  Every MP4 read back as 100 frames at 25 fps.
- No hardware encoder because the runners have no GPU; on real Windows PCs Media Foundation's hardware encoders should appear (to check on the user's machines, with `__exportCodecs()` in DevTools).
- On such small machines 4K software encoding (~8-10 frames/s) is about as slow as rendering; 1080p is well ahead.
**Item 10 done** (user: merge into `master`; the real app will be checked on Windows and Linux machines afterwards, e.g. installers from the releases workflow run on the branch). Release 0.7.0 (version bump, CHANGELOG) after those checks.
**Released as 0.7.0** (2026-10-19, tag `v0.7.0`), together with the timeline fixes and enhancements requested before the release (theme keeps the zoom, smooth wheel/pinch zoom, clips before the selected one, align all to
first/last/cursor, status bar hints; see the migration log, 2026-10-19 second entry). CHANGELOG updated. Next on the roadmap: 11 (stereoscopic export).


## 48. Tours inside the app (added 2026-11-17)
- **The user:** "a tour inside the app ... different choices related with the video tutorials. So the user can choose a
  tour in the timeline or a tour for seeing how to use templates. Propose." Decided: a step done by the user, Show me
  as the fallback; started from the start screen only (a project open closed first, the user asked to save it); its
  structure shipped with the app (1HSG, and TRA000005_top.pdb / TRA000005_trj.netcdf for trajectories); first the
  engine and the timeline and templates tours; offered once at the first launch; **in 0.11.6** (no new minor).
- **How:** src/modules/tours (tours.js: the tours' steps, as data with functions: target, text, begin, done, Show
  me; tourEngine.js: playing one; tourHelpers.js: where things are, clicks and drags as the user's mouse events, the
  editor's commands); components/common TourOverlay.vue (the lit target, the bubble: Show me, Back, Next / Skip,
  Exit, Esc) and ModalTours.vue (the tours window); main-process/tours.js (the files, tours.json: offered and done,
  starting from the editor, menu items clicked for a step). Its project is made by commands (createProject from the
  shipped file), so the tours work offline and the same every time. Every tour played to the end with Show me in
  GitHub Actions (tests/smoke/tours.mjs): a change of the interface that breaks one fails there.
- **The six written** (2026-11-18): the four others from their video storyboards (scripts/tutorials/*.mjs), each in
  its own file (src/modules/tours: firstMovieTour.js, pointTour.js, assistantTour.js, representationsTour.js; what
  they share in tourCommon.js); *Your first movie* starts from the start screen (Show me opens the shipped 1HSG), the
  assistant's tour runs without a key (its panel, its settings, the request box: nothing sent).
- **The docs** (done 2026-11-18, docs repo): get-started.md "## Tours" (the tours window, the six with their page and
  video, a step and a step done, the bubble's buttons, where a tour starts, tours.json and its folder per system), a
  "A tour in biomovies" line on each tutorial page (get-started, editor-stage, templates, ai-assistants,
  representations, editor-timeline), the start screen's Help links, a question in tips.md (the tours offered again);
  pictures by scripts/docs-pictures.mjs (tours-window, tour-step, tour-step-done); the offline manual rebuilt. The
  website's Tutorials section says each tutorial is also a tour (2026-11-18). The docs (main) and the website (main)
  are committed and pushed only with the 0.11.6 release (the user).

## 49. Smooth trajectories: frames in between — medium (added 2026-11-20, for 0.12.0)
- **The user:** "is there any way to add interpolation between frames of trajectory? To make it more smooth? In
  NGL+MDsrv it's possible, but I'm not sure in molstar" ... "yep, write it for 0.12.0".
- **What Mol* gives:** nothing that works. Mol* 5.6 declares a frame type `{ type: 'interpolate', kind: 'linear' }` in
  `mol-model/structure/trajectory.d.ts` ("Interpolates between two available adjacent frames"), but no trajectory
  implements it: the only one, `ArrayTrajectory.getFrameAtIndex(i)`, ignores the type, and `ModelFromTrajectory` takes
  a whole `modelIndex`. So it is built in biomovies, as NGL / MDsrv do.
- **What it fixes:** a clip that shows one trajectory frame for several movie frames (few frames over a long clip:
  `timeout` > 1 in its settingsFit, often after Fit the clip) holds each frame, then jumps to the next: 10, 10, 10, 10,
  11... Smoothed: 10, 10.25, 10.5, 10.75, 11..., the atoms placed between the two frames.
- **How:**
  - The frame a clip shows at a time (src/modules/timeline/trajectoryFrames.js `fitFrameAt`) is a fraction rounded
    (`Math.round(frame / timeout_fit)`); with smoothing it keeps the fraction (a new `fitFramePosition`, pure, tested:
    range, step, bounce and reverse as now).
  - A frame between i and i+1 at `f`: the model of frame i with each atom's x, y, z at `(1 - f) * frame i + f * frame
    i+1` (straight lines; Float32Arrays of the Coordinates frames, a few ms per frame). In Mol*: our own Trajectory
    (the interface's `getFrameAtIndex`) giving the whole frames as now and the in-between ones on demand, or a
    transform after ModelFromTrajectory that blends the next frame in (to choose at the start, from
    `mol-model/structure/model/model.js` `trajectoryFromModelAndCoordinates` and `Model.withCoordinates`-like helpers).
    Representations, labels, measurements, interactions and the export follow it as any frame (useTrajectories.js
    setFrame / setFramesTogether take the fraction).
  - Only where it changes something: a clip whose frames already change every movie frame (`timeout` 1) is not
    smoothed.
- **The setting:** per clip, in its trajectory settings (TrajectoryWindow, next to Range and Step): *Smooth between
  frames*, off by default; in settingsFit (`smooth: false`), setTrajectory's input (`smooth`), describeTimeline,
  templates (applied with the clip's other trajectory settings), the docs' Trajectories page.
- **Limits, in the docs:** periodic boundaries (an atom that leaves the box on one side and comes back on the other
  flies across it between those two frames: make molecules whole before exporting the trajectory, as for any movie);
  straight lines (frames far apart: a turning group shrinks a little midway; a curve through 4 frames, later, if
  needed); large systems (each in-between frame is built while playing: slower in the editor for hundreds of thousands
  of atoms; the video export waits for each frame, never affected).
- **Versioning:** a new field in what a project saves (settingsFit.smooth), with its default (off): a **minor**, 0.12.0
  (projects without it play as before; a 0.11 biomovies reading a 0.12 project ignores it and plays unsmoothed).
  Asked "why not 0.11.6?" (2026-11-20): it would work either way (a newer patch or minor opens with the same warning,
  common.js versionProblem); the user kept it for 0.12.0, after 0.11.6 ("there can be more bugs to solve before").
- **Tests:** the fraction (fitFramePosition) and the blend (two frames, f = 0, 0.5, 1) in node; the trajectory smoke
  test (tests/smoke) with a smoothed clip; a look at a slow clip of TRA000005 before and after.
- **Done 2026-11-24** (branch feature/0.12.0-format-smooth): a transform of biomovies' own for every model
  (molstar/smoothModel.js), which takes a fractional frame (Mol*'s rounds it), instead of either option above; the
  playing clip's frame (useTimeline.js frameFit) and the owners' (clipFrameAt) keep the fraction when the clip is
  smoothed. Log of that day.
