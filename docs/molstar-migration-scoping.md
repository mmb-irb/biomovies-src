# NGL → Molstar migration: scoping notes

Research pass only — no code changes made. Captures what NGL is used for today and
how feasible each part looks on Molstar, so a future migration doesn't start from zero.

## Scale of current NGL usage

NGL is imported directly in only 3 files (`useStage.js`, `useComponents.js`,
`mouseControls.js`), but NGL objects (`stage`, `component`, representations,
annotations) are touched across ~15 files: the whole `src/modules/ngl/` layer, plus
`useRepresentations.js`, `useTransitions.js`, `useLabels.js`, `useMeasurements.js`,
`useStructureHistory.js`, `useTimeline.js`, `useRecorder.js`, and several `.vue`
components (`Viewport`, `DynamicRepresentation`, `Camera`, `Center`, `KFActions`,
`Timeline`, `Main`).

The app pins `"ngl": "2.0.0-dev.36"` — a dev/prerelease build, not a stable release.

**Biggest structural cost driver, independent of which library is used underneath**:
clips, transitions, labels, and measurements are all tracked as structured strings
baked into NGL representation `name`s (e.g. `repr_1.1`, `trans_2.dist.abc123`) and
regex-parsed back into meaning everywhere. Any migration should redesign this identity
scheme rather than port it — Molstar's state-tree nodes have real refs that could
replace the string-encoding entirely.

Also flagged: a few undocumented-NGL-internals dependencies exist today —
`stage.compList[0].trajList[0]`, `annotation._clientRect`, and treating
`annotation.offsetX/offsetY` as public API. These should be cleaned up regardless of
whether a migration happens.

## Full NGL usage inventory (by category)

### Stage / viewer lifecycle
- `new NGL.Stage(layer, { tooltip: false })` — `useStage.js:29` (`createStage`),
  disposes the prior stage first.
- `getStage()` singleton accessor (module-level `reactive({})`) used across ~15 files.
- Canvas bound to DOM id `"viewport"` (`Viewport.vue`).
- `stage.handleResize()` on window/panel resize (`Viewport.vue`, `Main.vue`).
- `stage.setParameters({ cameraType })` — `Camera.vue`, `Tooltips.vue`,
  `useStructureHistory.js` (on undo/redo reload).

### Structure/component loading
- `stage.loadFile(blob, { defaultRepresentation: false, ext, name })` —
  `useComponents.js:47` (`loadFileToStage`), the sole structure-loading entry point.
  Supports pdb/cif/mcif/mmcif.
- Loaded component cached in module-level refs, re-fetched everywhere via
  `stage.getComponentsByName(name).list[0]` (dozens of call sites).
- `component.setVisibility(state)` — toggles whole clip visibility for timeline gaps.
- `stage.autoView()` — whole-structure fit after load, and after undo/redo.

### Trajectory loading & playback
- `NGL.autoLoad(blob, { ext })` → `component.addTrajectory(frames).trajectory` —
  `useStage.js:44-53` (`createTrajectory`). Supported extensions: xtc, netcdf, nc, dcd.
- `new NGL.TrajectoryPlayer(traj, { step, timeout, start, end, interpolateType, mode,
  direction })` — `useStage.js:70-79`.
- Player controlled through `useTrajectories.js`: play/pause, `setFrame(f)`,
  `updatePlayerSetting`, `frameCount`.
- Frame stepping/interpolation/bounce logic is entirely reimplemented in-house in
  `useTimeline.js` — NGL's trajectory is treated as a dumb frame-settable object.
- Only one trajectory player supported at a time (known limitation, noted in code
  comment in `useTrajectories.js`).
- A large exploratory/experimental trajectory-loading path is commented out in
  `useComponents.js` — dead code from an earlier prototype.

### Representations
`drawRepresentation.js` (`drawNewRepresentation`) is the single dispatcher. Types wired
up: `cartoon`, `base` (currently disabled), `licorice`, `hyperball`, `ball+stick`,
`backbone`, `line`, `spacefill`, `surface`, `ribbon`, `rope`, `trace`, `tube`.
- Params passed: `name`, `sele`, `color`, `radius`, `visible`, `opacity`, `side`.
- Mutation via `setVisibility`/`setSelection`/`setParameters`/`setColor`; full
  teardown+recreate via `removeRepresentation` + `drawNewRepresentation`.
- Removal via `comp.removeRepresentation(item)` / `item.dispose()`.
- Representations are looked up by name via regex against
  `stage.getRepresentationsByName(re).list` at dozens of sites (see identity-scheme
  note above).

### Distance/angle measurements
- `component.addRepresentation("distance"|"angle", {...})` with label styling params
  — `useMeasurements.js` (`createDistance`/`createAngle`).
- Deletion via `stage.getRepresentationsByName(...)` + `removeRepresentation`.
- Atom picking for these comes from `pickingProxy.atom` fields; distance/angle math is
  the app's own (`vector3Utils`), not NGL's geometry helpers.
- Known NGL limitation already worked around in code: opacity/fade transitions don't
  work correctly for distance/angle labels (a THREE.Color bug) — worked around by
  hard-toggling visibility instead of a true fade.

### Labels/annotations (free-text, non-measurement)
- `component.addAnnotation(position, htmlElement)` — plain HTML `<div>`s positioned by
  NGL, styled by the app. Anchor via `component.getCenterUntransformed(selection)`.
- Iteration/removal via `component.eachAnnotation(cb)` / `removeAnnotation`.
- Ad-hoc properties bolted onto the NGL `Annotation` object, including the
  undocumented-internals dependencies noted above.

### Captions
- Pure HTML overlay (`document.querySelector("#stage")`), not an NGL feature at all —
  will need re-anchoring to whatever Molstar's canvas container is.

### Selections
- `new NGL.Selection(sel)` — one live use (`distanceBasedSelection`, deeper NGL
  structure API: `getAtomSet`/`getAtomSetWithinSelection`/`getAtomSetWithinGroup`).
- Selection strings hand-built throughout as
  `` `${resnum}:${chain}.${atomname}/${model}` `` — NGL's selection grammar is baked
  into string templates across the app, not abstracted behind a helper.
- Predefined selection keyword list mirrors NGL's built-in selection macros verbatim
  (`globals.js`).
- `item.setSelection(selection)` to retarget a representation live.

### Mouse picking/interaction
- `mouseControls.js` uses NGL's `MouseActions` for scroll/drag/pan; custom
  click-pick bindings registered in `Viewport.vue` for distance-pick, angle-pick,
  label-add, atom-select depending on mode.
- `stage.signals.hovered` for the hover legend; `mouseObserver.js` drag/scroll/double-click
  signals for orientation auto-save.
- `pickingProxy.atom`/`pickingProxy.bond` fields consumed for identity + hover legend.
- Camera interaction is only enabled while sitting exactly on a clip keyframe.

### Camera / orientation
- `stage.viewerControls.getOrientation()` — read camera matrix, snapshotted into every
  keyframe; stored raw (as a 4x4 matrix) directly in project JSON. **This is a direct
  format coupling**: any migration needs a conversion path for existing `.biomovies`
  project files.
- `stage.viewerControls.spin/translate` for manual KF rotation/translation UI.
- `stage.animationControls.orient(matrixElements, 0)` — sets orientation instantly;
  called every timeline tick to scrub through interpolated orientations. The app does
  its own lerp/slerp interpolation (`structureStorage.js`) and just hands NGL the final
  matrix each frame — NGL's own animation/tweening system is unused.
- `stage.autoView()` / `component.autoView()` for fit-to-view/centering.

### Coloring schemes
- Representation `color` param accepts a literal hex or an NGL color-scheme id
  (atomindex, bfactor, chainid, chainindex, element, hydrophobicity, modelindex,
  random, residueindex, resname, sstruc). `item.setColor()` for live recoloring.

### Screenshot / video capture
- **Active path bypasses NGL's screenshot API entirely**: grabs the raw canvas
  (`#stage #viewport canvas`) and manually composites labels/captions into an offscreen
  canvas (`useRecorder.js`).
- A dead/commented-out legacy path *did* use `stage.makeImage(...)` — apparently
  abandoned already for performance/quality/label-compositing reasons. Notable since it
  shows the team already hit and walked away from an NGL dead-end once before.
- Live low-res recording uses Electron desktop capture + `MediaRecorder` (not NGL).

## Molstar feasibility, mapped to the above

| Area | Molstar support | Confidence |
|---|---|---|
| Embedding as a library (not the full Viewer app) | `PluginContext` — direct analog to NGL's `Stage` | High |
| Loading local PDB/CIF from disk/blob | `rawData` builder + `parseTrajectory` — works, but multiple open GitHub issues show rough edges | Medium-high |
| NetCDF trajectory loading/playback | Native first-class support (`NCTRAJ` format) since v3.4 — better than NGL here. Playback via `AnimateModelIndex` (forward/loop/palindrome, frame-rate control). Arbitrary-frame scrubbing outside the animation loop is inferable but not clearly documented | High (format) / Medium (arbitrary scrubbing) |
| 12 representation types, dynamic add/remove/color/visibility | State-tree `build().apply().commit()` / `.update()` — functionally equivalent, different (declarative) mental model | High, but more verbose |
| Camera orientation save/restore + animate between orientations | `camera.getSnapshot()` (plain serializable JSON) + `requestCameraReset({snapshot, durationMs})` gives interpolation for free — better than NGL, which the app currently hand-tweens itself | High |
| Selection syntax + atom-click picking | MolQL/`Location`/`Loci`/`Bundle` model — supported, but meaningfully more abstract than NGL's selection strings; real re-architecture, not find-replace | High, different paradigm |
| Distance/angle measurements, created programmatically from picks | **Confirmed.** `StructureMeasurementManager.addDistance(a, b)` / `.addAngle(a,b,c)` / `.addDihedral(...)` / `.addLabel(a)` / `.addOrientation(locis)` (`mol-plugin-state/manager/structure/measurement.d.ts`) take raw `StructureElement.Loci` directly — no UI object involved. Molstar's own "Add" button in `mol-plugin-ui/structure/measurements.js:46-79` calls exactly these methods with loci pulled from the selection-history array. A picking callback already yields a `Loci` per click, so this is a drop-in replacement for NGL's `addRepresentation("distance"/"angle")`/`addAnnotation(...)`. | **High — confirmed working, verified in installed source (molstar 5.6.1)** |
| Free-text labels anchored to atoms | `measurement.addLabel(a)` takes a `Loci` the same way; label *content* customization still unverified beyond what `addLabel`'s `options` param exposes — not blocking, but worth a quick check during implementation rather than assuming full free-text control. | **Medium-high** |
| Programmatic camera-path animation → captured video frames (this app's core "clip" export) | **Confirmed, in-browser, non-headless.** Molstar's own `mp4-export` extension (`extensions/mp4-export/encoder.js`, `encodeMp4Animation`) does precisely this against the live `plugin.canvas3d` in a normal browser tab: loop over frames, `loop.tick(t, {isSynchronous: true, manualDraw: true, ...})` to force a render, then `pass.getImageData(...)` to grab the frame — where `pass` is the *same* `ImagePass` object the built-in screenshot button uses (`ViewportScreenshotHelper`/`viewport-screenshot.js`). Camera-per-frame is driven via a custom `PluginStateAnimation` whose `apply()` computes a snapshot from the frame index and calls `canvas3d.requestCameraReset({snapshot, durationMs: 0})` — the built-in spin animation (`animation/built-in/camera-spin.js`) is a working template for exactly this shape, generalizable to an arbitrary keyframed path instead of a spin. Registered via `plugin.managers.animation.register(...)`. No `HeadlessPluginContext` needed. | **High — confirmed working, verified in installed source (molstar 5.6.1)** |

### Real-world precedent
- **RCSB (rcsb.org) dropped NGL for Molstar** org-wide and published an
  [NGL→Mol* UI migration guide](https://www.rcsb.org/docs/3d-viewers/ngl-to-mol*-ui-migration-guide)
  — but it's scoped to end-user viewer features, not a developer API-porting guide.
- **MDsrv**, an NGL-based MD-trajectory streaming viewer (this app's closest cousin),
  **already switched its frontend from NGL to Mol\*** while keeping
  xtc/trr/netcdf/dcd support — the most relevant real-world proof point found.
- No dedicated third-party "NGL to Molstar developer porting guide" exists.
- **Local Vue+Molstar precedent**: `/Users/gbayarri/projects/BioBB/webs/checking/`
  (Nuxt 4 + `molstar@5.6.1` + Vuetify), single integration point
  `components/checking/PdbViewer.vue`. Directly reusable pieces:
  - **Embedding**: `window.molstar.Viewer.create(containerDiv, {layout flags})` mounted
    on a static, childless `<div ref>` — Vue's vdom never reconciles inside it, cleanup
    is just `viewer.dispose()` in `onBeforeUnmount`. Framework-agnostic, ports directly.
  - **Delivery**: Molstar is loaded as a global `<script>` tag, with
    `node_modules/molstar/build/viewer/*` manually copied into `public/molstar/` (no
    build-time automation) — sidesteps bundler friction with Molstar's internal
    React/webpack build. Importing `molstar` as a normal ES module through electron-vite
    is **not** demonstrated anywhere in this reference project — treat as an open
    question, not a known-good path.
  - **Programmatic API usage confirmed working end-to-end in a live app**: camera
    reset/focus (`managers.camera`, `managers.structure.focus`), hover highlighting
    (`viewer.structureInteractivity`), and — directly relevant —
    `viewer.plugin.managers.structure.measurement.addDistance(lociA, lociB)` called from
    application code, not a UI click.
  - **Gaps this reference project does NOT cover** (don't infer from it): no CIF
    loading, no local file/blob upload, **no trajectory format handling at all**
    (netcdf/xtc/dcd — it only loads one static PDB by URL), no screenshot/video export,
    no state save/load. All of these still need this app's own spike.

## Bottom line

- **Not a drop-in swap.** Molstar's state-tree/transform-graph model is a genuine
  re-architecture of the viewer integration layer — comparable in scope to (or larger
  than) the modernization work already done on this codebase.
- **The two biggest unknowns are now resolved, confirmed in installed Molstar 5.6.1
  source** (see feasibility table above) — programmatic measurement/label creation and
  in-browser scripted-camera frame capture both have concrete, traceable, working APIs.
  No remaining blocker of that severity is known.
- **Still open, lower-severity**: importing `molstar` as an ES module through
  electron-vite (the reference project only demonstrates the global-script/manual-copy
  approach) and real multi-frame trajectory loading (netcdf/xtc/dcd) — neither has a
  working local precedent yet and both should be spiked early in implementation, but
  neither showed any red flag in the source, either.
- **Practical side-effect to plan for regardless of outcome**: camera orientation is
  serialized directly into `.biomovies` project files in NGL's matrix format — existing
  saved projects will need a conversion path.
- **Independent cleanup worth doing either way**: replace the regex-parsed
  representation-name identity scheme, and remove the undocumented-NGL-internals
  dependencies (`compList`/`trajList`, `_clientRect`, `offsetX`/`offsetY`).

*Scoped 2026-08-04. Updated 2026-08-06 with confirmed API traces from installed Molstar
5.6.1 source and a local Vue+Molstar reference project. No code changes made in either
pass.*
