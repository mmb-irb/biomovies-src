# NGL → Molstar migration: phased roadmap + Phase 0 spike

## Context

Biomovies is a 3D biological-structure video editor built entirely around NGL
(`"ngl": "2.0.0-dev.36"`, a dev/prerelease build). A prior scoping pass
(`docs/molstar-migration-scoping.md`, dated 2026-08-04, updated 2026-08-06) inventoried
every NGL touch point and mapped it to Molstar feasibility. The two biggest unknowns
flagged there — programmatic distance/angle/label creation from atom picks, and
in-browser scripted-camera-path frame capture (this app's core recording pipeline) —
are now **confirmed working**, verified directly against installed Molstar 5.6.1 source
(`StructureMeasurementManager.addDistance/addAngle/addLabel` taking raw `Loci`; the
`mp4-export` extension's `loop.tick()` + `ImagePass.getImageData()` pattern driving
`plugin.canvas3d` in a normal browser tab, no headless context needed). A local
Vue+Molstar reference project (`/Users/gbayarri/projects/BioBB/webs/checking/`) also
confirmed the embedding pattern (`Viewer.create()` on a static div, `dispose()` on
unmount) ports cleanly to plain Vue3 — but it uses Molstar's bundled React UI, which
this app does not want (biomovies already has a complete bespoke Vue UI; NGL never
shipped a competing UI layer, so there's no precedent for React-in-Vue bridging in this
codebase and no reason to start now).

**Key architectural decision made in this pass**: use Molstar's **headless
`PluginContext`** (not `PluginUIContext`/`Viewer.create`'s bundled React panels).
Confirmed via the `mp4-export` source trace that `plugin.managers.*` (measurement,
animation, camera, structure) are available on the headless context — no UI mounting
required. This sidesteps the React-in-Vue question entirely and matches how NGL is used
today (as a rendering engine only, with 100% custom surrounding UI).

This is a large, multi-session effort — comparable in scope to (or larger than) the
modernization work already done on this codebase. Per discussion with the user, an
earlier pass produced the **full phased roadmap** below as a durable reference and
implemented only **Phase 0**: a throwaway spike (`src/modules/molstar/spike.js`,
`src/components/MolstarSpike.vue`, temporary `/molstar-spike` route) proving a headless
Molstar `PluginContext` embeds and renders cleanly through this app's actual build
tooling (electron-vite/Vite bundled `molstar@5.6.1`'s deep ESM imports with zero config
changes). **Phase 0 is confirmed working**: manually verified rendering, orbit/zoom, and
atom-click selection against the `2ci2.pdb` fixture. Two incidental findings surfaced
during that manual test, both understood and deliberately deferred, not fixed now:
- `Viewport.vue`'s `grabHandler`/`resizeHandler` `window`-level listeners are only
  cleaned up inside the `project-close` IPC handler, never in `onUnmounted` — the same
  architectural pattern as the IPC-listener leaks fixed earlier in this engagement, just
  for DOM listeners. Only reproduces via non-standard navigation (bypassing the app's
  own close-project flow); left for a later cleanup pass, not part of this migration.
- A "does not contain any draft, please use `rawReturn()`" console warning on
  atom-click traces to `node_modules/molstar/lib/mol-util/produce.js` (Molstar's own
  `mutative`-based internal state helper) — upstream, benign, not actionable from this
  codebase.

Trajectory support (netcdf/xtc/dcd) is deliberately sequenced **last**, after every
other viewer capability is ported — per the user's explicit choice, even though it
carries this migration's least-verified Molstar precedent (only netcdf is confirmed
solid at the format level; xtc/dcd support was not independently verified in this pass).

**Architectural decision made while scoping Phase 1** (this pass): reading
`Viewport.vue` in full while scoping Phase 1 showed it does far more than structure
loading — the same `onMounted` block also wires NGL-specific mouse click-pick handlers
(distance/angle/label creation, `stage.mouseControls.add(...)`), HD/low-res recording
(`useRecorder.js`), undo/redo camera restore (`useStructureHistory.js`), full-screen
toggling, and the project-close listener sweep. Swapping `useStage.js`/`useComponents.js`
inside the *real* `Viewport.vue` now, as Phase 1 was originally worded, would
immediately break all of those simultaneously (they all call NGL-`stage`-specific APIs
that don't exist on a Molstar `PluginContext`) — months before Phases 2-6 give Molstar
equivalents for any of them. Instead, **Phases 1-6 build a new, parallel
`MolstarViewport.vue`** (evolved from the Phase 0 spike, taking the same props as the
real `Viewport.vue`) that grows toward full feature parity in isolation, reachable only
via the dev-only route — `Main.vue` keeps rendering the real, NGL-backed `Viewport.vue`
for actual project work throughout the entire migration. The only place this roadmap's
phase list changes as a result: **Phase 7's cleanup pass is also where `Main.vue` gets
pointed at `MolstarViewport.vue` instead of `Viewport.vue`** — the one-time cutover,
done only once parity is real and verified, not incrementally.

Work happens on the `molstar-migration` branch (already created off `master`).

## Roadmap (all phases; only Phase 0 is implemented now)

Each phase should be scoped in implementation detail immediately before it starts,
not far in advance — Molstar's API surface and this app's own code will both have moved
by the time later phases begin.

- **Phase 0 — Spike (this pass)**: prove the build-tooling and headless-embedding path
  works at all, in total isolation from the real app. See "Phase 0 plan" below.
- **Phase 1 — Core viewer swap (this pass)**: build `MolstarViewport.vue` +
  `src/modules/molstar/useStage.js`/`useComponents.js` (mirroring the NGL module
  shape), loading a single real structure file through this app's actual
  `file-content` IPC pipeline. Single static structure (PDB/CIF) only — no
  representations beyond Molstar's own default preset, no trajectories, no
  measurements yet, no mouse click-pick/recording/undo-redo wiring. Lives entirely
  behind the dev-only route; `Viewport.vue`/`Main.vue` untouched. See "Phase 1 plan"
  below.
- **Phase 2 — Representations (this pass)**: port a representative subset of the 12
  representation types to Molstar's state-tree builder, and design+prove a
  state-tree-ref-based identity scheme to replace NGL's regex-parsed name strings.
  Scoped entirely within the isolated `src/modules/molstar/` + `MolstarViewport.vue` —
  does **not** yet touch `useRepresentations.js`/`useTransitions.js`/
  `structureStorage.js` (those stay NGL-only until the real Phase 7 cutover, per the
  Phase 1 decision). See "Phase 2 plan" below.
- **Phase 3 — Selections (this pass)**: prove a representation can target a
  sub-selection of the structure (not just the whole thing, which is all Phase 2
  covered) via Molstar's `StructureSelectionQueries` registry + a custom
  `MolScriptBuilder`-built query, both routed through
  `tryCreateComponentFromSelection`. Free-text arbitrary-selection-string parsing
  (NGL's `` `${resnum}:${chain}.${atomname}/${model}` `` grammar) is explicitly
  **not** needed to unblock Phase 4 — measurements/labels there are fed by raw
  `Loci` from click-picks, not by parsing selection strings — so it's deferred, not
  a hard prerequisite as originally assumed. See "Phase 3 plan" below.
- **Phase 4 — Measurements & labels (this pass)**: prove distance/angle/label creation
  works end-to-end from real click-picks (`plugin.behaviors.interaction.click` →
  `Loci` → `plugin.managers.structure.measurement.addDistance/addAngle/addLabel`),
  isolated in `src/modules/molstar/` + `MolstarViewport.vue` same as Phases 2-3. One
  real gap found while reading the manager's source: `addLabel` explicitly excludes
  `customText` from its options (unlike `addDistance`/`addAngle`, which accept it) —
  so free-text user-typed label captions are NOT directly supported the same way;
  only auto-generated atom/residue-name text is confirmed. See "Phase 4 plan" below.
- **Phase 5 — Camera & recording/export pipeline (this pass)**: prove a scripted,
  deterministic camera path (via a custom `PluginStateAnimation`) can be driven
  frame-by-frame and each frame captured as an image — the core mechanism behind the
  app's recording pipeline. One correction to the original roadmap text found while
  researching: `requestCameraReset({snapshot, durationMs})`'s interpolation is a
  real-time tween (driven by the render loop over wall-clock `durationMs`), not a
  frame-perfect deterministic one — for scripted per-frame export, the interpolation
  math still has to be done by hand per tick (exactly like `camera-spin.js`'s built-in
  animation does: compute a snapshot from the phase, then call
  `requestCameraReset({snapshot, durationMs: 0})` — instant, no tween — once per
  frame). The real win over NGL isn't "no interpolation code needed" — it's a plain,
  flat, JSON-serializable `Camera.Snapshot` (`{position, target, up, fov, ...}`,
  confirmed via `node_modules/molstar/lib/mol-canvas3d/camera.d.ts`) instead of a 4x4
  matrix, and `requestCameraReset`'s free real-time tween for the *interactive*
  (non-export) camera transitions elsewhere in the app. The project-file format
  migration (existing `.biomovies` files store NGL's raw matrix) is real but deferred
  to Phase 7 — this pass doesn't read/write real project files, only synthetic
  in-session keyframes. See "Phase 5 plan" below.
- **Phase 6 — Trajectories (this pass)**: prove a topology (PDB) + trajectory
  (netcdf, xtc, or dcd) pair can be loaded together and scrubbed to an arbitrary
  frame. Major, very positive finding while researching this phase: **xtc and dcd
  are NOT weak/unverified at all** — `node_modules/molstar/lib/mol-plugin-state/
  formats/coordinates.js` shows full, first-class `CoordinatesFormatProvider`s for
  `dcd`/`xtc`/`trr`/`nctraj`/`lammpstrj`, all auto-registered by default
  (`DataFormatRegistry`'s constructor), on equal footing with netcdf — this
  resolves the biggest lingering unknown from the original scoping doc. Found
  Molstar's own reference `Viewer.loadTrajectory()` app method
  (`node_modules/molstar/lib/apps/viewer/app.js:398-430`), a complete working
  example of the exact topology+coordinates-combining call chain needed. See
  "Phase 6 plan" below.
- **Phase 7 — Cleanup, cutover & parity pass**: point `Main.vue` at `MolstarViewport.vue`
  instead of `Viewport.vue` (the one-time real cutover, only once Phases 1-6 give it
  full parity); remove the `ngl` dependency entirely; check whether `three` is still
  needed by anything other than NGL (Molstar has its own WebGL renderer, not
  three.js-based) and drop it if not; remove the undocumented-NGL-internals dependencies
  already flagged (`stage.compList[0].trajList[0]`, `annotation._clientRect`,
  `annotation.offsetX/offsetY` — moot once NGL is gone, but worth confirming nothing
  else leans on them); full manual regression pass across the whole app.
  **Scoped into its own sub-roadmap below (7a-7h) — this is qualitatively bigger and
  riskier than Phases 0-6: those all lived in an isolated dev route touching nothing
  real; every Phase 7 sub-phase touches the live app `master` will eventually ship**
  (mitigated by staying on the `molstar-migration` branch, unmerged, until it's
  actually ready). See "Phase 7 sub-roadmap" below.

## Phase 0 (done, prior pass)

Threw together `src/modules/molstar/spike.js` + `src/components/MolstarSpike.vue`
behind a temporary `/molstar-spike` route; confirmed build/render/interaction all work.
See Context above for the two incidental, deliberately-deferred findings.

## Phase 1 (done, this pass)

**Goal**: prove a Molstar-backed viewer can load and render *any* real biomovies
structure file — not just Phase 0's hardcoded fixture — through this app's actual
file-loading IPC pipeline and routing props, entirely in isolation from the real
`Viewport.vue`/`Main.vue`.

**Confirmed working**: manually verified against both `tests/files/2ci2.pdb` (via the
built-in fixture) and a real `.cif` file (`/Users/gbayarri/Downloads/1aki.cif`) — both
rendered correctly through the `path` query param → `file-content` IPC → Molstar
`rawData`/`parseTrajectory`/`applyPreset` chain. The `ext` → format lookup's `mmcif`
branch is now verified, not just written-but-untested.

**Files**:
1. `src/modules/molstar/useStage.js` (new, mirrors `src/modules/ngl/useStage.js`'s
   shape): `createStage(canvas, container)` builds the headless `PluginContext` +
   `initViewerAsync` from the Phase 0 spike (promoted out of `spike.js`, which gets
   deleted), `getStage()` singleton accessor — same pattern as the NGL module.
2. `src/modules/molstar/useComponents.js` (new, mirrors
   `src/modules/ngl/useComponents.js`): `loadFileToStage(plugin, content, ext)` runs
   `plugin.builders.data.rawData({data: content, label})` →
   `plugin.builders.structure.parseTrajectory(rawData, format)` →
   `hierarchy.applyPreset(trajectory, 'default')`, then a camera fit
   (`plugin.managers.camera.reset()`, confirmed available from the reference-project
   trace — equivalent to NGL's `stage.autoView()`). `content` is *not* wrapped in a
   `Blob` this time — confirmed via `main-process/fs-module.js`'s `openFileContent`
   (backing the `file-content` IPC channel) that it already returns a plain string,
   so it can be handed to `rawData` directly.
3. A small `ext` → Molstar-format-id lookup (real `Viewport.vue` derives `ext` from
   the file's extension — `pdb`/`cif`/`mcif`/`mmcif` — and Molstar's `parseTrajectory`
   wants its own format ids, which don't necessarily match 1:1). Verify against the
   `pdb` fixture that already exists (`tests/files/2ci2.pdb`); no `.cif` fixture
   exists locally to verify that branch against, so it's written but flagged as
   unverified — check against a real `.cif` project file when one is available, don't
   block Phase 1 on manufacturing one.
4. `src/components/MolstarSpike.vue` → renamed/promoted to
   `src/components/representation/MolstarViewport.vue`, taking the same props real
   `Viewport.vue` takes (`path`, `isProject`, `isTraj`, `isTemplate`) so later phases
   can keep extending it as a true drop-in candidate. On mount: calls
   `ipcRenderer.invoke('file-content', props.path)` (the exact call real `Viewport.vue`
   makes) instead of Phase 0's `fetch()` of a public static asset, then
   `useComponents().loadFileToStage(...)`.
5. `src/router/index.js`: dev-only route updated to accept a `path` query param (so it
   can be pointed at any real structure file on disk, e.g. the existing `.pdb`
   fixtures, without needing a real project open) instead of only loading the
   hardcoded `2ci2.pdb` copy under `public/`. `public/molstar-spike/2ci2.pdb` can be
   removed once the query-param path works, since `ipcRenderer.invoke('file-content',
   ...)` reads directly from disk and no longer needs a copy served as a static asset.

**Explicitly not in scope for Phase 1**: no representations beyond Molstar's default
preset, no measurements, no trajectories, no mouse click-pick wiring (distance/angle/
label), no recording, no undo/redo. `Viewport.vue`, `Main.vue`, `mouseObserver.js`,
`mouseControls.js`, `useRecorder.js`, `useStructureHistory.js` all remain untouched.

## Phase 2 (done, this pass)

**Goal**: prove Molstar's state-tree builder can create/mutate/remove representations
using a **ref-based identity** instead of NGL's regex-parsed name strings, for as many
of biomovies' 12 representation types as have a confirmed Molstar equivalent.

**Confirmed working**: manually verified add/setColor/setOpacity/toggleVisibility/
remove, all by ref, for the 6 confirmed types. One real bug found and fixed during
verification: `setRepresentationColor` originally called `.update({colorTheme: ...})`
with a plain object — confirmed via `node_modules/molstar/lib/mol-state/state/
builder.js` that `.update()` only merges with existing params when given a
callback/mutate-the-draft function; a plain object *replaces* the whole params object,
silently wiping out `type`/`sizeTheme` and leaving the state-tree node with nothing to
render (which is also why a `toggleVisibility` right after looked like a no-op — the
node still existed, it just had no geometry). Fixed by switching to the callback form.

**Format-mapping research done this pass** (via `node_modules/molstar/lib/mol-repr/
structure/registry.js` and its `representation/*.js` providers) — 6 of the 12 types
have a clean, confirmed 1:1 Molstar type id:

| biomovies type | Molstar type id |
|---|---|
| `cartoon` | `cartoon` |
| `ball+stick` | `ball-and-stick` |
| `backbone` | `backbone` |
| `line` | `line` |
| `spacefill` | `spacefill` |
| `surface` | `molecular-surface` |

The other 6 (`base`, `licorice`, `hyperball`, `ribbon`, `rope`, `trace`, `tube`) have
**no confirmed 1:1 equivalent** in Molstar's built-in registry (`ball-and-stick`,
`backbone`, `cartoon`, `line`, `spacefill`, `molecular-surface`, `gaussian-surface`,
`putty`, `ellipsoid`, `point`, `carbohydrate`, `plane`, `label`, `gaussian-volume` are
the full built-in list). Some are plausibly achievable as parameter variants of a
mapped type (e.g. `licorice` as `ball-and-stick` with a small/zero sphere-to-cylinder
size ratio) but that's unverified guessing, not a researched fact — **not resolved in
this pass**. Only the 6 confirmed types are implemented/verified now; the rest are
explicitly logged as a follow-up spike, not silently dropped or guessed at.

**Identity scheme design**: `structureStorage.js` today has no stable id independent of
the NGL name string — confirmed via Explore agent trace: `cloneRepresentationFromClip`
mutates `id`/`name` together via `.replace()`, and every lookup is
`.filter(item => item.id === X)` against that same string. Molstar's state-tree builder
gives every created node a real `StateObjectSelector`/ref the moment it's built — the
new pattern is to **capture and hold that ref directly**, and use it for every later
mutation/removal, eliminating regex-based re-lookup entirely. This is prototyped in the
Molstar-side modules only; retrofitting this identity model into the live
`useRepresentations.js`/`structureStorage.js` (which currently thread name-strings
through dozens of call sites — see the Explore agent's map from this session for the
full list) is real, separate work deferred to Phase 7's cutover, not attempted now.

**Files**:
1. `src/modules/molstar/drawRepresentation.js` (new, mirrors
   `src/modules/ngl/drawRepresentation.js`'s dispatcher shape): `drawNewRepresentation
   (plugin, structureRef, mol_repr, props)` builds via `plugin.build().to(structureRef)
   .apply(StructureRepresentation3D, { type: { name: molstarType, params: {...} },
   colorTheme: {...}, sizeTheme: {...} }).commit()` (transformer imported from
   `molstar/lib/mol-plugin-state/transforms/representation`) and **returns the
   resulting ref** — confirm the exact builder call shape against the reference
   project's `TransparencyStructureRepresentation3DFromBundle` usage
   (`PdbViewer.vue:371-419`) while implementing, since that's the only local
   precedent for this exact builder pattern. Only the 6 confirmed types are
   implemented; the other 6 raise a clear "not yet mapped" error instead of
   guessing.
2. Mutation/removal helpers in the same file (or a small
   `src/modules/molstar/useRepresentations.js` if that reads cleaner once written):
   `setRepresentationColor/Opacity/Visibility(plugin, ref, value)` via
   `plugin.build().to(ref).update(params).commit()`, and `removeRepresentation(plugin,
   ref)` via the state tree's delete — all take the ref directly, no name/regex
   involved anywhere.
3. Temporary, throwaway test wiring in `MolstarViewport.vue` (or a debug global
   exposed on `window` from it) to manually exercise: add a second representation of
   a chosen type over the already-loaded structure, change its color/opacity, toggle
   visibility, remove it. No real UI — this is the same lightweight-harness spirit as
   Phase 0/1's dev route, not production UI (that comes at cutover).

**Explicitly not in scope for Phase 2**: `useRepresentations.js`, `useTransitions.js`,
`structureStorage.js`, `useMeasurements.js`, `useLabels.js`, and all `.vue` components
under `src/components/representation/` (other than `MolstarViewport.vue` itself) stay
untouched — they're NGL-only until Phase 7. Selections beyond whatever default
selection the loaded preset already shows are Phase 3's job, not this one (so the
representable subset to test against is "the whole loaded structure," not a
sub-selection).

## Phase 3 (done, this pass)

**Goal**: prove a representation can attach to a sub-selection instead of the whole
structure, via two selection sources: (a) NGL's predefined keyword-selection macros
(`globals.js`'s 30-entry list) mapped to Molstar's built-in `StructureSelectionQueries`
registry, and (b) one custom, code-built selection (by chain id) via
`MolScriptBuilder` — mirroring the exact pattern Molstar's own built-ins use
internally (confirmed in `node_modules/molstar/lib/mol-plugin-state/helpers/
structure-selection-query.js`, e.g. `water`'s definition:
`StructureSelectionQuery('Water', MS.struct.modifier.union([MS.struct.generator.
atomGroups({'entity-test': MS.core.rel.eq([MS.ammp('entityType'), 'water'])})]))`).

**Confirmed working**: manually verified keyword selections (Protein/Water), a
chain-only selection, and a combined chain+residue selection, all correctly
restricting the representation instead of silently covering the whole structure. Two
issues found and fixed during verification:
- `createAtomGroupSelection`'s (originally `createChainSelection`'s) first draft used
  `MS.ammp('chainId')`, which doesn't exist — confirmed via `node_modules/molstar/
  lib/mol-script/language/symbol-table/structure-query.js` that the real property key
  is `auth_asym_id` (the PDB-file/"author" chain letter; `label_asym_id` is the
  mmCIF-normalized one and can differ). Residue number uses `auth_seq_id` the same way.
  Both wired into one combined `createAtomGroupSelection({chain, residue})` rather than
  two separate functions, since they're both just optional `atomGroups` test fields.
- User feedback: a 0-atom selection (e.g. a chain id that doesn't exist in the loaded
  structure) resolved successfully but produced an empty, unusable component, which
  surfaced as a generic downstream error. Fixed `createComponentFromSelection` to throw
  a clear error naming the specific selection's label when this happens. Saved as a
  standing note ([[feedback-molstar-empty-selection]] memory) to apply the same pattern
  in later phases' selection-consuming code (measurements, labels, trajectories).

**Keyword mapping research done this pass** — 14 of 30 `globals.js` keywords have a
confirmed direct match in `StructureSelectionQueries` (`all, polymer, trace, backbone,
sidechain, sidechainWithTrace, protein, nucleic, helix, beta, water, ion, branched,
ligand, ring, ...` is the full built-in list):

| biomovies keyword | Molstar query |
|---|---|
| All | `all` |
| Backbone | `backbone` |
| Side Chain | `sidechain` |
| Side Chain Attached | `sidechainWithTrace` |
| Protein | `protein` |
| Nucleic | `nucleic` |
| Water | `water` |
| Ion | `ion` |
| Ligand | `ligand` |
| Saccharide / Sugar | `branched` |
| Polymer | `polymer` |
| Helix | `helix` |
| Sheet | `beta` |
| Ring | `ring` |

The other 16 (`RNA, DNA, Hetero, Hydrogen, Turn, Small, Nucleophilic, Hydrophobic,
Aromatic, Amid, Acidic, Basic, Charged, Polar, Non Polar, Cyclic, Aliphatic, Bonded,
Custom`) have no standalone built-in match — most are amino-acid property
classifications NGL bakes in as macros that Molstar doesn't ship as named queries
(buildable later as custom residue-name-set MolQL queries, real but mechanical work);
`Bonded` is relative-to-a-selection in Molstar, not standalone; `Custom` is the app's
own free-text mode, not a keyword. Deliberately not resolved this pass, logged rather
than guessed.

**Files**:
1. `src/modules/molstar/useSelections.js` (new):
   - `KEYWORD_TO_QUERY` lookup (the 14 confirmed keywords above) → the matching
     `StructureSelectionQueries.<name>` export.
   - `getKeywordSelection(keyword)` → returns the mapped query or throws "not yet
     mapped" for the other 16.
   - `createChainSelection(chainId)` → one concrete custom-query proof, built via
     `MolScriptBuilder` (import as `MS` from `molstar/lib/mol-script/language/
     builder`): `MS.struct.generator.atomGroups({'chain-test': MS.core.rel.eq([
     MS.ammp('chainId'), chainId])})`, wrapped in `MS.struct.modifier.union([...])`
     matching the built-ins' own shape.
   - `createComponentFromSelection(plugin, structureRef, query, key)` →
     `plugin.builders.structure.tryCreateComponentFromSelection(structureRef, query,
     key)`, returns the resulting component's ref.
2. `src/modules/molstar/drawRepresentation.js`: extend `drawNewRepresentation` to
   accept an optional selection ref — when given, the representation attaches to
   that component ref instead of the raw structure ref; omitted behavior is
   unchanged from Phase 2 (whole structure).
3. `MolstarViewport.vue`'s debug harness: extend `window.__molstarPhase2.add(type,
   color, selection)` to accept an optional `selection` (a keyword string or
   `{chain: 'A'}`), building the component first via `useSelections.js` when given.

**Explicitly deferred**: the 16 unmapped keywords; free-text/arbitrary NGL-style
selection-string parsing (not needed for Phase 4, see roadmap note above);
`distanceBasedSelection`'s radius-expansion behavior.

## Phase 4 (done, this pass)

**Goal**: prove distance/angle/label creation works end-to-end from real atom clicks
in the Molstar viewport, using the confirmed `StructureMeasurementManager` API
(`addDistance`/`addAngle`/`addLabel`, all taking raw `StructureElement.Loci` directly
— see `node_modules/molstar/lib/mol-plugin-state/manager/structure/measurement.js`).
No UI/mode-switching (pick-for-distance vs pick-for-angle vs pick-for-label) — that's
real interaction design deferred to Phase 7's actual integration; this pass just needs
raw picks accumulated in a buffer the debug harness can act on.

**Confirmed working**: distance/angle/label creation, removal, and opacity all
confirmed end-to-end from real atom clicks on an explicit `ball+stick` representation
(added via the Phase 2 harness). Three real bugs found and fixed during verification:
- Atom-level picking only worked once an explicit atom-resolving representation
  (ball+stick) was drawn — Molstar's default click/hover "Picking Level" is
  `'residue'`, so clicking the default cartoon/backbone preset resolved to
  whole-residue Loci. Fixed by setting `plugin.managers.interactivity.setProps(
  {granularity: 'element'})` in `useStage.js` (same fix the reference project uses).
- `setOpacity` on a measurement threw "No suitable parent found" — root cause: the
  Transparency-overlay mechanism built for Phase 2 only accepts structure-
  representation parents, but a measurement's representation is a different
  underlying type (`Shape.Representation3D`, not `Molecule.Structure.Representation3D`
  — confirmed via `StructureMeasurementCell`'s type alias). Fixed at the root by
  discovering `alpha` (0=transparent, 1=opaque) is a **common param on every
  representation's geometry** (`node_modules/molstar/lib/mol-geo/geometry/base.js`) —
  rewrote `setRepresentationOpacity` to set it directly via the update-callback
  pattern, deleting the whole Transparency-overlay/bundle-tracking mechanism
  entirely. Works uniformly for representations and measurements now, with no
  Molstar fade limitation found (unlike NGL's own known distance/angle fade bug).
- Pick-buffering needed a "mark this atom" gesture distinct from Molstar's own
  default plain-click behavior (which shows a temporary zoomed focus repr) — tried
  shift+click first, but Molstar reserves Shift for its own "extend selection along
  polymer" binding (confirmed in `node_modules/molstar/lib/mol-plugin/behavior/
  dynamic/representation.js`'s `DefaultFocusLociBindings`), which is why it
  highlighted the whole residue instead of the clicked atom. Ctrl/Cmd are reserved
  too (`clickFocusAdd`). Switched to **Alt+click** (unreserved by any default
  binding, and matches this app's own NGL-side convention — `mouseObserver.js`'s
  `'clickPick+left-alt'` is already used for adding a label).

**Known, deliberately deferred finding**: picking reliably still only works cleanly
on an explicit, real representation (e.g. ball+stick) — clicking through Molstar's
*default* preset (cartoon + its own auto-focus-zoom behavior, which spawns temporary
"[Focus] Target" sub-structure representations on every click) produces Loci that
don't resolve cleanly for cross-atom `addDistance`/`addAngle` calls, especially across
residues. Root cause identified (Molstar's built-in `FocusLoci` plugin behavior,
configurable via its `bindings` param) but not fixed this pass — per discussion with
the user, the underlying measurement API is already proven (this is a Molstar-default-
UX interaction question, not an API-feasibility question), so disabling/reworking that
default focus behavior is deferred to Phase 7's real interaction design, alongside the
`addLabel` `customText` gap below.

**API research done this pass**:
- `addDistance(a, b, options)` / `addAngle(a, b, c, options)` both return
  `{selection, representation}` (both `StateObjectSelector`s) — `representation.ref`
  is the same kind of ref-based identity Phase 2 established; removal is the same
  generic `plugin.build().delete(ref)` pattern (no dedicated `remove()` method exists
  on the manager itself — confirmed via reading every method on the class).
- `addLabel(a, options)`'s options type is `Omit<StructureMeasurementManagerAddOptions,
  'customText' | 'lineParams'>` — **`customText` is deliberately excluded for labels**,
  while `addDistance`/`addAngle` both accept it. This means today's confirmed API gives
  distance/angle values with optional custom text, but a plain "label" only renders
  Molstar's own auto-generated atom/residue-name text, not arbitrary user-typed
  captions. This is a real, narrower version of the scoping doc's original "label
  content customization may need a workaround" flag — now precisely pinned to
  `addLabel` specifically, not distance/angle. Not resolved this pass; logged as a
  follow-up (likely needs a custom `LociLabelProvider`/text override, unverified).
- Click-to-`Loci` confirmed via the reference project's own precedent
  (`PdbViewer.vue:185-189`): `plugin.behaviors.interaction.click.subscribe(e => ...)`,
  `e.current.loci` (an RxJS `BehaviorSubject`, `kind !== 'empty-loci'` guards clicks on
  empty space).

**Files**:
1. `src/modules/molstar/useMeasurements.js` (new, mirrors
   `src/modules/structure/useMeasurements.js`'s shape):
   `createDistance(plugin, lociA, lociB, options)` → `addDistance`, returns
   `representation.ref`; `createAngle(plugin, lociA, lociB, lociC, options)` →
   `addAngle`, same; `createLabel(plugin, loci, options)` → `addLabel`, same;
   `removeMeasurement(plugin, ref)` → the same generic delete-by-ref helper pattern
   as `useRepresentations.js`'s `removeRepresentation` (could even just reuse that
   function directly, since it's already ref-generic).
2. `MolstarViewport.vue`: subscribe to `stage.behaviors.interaction.click` in
   `onMounted` once the structure is loaded, push each non-empty pick's `loci` into a
   rolling buffer (last 3), unsubscribe in `onBeforeUnmount`. Extend the debug harness:
   `window.__molstarPhase2.addDistance()` (uses last 2 picks),
   `.addAngle()` (last 3), `.addLabel()` (last 1) — all throw a clear "not enough
   picks yet" error if the buffer's too short, same empty-result-clarity principle as
   [[feedback-molstar-empty-selection]].

**Explicitly deferred**: real click-mode UI (distance-pick vs angle-pick vs label-pick
vs plain select, mirroring `mouseObserver.js`'s current mode flags) — Phase 7's job;
`addLabel`'s free-text customization gap; the opacity/fade behavior check the roadmap
originally flagged for this phase (NGL's known distance/angle-label fade bug) — worth
checking but not blocking, moved to a quick manual check in verification instead of a
dedicated implementation task.

## Phase 5 (done, this pass)

**Goal**: prove a scripted camera path (2 user-marked keyframe snapshots, interpolated)
can be driven deterministically frame-by-frame and each frame captured as a real
image, using Molstar's plain-JSON camera snapshot and a custom `PluginStateAnimation`.

**Confirmed working**: manually verified end-to-end — orbited/zoomed to two distinct
views, marked both as keyframes, captured 5 frames, and confirmed the rendered
thumbnails show a smooth camera animation between the two marked views (not
jumping/freezing). Implemented as planned with no bugs found this pass: `useCamera.js`
(snapshot get/set + linear interpolation), `useCameraAnimation.js` (custom
`PluginStateAnimation`, registered once from `useStage.js`), `useRecorder.js` (drives
`plugin.managers.animation.play()` + `loop.tick()` per frame, captures via
`getImageDataUri()`) — all exactly per plan. One simplification worth remembering for
Phase 7: `register()` on the animation manager is already idempotent by name, so no
extra guard was needed around it.

**API research done this pass** (all confirmed against installed Molstar 5.6.1
source, matching the same rigor as prior phases):
- `plugin.canvas3d.camera.getSnapshot()` → `Camera.Snapshot` (plain object: `mode,
  fov, position, up, target, radius, radiusMax, fog, clipFar, minNear, minFar` — all
  plain numbers/`Vec3` arrays, no matrix).
- `plugin.canvas3d.requestCameraReset({snapshot, durationMs})` — `snapshot` accepts
  `Partial<Camera.Snapshot>` (confirmed via `Camera.SnapshotProvider`'s type), so an
  interpolation only needs to touch `position`/`target`/`up`, not every field.
  `durationMs: 0` applies instantly (used per-frame during export); a non-zero value
  gives a free real-time tween (useful for interactive, non-export camera moves).
- `PluginStateAnimation.create({name, display, params, initialState, getDuration,
  apply})` — `apply(state, t, ctx)` returns `{kind: 'next'|'finished', state}`;
  `t.animation.currentFrame`/`frameCount` give the deterministic per-tick phase.
  Confirmed shape by reading the built-in `camera-spin.js` animation in full.
- `plugin.managers.animation.register(animation)` once, then `.play(definition,
  params)` / `.stop()`.
- Frame capture: rather than hand-rolling `mp4-export`'s full `loop.tick()` +
  `ImagePass.getImageData()` + manual `RuntimeContext` plumbing, use the simpler,
  already-plugin-provided `plugin.helpers.viewportScreenshot.getImageDataUri()` —
  confirmed it's auto-initialized during `initViewerAsync` (`context.js`'s
  `_initViewer`, the same method our `createStage` already calls), wraps its own
  `Task`/`RuntimeContext` internally, and returns a plain `Promise<string>` (data
  URI) — much less plumbing for this proof. If real HD export later needs
  guaranteed frame-perfect synchronous capture (matching `encodeMp4Animation`'s
  exact approach), that's a Phase 7 decision, not resolved here.

**Files**:
1. `src/modules/molstar/useCamera.js` (new): `getCameraSnapshot(plugin)`,
   `setCameraSnapshot(plugin, snapshot, durationMs = 0)`, and
   `interpolateSnapshots(a, b, t)` — linear interpolation of `position`/`target`/`up`
   only. Explicitly a simpler approach than `structureStorage.js`'s real
   decompose-matrix lerp/slerp; sufficient to prove the mechanism, not a byte-for-byte
   behavioral port (large-angle rotations may look different from a proper slerp —
   acceptable for this proof, revisit if Phase 7 needs closer parity).
2. `src/modules/molstar/useCameraAnimation.js` (new): a custom `PluginStateAnimation`
   (`KeyframedCameraAnimation`), modeled directly on `camera-spin.js`'s shape, whose
   params include the two keyframe snapshots; `apply()` computes phase from
   `t.animation.currentFrame/frameCount`, interpolates, calls
   `requestCameraReset({snapshot, durationMs: 0})`. Registered once via
   `plugin.managers.animation.register(...)`.
3. `src/modules/molstar/useRecorder.js` (new, mirrors `src/modules/videos/
   useRecorder.js`'s shape): `captureKeyframedFrames(plugin, snapshotA, snapshotB,
   frameCount)` — for each frame index, interpolate, `setCameraSnapshot(...,
   durationMs: 0)`, `await getImageDataUri()`, collect results.
4. `MolstarViewport.vue`: extend the debug harness with `window.__molstarPhase2.
   markKeyframeA()`/`markKeyframeB()` (capture the camera's current snapshot after
   manually orbiting/zooming to a desired view — orbit/zoom already confirmed
   working since Phase 0) and `captureFrames(n)` (interpolates between the two marked
   keyframes, returns `n` data URIs). To make visual verification easy without
   copy-pasting giant data-URI strings, render the captured frames as `<img>`
   elements appended directly into a small debug overlay in the template.

**Explicitly deferred**: the real `.biomovies` project-file camera-format migration
(NGL matrix → Molstar snapshot) — Phase 7's job, once real project loading is wired
up; guaranteed frame-perfect synchronous capture for real HD export (if
`getImageDataUri()`'s convenience wrapper turns out to have timing issues under real
export load) — also Phase 7; proper slerp-quality rotation interpolation.

## Phase 6 (done, this pass)

**Goal**: prove a real topology+trajectory pair loads together and scrubs to an
arbitrary frame, using Molstar's native coordinates-format support — the single
biggest remaining unknown in this whole migration, now resolved as a real, working
mechanism rather than a research gap.

**Confirmed working**: manually verified with `tests/files/top.pdb`/`traj.netcdf`,
and then with the user's own real project files — **netcdf, dcd, AND xtc all
confirmed working**, correct frame counts, structure conformation visibly changes
across frames. This resolves the single biggest open risk in the entire migration:
xtc/dcd are not just format-confirmed-by-source-reading anymore, they're
user-verified against real trajectory data. Implemented exactly as planned, no bugs
found this pass.

**API research done this pass** (confirmed against installed Molstar 5.6.1 source,
anchored on the official `Viewer.loadTrajectory()` example):
- Topology: `plugin.builders.data.rawData({data, label})` →
  `plugin.builders.structure.parseTrajectory(data, format)` →
  `plugin.builders.structure.createModel(trajectory)` — note this is **`createModel`,
  not `applyPreset`** (Phase 1's static-structure path) — `createModel` is what
  actually exposes `model.ref`, needed for the combining step next. Phase 1's
  existing `loadFileToStage` is untouched; this is a new, separate function used
  only when a trajectory is present.
- Coordinates: `plugin.builders.data.rawData({data, label})` →
  `plugin.dataFormats.get(format).parse(plugin, data)` → `coords.ref`. Format ids
  (`dcd`/`xtc`/`trr`/`nctraj`) match this app's own file extensions almost 1:1 —
  confirmed via `coordinates.js`'s `binaryExtensions` fields, cleaner than Phase 1's
  topology-format mapping had to be.
- Combine: `plugin.build().toRoot().apply(TrajectoryFromModelAndCoordinates,
  {modelRef: model.ref, coordinatesRef: coords.ref}, {dependsOn: [model.ref,
  coords.ref]}).commit()` → a real multi-frame `Trajectory`, then
  `plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default')` same as
  Phase 1.
- Frame-stepping: Molstar's built-in `AnimateModelIndex` animation (read in full,
  `node_modules/molstar/lib/mol-plugin-state/animation/built-in/model-index.js`)
  reveals the actual primitive underneath auto-play: every `ModelFromTrajectory`
  state-tree node has a `modelIndex` param — setting it directly
  (`plugin.build().to(modelRef).update(old => ({modelIndex: n})).commit()`) is the
  real "seek to frame" mechanism, simpler than porting NGL's `TrajectoryPlayer`
  abstraction. `AnimateModelIndex`'s own `loop`/`palindrome`/`once` modes map
  almost directly onto NGL's existing loop/bounce/once settings
  (`useTrajectories.js`) if auto-play is wanted later — not attempted this pass,
  which only proves manual seek-to-frame.
- `modelRef` itself comes from `plugin.managers.structure.hierarchy.current.
  structures[0].model.cell.transform.ref` (confirmed via `ModelRef`/`StructureRef`'s
  shape in `hierarchy-state.d.ts` — `StructureRef.model` is a `ModelRef`, whose
  `.cell.transform.ref` is the same kind of state-tree ref Phase 1-5 already use).

**Test fixtures**: `tests/files/top.pdb` (56 atoms) + `tests/files/traj.netcdf` share
the same file date, strongly indicating a matching real pair already used by this
repo's own Playwright fixtures — good netcdf test data with no manufacturing needed.
No local xtc/dcd fixture exists (same situation Phase 1 had with `.cif` — written to
support the confirmed-real format ids, verify against a real file if the user has
one handy, not blocking on manufacturing one).

**New, first-time deviation from prior phases**: reading a trajectory file's raw
bytes needs an IPC channel that returns an unmodified `Buffer` (not the `.toString()`
that `file-content`'s handler already does, which would corrupt binary xtc/dcd data).
The real app's own `traj-content` channel does this correctly
(`main-process/fs-module.js`'s `openTrajectoryContent`, no `.toString()`) but takes no
path argument (reads main-process-tracked `shared.trajPath` state, set via a real
"select trajectory" dialog flow this harness doesn't have). Rather than touching that
real handler, this pass adds one new, additively-scoped IPC channel in
`src/background.js` (clearly named to signal it's dev/migration tooling, e.g.
`molstar-dev-read-binary-file`) that just does `fs.readFileSync(path)` for an
arbitrary path with no `.toString()` — no existing channel or behavior changes. This
is the first time this migration touches a file outside `src/modules/molstar/`/
`MolstarViewport.vue`/`src/router/index.js` — flagging it explicitly since it breaks
the "fully isolated" pattern every prior phase kept, even though the change itself is
small and purely additive. No preload.js change needed — its `invoke` passthrough is
already channel-agnostic.

**Files**:
1. `src/background.js`: add the one new `ipcMain.handle('molstar-dev-read-binary-file',
   (event, path) => fs.readFileSync(path))` channel described above.
2. `src/modules/molstar/useComponents.js`: new `loadTrajectoryToStage(plugin,
   structureContent, structureExt, coordinatesContent, coordinatesExt)` implementing
   the full combine chain above; existing `loadFileToStage` untouched.
3. `src/modules/molstar/useTrajectories.js` (new, mirrors
   `src/modules/ngl/useTrajectories.js`'s shape): `getModelRef(plugin)` (via the
   hierarchy-manager path above), `setFrame(plugin, modelRef, frameIndex)`,
   `getFrameCount(plugin, trajectoryRef)`.
4. `src/router/index.js`: dev route gains a second optional query param
   (`trajPath`) alongside the existing `path`.
5. `MolstarViewport.vue`: if `trajPath` is present, call `loadTrajectoryToStage`
   instead of `loadFileToStage`, reading the trajectory bytes via the new IPC
   channel; extend the debug harness with `window.__molstarPhase2.setFrame(n)` /
   `.getFrameCount()`.

**Explicitly deferred**: auto-play/loop/bounce (Molstar's built-in `AnimateModelIndex`
covers this natively if/when needed — not proven this pass, manual seek-to-frame is
the actual proof target); xtc/dcd verified against a real file (pending one being
available); porting `useTimeline.js`'s frame-stepping/interpolation logic for real
(that's wiring into the real timeline UI, a Phase 7 concern).

## Phase 7 sub-roadmap (scoped this pass; not yet implemented)

Research this pass (3 Explore agents) mapped exactly what real integration requires.
Given the size — comparable to, or larger than, Phases 0-6 combined — Phase 7 is its
own multi-part roadmap, each sub-phase scoped in detail immediately before it starts
(same discipline as the rest of this plan), not detailed further here yet.

**Research findings this pass**:
- **UI surface to rewire** is concentrated, not evenly spread: `DynamicRepresentation.
  vue` (778 lines, `src/components/controls/`) is the dominant representation editor
  (selection, style, color, opacity, radius, clone/remove) — the heaviest single
  rewrite. Measurements/labels have their own smaller pair each (`ModalMeasurements.
  vue`+`DistancesList.vue`/`AnglesList.vue` via a shared `useMeasurementEditor.js`
  wrapper; `ModalLabels.vue`+`LabelsList.vue`). Thinner touch-ups: `Controls.vue`,
  `Timeline.vue`, `ButtonNew.vue`. ~10-11 `.vue` files total.
- **Project-file migration has nothing to build on** — `checkVersion` (`main-process/
  common.js:28`) is a hard major.minor equality gate, not a transform pipeline; a real
  migration layer needs to be built from scratch, not extended. Camera orientation
  (`orientation: {elements: [16 numbers]}`, a raw 4x4 matrix) is denormalized into
  *three* places per save (`storedRepresentations[].keyframes[]`,
  `timeline.rows[].keyframes[]`, `settings.initOrientation`/`selectedKeyframe`) —
  confirmed via real `tests/files/project.json` content. The interpolation math
  (`decomposeMatrix4`/`composeMatrix4` in `src/modules/utils/matrix.js`, used in
  `structureStorage.js` and `mouseObserver.js`/`useComponents.js`) assumes a
  decomposable 4x4 matrix and will need genuine reimplementation for `Camera.
  Snapshot`'s position/target/up vectors, not just a field rename.
- **Click-mode rewiring is smaller than feared**: NGL's distance/angle/label picking
  is *already* modifier-key-driven, not toolbar-mode-based — plain-click=distance,
  right-click+ctrl=angle, left-click+alt=label, all wired once in `Viewport.vue`'s
  `onMounted` (`disableClickPick` + three `stage.mouseControls.add(...)` calls). No
  mode-enum/flag exists to migrate (`selectingAtom`, for "center on atom," is the only
  toggle-based mode, and it's unrelated). This is structurally close to what
  `MolstarViewport.vue`'s Phase 4 harness already prototypes (alt-click buffering) —
  real integration mainly needs the exact modifier-to-action mapping decided (Molstar
  reserves shift/ctrl differently than NGL, already discovered in Phase 4) and wired
  into the real `Viewport.vue`, not a new interaction model invented from scratch.

**Draft sub-phase breakdown** (order not yet finalized, subject to revision when each
one is actually scoped):
- **7a (done, this pass)**: project-file migration infrastructure — version-gated transform pipeline
  (doesn't exist yet) + the camera matrix→snapshot converter and its interpolation
  math port. Foundational; several later sub-phases depend on this existing first.
  See "Phase 7a" section below.
- **7b**: identity-scheme redesign in `structureStorage.js` — replace the
  regex-parsed name-string scheme (`globals.js:34-45`) with the stable ref-based
  identity Phases 2-4 already prototyped, for real this time. **Scoped in detail
  below** (research pass + design + checkpoint breakdown, this pass) — unlike 7a,
  this touches the live, currently-shipping NGL-backed app directly: there is no
  isolated dev-route twin of `structureStorage.js` to build behind, since it's the
  one data layer the real app already uses for saves and undo/redo.
- **7c**: representations UI cutover (`DynamicRepresentation.vue`, `Controls.vue`).
- **7d**: selections cutover (custom selection text, distance-based selection).
- **7e**: measurements/labels UI cutover (`ModalMeasurements.vue`/`DistancesList.vue`/
  `AnglesList.vue`/`ModalLabels.vue`/`LabelsList.vue`) + real click-modifier rewiring
  in `Viewport.vue`.
- **7f**: camera/recording pipeline cutover (real HD/low-res export), using 7a's
  converter.
- **7g** (inserted after 7f, not in the original draft — see "Real clip/transition
  mechanism" section above): real clip/transition/fade data-model cutover — give
  Molstar's live session the same project-state awareness NGL's `Viewport.vue`
  already has (per-tick whole-project visibility sweep, per-transition deep-clone
  creation reaching Molstar, opacity-fade math for representations/measurements/
  labels). Found to be a real, load-bearing gap only after 7f shipped and the user
  tested multi-clip/transition editing under the Molstar backend directly — not
  something the original draft anticipated needing its own phase. Trajectories and
  the final cutover both likely depend on this existing first (a movie's own
  clip-switching is more fundamental than trajectory frame-stepping within a single
  clip, and the final cutover can't drop NGL while the live Molstar session still
  can't render more than one clip's worth of state at a time).
- **7h** (was 7g in the original draft, renumbered to make room for 7g above):
  trajectories cutover (`Timeline.vue`/`useTimeline.js`'s frame-stepping).
- **7i** (was 7h in the original draft): the actual switch (`Main.vue` →
  `MolstarViewport.vue`), NGL/three dependency removal, full manual regression pass.

**Not decided yet, needs the user's input before 7a starts**: exact sub-phase
ordering (dependencies between 7b-7g are looser than 7a's foundational role — could
be reordered); whether to keep `Viewport.vue`/`MolstarViewport.vue` swappable behind
a flag for a transition period or cut over in one shot once 7a-7g are individually
verified.

Per discussion with the user before starting 7a: build the migration pipeline in
isolation this pass (pure functions, proven against real fixtures — same posture as
Phases 0-6), rather than wiring it into the real `checkVersion` path yet. Real wiring
is deferred to a later sub-phase, once the rest of Phase 7's data-model changes are
settled.

## Phase 7a (done, this pass)

**Goal**: build the two foundational pieces later Phase 7 sub-phases depend on — a
converter between NGL's orientation matrix and Molstar's `Camera.Snapshot`, and a
version-gated transform pipeline for `.biomovies` project files — as pure, isolated
functions proven against real fixtures, not wired into the real `checkVersion` path
yet (see the decision note above).

**Confirmed working**: a Node-runnable verification script (no Electron/build step
needed — the new modules only depend on `three`, already a project dependency) checks,
against both synthetic matrices and the real `tests/files/project.json` fixture:
the identity/no-rotation case reproduces NGL's own default camera pose exactly; a
matrix→snapshot→matrix round-trip reconstructs the original translation/rotation/
distance; interpolation at alpha=0/1 matches the endpoints and at alpha=0.5 arcs
around a rotated orbit at constant distance from target (not a straight chord through
it — the exact gap Phase 5's placeholder interpolation left open); and
`migrateCameraOrientations` converts every one of the three real orientation locations
in the fixture and is idempotent (a second pass is a no-op). All checks passed.

**Real bug found and fixed while verifying**: the first draft of
`snapshotToOrientationParams` reconstructed the rotation off by a built-in 180°-about-Y
error for every input, caught by the round-trip check (an identity-rotation matrix
round-tripped to a 180°-about-Y rotation instead of identity). Root cause: NGL's fixed
camera is not identity-oriented in scene space — `Viewer.prototype._initCamera` sets
`camera.position.z = cameraZ` (negative) then calls `camera.lookAt(origin)`, and
three.js's `Object3D.lookAt` on a camera sets its quaternion directly from
`Matrix4.lookAt(position, target, up)` (not swapped) — so the fixed camera's own
rotation already has a baked-in 180°-about-Y turn (its local -Z axis points toward
+Z world, since it sits at negative Z looking toward the origin). The forward
converter (`orientationParamsToSnapshot`) never needed this, since it only ever
transforms fixed *points* (`(0,0,-distance)`, origin, `(0,1,0)`) by the model's own
rotation — no lookAt convention involved. But the reverse converter tried to recover
that rotation via a plain `Matrix4.lookAt(position, target, up)` call, which
implicitly assumes the same "camera looks toward target" convention and is therefore
off by that same baked-in 180°-about-Y turn. Fixed by swapping the call to
`Matrix4.lookAt(target, position, up)` — confirmed by re-deriving the basis vectors
by hand (documented inline in `useCameraMigration.js`) and by the round-trip test
passing afterward.

**Design decisions made this pass**:
- The version-gated pipeline gates each migration by **detecting the legacy shape**
  (an orientation with a `.elements` array vs. one with `.position`/`.target`/`.up`)
  rather than comparing the file's declared `version` string against a hardcoded
  target. The real target version (what `package.json`'s version bumps to at the
  actual cutover) is a 7h decision not yet made — shape-based gating avoids
  guessing it now, and is naturally idempotent for free (re-running against an
  already-migrated file is a no-op, confirmed above).
- `interpolateSnapshots` in `useCamera.js` (Phase 5's naive per-vector
  position/target/up lerp, flagged then as "revisit if Phase 7 needs closer parity")
  is replaced by a real port of `structureStorage.js`'s decompose/lerp+slerp/compose
  approach, re-derived to operate on two `Camera.Snapshot`s (via
  `snapshotToOrientationParams`/`orientationParamsToSnapshot`) instead of two NGL
  matrices. `useCamera.js`'s public shape is unchanged (`interpolateSnapshots(a, b,
  t)`), so `useCameraAnimation.js` (Phase 5) needed no changes.
- FOV isn't stored anywhere in real project files (the app never exposes a control
  for it — confirmed via a repo-wide grep) so the converter always emits NGL's fixed
  default (40°, converted to radians for Molstar's `fov`, which is in radians —
  confirmed via `node_modules/molstar/lib/mol-canvas3d/camera.js`'s
  `createDefaultSnapshot`). Camera *mode* (`perspective`/`orthographic`) does get
  toggled by the user (`Camera.vue`) and is stored in `settings.cameraType` — Molstar's
  `Camera.Snapshot.mode` uses the exact same two string values, so it's passed through
  unchanged.

**Files**:
1. `src/modules/molstar/useCameraMigration.js` (new): `matrixToSnapshot(orientation,
   extra)` (the migration converter — `extra.mode` should come from
   `settings.cameraType`), `orientationParamsToSnapshot`/`snapshotToOrientationParams`
   (the shared, invertible core, exported for reuse/testing), and `interpolateSnapshots`
   (the ported interpolation math, described above). Depends only on `three`
   (already a dependency) and `src/modules/utils/matrix.js`'s existing
   `decomposeMatrix4` — no Molstar or NGL import, so it's independently testable in
   plain Node.
2. `src/modules/molstar/useProjectMigration.js` (new): `MIGRATIONS` (a registry other
   Phase 7 sub-phases can append steps to), `runMigrations(project)` (applies every
   applicable step in registration order), `migrateCameraOrientations(project)` (the
   one concrete step this pass — converts all three real orientation locations),
   `hasNglCameraOrientation(project)` (the shape-detection gate). Pure functions over
   a parsed project JSON object — no file I/O, no IPC.
3. `src/modules/molstar/useCamera.js`: `interpolateSnapshots` now delegates to
   `useCameraMigration.js`'s ported version instead of the Phase 5 naive one; same
   call signature, no other changes.

**Explicitly deferred**: wiring `runMigrations` into the real `checkVersion`/
`background.js` code path (per the decision above); picking the real target version
number for the cutover (7h); the 16 unmapped Phase 3 selection keywords and other
older phases' deferred items remain deferred; 7b's identity-scheme migration and any
other future migration steps (the registry is ready for them, none written yet).

## Phase 7b (design scoped this pass; implementation checkpointed, in progress)

**Research finding that reframed this sub-phase's scope**: a 40-tool-call research
pass over `structureStorage.js` and its ~15 dependent files found that the ID strings
(`repr_1.1`, `trans_2.dist.abc123`, `kf_repr_1_1`, ...) are not just a live lookup key
into NGL/in-app arrays — the *entire* `getStorage()` bundle is JSON-serialized verbatim
for **project save files** and **undo/redo snapshots** (`structureHistory.js`,
`useStructureHistory.js`). A literal Molstar state-tree ref can't be the persisted
identity, since refs don't survive a save/reload or a full undo-triggered rebuild. So
"ref-based identity" (as the roadmap originally worded 7b) becomes a two-layer design,
confirmed with the user before starting:
- A stable, **opaque, serializable app-owned id** (a monotonic counter, e.g. `id_17` —
  not a uuid, kept debuggable/sequential) is the persisted identity in saves/undo.
- A **live-only ref/handle map** (id → live object, currently an NGL representation/
  annotation, later a Molstar ref at the 7h cutover — same interface either way) does
  the O(1) live lookup, rebuilt from the persisted id+kind+params on every project
  load and every undo/redo (never itself serialized).

The research also found concrete bugs baked into the current scheme, confirmed in
scope for this pass (not a pure port): type is guessed via `.includes('trans'/'repr'/
'caption')` substring checks all over the codebase even though an explicit `type`
field already exists in one place; "next id" is `Math.max` over regex-parsed numeric
suffixes (an auto-increment hidden inside string parsing); a handful of substring
(not exact) matches have a latent `repr_1`-matches-`repr_10` collision risk
(`delClipFrames`, `cleanClipStorage`) plus one unescaped-dot regex (`rr_regex`); and
two pairs of dual registries (NGL-side `annotations.labels`/`measurements.distances/
angles` vs. storage-side `representations.value[].labels`/`.others`) are kept in sync
by hand via the same id string, kept in scope for merging into one.

Given the size (~15 files, roughly 3-5x any phase so far) and that this touches the
live, currently-shipping app's actual save format and undo/redo directly (no isolated
dev-route twin exists for `structureStorage.js` the way `MolstarViewport.vue` gave
Phases 1-6 one) — per discussion with the user, this is split into checkpointed
sub-steps, each independently lint+build+codesign+manually-tested and committed before
the next starts, rather than one large pass:

- **7b-i**: add explicit `kind`/`parentId`/`position` fields alongside today's id
  strings, no format change yet — removes the substring type-sniffing bug class
  first, lowest-risk step.
- **7b-ii**: switch to opaque `id_N` ids + a new live-only NGL ref map
  (`useEntityRefs.js`) — removes every regex-based NGL name lookup, replaced by a
  direct `Map` lookup; this is the exact interface the Phase 7i Molstar cutover will
  need too, just resolving to a different kind of live object.
- **7b-iii**: merge the label/measurement dual registries into one source of truth.
- **7b-iv**: add the old-project-id migration step to `useProjectMigration.js`'s
  registry (built in Phase 7a for exactly this).

Each checkpoint's implementation detail (exact files/functions touched, verification
results) gets appended to this section as it completes, same discipline as every
earlier phase.

### 7b-i (done, this pass — narrowed scope)

While implementing, the true size of even this first checkpoint turned out bigger
than estimated: the 7 identity-decomposition regexes are consumed at 40+ call sites
inside `structureStorage.js` alone (2,855 lines, ~90 exported functions), before
touching any of the ~10 other dependent files. Per discussion with the user, 7b-i's
scope was cut further to **`structureStorage.js` only** — its own internal regex
consumers, not the other files' independent parsing of the same id strings (that's
now its own follow-up checkpoint, "7b-i-cont", inserted after 7b-i in the sequence).

**What changed**: replaced `kf_regex`/`kf_type_regex` (`globals.js:36,37`) — used to
extract a keyframe's parent id and start/end position by parsing its id string — with
`getKeyframeInfo(kf)`, a plain lookup function that walks `storedRepresentations`/
`storedCaptions` (keyframes already live nested under their owning clip/transition/
caption entry, so parent + position are recoverable structurally, zero string
parsing) and cross-references `representations.value[].type` for clip-vs-transition.
Also fixed two `.includes('trans')` substring type-sniffs (`getNumberOfOnlyClips`,
`getAllKeyframes`) to use the `type`/derived-parentKind fields instead. Deliberately
left untouched (tied to the *persisted* id-string format, which doesn't change until
7b-ii/iv): `f_regex`, `r_regex`, `t_regex`, `capt_regex`, `c_regex`, `ct_regex`,
`m_regex`, `mt_regex`, `rt_regex`. No change to `getStorage()`'s output shape — this
checkpoint is purely an internal, non-persisted lookup mechanism swap.

**Real bug found during manual testing** (not caught by lint/build, since it's a
runtime data-flow issue): the first implementation made this a Vue `computed()`,
cached and auto-recomputed from its reactive dependencies. It crashed
(`Cannot read properties of undefined (reading 'parentId')`) immediately after
creating a new caption, and made the new caption uneditable/unselectable/not
persisted. Root cause: `storedCaptions`/`storedRepresentations` are declared as
`let x = reactive([])` at module scope but get **reassigned** elsewhere in this same
file (e.g. `storedCaptions = storedCaptions.filter(...)`, `storedCaptions = []` in
`removeCaptionStorage`/`resetStructureStorage`/`setStructureStorage`) — reassigning a
`let` that held a `reactive()` proxy to a fresh plain array silently drops Vue's
reactivity tracking for every future mutation of that variable. Every *other*
function in this file was already unaffected by this, since they all re-read
`storedCaptions`/`storedRepresentations` fresh inside a plain function on every call
rather than relying on Vue to notice a change — my `computed()` was the first thing
in this file to depend on that (already-broken) reactivity actually working. Fixed by
making `getKeyframeInfo` a plain function with no caching, matching the file's
existing style, instead of fighting the reactivity gap. **Flagged as a real,
pre-existing bug worth a dedicated cleanup pass on its own** (the `let x =
reactive([]); ... x = x.filter(...)` pattern appears for `storedRepresentations`,
`representationNames`, `transitionNames`, `mappedKeyframes`, `mappedFrames`,
`storedCaptions`, `captionNames`, `mappedKeyframesC`, `mappedFramesC`,
`timelineGroups` — all of `structureStorage.js`'s module-level state except
`representations`/`captions`, which are `reactive({value: [...]})` wrapper objects
whose `.value` gets reassigned instead, correctly preserving reactivity) — not fixed
now, out of scope for 7b-i, but worth knowing about before any future code in this
file leans on Vue's automatic reactivity for these variables again.

**Manually verified** (after the fix): timeline scrubbing across clips/transitions,
dragging a clip's start/end keyframe (including transition-boundary orientation
propagation), reorienting a keyframe, create+delete of a clip/transition/caption,
undo/redo, and save/reopen (confirming the save format is unchanged, as designed).

**Files**: `src/modules/structure/structureStorage.js` only.

### 7b-i-cont (done, this pass)

Migrated the keyframe-related cross-file consumers of `kf_regex`/`kf_type_regex` and
`.includes('trans'/'repr'/'caption')` substring type-sniffs to `getKeyframeInfo`
(exported from `structureStorage.js` for this purpose):
- `structureStorage.js`: `checkTimer`/`checkTimerC` now return `parentKind`/`position`
  directly in their 'kf'-type result, so callers don't need to re-derive them.
- `useRepresentations.js`: `checkIfKfsSameClip`, and the whole `associateClipTrans`
  flow (dragging a transition keyframe onto a clip keyframe to link them). Fixed a
  real substring-collision bug as a byproduct (`repr_1` matching `repr_10`) by
  switching to exact parentId equality.
- `useTransitions.js`: fade-in/fade-out validation and the transition-creation guard.
  Also fixed a pre-existing typo bug where the "two transition keyframes provided"
  guard checked `kfs[0]` twice instead of `kfs[0]` and `kfs[1]`.
- `useTimeline.js`: multi-keyframe-select bucketing (clip/transition/caption), the
  "same representation" pair check (same collision-bug fix as above), and
  transition-opacity dispatch during playback.
- `Viewport.vue`: the fade-in-at-frame-0 detection used for HD export's first-frame
  handling.

Deliberately left untouched: `structureSettings.js`'s `isReprKeyframe` (fixing it
would require importing `structureStorage` there, which would create a circular
import since `structureStorage.js` already imports `structureSettings`); everything
tied to clip/transition/caption or measurement/label identity (the persisted-format
regexes, `Timeline.vue`'s clip removal, `useStructureHistory.js`'s measurement
bucketing, `useComponents.js`'s NGL-module measurement bucketing) — all deferred to
7b-ii/iii.

**Known bug found during manual testing, left as a TODO per the user (not fixing now,
not blocking progress to 7b-ii)**: the timeline toolbar's "Align last keyframe of the
selection with the first one" button (`sameClipReorientation(1)` →
`reorientFrames(1)` → `setKeyframeOrientation`) does not work when the two selected
keyframes are clip keyframes with a transition between their clips — regardless of
whether the first or last keyframe of each clip is selected. The mirror-image button
("Align first keyframe of the selection with the last one", `type=2`) works
correctly for the same selection. No console error is thrown (confirmed with the
user) — traced by hand through `setKeyframeOrientation`'s `position`-based
`trans_in`/`trans_out`/`trans_frame` branch (the direct replacement for the original
`type`-based one) without finding an asymmetry; the two branches appear structurally
symmetric on inspection, so the root cause is not yet identified. Needs live
debugging (breakpoints/logging inside `setKeyframeOrientation`) to pin down, not
resolvable by further static reading. **Worth checking first whether this reproduces
on the `master` branch before this migration** — if it does, it's a pre-existing bug
this pass just surfaced through more thorough testing, not a regression.

### 7b-ii-a (done, this pass)

Per discussion with the user, 7b-ii (opaque ids + live NGL ref map) is itself split
into checkpoints, same discipline as 7b-i: 7b-ii-a builds the live ref map as a
**purely additive** mechanism (register at every creation site, consume nowhere yet
-- cannot change any existing behavior, confirmed by manual smoke test); 7b-ii-b
migrates NGL-lookup consumers to it and removes the old regex-based lookups (this is
where removal-on-delete wiring also gets added, since that's when its correctness
starts to matter); 7b-ii-c (likely folded together with 7b-iv) switches the
*persisted* id string format to opaque ids.

**Files**:
1. `src/modules/ngl/useEntityRefs.js` (new): a plain (non-reactive -- holds live NGL
   class instances, not plain data) `Map` from an entity's id string to its live NGL
   object. `registerRef`/`getRef`/`removeRef`/`clearRefs`.
2. `src/modules/ngl/drawRepresentation.js`: `drawNewRepresentation` registers the
   created representation, keyed by `repname` -- the single dispatcher for all 12
   representation types (and transition-cloned ones, via `drawTransitionRepresentations`),
   one hook point covers all of them.
3. `src/modules/structure/useMeasurements.js`: `createDistance`/`createAngle` now
   capture `component.addRepresentation(...)`'s return value (previously discarded)
   and register it.
4. `src/modules/structure/useLabels.js`: `createLabel`/`createLabelInTransition`/
   `cloneLabel` register the annotation object they already capture.
5. `src/views/Home.vue`: `clearRefs()` added alongside the existing `resetLabels()`/
   `resetMeasurements()` project-close reset call.

**Manually verified**: created a representation, a distance/angle measurement, and a
label -- confirmed no errors, no behavior change (expected, since nothing reads the
map yet).

### 7b-ii-b (done, this pass)

**Goal**: migrate the direct-id NGL-lookup consumers (representation/measurement/label
setters and single-item deletes that already hold the exact registered key) from a
regex-based `stage.getRepresentationsByName(...)`/`component.eachAnnotation(...)`
sweep to a direct `getRef`/`removeRef` lookup on `useEntityRefs.js`'s map, wiring
`removeRef` into every removal site this reaches. Per discussion with the user, split
off from the group-enumeration consumers -- deferred to 7b-ii-b-cont, mirroring the
7b-i/7b-i-cont split -- since those need genuinely new plumbing (a persisted-data
enumeration to supply the id list) rather than a pure relabel.

**Research finding that shaped the scope**: an Explore-agent research pass found two
representation-creation sites 7b-ii-a's "every creation site registers" sweep had
actually missed -- `useComponents.js`'s brand-new-file first representation and
`useRepresentations.js`'s `createNewClip` first representation -- both created via a
direct `component.addRepresentation(...)` call bypassing `drawNewRepresentation` (the
one hook point 7b-ii-a wired). Fixed first, since every downstream `getRef` swap
depends on it: without it, `getRef` would silently return `undefined` for a clip's
first representation.

**Files**:
1. `useComponents.js`, `useRepresentations.js` (`createNewClip`): added the two missed
   `registerRef` calls.
2. `useRepresentations.js`: `setSelectionRepresentation`/`setOpacityRepresentation`/
   `setRadiusRepresentation`/`setColorRepresentation`/`setVisibilityRepresentation`
   swapped to `getRef(repname)?.method(...)`; `setMolecularRepresentation` (style
   change = remove + recreate) now does `getRef`+`removeRef` instead of a
   `.*\b${repname}\b.*` regex sweep.
3. `commonRepresentations.js`: `deleteRepresentation` swapped to `getRef`+`removeRef`.
4. `useMeasurements.js`: `deleteMeasurement` (now also calls `removeRef`),
   `updatePropsMeasurement` swapped.
5. `useLabels.js`: `updateLabelProperty`, `deleteLabel` (now also calls `removeRef`),
   and two read-only lookups (`createLabelInTransition`'s position read, `cloneLabel`'s
   clientRect/offset read) swapped.

**Real regression found and fixed during manual verification** (by the user): a
bulk-clear call site inside `useStructureHistory.js`'s `loadAndDraw` (undo/redo's full
stage rebuild) had been passing a catch-all `RegExp` into `deleteRepresentation` to
lean on its *old* bulk-sweep behavior -- a usage the new exact-id `getRef` lookup can
never satisfy (`Map.get(regexObject)` never matches a string key), so it silently
became a no-op. Each undo/redo cycle then left every previous representation
(including distance/angle measurements, which are also `Component.reprList` entries)
still attached to the stage while drawing a full new set with the same names over top
-- the map only ever pointed at the newest copy, so per-id deletes could never reach
the accumulating orphaned duplicates underneath. Symptom: opacity appeared to drift
toward opaque with each undo/redo (alpha-compositing N stacked semi-transparent
duplicates), and a subsequently deleted representation never visually disappeared.
Root-caused via a dedicated Explore-agent trace of the undo/redo call chain, not
caught by lint/build (a runtime data-flow issue, same category as 7b-i's
Vue-reactivity bug). Fixed by adding `commonRepresentations.js`'s
`deleteAllRepresentations(stage)` -- uses NGL's own `Component.removeAllRepresentations()`
(a real bulk-dispose API, confirmed in `node_modules/ngl/dist/ngl.esm.js`, no
name-matching needed) then `clearRefs()` -- and pointing `loadAndDraw` at that instead
of the broken regex call.

**Manually verified** (by the user, after the fix): color/opacity/radius/selection/
visibility setters, a style change (remove+recreate), deleting a representation/
measurement/label, and the exact undo/redo + delete sequence that surfaced the
regression.

**Explicitly deferred to 7b-ii-b-cont**: the group-enumeration consumers identified in
this pass's scoping research -- `setRepresentationsVisibility`/`setVisibilityClip`/
`setLabelsVisibility` (clip/transition-wide visibility), `removeClip`'s and
`associateClipTrans`'s regex-based bulk removal of in-/out-transition representations/
measurements/labels, `removeClipRepresentations`/`removeTransition`/`deleteClipLabels`
(per-clip/transition bulk removal), `transitionControls.js`'s per-tick opacity/label
crossfade (hot path, highest perf value), and `getRepresentationByName`'s 3
`useTimeline.js` callers (needs an explicit "canonical representation for a clip"
rule, since NGL's own ordering is currently relied on by luck).

### 7b-ii-b-cont (done, this pass)

**Research finding that reframed this checkpoint**: rereading the group-enumeration
consumers deferred above found most of them aren't actually group *queries* needing new
persisted-data plumbing -- they already receive an exact-id array from an existing
storage function (`cleanClipStorage`'s `{transitions, measurements, labels}`,
`reassociateClipTrans`'s same-shaped return, `transitionControls.js`'s caller-supplied
`trans_types`) and only build a regex out of those known ids to sweep the live stage.
Those are pure `getRef`/`removeRef` swaps, no different in kind from 7b-ii-b's direct-id
consumers. Only a genuine minority need new enumeration logic or hit a real ordering
hazard (`removeClipStorage`/`removeTransitionStorage` already delete a clip/transition's
*own* storage entry before the current code's live-NGL cleanup sweep runs, so a
persisted-data replacement must capture that entry's list *before* the storage delete).
Per discussion with the user, split into two checkpoints on that exact line:

- **7b-ii-b-cont (this pass)**: the direct-id-list swaps -- no new plumbing.
- **7b-ii-b-cont-2**: the ordering-hazard fixes (`removeClip`'s own clip-representation
  removal, `removeTransition`) + the visibility toggles (need a real positive/negative
  id-set enumeration) + the `getRepresentationByName` canonical-repr decision.

**Files** (7b-ii-b-cont):
1. `src/modules/ngl/transitionControls.js`: `setRepresentationsOpacity` (runs every
   timeline tick during a transition -- the highest-value perf target in this whole
   sub-phase) now iterates the caller-supplied `trans_types` array and the central label
   store (filtered by `.repr === trans_id`) directly via `getRef`, instead of a
   per-tick `stage.getRepresentationsByName(regex)` + `stage.eachComponent`/
   `eachAnnotation` sweep over every live representation/annotation on the stage.
2. `src/modules/representations/useRepresentations.js`: added two small shared helpers,
   `removeRegisteredRepresentations(ids)`/`removeRegisteredLabels(ids)`, used to replace
   the regex sweeps in `removeClip`'s transition-side cleanup (`trans.in`/`trans.out`,
   fed by `cleanClipStorage`'s exact-id arrays) and `associateClipTrans`'s stale-clone
   cleanup (fed by `reassociateClipTrans`'s same-shaped return) -- `removeRef` now wired
   in on both paths.

**Real bug found and fixed, unrelated to this migration's ref-map work**: while manually
verifying the transition-association flow, the user found that removing a clip
associated to a transition (leaving it half-orphaned on that side), then adding a new
clip and using "Associate transition to clip" to fill the orphan slot, left the
transition "not behaving as expected" afterward. Traced to `structureStorage.js`'s
`reassociateClipTrans` (a function untouched by any Phase 7b-ii work, predating this
migration entirely): the lines that actually link the transition's `init`/`end` field to
the new clip and the new clip's `trans_in`/`trans_out` field back to the transition were
gated inside `if(clip_to_discard !== null)` -- correct for the common case of *replacing*
an already-associated clip, but wrong for *filling a previously-empty slot* (exactly the
half-orphan case), since `clip_to_discard` is `null` there and the whole block was
skipped. The function still unconditionally cloned the new clip's representations/
labels/measurements into the transition and rewrote a keyframe orientation below that
guard, so the UI showed a completed association and new geometry while the data model
still thought the transition was orphaned on that side -- every downstream consumer of
`init`/`end`/`trans_in`/`trans_out` (playback bounds, orphan detection, save-file
correctness) stayed broken. Fixed by moving the two linking assignments out of the
guard so they always run; only the discard-specific cleanup (`clip_to_discard`'s own
`trans_in`/`trans_out` reset + `cleanClipStorage`) stays conditional, since there's
nothing to discard when the slot was already empty. Same category as the "Align last
keyframe" bug found in 7b-i-cont -- a real pre-existing bug this migration's more
thorough manual testing surfaced, not a regression from ref-map work.

**Manually verified** (by the user): transition/fade opacity crossfade during scrubbing,
removing a clip with an associated transition, and the exact half-orphan-transition
re-association sequence that surfaced the `reassociateClipTrans` bug, after the fix.

### 7b-ii-b-cont-2 (done, this pass)

**Goal**: close out the remaining group-enumeration consumers deferred from
7b-ii-b-cont -- the two removal-ordering-hazard cases and the visibility toggles --
plus the `getRepresentationByName` canonical-repr decision. This is the last piece of
Phase 7b-ii's regex-to-ref-map migration; nothing in `src/modules/representations/` or
`src/modules/structure/useLabels.js`/`useMeasurements.js` sweeps the live NGL stage by
name/regex anymore after this pass.

**Files**:
1. `src/modules/representations/useRepresentations.js`: `removeClip` now captures its
   own clip's representation+measurement ids via `getAllRepresentations()` *before*
   calling `removeClipStorage(clip)` (which deletes that clip's storage entry) and
   disposes them via `removeRegisteredRepresentations` afterward -- fixing the ordering
   hazard instead of relying on a post-hoc live-stage regex sweep. `setRepresentations
   Visibility`/`setVisibilityClip` rewritten to enumerate the exact positive/negative id
   sets from `getAllRepresentations()` instead of positive/negative regexes over the
   live stage. `setLabelsVisibility` rewritten to iterate the central label store
   (`getLabels()`) via `getRef` instead of sweeping every live annotation.
   `getRepresentationByName` now has an explicit canonical rule -- a clip/transition's
   first-created representation (`entry.list[0]`) -- replacing the regex match that
   relied on NGL's own `reprList` return-order by luck. `removeRegisteredRepresentations`/
   `removeRegisteredLabels` (from 7b-ii-b-cont) exported for reuse by `useTransitions.js`.
2. `src/modules/representations/commonRepresentations.js`: deleted the now-dead
   `removeClipRepresentations` (its one caller was replaced above).
3. `src/modules/representations/useTransitions.js`: `removeTransition` gets the same
   ordering-hazard fix as `removeClip` -- captures its own rep/measurement ids from
   `getAllRepresentations()` before `removeTransitionStorage(trans)` deletes the entry.
4. `src/modules/structure/useLabels.js`: `deleteClipLabels` rewritten to enumerate via
   `getLabelsByClip(clip)` + `getRef`/`removeRef` instead of a full
   `component.eachAnnotation` sweep filtered by `.repr`.
5. `src/modules/structure/useMeasurements.js`: comment-only update (referenced the
   now-deleted `removeClipRepresentations` by name).

**Manually verified** (by the user): clip/transition visibility toggling while
scrubbing the timeline, deleting a clip and a transition each with labels/measurements
attached, and keyframe selection/dragging in the timeline (exercises
`getRepresentationByName`). One benign, pre-existing, unrelated warning noted during
verification: a first-time distance creation logs a Chromium "Canvas2D ... willRead
Frequently" performance advisory from `useMeasurements.js:71`'s
`component.addRepresentation("distance", props)` call -- that's NGL's own internal
canvas-based label-texture code (inside the `ngl` package, not this codebase), would
fire identically on `master`, and isn't touched by this migration's changes (only the
line right after it, registering the return value, was added).

This closes out all of Phase 7b-ii (opaque-id-shaped live ref map + full consumer
migration) -- every representation/measurement/label lookup and removal in
`src/modules/representations/`, `src/modules/structure/useLabels.js`, and
`src/modules/structure/useMeasurements.js` now goes through `useEntityRefs.js`'s
direct `Map` lookup, with no regex-based `stage.getRepresentationsByName(...)`/
`component.eachAnnotation(...)` sweeps left in that layer.

## Phase 7b-iii (design scoped, checkpointed, in progress)

**Goal**: merge the label/measurement dual registries (`useLabels.js`'s
`annotations.labels`, `useMeasurements.js`'s `measurements.distances`/`.angles` --
live, hand-synced caches -- vs. `structureStorage.js`'s `representations.value[].labels`/
`.others` -- the persisted, undo-redo-authoritative store) into one source of truth.

**Research finding that grounded the design**: a research pass confirmed
`representations.value` is *already* the sole store `getStorage()`/`setStructureStorage()`
touch -- the live stores are already treated as disposable caches, wiped and rebuilt
from storage on every project load and undo/redo (`useStructureHistory.js`'s
`loadAndDraw`/`redrawStage`). So this merge completes an architecture the code already
leans toward, not a new direction. Every dual-write site found (label/measurement
creation in `mouseObserver.js`, property edits in `useMeasurementEditor.js`/
`LabelsList.vue`, deletion in both) is 2-4 independent function calls in the same
caller with no shared invariant tying them together -- real desync risk, confirmed via
one live bug: transition-cloned labels' live-store `selection` field is always
`undefined` (`.selection` read off a plain id string in `createLabelInTransition`),
while storage's equivalent field is correct. That bug disappears automatically once the
merge stops creating the buggy live field at all -- not something that needs a
dedicated fix. Also found: `structureStorage.js:7` has a commented-out
`import useLabels` -- evidence of a prior abandoned attempt at exactly this merge that
likely hit a real circular-import wall (`structureStorage.js` currently imports
`useMeasurements.js` just to keep the live store in sync via `cloneMeasurement`, a
storage-side function that reaches into the live store as a side effect). That specific
edge dissolves naturally once measurements live only in storage --
`cloneMeasurement`'s only job (pushing into the live array) stops being necessary.

**Checkpoint split** (per discussion with the user, mirroring 7b-i/7b-ii's discipline):
- **7b-iii-a (done, this pass)**: add read-only accessors to `structureStorage.js`
  that derive the exact live-store-shaped view directly from `representations.value[]`
  -- purely additive, nothing reads them yet.
- **7b-iii-b**: migrate every read site (labels: `transitionControls.js`,
  `useRepresentations.js`'s `setLabelsVisibility`, `useTransitions.js`,
  `commonRepresentations.js`'s `getLabelById`, `useComponents.js`'s `getLabelById`,
  `LabelsList.vue`'s `labelsList` computed; measurements: `useMeasurementEditor.js`'s
  `list` computed, `ModalMeasurements.vue`, `useTransitions.js`,
  `commonRepresentations.js`'s `cloneListOfMeasurements`) to the new accessors. The old
  live stores and their dual-writes stay in place during this step (now unused by reads
  but still written), so nothing functionally changes yet -- pure plumbing swap,
  verified by exercising the same UI the old stores used to drive.
- **7b-iii-c**: remove every dual-write (collapse each "live write + storage write"
  pair down to the single storage write already present) and delete
  `annotations.labels`/`measurements.distances`/`measurements.angles` and their
  mutator functions (`addLabel`, `updateLabels`, `setLabels`, `resetLabels`,
  `addMeasurement`, `updateMeasurements`, `setMeasurements`, `cloneMeasurement`,
  `resetMeasurements`) entirely, along with the now-unnecessary reset calls in
  `useStructureHistory.js`/`commonRepresentations.js`/`Home.vue`.

### 7b-iii-a (done, this pass)

**Files**:
1. `src/modules/structure/structureStorage.js`: `getLabels()` (flat-maps every
   `representations.value[].labels[]` entry to the live shape --
   `{name, repr, selection, props: {text, background, size, opaque, color}, type,
   initial, copy_of}`, reading `repr`/`type` from the parent entry instead of a
   separate stored field, and reading `selection` from `properties.selection` instead
   of recreating the live store's broken string-based field), `getLabelsByClip(clip)`,
   `getLabelById(id)` (both trivial filters over `getLabels()`), `getMeasurements(k,
   type = null)` (flat-maps every `representations.value[].others[]` entry matching
   `dist`/`angle` in its id to the live shape -- extracting the live store's *short* id
   via `m_regex`/`mt_regex` depending on the parent entry's `type`, and de-nesting
   `properties.atomPair`/`atomTriple` from `[[a,b]]`/`[[a,b,c]]` to the live shape's
   flat `[a,b]`/`[a,b,c]`).

**Verified before building**: a standalone Node script exercising the exact accessor
logic against synthetic data shaped like real `addStorageLabel`/`addNewDistance`/
`checkTransAndInsertLbl`/`checkTransAndInsertDist` output (both clip- and
transition-owned entries) -- confirmed correct shape, correct short-id extraction via
the right regex per entry type, correct `atomPair`/`atomTriple` de-nesting, and correct
type-filtering, all 7 checks passing. This logic (regex extraction, nested-array
de-nesting) was judged too easy to get subtly wrong to trust to UI eyeballing alone,
unlike prior checkpoints' mostly-mechanical swaps.

**Manually verified** (by the user): full smoke test of label/measurement creation and
editing with no functional change (expected, since nothing reads the new accessors
yet).

### 7b-iii-b (done, this pass)

**Goal**: migrate every read site to the new `structureStorage.js` accessors --
`transitionControls.js`, `useRepresentations.js`'s `setLabelsVisibility`/`cloneClip`,
`useTransitions.js`, `commonRepresentations.js`'s `getLabelById`/`getMeasurements`
call sites, `useComponents.js`'s `getLabelById`, `LabelsList.vue`'s `labelsList`
computed, `useMeasurementEditor.js`'s `list` computed, `ModalMeasurements.vue`. The
old live stores (`annotations.labels`, `measurements.distances`/`.angles`) and their
dual-writes stay in place -- now unused by reads but still written -- so nothing
should functionally change; removing them is 7b-iii-c.

**Files**: the 8 files above, each swapping which composable's destructure
`getLabels`/`getLabelsByClip`/`getLabelById`/`getMeasurements` come from (`useLabels()`/
`useMeasurements()` -> `structureStorage()`), keeping every other function from the old
composables untouched (`createLabel`, `deleteLabel`, `updateLabels`, `createDistance`,
`updateMeasurements`, etc. all stay). `commonRepresentations.js` and
`ModalMeasurements.vue` needed a new `structureStorage` import (didn't have one before);
neither introduced a circular-import issue (confirmed via a clean build).

**Real regression found and fixed during manual verification** (by the user): label
and measurement color/background-color edits silently stopped applying and stopped
persisting (size/text edits still worked). Root cause: `LabelsList.vue` and
`DistancesList.vue`/`AnglesList.vue` bind their `ColorPicker` via `v-model="item.props.
color"`/`v-model="item.color"` with **no explicit change handler** -- the real update
path is a `watch()` on a `colors`/`bgcolors` computed (derived from the same list) that
fires `changeColor`/`changeBackground` (which does the actual storage + NGL update)
when Vue detects the mutation `v-model` just wrote in place. This only works if `item`
is a reactive object: the *old* `getLabels()`/`getMeasurements()` returned live
references into `annotations.labels`/`measurements.distances+angles` (both `reactive`
arrays), so the in-place mutation was trackable. The *new* accessors build a brand-new
plain object on every call (by design, to stay decoupled from `representations.value`'s
real objects) -- so the same in-place mutation became invisible to Vue's reactivity,
the `watch()` never fired, and the real update never ran. `size`/`text` were unaffected
because those bind through an explicit `@input` handler that doesn't go through this
implicit chain at all. Fixed by wrapping both accessors' return values in `reactive()`
(already imported in `structureStorage.js`) -- restores the same "mutate a tracked
object in place, let a watch() react to it" semantics the old live stores provided,
without touching the UI layer's fragile-but-out-of-scope binding pattern itself (that's
squarely 7c/7e's job, per the roadmap's own sub-phase split, not a 7b-iii concern).

**Deliberately not fixed, per the user's explicit instruction -- logged as a known
improvement for the real Molstar cutover**: measurement (distance/angle) label
crossfade during a transition doesn't actually fade -- `transitionControls.js`'s
`setRepresentationsOpacity` just flips measurement visibility on/off at the
transition's midpoint (`if(type == sector) item.setVisibility(true) else
item.setVisibility(false)`), confirmed by the user to be pre-existing, not a
regression from this migration (label opacity crossfade does work correctly). Matches
the scoping doc/Phase 4's already-noted "NGL's known distance/angle-label fade bug" --
worth a real fix when distance/angle rendering moves to Molstar (Phase 7e -- corrected
from an earlier "Phase 7f" mislabel here, found while scoping 7e; the roadmap's own
phase list at "Phase 7 sub-roadmap" always assigned measurements/labels to 7e, and 7f
is camera/recording, unrelated), not now.

**Manually verified** (by the user, after the fix): label and measurement text/size/
color/background/transparency edits (including transition-clone propagation),
deletion, and the transition opacity crossfade for labels.

### 7b-iii-c (done, this pass)

**Goal**: remove every dual-write identified in 7b-iii-a/b's scoping and delete the old
live stores entirely -- the last step of merging labels/measurements onto
`representations.value` as the single source of truth.

**Files**:
1. `src/modules/ngl/mouseObserver.js`: `createDistanceEverywhere`/`createAngleEverywhere`/
   `createLabelEverywhere` no longer call `addMeasurement`/`addLabel` -- the NGL-drawing
   calls (`createDistance`/`createAngle`/`createLabel`/`createLabelInTransition`, which
   already register the live ref) and the storage calls (`addNewDistance`/
   `addStorageLabel`/`checkTransAndInsertDist`/`checkTransAndInsertLbl`) are unchanged.
2. `src/modules/representations/commonRepresentations.js`: same dual-write removal in
   `cloneAllMeasurements`/`cloneAllLabels`/`cloneAllTransLabels` (the redraw-from-storage
   path used by project load and undo/redo); dropped `setLabels([])` from
   `deleteAllLabels` (the NGL-DOM-annotation sweep it does stays, since that part is
   independent of either store); deleted `removeLabelsFromClip`, an already-dead
   wrapper around the now-removed `deleteClipLabels` with zero callers.
3. `src/modules/ngl/useComponents.js`: same dual-write removal in the project-load path.
4. `src/modules/structure/useStructureHistory.js`: dropped the `setMeasurements({distances:
   [], angles: []})` reset call in `loadAndDraw` (nothing left to reset).
5. `src/views/Home.vue`: dropped the `resetLabels()`/`resetMeasurements()` calls (and
   their now-unused imports) from the project-close reset flow.
6. `src/modules/utils/useMeasurementEditor.js` / `LabelsList.vue`: both had a
   mutate-a-stale-snapshot-then-call-the-live-store's-update pattern
   (`its`/`labels` variables) whose entire purpose was feeding the now-deleted
   `updateMeasurements`/`updateLabels` calls -- simplified every handler
   (`changeSize`/`changeColor`/`changeBackground`/`changeText`/`changeTransparency`/
   `removeMeasurement`/`removeLabel`) to read directly from the (already-reactive,
   from 7b-iii-b's fix) storage accessors instead. `propagateToClone` in both files
   simplified the same way -- in `useMeasurementEditor.js` it no longer needs to look
   up an item at all (every caller only ever *wrote* to it); in `LabelsList.vue` it
   now re-reads the transition clone's current full properties via `getLabelById`
   (already updated by `checkTransAndModifyLbl`, confirmed by reading that function --
   it writes the changed property directly onto the clone's own storage entry) instead
   of reaching into the retired snapshot.
7. `src/modules/structure/useLabels.js`: deleted `annotations.labels` and
   `setLabels`/`getLabels`/`getLabelsByClip`/`getLabelById`/`addLabel`/`updateLabels`/
   `resetLabels`/`deleteClipLabels`. `cloneLabel`'s `oldlb` lookup (previously reading
   its own live store) now calls `structureStorage.js`'s `getLabelById` -- confirmed
   no circular import, since `structureStorage.js` never actually imported `useLabels.js`
   (the commented-out `//import useLabels...` at the top was dead, evidence of an
   earlier abandoned attempt at this same merge). `createLabelInTransition`'s return
   object construction deleted too (grepped every one of its 4 call sites first --
   none used the return value once `addLabel` calls were gone); `cloneLabel`'s dead
   `initial` parameter dropped, and its 6 call sites (`useRepresentations.js`,
   `useTransitions.js`) updated to match.
8. `src/modules/structure/useMeasurements.js`: deleted `measurements` and
   `setMeasurements`/`getMeasurements`/`cloneMeasurement`/`addMeasurement`/
   `updateMeasurements`/`resetMeasurements`/`deleteClipMeasurements`. Only the
   NGL-drawing functions (`createDistance`/`createAngle`/`deleteMeasurement`/
   `updatePropsMeasurement`) remain.
9. `src/modules/structure/structureStorage.js`: removed the `useMeasurements` import
   and its 4 `cloneMeasurement(...)` call sites (inside `insertTransitionToRepresentations`,
   `insertFadeToRepresentations`, `cloneRepresentationFromClip`, `reassociateClipTrans`)
   -- confirmed each site's surrounding code already builds the transition/clone's
   `.others[]` storage entry directly and completely; `cloneMeasurement`'s only job was
   the now-deleted redundant live-store push. This also resolves the residual coupling
   that blocked `useLabels.js` importing `structureStorage.js` in the first place
   (`structureStorage.js` no longer needs anything from `useMeasurements.js` at all).

**Real mistake caught during my own sweep, fixed before building**: after removing
`Home.vue`'s `useLabels`/`useMeasurements` imports, a first pass left the destructure
lines (`const { resetLabels } = useLabels()`) in place, referencing now-undefined
functions -- would have been a `ReferenceError` at runtime. Caught by a systematic
grep sweep (import vs. usage, cross-checked across every touched file) before
lint/build, not by lint itself.

**Real bug found and reported by the user, investigated, confirmed pre-existing and
unrelated to this migration -- logged, not fixed**: creating a transition between two
clips can bake in the *wrong* keyframe orientation for the transition itself (looks
like the rotation plays backwards), fixable by an undo+redo, not reproducible on a
freshly-created project. Root-caused via a dedicated Explore-agent trace (confirmed
against a `git diff` of every file this checkpoint touched, ruling out any connection):
`setKeyframeOrientation` (`structureStorage.js:909-927`) only ever writes a
user's camera-orientation edit into `storedRepresentations` -- it has its own
long-standing `// TODO: UPDATE timelineModel.rows!!!!!!` comment admitting it never
propagates to the *other* store, `timelineModel.rows` (which backs the timeline
widget's own keyframe selection, read by `animation-timeline-js`). This gap is
invisible as long as a keyframe's `storedRepresentations` and `timelineModel.rows`
entries are still *the same object* (true for anything created fresh in-session, since
`pushKeyframesToRow` pushes the literal objects `getRowKeyframes` returns). That shared
identity is **permanently severed** the first time `setStructureStorage`/
`setStructureSettings` run -- on every project/template load and on every single
undo/redo -- because both rebuild their store from two *independent*
`JSON.parse(JSON.stringify(...))` clones (`common.js`'s `generateStructure`), which
produce separate object trees despite matching values at that instant. Once that's
happened once in a session, further orientation edits update `storedRepresentations`
only; the timeline widget's selection (and therefore `createTransition`'s
`kfPair.kfs[i].orientation`, baked into the new transition's own keyframes via
`storeNewTransition`) keeps reporting the *older* orientation. Undo/redo "fixes" it
only in appearance -- both stores get rebuilt together from the same snapshot at once,
so they agree again, without correcting the underlying gap. A brand-new,
never-loaded-or-undone project never hits the decoupling at all, matching the user's
report of being unable to reproduce it there. Per discussion with the user: logged as
a known issue, not fixed now -- a real fix (e.g. having `setKeyframeOrientation` also
update `timelineModel.rows`, or not decoupling the two stores' object identity on
load/undo-redo) is a bigger, separate task than this checkpoint's scope, predates this
migration entirely, and doesn't block it.

**Manually verified** (by the user): full label/measurement lifecycle after the
dual-write removal -- create, edit, delete, transition-clone propagation; no
regressions found beyond the pre-existing orientation bug above (confirmed unrelated).

This closes out Phase 7b-iii. `representations.value` (`structureStorage.js`) is now
the sole source of truth for labels and measurements, matching what Phase 7b-ii already
did for representation identity -- no separate live-store cache, no hand-written
dual-write, anywhere in `src/modules/structure/` or `src/modules/representations/`.

## Phase 7b-ii-c / 7b-iv (persisted id-string format, checkpointed, in progress)

**Goal**: replace the persisted id string format (`repr_1`, `repr_1.1`, `trans_2.dist.
abc123`, ...) -- parsed everywhere via a family of regexes in `globals.js`'s `timeline`
object (`f_regex`, `r_regex`, `rr_regex`, `t_regex`, `capt_regex`, `c_regex`, `ct_regex`,
`m_regex`, `mt_regex`, `rt_regex` -- distinct from `kf_regex`/`kf_type_regex`, already
handled by 7b-i/7b-i-cont) -- with an opaque, monotonically-generated id, plus the
old-project migration step this requires (`useProjectMigration.js`'s registry, built in
7a for exactly this). Originally scoped as two separate items (7b-ii-c, folded with
7b-iv per the roadmap's own note); tackled together since 7b-iv depends on 7b-ii-c
having actually happened.

**Research finding that reframed the scope**: a dedicated research pass (mirroring the
depth of 7b-iii's) counted ~101 distinct call sites (regex `.match()` calls,
substring/prefix checks like `.includes('dist')`, and id-generation sites) across ~21
files and ~41 functions -- bigger than Phases 7b-i, 7b-ii, and 7b-iii combined. Two
things make it harder than a mechanical find-replace: (1) the "next id" mechanism
(`getMaxRepresentationNames`/`getMaxtransitionNames`/`getMaxCaptionNames`, which parse
every existing id via regex and take the max) is structurally incompatible with opaque
ids and needs a real redesign, not a swapped call; (2) `useComponents.js`'s
`loadFileToStage` and `structureStorage.js`'s transition-construction cluster
(`insertTransitionToRepresentations`/`insertFadeToRepresentations`/
`reassociateClipTrans`/`cleanClipStorage`) interleave id-parsing, uuid generation, and
substring-based parent-child inference (`item.id.includes(clip)`,
`.replace(old_clip, new_clip)`) in the same function bodies.

**Design decided with the user before starting**:
- **One global monotonic counter**, not per-kind -- every new entity (clip, transition,
  caption, representation, measurement, label) gets a number from a single shared
  counter, dropping the `repr_`/`trans_`/`caption_` prefix distinction in the long run
  (semantic info moves to an explicit `kind` field). This also makes the
  `repr_1`-matches-`repr_10` substring-collision bug class structurally impossible,
  not just avoided by convention.
- **No new `parentId` field** where nesting already gives it for free -- mirrors 7b-i's
  `getKeyframeInfo` approach (walk the structure) rather than 7b-iii's approach (a
  derived accessor). `.list[]`/`.others[]`/`.labels[]` entries are already nested under
  their owning `representations.value[i]` entry; the regex was only ever needed to
  reconstruct that from a *string*, never because the info was otherwise unavailable.
- **The one substantive new field: `copy_of_parent`.** This directly targets the actual
  bug class that motivated this work -- `cleanClipStorage`/`insertTransitionToRepresentations`
  determine "was this cloned item copied from the clip being removed/discarded" via
  `item.copy_of.includes(clip)`, a substring test with a real collision risk. Storing
  the source parent's id explicitly at clone time turns every one of these into an
  exact `===` check.
- **Safe sequencing**: keep generating ids in the *current* string shape
  (`repr_N`/`trans_N`/etc.) throughout the migration, just fed by the new counter
  instead of the regex-max mechanism -- so every checkpoint before the final one stays
  low-risk (nothing downstream needs to change shape yet). Only the *last* checkpoint
  (7b-ii-c-5) flips the actual string format to flat `id_N`, once nothing parses it
  anymore.

**6-checkpoint breakdown** (per discussion with the user):
- **7b-ii-c-1 (done, this pass)**: additive -- add the counter + `kind`/`copy_of_parent`
  fields at every creation/clone site, switch id *generation* to the counter (still
  `repr_N`/`trans_N`/`caption_N`-shaped). Nothing downstream changes yet.
- **7b-ii-c-2**: migrate `structureStorage.js`'s own ~22 functions off regex parsing.
- **7b-ii-c-3**: migrate the other ~12 files (`useRepresentations.js`,
  `useTransitions.js`, `commonRepresentations.js`, `useComponents.js` --
  `loadFileToStage` will likely need splitting, flagged as the single riskiest
  function -- `mouseObserver.js`, `useLabels.js`, `useMeasurements.js`,
  `useStructureHistory.js`, `structureSettings.js`, `useCaptions.js`, `useTimeline.js`
  [hot path, runs every tick], `transitionControls.js`).
- **7b-ii-c-4**: migrate the 3 `.vue` files with direct string parsing (`Timeline.vue`,
  `Controls.vue`, `Viewport.vue`) and re-verify the 3 indirectly-affected ones
  (`Rotations.vue`, `CenterAtom.vue`, `Center.vue`, via `isReprKeyframe()`).
- **7b-ii-c-5**: flip the actual id format to flat `id_N`, delete the now-fully-dead
  regexes from `globals.js`.
- **7b-iv**: add the old-project migration step to `useProjectMigration.js`'s registry.

### 7b-ii-c-1 (done, this pass)

**Files**:
1. `src/modules/structure/structureStorage.js`: `entityCounter` (module state, starts
   at 1 since the bootstrap clip already consumes id 1) + `nextEntityId()`. Wired into
   `getStorage()` (returns it), `setStructureStorage()` (restores it, or falls back to
   `computeInitialEntityCounter()` -- the highest existing per-kind numeric id -- for
   project files saved before this existed, so new ids can never collide with old
   ones even before the real migration runs), `resetStructureStorage()` (resets to 1).
   `kind` field added to `.others[]` entries at every creation site (`addNewDistance`,
   `checkTransAndInsertDist`, `reassociateClipTrans`'s `other_trans_item` --
   `insertTransitionToRepresentations`/`insertFadeToRepresentations`/
   `cloneRepresentationFromClip`'s clones inherit it for free via
   `JSON.parse(JSON.stringify(...))` of an already-`kind`-carrying source). `copy_of_parent`
   added everywhere `copy_of` is set during transition-cloning (`checkTransAndInsertDist`/
   `checkTransAndInsertLbl`/`insertTransitionToRepresentations`/
   `insertFadeToRepresentations`/`reassociateClipTrans`) -- the source clip is always
   known unambiguously at each of these call sites already (a function param, or
   derivable from the already-computed `initial` flag), so this is capturing existing
   knowledge, not deriving anything new.
2. `src/modules/utils/common.js`: `generateStructure()` now includes `entityCounter` in
   the serialized project JSON.
3. `src/modules/structure/useStructureHistory.js` / `src/views/Home.vue`: both
   `setStructureStorage(...)` call sites pass `str.entityCounter`/`json.entityCounter`
   (correctly `undefined` for old files, triggering the fallback above).
4. `src/modules/representations/useRepresentations.js` (`createNewClip`/`cloneClip`),
   `src/modules/representations/useTransitions.js` (`createTransition`/`createFadeIn`/
   `createFadeOut`), `src/modules/captions/useCaptions.js` (`createNewCaption`): id
   generation switched from `getMaxRepresentationNames()+1`/`getMaxtransitionNames()+1`/
   `getMaxCaptionNames()+1` to `nextEntityId()`. `useCaptions.js` keeps
   `getMaxCaptionNames()` for its unrelated "is this the first caption" check (renamed
   to `isFirstCaption` for clarity) -- that's a count check, not id generation, so it's
   untouched by this switch.

**Verified before building**: a standalone Node script exercising
`computeInitialEntityCounter()` against synthetic old-project-shaped data (reprs-only,
trans-has-the-max case, empty dicts, undefined dicts) plus a simulated "restore then
create" sequence confirming the first post-restore id never collides with pre-existing
numeric ids -- all 5 checks passing.

**Manually verified** (by the user): full smoke test creating clips/transitions/
captions and a save+reopen cycle (exercising the old-project fallback path), no
functional change (expected, since nothing reads the new fields/counter-driven ids
differently yet).

### 7b-ii-c-2 (done, this pass)

**Goal**: migrate `structureStorage.js`'s own regex-based id-format consumers to the
new fields/mechanisms from 7b-ii-c-1, so nothing in this file would break once
7b-ii-c-5 flips the actual id string shape.

**Scope correction found while implementing**: `f_regex` (`/(.*)_\d/`, 2 call sites in
`checkTimer`/`checkTimerC`) turned out to be a false positive in the original ~101-site
count -- it parses an *internal frame-bookkeeping* composite key (`` `${clip}_${i}` ``,
built and consumed only within this file), not an entity id. Since `.match(/(.*)_\d/)`
greedily captures everything before the *last* `_digit`, it correctly recovers the
parent id regardless of what that id looks like (`repr_5_3` or, post-flip, `id_5_3` --
either way group 1 is `repr_5`/`id_5`). Confirmed non-blocking, left untouched -- this
trims the real scope by 2 sites.

**Design realized while implementing**: `representationNames`/`transitionNames`/
`captionNames` only ever needed regex parsing to convert a full id string into a
per-kind sequential number for two purposes -- (a) dict keys, and (b) computing
"next"/"last" via `Math.max`. (a) is now unnecessary as a *format* dependency once
Phase 7b-ii-c-1's counter externally supplies "next id" -- these dicts can simply be
keyed by the **full id string** instead, no extraction needed at all, in
`storeNewRepresentation`/`storeNewTransition`/`storeNewFade`/`storeNewCaption`/
`removeClipStorage`/`removeTransitionStorage`/`removeCaptionStorage`. For (b), an
Object-key-ordering property resolves it for free: since these keys are all
non-numeric-looking strings (`repr_5`, not `5`), JS preserves insertion order for
them, so `Object.keys(dict)`'s *last* entry already is the *most recently created* one
-- no number, no regex, no `Math.max`, in the rewritten `getLastRepresentationNames`/
`getLastTransitionNames`. `getMaxRepresentationNames`/`getMaxtransitionNames` had no
callers left at all once this landed (confirmed via grep) and were deleted outright;
`getMaxCaptionNames` was kept (its one external caller, `useCaptions.js`, only checks
"is this zero") with a trivial reimplementation.

**The actual bug fix**: `insertTransitionToRepresentations`'s `item.id.includes
(kfPair.kfs[0].clip)` (deciding which side of a transition a cloned item came from)
is now `item.id.startsWith(\`${clip}.\`)` -- the literal `repr_1`-vs-`repr_10` collision
this whole sub-phase was motivated by, confirmed fixed against that exact case in a
standalone script before building. `cleanClipStorage`'s six `item.copy_of.includes
(clip)` calls (the other half of the same bug class) now go through a new
`copiedFromClip(item, clip)` helper -- exact `copy_of_parent === clip` (the field added
in 7b-ii-c-1) when present, falling back to the old substring check only for items
from a project saved before that field existed, so old projects don't silently break
before Phase 7b-iv's real migration ships.

**`m_regex`/`mt_regex` cleanup**: every remaining short-id extraction
(`item.id.match(m_regex)[3]`) in `getMeasurements`/`cloneRepresentationFromClip`
replaced with `item.id.split('.').pop()` -- the short uuid suffix is always the last
dot-separated segment regardless of what the parent-id prefix looks like, so this is
correct both today (`repr_1.dist.abc123`) and after 7b-ii-c-5 (`id_5.dist.abc123`).
Also found and removed **4 fully dead** `var id = item.id.match(m_regex)[3]` lines in
`insertTransitionToRepresentations`/`insertFadeToRepresentations`/
`reassociateClipTrans` -- the extracted value was never referenced again in those
blocks (confirmed by reading each function in full before touching it), left over from
an earlier version.

**Verified before building**: a standalone script exercising `copiedFromClip`'s
exact-vs-fallback branches (including the real `repr_1`/`repr_10` collision case),
the `startsWith` fix, and the insertion-order-based "last" lookup (including a
delete-then-reinsert cycle) -- all 8 checks passing.

**Manually verified** (by the user): clip/transition/caption creation, transition
association, undo/redo, and a save+reopen cycle.

### 7b-ii-c-3 (done, this pass)

**Goal**: migrate the ~12 other files' regex/substring-based id-format consumers to
`.split('.')` (format-agnostic parent/short-id extraction) or an explicit `type`/
`parentKind` field, mirroring 7b-ii-c-2's approach.

**Design applied uniformly**: since a sub-entity's full id is always
`${parentId}.${kindTag}.${shortId}` (or `${parentId}.${index}` for plain
representations) and neither `parentId` nor the kind-tag/short-id ever themselves
contain a `.`, `id.split('.')[0]` (parent) and `id.split('.').pop()` (short suffix)
recover exactly what `m_regex`/`mt_regex`/`rt_regex`/`rr_regex`'s capture groups did --
correct today and after 7b-ii-c-5's format flip, with no dependency on the `repr_`/
`trans_` prefix shape at all. Applied across `useRepresentations.js`,
`useTransitions.js` (3 near-duplicate functions --
`createTransition`/`createFadeIn`/`createFadeOut`), `commonRepresentations.js`,
`mouseObserver.js`, `useLabels.js`, `Viewport.vue`.

**Real simplification found in the two riskiest functions**: `useComponents.js`'s
`loadFileToStage` and `useStructureHistory.js`'s `redrawStage` both had a "separate
representation-owned items from transition-owned items" step done via `item.id.
includes('repr')`/`.includes('trans')` on **each individual measurement/label item**.
Since every item in `clp.others`/`clp.labels` structurally belongs to `clp` itself
(they're nested arrays, not a flat pool), this is provably redundant with just
checking `clp.type` **once per clip/transition** instead of once per item -- simpler
*and* resolves the id-format dependency, rather than just relocating it. Same fix
applied to two smaller analogous sites (`useComponents.js:304`'s trajectory-settings
gate, `useRepresentations.js`'s `setCurrentRepresentation`).

**Hot-path fix without adding per-tick cost**: `useTimeline.js`'s `setFrameActions`
(runs every timeline tick) had two `moment.representation.includes('trans')` checks.
Rather than replacing each with a fresh lookup (a real perf concern on a hot path,
flagged explicitly when this checkpoint was scoped), enriched `structureStorage.js`'s
`checkTimer` to also compute `parentKind` for its `'fr'`-type return value (it already
computes `parentKind` for the `'kf'` case via `getKeyframeInfo` -- the `'fr'` case was
the one gap) inside the *single* lookup `checkTimer` already does once per tick. Zero
added lookups; `useTimeline.js` just reads `moment.parentKind === 'transition'`.

**UI-layer fixes, threading kind info through instead of deriving it from the id**:
- `Timeline.vue`'s `deleteClip()` dispatch (`removeClip`/`removeTransition`/
  `removeCaption`) used to guess from `remClip.value.name.includes(...)`. Both places
  that set the `removeClip` property (`useTimeline.js`) already had the real kind on
  hand -- one already calls `getKeyframeInfo` (whose `parentKind` was just sitting
  unread), the other already knows it's specifically a caption from which object field
  it read (`obj.selected[0].caption`, not `.clip`). Added an explicit `kind` field to
  that property instead of re-deriving it downstream.
- `Controls.vue`'s `isTransition` computed switched from `getKeyframe().includes
  ('trans')` to `getKeyframeInfo(getKeyframe())?.parentKind === 'transition'`
  (`getKeyframeInfo` was already reachable via this file's existing `structureStorage`
  import).

**Investigated, confirmed still blocked, now flagged as a hard blocker for
7b-ii-c-5**: `structureSettings.js`'s `isReprKeyframe()` (`settings.currentKeyframe.
includes('repr_')`) is the one remaining site anywhere in the codebase. Re-confirmed
the circular-import constraint documented back in 7b-i-cont still holds
(`structureStorage.js` already imports `structureSettings.js`, so the reverse import
needed to reach `getKeyframeInfo` from here would cycle) -- and explored whether
shifting the kind-computation to `setKeyframe`'s call sites (mirroring the
`Timeline.vue` fix above) could route around it: `setKeyframe(...)` has **16 call
sites** across the codebase, making that path meaningfully more invasive than the fix
itself is worth as part of this checkpoint. Deferred again, but with an important
status change: at 7b-i-cont this was a cleanliness gap; **once 7b-ii-c-5 flips the id
format, `isReprKeyframe()` will always return `false`** (no more `repr_` substring to
match), silently breaking the availability gating in `Rotations.vue`/`CenterAtom.vue`/
`Center.vue`. This must be resolved -- by breaking the circular import (e.g. moving
`getKeyframeInfo` or an equivalent lower-level helper out of `structureStorage.js`
into a module neither side needs to import upward) or by another means -- before
7b-ii-c-5 can safely proceed.

**Scope consolidation found while sweeping**: the comprehensive codebase-wide sweep
for remaining blocking patterns (run to confirm completeness, not scoped narrowly to
the ~12 JS files) caught `Timeline.vue`, `Controls.vue`, and `Viewport.vue` --
originally slated for a separate checkpoint, 7b-ii-c-4. All three needed the exact
same fix categories already in hand here, so they were fixed in this pass instead.
**7b-ii-c-4, as originally scoped, is therefore already done** -- the only two things
left before 7b-ii-c-5 are the `isReprKeyframe` blocker above and 7b-iv (the
old-project migration step), collapsing the remaining roadmap from 3 checkpoints to 2.

**Manually verified** (by the user): creating/removing clips, transitions, and
captions via the timeline UI, the rotation/center-atom/center tools' availability
gating, transition creation/fades, and timeline playback through a transition
(exercises the hot path).

### isReprKeyframe circular-import fix (done, this pass)

**Goal**: resolve the one remaining hard blocker for 7b-ii-c-5, flagged at the end of
7b-ii-c-3 -- `structureSettings.js`'s `isReprKeyframe()` still parsed
`currentKeyframe.includes('repr_')`, and can't reach `structureStorage.js`'s
`getKeyframeInfo` via a static import without cycling (`structureStorage.js` already
imports `structureSettings.js`). Threading kind through `setKeyframe`'s 16 call sites
(the alternative considered and rejected in 7b-ii-c-3) turned out unnecessary once a
smaller-footprint option was worked through in detail.

**Design**: a resolver-injection pattern instead of a static import or call-site
threading. `structureSettings.js` gained `currentKeyframeKind` state and
`registerKeyframeKindResolver(fn)` -- a plain module-level setter, no import needed on
this side at all. `structureStorage.js` (which already imports `structureSettings.js`,
so the direction is fine) calls `registerKeyframeKindResolver((kf) =>
getKeyframeInfo(kf)?.parentKind)` once, right after `getKeyframeInfo`'s own
definition. `setKeyframe`/`setClip` call the registered resolver internally and keep
`currentKeyframeKind` in sync automatically -- **zero changes needed at any of the 16
`setKeyframe` call sites**, since the resolver lives inside `setKeyframe` itself, not
at its call sites. `isReprKeyframe()` now reads `currentKeyframeKind === 'clip'`.
Re-registering on every `structureStorage()` invocation (it's called from dozens of
composables) is harmless -- every instance's `getKeyframeInfo` closes over the same
module-level state and behaves identically either way.

**Verified before building**: a standalone script simulating both sides of the
registration wiring using fully opaque keyframe ids (`kf_id_5_1`, containing no
`repr`/`trans` substring at all) -- confirming this keeps working correctly once
7b-ii-c-5 actually flips the format, plus the graceful-degradation case (resolver not
yet registered -- an unlikely but real module-load-order edge case, given
`structureStorage()` is called from dozens of composables that mount well before any
user interaction could trigger `setKeyframe`) returning `null`/`false` instead of
throwing.

**Manually verified** (by the user): the Rotations/CenterAtom/Center tools'
availability gating (clip vs. transition keyframe selection), and general clip/
transition/timeline interaction.

This clears the last blocker -- the remaining roadmap before this sub-phase closes out
is just 7b-ii-c-5 (the actual id-format flip) and 7b-iv (the old-project migration
step).

### 7b-ii-c-5 (done, this pass)

**Goal**: flip the actual persisted id string format from `repr_N`/`trans_N`/
`caption_N` (top-level clips/transitions/captions) and dot-joined
`${parentId}.${kind}.${shortId}` (nested representations/measurements/labels) to a
single flat, opaque `id_N` for every entity kind alike, drawn from the one shared
`nextEntityId()` counter added in 7b-ii-c-1 -- matching the overall Phase 7b-ii-c design
decision ("every new entity ... gets a number from a single shared counter") -- and
delete the now-fully-dead regexes from `globals.js`.

**Research finding that reframed the scope**: a dedicated research pass (an Explore
agent, mirroring 7b-ii-c's own research depth) found the id format change was bigger
than "delete the dead regexes and change the string template" -- ~15 call sites across
8 files (`useRepresentations.js`, `useTransitions.js`, `commonRepresentations.js`,
`useComponents.js`, `mouseObserver.js`, `useLabels.js`, `useMeasurementEditor.js`,
`Viewport.vue`/`transitionControls.js`) derive a parent id or a "kind" (dist/angle/repr)
from a child's id string via plain `.split('.')`/`.startsWith(...)`/`.indexOf('dist')`
-- none of them ever went through the named regexes 7b-ii-c-2/3/4 already eliminated,
so they were invisible to that sweep, but every one breaks the moment ids stop encoding
parent+kind in the string. Confirmed the inverse too: `f_regex` (parses `mappedFrames`'
own internal `${id}_${frameNum}` bookkeeping key, not an entity id) stays correctly
format-agnostic and needed no change; `kf_regex`/`kf_type_regex` were already fully dead
(7b-i/7b-i-cont).

**Design executed**:
- `globals.js`: deleted `kf_regex`, `kf_type_regex`, `r_regex`, `rr_regex`, `t_regex`,
  `c_regex`, `ct_regex`, `m_regex`, `mt_regex`, `rt_regex`, `capt_regex` (all confirmed
  zero remaining consumers); kept `f_regex`. `first_name` flipped to `id_1`; added
  `first_repr_id: 'id_2'` for the bootstrap clip's first nested representation (the one
  other id the deterministic bootstrap consumes) -- both `structureStorage.js`'s
  module-level initializer/`resetStructureStorage()` and `Viewport.vue`'s new-file path
  now reference these two constants instead of hand-building `${first_name}.1`.
- Every id-generation site (`addNewRepresentation`, `checkTransAndInsertToRepr/Dist/Lbl`,
  `cloneRepresentationFromList/FromClip`, `addFirstRepresentation`,
  `insertTransitionToRepresentations`, `insertFadeToRepresentations`,
  `reassociateClipTrans` in `structureStorage.js`; `createNewClip`/`cloneClip` in
  `useRepresentations.js`; `createTransition`/`createFadeIn`/`createFadeOut` in
  `useTransitions.js`; `createNewCaption` in `useCaptions.js`; `createLabel` in
  `useLabels.js`; `getDistance`/`getAngle` in `mouseObserver.js`) now mints
  `` `id_${nextEntityId()}` `` instead of a prefixed or dot-joined string. The per-clip
  `.count` field (whose only job was generating a nested id's numeric suffix) is now
  entirely redundant under a single global counter and was deleted everywhere it
  appeared (bootstrap, reset, both transition-builders, and all 3 read+increment+write
  sites) -- confirmed via a repo-wide check that nothing else read it.
- `insertTransitionToRepresentations` (the two-clip merge behind `createTransition`)
  no longer infers which source clip a merged list/others/labels item came from via
  `item.id.startsWith(kfPair.kfs[0].clip + '.')` (structurally impossible once ids carry
  no parent prefix) -- it now tags `initial`/`copy_of`/`copy_of_parent` on each clip's
  items in two separate passes *before* concatenating the arrays, so origin is recorded
  explicitly instead of reconstructed from string shape after the fact.
- `checkTransAndInsertDist`/`checkTransAndInsertLbl` (transition-clone creation) now
  return `{in: {transition, representation} | null, out: {...} | null}` -- a structured
  shape, matching `checkTransAndInsertToRepr`'s pre-existing convention -- instead of a
  single merged `${parentId}.${kind}.${uuid}` string that callers (`mouseObserver.js`,
  `useLabels.js`) had to re-split immediately.
- `useMeasurements.js`'s `createDistance`/`createAngle` and `useLabels.js`'s
  `createLabel`/`createLabelInTransition`/`cloneLabel` all dropped their `repr`/
  `prev_clip`/`new_clip` string-concatenation parameters -- every caller now passes the
  already-decided full id directly (`ap.id`, `newFullId`, etc.), since parent linkage
  comes from nesting under `representations.value[i]`, not from the id's own shape.
  `cloneLabel`'s signature collapsed from `(component, prev_clip, new_clip, old_id,
  trans_id)` to `(component, oldFullId, newFullId, newParentId)`; its `Math.random()`
  fallback (for a `trans_id` of `null`) was dead code -- every one of its 4 real call
  sites always supplied one -- so it was removed rather than ported.
- `getMeasurements()` stopped stripping to a short id (`.split('.').pop()`) and started
  filtering by the already-present `kind` field instead of `.indexOf(suffix)`, matching
  `getLabels()`'s pre-existing "return the full id as-is" convention. This one change
  collapsed away most of the `.split('.').pop()` + `` `${repr}.${kind}.${id}` ``
  reconstruction pairs scattered across `useTransitions.js`/`commonRepresentations.js`/
  `useComponents.js`/`useMeasurementEditor.js` for free -- `useMeasurementEditor.js`'s
  `propKey` helper (which existed purely to undo the old stripping) was deleted outright,
  its 9 call sites collapsing to just using `id` directly.
- `getTransitionTypes()` (merges a transition's `.list` and `.others` into one array for
  `transitionControls.js`'s per-tick opacity crossfade and `Viewport.vue`'s fade-in
  detection) now tags each returned item with an explicit `kind: 'repr'` or the
  underlying measurement's own `kind` ('dist'/'angle'), replacing both callers'
  `!o.id.includes('dist') && !o.id.includes('angle')` sniffing with `o.kind === 'repr'`.
- The two project-load/redraw paths that flatten every clip/transition's measurements
  and labels into one array before drawing them (`useComponents.js`'s `loadFileToStage`,
  `useStructureHistory.js`'s `redrawStage`) lose per-item parent context the moment
  they're merged across clips -- fixed by tagging each pushed item with `parentId:
  clp.id` (a shallow copy, so the tag never leaks onto the real storage objects) at push
  time, instead of trying to recover it from the id string later once it's already lost.
- `copiedFromClip`'s substring fallback (`item.copy_of.includes(clip)`, for projects
  saved before 7b-ii-c-1 added `copy_of_parent`) is deliberately left in place -- it's
  not broken by this flip (it only ever compares old-shaped strings against other
  old-shaped strings from the same pre-migration project) and removing it is 7b-iv's
  call once that migration guarantees `copy_of_parent` everywhere, not this checkpoint's.

**Real gaps caught by a post-implementation grep-sweep, fixed before building**: the
initial pass fixed every *consumer* of the old id shape but missed several
*generator* call sites that never went through the parsing patterns being searched for
first -- `useRepresentations.js`'s `cloneClip` (`repr_${nextEntityId()}`), all three
`useTransitions.js` transition-builders (`trans_${nextEntityId()}`), and
`useCaptions.js`'s `createNewCaption` (`caption_${nextEntityId()}`) were all still
minting old-prefixed ids after the first pass. Caught by grepping for the literal old
prefix templates (`` `repr_${ ``, `` `trans_${ ``, `` `caption_${ ``) across the whole
tree, not just the files the consumer-side research had flagged -- a useful reminder
that "migrate the readers" and "migrate the writers" are two different sweeps.
`structureHistory.js`'s own `Math.random()`-based id (the undo/redo stack's own item
id, an unrelated namespace, never part of `representations.value`) was confirmed
out of scope and left untouched.

**Files**: `src/globals.js`; `src/modules/structure/structureStorage.js`;
`src/modules/structure/useLabels.js`; `src/modules/structure/useMeasurements.js`;
`src/modules/representations/useRepresentations.js`;
`src/modules/representations/useTransitions.js`;
`src/modules/representations/commonRepresentations.js`; `src/modules/ngl/useComponents.js`;
`src/modules/ngl/mouseObserver.js`; `src/modules/ngl/transitionControls.js`;
`src/modules/structure/useStructureHistory.js`; `src/modules/captions/useCaptions.js`;
`src/modules/utils/useMeasurementEditor.js`; `src/components/representation/Viewport.vue`.

**Explicitly deferred to 7b-iv**: old, already-saved project files still contain
`repr_N`/`trans_N`/dot-joined ids and (if saved before 7b-ii-c-1) may be missing
`kind`/`copy_of_parent` entirely -- neither breaks this checkpoint (nothing left in the
runtime parses id shape, and `copiedFromClip`'s fallback still covers the missing-field
case), but the actual migration step that backfills those fields on load, and any
decision about whether to also rewrite old id *strings* to the new flat shape
cosmetically, is 7b-iv's job, not this one's.

## Verification (7b-ii-c-5, this pass)

- A comprehensive grep-sweep across `src/` for every id-parsing pattern (`.split('.')`,
  `.startsWith(`, `.indexOf('dist'/'angle')`, `.includes('dist'/'angle')`, and the old
  `repr_`/`trans_`/`caption_`/dot-joined id-construction templates) turned up nothing
  left except confirmed-unrelated file-extension parsing, color-hex normalization, and
  the undo/redo stack's own separate id namespace.
- `npm run lint` clean (only the 3 pre-existing, unrelated `main-process/fs-module.js`
  errors, confirmed via `git status` to be untouched by this pass).
- `npm run electron:build:mac` succeeds (electron-vite build + electron-builder package,
  code signing skipped by existing config -- `identity: null` -- same as every prior
  pass).
- `codesign --sign - --force --deep dist_electron/mac-arm64/biomovies.app` followed by
  `codesign --verify --verbose` confirms the packaged app is validly signed.
- No Playwright run for this pass (per the user's standing instruction to drop it from
  the verification cycle).
- **Manually verified** (by the user): clip/transition/caption/fade creation and
  deletion, cloning a clip, associating an orphaned transition to a new clip,
  distance/angle/label creation (including into an associated transition), save/reopen,
  and undo/redo. No regressions reported.
- Do not commit until the user explicitly says so, consistent with every prior pass in
  this engagement.

## Phase 7b-iv (done, this pass)

**Goal**: add the old-project migration step to `useProjectMigration.js`'s registry
(built in Phase 7a for exactly this), backfilling the fields Phase 7b-ii-c-1 added
additively to measurement/clone entries, for projects saved before that shipped.

**Confirmed via a real fixture that this is a genuine, not hypothetical, need**:
`tests/files/project.json` is a real pre-7b-ii-c-1 file (`id: "repr_1"`, has a `count`
field, no top-level `entityCounter`) -- old projects like this exist and will be loaded.

**Two fields backfilled, one load-breaking, one a closed collision risk**:
- **`kind`** (`'dist'`/`'angle'` on every `representations[].others[]` entry) is the
  must-fix: 7b-ii-c-5 deleted every id-string fallback that used to infer it
  (`.indexOf('dist')` etc.) in favor of reading `kind` directly, so a measurement entry
  with no `kind` now silently mismatches `getMeasurements()`'s filter, and
  `cloneAllMeasurements()`/`cloneListOfMeasurements()`/`useTransitions.js`'s clone-into-
  transition blocks would treat every un-tagged distance as an angle (calling
  `createAngle` on data with no `atomTriple`, throwing) -- a real regression for any old
  project with existing measurements, not just a latent risk. Derived structurally, not
  from the id string (which is old-shaped but no longer trustworthy to parse for this):
  `addNewDistance`/`addNewAngle` always set exactly one of `dist`/`angle` as a sibling
  property on the entry (the `[type]: measure` spread) -- checking which one exists
  identifies the kind unambiguously regardless of id shape or vintage.
- **`copy_of_parent`** (on any `list`/`others`/`labels` entry with a `copy_of`) is lower
  priority -- its absence already degrades gracefully via `copiedFromClip()`'s existing
  substring fallback (`item.copy_of.includes(clip)`), so this isn't load-breaking -- but
  worth closing now that a real migration pass exists, since that fallback is exactly
  the `repr_1`-vs-`repr_10` collision risk 7b-ii-c-1 introduced the field to fix in the
  first place. Derived structurally too: search every `representations[]` entry's
  same-kind array for the one containing the `copy_of` id; that entry's own `id` is the
  parent. An orphaned `copy_of` (source since deleted) resolves to `null` rather than
  being left unset -- `copiedFromClip()` already treats `null` and absent identically
  (both fall back to the substring test), and setting it explicitly is what makes this
  migration's own `appliesTo()` check converge to `false` after one pass instead of
  re-attempting an unresolvable lookup on every future load.

**Deliberately not backfilled**: `entityCounter`. The new `id_N` counter-based shape and
every old shape (`repr_N`/`trans_N`/`caption_N`/dot-joined children) use disjoint id
prefixes by construction, so `structureStorage.js`'s existing `computeInitialEntityCounter`
fallback (added in 7b-ii-c-1, defaults to a conservative low value when `entityCounter`
is absent) can never collide with an old project's ids no matter how many entities it
has -- there is no real correctness gap left for a migration to close here.

**Verified before considering this done** (mirroring 7a's own discipline): a standalone,
plain-Node script (via a small custom ESM loader mapping the `@/` Vite alias to `src/`,
since `useProjectMigration.js` isn't otherwise Node-runnable outside the Vite build)
exercising `hasUntaggedIdentityFields`/`migrateIdentityFields` against a synthetic
old-shaped clip+transition (both a distance and an angle, a plain clone, and a
deliberately orphaned label clone) and against the real `tests/files/project.json`
fixture. Confirmed: correct `kind` inference for both measurement types; correct
structural `copy_of_parent` resolution for both a `list` and an `others` clone; the
orphaned case resolves to `null` without throwing; the original input object is never
mutated (works on a deep clone, matching every other migration step's convention);
running the migration twice is a byte-for-byte no-op the second time, and
`hasUntaggedIdentityFields` itself converges to `false` after one pass (not just the
data); an already-new-shaped project is left alone (`appliesTo` false, `migrate` never
called). One real bug caught by this script before considering the work done: the
initial draft left an orphan's `copy_of_parent` unset rather than `null`, which kept
`appliesTo()` returning `true` forever for that project -- harmless in terms of output
correctness (confirmed idempotent regardless) but meant `runMigrations` would silently
re-attempt an unresolvable lookup on every single future load of that file.

**Explicitly deferred, matching Phase 7a's own precedent**: wiring `runMigrations` into
the real `checkVersion`/`background.js` load path. `useProjectMigration.js` remains a
pure, provable-in-isolation module with no caller in the real app yet -- per the
roadmap's own sub-phase split, the real cutover (and therefore the real point old
project files must be migrated before the Molstar-backed runtime ever sees them) is
Phase 7i's job, not this checkpoint's.

**Files**: `src/modules/molstar/useProjectMigration.js` only.

**Manually tested**: not applicable -- this pass has no real app call site yet (see
"explicitly deferred" above); nothing in the live app changed behavior. Verification is
the standalone script above, same posture as Phase 7a's own camera-migration checkpoint.

This closes out Phase 7b in full (7b-i through 7b-iv). The next roadmap items are
Phase 7c onward (representations UI cutover, selections, measurements/labels UI,
camera/recording, trajectories) and, eventually, Phase 7i's real wiring + cutover.

## Phase 7c (scoped this pass; checkpointed, in progress)

**Research finding that reframed this sub-phase's scope**: the roadmap's one-liner for
7c ("representations UI cutover (`DynamicRepresentation.vue`, `Controls.vue`)") reads
like a UI-rewiring task. A dedicated Explore-agent research pass found it isn't one yet
-- `DynamicRepresentation.vue`/`Controls.vue` are coupled to NGL at three layers at
once: (1) direct imports of `ngl/useStage`/`ngl/useComponents`/`ngl/drawRepresentation`
and raw calls into `stage`/NGL Representation objects inside the `.vue` files
themselves; (2) a composable one level up, `src/modules/representations/
useRepresentations.js`/`commonRepresentations.js`, whose generic name/location implies
backend-agnosticism but which is 100% NGL-hardcoded under the hood (imports `ngl/*`
throughout, calls raw NGL Representation methods); (3) the persisted storage layer
(`structureStorage.js`), which *is* genuinely backend-agnostic -- that's the layer
Phase 7b already rewired. There is no existing seam to plug a second backend into.

Worse, the Molstar side (Phases 2-6) isn't at parity with what the UI actually needs:
confirmed representation-editing gaps include only 6 of 13 style types mapped, no
color-scheme name-mapping table, no way to change selection/style/radius on an
*already-created* representation (only at creation time), no clone, no distance-based
selection, and no live id-keyed ref registry the way `ngl/useEntityRefs.js` gives NGL.
Directly rewiring the live UI to call Molstar today is not just risky, it's currently
impossible -- the calls have no Molstar-side implementation to land on, and `getStage()`
would resolve to nothing in the real app anyway (Molstar's stage is only ever created
inside the dev-only route's `MolstarViewport.vue`).

**Design decided with the user before starting**: build a narrow backend-resolution
seam that `DynamicRepresentation.vue`/`Controls.vue` (and later `Timeline.vue`/
`ButtonNew.vue`) call instead of importing NGL and `representations/useRepresentations.js`
directly. It defaults to the NGL implementation everywhere in the real app (zero
behavior change for `Main.vue`/the real `Viewport.vue`), and only ever resolves to a
Molstar implementation when explicitly supplied by the existing dev-only route. This
satisfies the roadmap's literal wording (the components genuinely get touched in 7c)
while keeping the actual behavior-swap risk deferred to Phase 7i, matching the plan's
own stated intent for that phase ("the one-time cutover, done only once parity is real
and verified, not incrementally") -- rejected alternatives: directly rewiring the live
UI (impossible today, per above) and forking a full parallel Molstar UI tree (safe but
guarantees drift from the real editor with no abstraction payoff once 7h lands).

**Real wrinkle found while scoping the seam itself, not yet resolved**: the dev-only
`/molstar-spike` route renders `MolstarViewport.vue` alone (`src/router/index.js`) --
`Controls.vue` (and everything `Main.vue` composes alongside the real `Viewport.vue`:
`Timeline.vue`, `Tools.vue`, the measurement/label modals) is never mounted there today.
So "verify the seam by exercising `DynamicRepresentation.vue` against Molstar via the
dev route" isn't yet possible without first deciding how much of that surrounding chrome
the dev route needs to grow. Flagged for the checkpoint that actually wires a consumer
through the seam (not blocking the purely-additive registry work below).

**Real regression found and fixed** (7c-0, unrelated to the seam question, done in
isolation first per its own low risk): `Controls.vue:133`'s `parentName` computed had a
hardcoded `'repr_1'` fallback, stale on two counts -- it used the pre-7b id-string
convention, and (checked while fixing) its only consumers (`DynamicRepresentation.vue`/
`TrajectoryControls.vue`, passed as a prop) are rendered exclusively behind this file's
own `v-if="... && currRepr && ..."` guard, where `currRepr` is exactly
`currentRepresentationName.value` -- so the fallback branch was already unreachable, a
latent trap rather than a live bug. Simplified to `computed(() =>
currentRepresentationName.value)`, matching a prior, already-attempted-but-commented-out
fix left in the file (`//const parentName = currentRepresentationName.value`).

### 7c-ii-a (done, this pass)

**Goal**: the Molstar-side equivalent of `ngl/useEntityRefs.js` -- a live, non-persisted
map from a `structureStorage.js` id to its Molstar identity -- built purely additively,
mirroring 7b-ii-a's own discipline (register at creation, consume nowhere yet).

**Design simplification found while building**: unlike NGL's live Representation
objects (which need methods called directly on them), every Molstar-side mutation in
`molstar/useRepresentations.js` already operates via `plugin.build().to(ref).update(...)`
-- there's no live object to hold onto, only the plain state-tree ref *string* Molstar's
own state tree already tracks by. So the map's value type is a string, not an object;
otherwise the shape is identical to `ngl/useEntityRefs.js`
(`registerRef`/`getRef`/`removeRef`/`clearRefs`).

**Files**:
1. `src/modules/molstar/useEntityRefs.js` (new): the map + the 4 accessor functions,
   same API as the NGL module.
2. `src/modules/molstar/drawRepresentation.js`: `drawNewRepresentation` gained an
   optional, defaulted-last `id` parameter -- when given, self-registers the created
   representation's ref under it, the same one-hook-point-covers-everything pattern
   `ngl/drawRepresentation.js`'s own `drawNewRepresentation` already uses. Defaulted so
   every existing Phase 2/3/4 debug-harness call site (`MolstarViewport.vue`'s
   `window.__molstarPhase2`, which holds refs in local closures, not persisted ids) is
   completely unaffected.

**Deliberately not done yet**: wiring `removeRepresentation`/`setRepresentationColor`/
`setRepresentationOpacity`/`toggleRepresentationVisibility` in `molstar/
useRepresentations.js` to accept an id and resolve via `getRef` internally -- those
still take a raw `ref` directly, unchanged, since changing them now would touch the
already-verified Phase 2-4 debug-harness call sites for no benefit before any real
consumer exists. That's real wiring work for the checkpoint that actually resolves the
dev-route wrinkle above.

**Verification**: `npm run lint` clean (only the pre-existing, unrelated
`fs-module.js` errors); `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify` both pass. No behavior change to verify manually beyond a
quick sanity check of the `/molstar-spike` route (this pass added an optional,
defaulted parameter and one new unused-by-anything-yet module -- the existing debug
harness's call site is untouched) -- no automated UI drive attempted for this (per the
user's standing instruction to keep verification at lint/build/codesign, not
Playwright).

**Real bug found and fixed during the user's own manual spot-check of `/molstar-spike`**
(`molstar/useRepresentations.js`'s `setRepresentationOpacity`, pre-existing since Phase
4, not something 7c-ii-a's own diff touched): opacity had no visible effect on a plain
structure representation (e.g. `ball+stick`), though it did work on measurements --
exactly the asymmetry Phase 4's own writeup claimed didn't exist ("works uniformly for
representations and measurements"). Root-caused by reading both transforms' actual
source in full: a measurement's transform (`StructureSelectionsDistance3D`/`Angle3D`/
`Label3D`) has a flat params object, so geometry Common params like `alpha` really do
sit top-level and `old.alpha = value` works. A plain representation's transform
(`StructureRepresentation3D`) instead has `{type: {name, params}, colorTheme,
sizeTheme}` -- confirmed by reading its `apply()`/`update()` in full that only
`type.params` is ever read -- so a top-level `old.alpha` there is inert, silently
ignored. Fixed by branching on `old.type`'s presence (reliably discriminates the two;
no distance/angle/label param set defines a `type` field) -- `old.type.params.alpha`
for representations, `old.alpha` for measurements, same function either way.

**Second real gap found by the same testing pass, initially deferred, then fixed at the
user's request (folded into 7c-ii-a rather than left for the separately-proposed
7c-ii-d)**: `window.__molstarPhase2.add('ball+stick', '#ff0000')` rendered in the
default color, not red. `drawNewRepresentation`'s `color` argument was passed straight
through to Molstar's `colorTheme` lookup, which resolves a string against the **theme
registry by name** (`'uniform'`, `'secondary-structure'`, `'chain-id'`, etc. --
confirmed by reading `createStructureRepresentationParams`'s `createParamsByName`,
`node_modules/molstar/lib/mol-plugin-state/helpers/structure-representation-params.js`),
not as a literal color value -- an unrecognized name (any hex string) silently fell
through to the representation type's own default theme.

**Files (7c-ii-a, extended)**:
1. `src/modules/molstar/useRepresentations.js`: new exported `resolveColorTheme(color)`
   -- mirrors biomovies' own existing polymorphic convention on the NGL side
   (`commonRepresentations.js`'s `(colorScheme.id === 'uniform') ? color :
   colorScheme.id`, fed straight into `ngl/drawRepresentation.js`'s single `color`
   prop): a `'#rrggbb'`-shaped string resolves to Molstar's `'uniform'` theme with
   `Color.fromHexStyle(color)` as its `value` param (`node_modules/molstar/lib/
   mol-theme/color/uniform.js`); anything else is passed through as a theme name,
   unchanged from before. `setRepresentationColor` now builds `old.colorTheme` via
   this helper instead of always assuming a bare theme name.
2. `src/modules/molstar/drawRepresentation.js`: `drawNewRepresentation` now calls the
   same helper, destructuring its `{name, params}` result into the *two* separate
   fields (`color`, `colorParams`) `addRepresentation`'s builder actually expects at
   creation time -- a different shape than the mutation-path's single `colorTheme`
   object, confirmed by reading `createParamsByName` in full.

**Verified**: lint clean; `npm run electron:build:mac` + `codesign --verify` both pass;
manually confirmed by the user that a hex color now renders correctly through the debug
harness. Committed on top of 7c-0/the rest of 7c-ii-a (which were already committed
before this color gap was found).

### 7c-ii-b (done, this pass)

**Goal**: resolve the "biggest unknown technical risk in the whole phase" flagged by
the original 7c scoping research -- can an *existing* representation's atom selection
be changed without removing and recreating it (NGL's own `.setSelection()` does this
cheaply in place; nothing on the Molstar side had proven an equivalent yet).

**Finding, confirmed by reading Molstar's source then verified live, not just
inferred**: no new capability needs to be built at all. `plugin.builders.structure.
tryCreateComponent` (`node_modules/molstar/lib/mol-plugin-state/builder/structure.js`,
the function `createComponentFromSelection` -- from Phase 3 -- already calls under the
hood) builds the selection component via `root.applyOrUpdateTagged(keyTag, ...)`, not a
plain `.apply(...)`. `applyOrUpdateTagged` **updates the existing node in place if one
with the same tag already exists on this structure, instead of creating a duplicate**
-- and `StructureComponent`'s own transform definition (`mol-plugin-state/transforms/
model.js`) has a real `update()` handler, confirming its selection expression is a
genuinely mutable param, not just a creation-time one. Since `useSelections.js`'s
`createComponentFromSelection(plugin, structureRef, query, key)` already exposes `key`
as a caller-controlled parameter (built during Phase 3, unchanged), calling it again
with the **same key** and a **different query** updates the existing selection
component's expression in place -- same node, same ref -- and any representation
already attached to that ref (via `drawNewRepresentation`'s `selectionRef` param)
picks up the new selection automatically, since its parent node's identity never
changed. No remove/recreate of the representation, no new Molstar API surface, no
production code changes at all beyond what Phase 3 already shipped.

**Manually verified** (by the user, via a debug-harness spike, not taken on faith from
the source reading alone): created a `ball+stick` representation restricted to chain A,
then called the new harness function against the *same* representation ref with chain
B as the new selection -- the representation smoothly switched to showing chain B, no
flicker of removal/recreation, same ref valid throughout.

**Files**: `src/components/representation/MolstarViewport.vue` only -- extended the
Phase 2/3 debug harness with `changeSelection(repRef, selection)` (looks up which
selection-component `key` `repRef` was created with, via a new `selectionKeyByRepRef`
map populated by `add()`, then calls `createComponentFromSelection` again with that
same key) purely to prove the mechanism live; no changes to
`useSelections.js`/`drawRepresentation.js`/`useRepresentations.js` themselves, since
the existing Phase 3 API already supports this by construction.

**Implication for the rest of Phase 7c's scope**: this closes out the checkpoint the
original scoping research explicitly called out as deserving its own spike "before
committing to real wiring" -- and it closes with *less* new work than expected, since
selection-change-in-place needs no new Molstar-side plumbing, just the "reuse the same
key" calling convention already available. The real UI-wiring work for selection
changes (7c-iii-b) will need to track each representation's selection-component key
persistently (structureStorage.js's id-keyed data, not a throwaway in-memory `Map` like
this debug harness uses) -- a data-modeling task, not a Molstar-capability gap.

### 7c-ii-c (done, this pass)

**Goal**: style/type switching and radius control for an *existing* representation --
unlike selection change (7c-ii-b), the original scoping research correctly predicted
this needs real new Molstar-side capability, not just a calling-convention insight.

**Style switching -- same ref-stability guarantee as selection change, confirmed by
reading the state executor, not assumed by analogy**: `StructureRepresentation3D`'s own
`update()` (`node_modules/molstar/lib/mol-plugin-state/transforms/representation.js`)
returns `StateTransformer.UpdateResult.Recreate` whenever the new `type.name` differs
from the old one. Read the state executor itself (`mol-state/state.js`) to confirm what
`Recreate` actually does: it disposes the old underlying representation object and
calls `apply()` again -- **at the same `currentRef`**, never allocating a new node or
changing the ref held by any caller. So switching style is just another `.update()`
call, no different in kind from `setRepresentationColor`/`Opacity` -- no remove+recreate
of the *node*, no re-registration in `useEntityRefs.js` needed.

**Real gap, unlike selection change: colorTheme/sizeTheme reset to the new type's own
defaults, and computing correct defaults needs real new plumbing.** `setRepresentationType`
reuses `createStructureRepresentationParams` (the same helper `drawNewRepresentation`'s
creation path already calls) to compute a fresh, correctly-shaped `{type, colorTheme,
sizeTheme}` for the new type -- needs the structure data object (via
`plugin.state.data.cells.get(structureRef)?.obj?.data`, `structureRef` being whichever
ref the representation was originally attached to).

**Real, user-visible bug found during manual testing, fixed same pass**: the first
draft let color reset to the new type's default too, alongside sizeTheme -- the user
caught this immediately (switching `ball+stick` with `secondary-structure` coloring to
`cartoon` lost the coloring). Root cause: a color scheme means the same thing
regardless of representation type (unlike sizeTheme's `value`/`scale` multipliers, which
are genuinely over different baselines -- flat unit size vs. per-atom physical radii,
so *not* carrying those over is deliberate, not an oversight), so a style change
shouldn't reset it. Fixed by reading the representation's own current `old.colorTheme`
inside the same `.update()` callback that computes the new type's params, threading it
into `createStructureRepresentationParams`'s `color`/`colorParams` props instead of
leaving them unset (which would fall back to the new type's own default theme). Same
category of "looks right until manually exercised" defect as the opacity/color bugs
found earlier in this phase.

**Radius control**: the "radius" multiplier lives on `sizeTheme`, not `type.params` --
confirmed by reading each of the 6 confirmed representation types' own
`defaultSizeTheme`: cartoon/backbone/line default to `'uniform'`
(`mol-theme/size/uniform.js`, param key `value`), ball-and-stick/spacefill/molecular-
surface default to `'physical'` (`mol-theme/size/physical.js`, param key `scale`) --
two different theme names using two different param keys for the same underlying
scale-multiplier concept. `setRepresentationRadius` discriminates on `old.sizeTheme.name`
via a small, exhaustively-confirmed lookup table (`{uniform: 'value', physical:
'scale'}`), throwing a clear "not yet mapped" error for anything else, matching
`MOLSTAR_TYPE_BY_REPR`/`KEYWORD_TO_QUERY`'s own established discipline.

**Manually verified** (by the user): radius visibly changes a `ball+stick`
representation's geometry; `setType` switches an existing rep from `ball+stick` to
`cartoon` in place (same ref throughout, confirmed by continuing to call `setRadius` on
it afterward) while correctly preserving `secondary-structure` coloring across the
switch, after the fix above. Two observations during testing confirmed as expected, not
defects: radius itself does *not* carry over across a type switch (deliberate, see
above -- offered to add best-effort carryover, not requested); and a freshly-typed
`cartoon` rep visually superposes with Molstar's own Phase-1 auto-applied default
cartoon preset (an artifact of testing against the dev route's already-loaded default,
unrelated to any code from this checkpoint) until radius is exaggerated to tell them
apart.

**Files**:
1. `src/modules/molstar/useRepresentations.js`: new `setRepresentationRadius`,
   `setRepresentationType` (+ the `SIZE_PARAM_KEY_BY_THEME` table), new import of
   `createStructureRepresentationParams`.
2. `src/modules/molstar/drawRepresentation.js`: extracted `resolveMolstarType` (the
   biomovies-name -> Molstar-type-name lookup, previously inline in
   `drawNewRepresentation` only) as its own exported function, so
   `MolstarViewport.vue`'s debug harness can resolve a type name for `setType` the
   same way `add()` does, without `useRepresentations.js` needing to import this file
   back (it already imports `useRepresentations.js` for `resolveColorTheme`, so the
   reverse direction would cycle).
3. `src/components/representation/MolstarViewport.vue`: debug harness gained
   `setRadius(repRef, value)` and `setType(repRef, type)`; a new `attachedRefByRepRef`
   map (mirrors 7c-ii-b's `selectionKeyByRepRef`) remembers which structure/selection
   ref a representation was attached to, since `setRepresentationType` needs it.

**Verified**: lint clean; `npm run electron:build:mac` + `codesign --verify` both pass
(twice -- once before, once after the color-preservation fix).

### 7c-ii-d (done, this pass)

**Goal**: map biomovies' persisted `colorScheme.id` values (`globals.js`'s 12-entry
list, NGL-style names) to Molstar color theme names -- closing the gap
`resolveColorTheme` (7c-ii-a) deliberately left open: it resolves a hex literal or an
*already-Molstar-shaped* theme name, but nothing translated biomovies' own scheme ids
(`'sstruc'`, `'chainid'`, etc.) into Molstar's vocabulary yet.

**Mapping verified per-scheme against each candidate theme's own description**
(`node_modules/molstar/lib/mol-theme/color/*.js`), not guessed from name similarity --
9 of the other 11 (`uniform` is handled separately, by `resolveColorTheme`'s existing
hex-literal path) have a confirmed match: `bfactor`->`uncertainty` (the theme's own
description explicitly names B-factor as a data source), `chainid`->`chain-id`,
`chainindex`->`unit-index`, `element`->`element-symbol`, `hydrophobicity`->
`hydrophobicity`, `modelindex`->`model-index`, `residueindex`->`sequence-id`,
`resname`->`residue-name`, `sstruc`->`secondary-structure` (already exercised
throughout this phase's own manual testing). `atomindex` and `random` are deliberately
left unmapped: Molstar's superficially-similar `atom-id` theme colors by
`label_atom_id` (the atom *name*, e.g. "CA"/"N"), a different concept from NGL's
"atomindex" (a raw sequential atom serial number) -- and Molstar's built-in registry
has no "random" theme at all. Matches `MOLSTAR_TYPE_BY_REPR`/`KEYWORD_TO_QUERY`'s own
"confirmed 1:1 only" discipline exactly.

**Design**: kept as a separate, *strict* (throws on an unmapped id) function
`resolveColorSchemeName(schemeId)`, rather than folding the lookup into
`resolveColorTheme`'s own tolerant passthrough -- merging them would mean an unmapped
biomovies scheme id silently got treated as a (wrong) raw Molstar theme name, exactly
the same silent-failure shape as the hex-color bug 7c-ii-a already fixed once. A real
caller (future UI wiring) translates a persisted scheme id via this function first,
then feeds the resolved Molstar name into `resolveColorTheme`/`drawNewRepresentation`/
`setRepresentationColor` exactly as any other theme name.

**Manually verified** (by the user): `chainid`, `hydrophobicity`, and `element` each
recolored a `cartoon` representation meaningfully differently (per-chain colors,
hydrophobicity gradient, element colors) via `setColor(ref,
resolveColorSchemeName(...))`, exposed directly on the debug harness for this test.

**Files**: `src/modules/molstar/useRepresentations.js` (new `COLOR_SCHEME_BY_ID` table
+ `resolveColorSchemeName` export); `src/components/representation/MolstarViewport.vue`
(exposes `resolveColorSchemeName` on the debug harness for direct console testing).

**Verified**: lint clean; `npm run electron:build:mac` + `codesign --verify` both pass.

### 7c-ii-e (done, this pass)

**Goal**: duplicate an existing representation's *exact current* live settings onto a
new node -- the last representation-editing capability gap 7c-ii set out to close.

**Design**: NGL's own `cloneRepresentation` (`commonRepresentations.js`) just means
"draw a new representation with the same style/props," reconstructed from *persisted*
settings -- not a literal live-object duplication. The Molstar equivalent goes one
step further and reads the source representation's exact current live params
(`type`/`colorTheme`/`sizeTheme`, including anything `setRepresentationRadius/Color/
Type` already changed) straight off its own state-tree cell and re-applies them
verbatim onto a new node -- a truer "clone," not just "recreate with the same
persisted intent." This needs the raw `StructureRepresentation3D` transform applied
directly, not the `addRepresentation` builder helper `drawNewRepresentation` uses --
confirmed by reading `createParamsProvider` in full that `addRepresentation`'s `props`
shape (a bare type name string, or a theme *provider* object) is not the same shape as
the tree's own already-resolved `{type: {name, params}, ...}` params object; passing
the tree shape straight into it would be treated as if `type`/`color` were provider
objects and fail.

**Real, dev-mode-only regression found and fixed during the user's own manual
testing, unrelated to the clone logic itself**: the first draft statically imported
`{ StructureRepresentation3D }` from `molstar/lib/mol-plugin-state/transforms/
representation` to get the transform to apply. This broke `npm run electron:serve`
specifically (`Cannot read properties of undefined (reading 'Provider')`, the app
staying blank) while the packaged app (`electron:build:mac`) worked fine -- confirmed
by reading the actual failing generated chunk
(`node_modules/.vite/deps/chunk-ABXJSTGQ.js:30383`): `ModelSymmetry.Provider...` reads
`ModelSymmetry` as `undefined`, a circular-import evaluation-order bug deep inside
Molstar's own module graph (`mol-model-formats/structure/mmcif.js`) that this
particular import path pulls in for the first time in this codebase -- Vite's dev-mode
per-module ESM chunk graph hits it, Rollup's production bundle (used by every prior
checkpoint's own verification) doesn't. Clearing Vite's dependency cache
(`node_modules/.vite`) did not fix it, confirming this is deterministic, not a stale-
cache artifact. Fixed by removing the static import entirely: every state-tree cell
already holds a live reference to its own transformer instance (`Transform.create`,
`node_modules/molstar/lib/mol-state/transform.js`, sets `.transformer` directly on the
node it builds), so `cloneRepresentation` now reads it off the *source* cell at
runtime (`plugin.state.data.cells.get(sourceRef)?.transform?.transformer`) instead --
same object a static import would have given, zero import of the problematic module
needed. Worth remembering for any future checkpoint that needs a raw transform class
directly: prefer reading it off an existing cell over importing from
`mol-plugin-state/transforms/*` where avoidable, and test against `electron:serve`
specifically (not just the packaged build) before considering large deep-import
additions verified.

**Manually verified** (by the user): a clone starts with the exact radius/color of the
source at the moment of cloning; changing the clone's color afterward doesn't affect
the original, and toggling the original's visibility doesn't affect the clone. Also
re-verified after the import fix that `npm run electron:serve` loads the dev route
correctly again.

**Files**: `src/modules/molstar/drawRepresentation.js` (new `cloneRepresentation`);
`src/components/representation/MolstarViewport.vue` (debug harness gained
`clone(repRef)`, registering the new ref's `attachedRefByRepRef` entry the same way
`add()` does, deliberately *not* copying the source's `selectionKeyByRepRef` entry --
sharing that key would make `changeSelection()` on the clone silently re-key the
original's selection too, since it tags the shared selection-component node both
would sit under, not an independent one).

This closes out every representation-editing capability gap 7c-ii's checkpoints set
out to close (selection, style, radius, color, clone). What's left before Phase 7c can
move to real UI wiring (7c-iii) is the dev-route wrinkle flagged earlier: `Controls.vue`
still isn't mounted anywhere Molstar can actually be exercised end-to-end.

### 7c-i-a (done, this pass)

**Goal**: resolve the dev-route wrinkle -- give `Controls.vue` somewhere to actually
run against a live Molstar backend, so the real UI-wiring checkpoints (7c-iii) have
something to verify against instead of only the throwaway debug harness.

**Design decided with the user before starting**: `Controls.vue` and `Viewport.vue`
are *siblings* inside `Main.vue`, not parent-child -- they're decoupled via shared
composables (`useStage`, `useRepresentations`, etc.), not by `Controls.vue` receiving
the viewport as a prop. So exercising `Controls.vue` against Molstar isn't a small,
isolated dev-route tweak; it needs *some* structure already loaded via whichever
viewport is active. Chose a dev-only reactive flag that swaps `Main.vue`'s own
viewport between `Viewport.vue` (real, NGL, default) and `MolstarViewport.vue` --
a small, reversible slice of the eventual Phase 7i cutover, done early and behind a
flag, over either directly modifying `Main.vue` unconditionally or building a second,
fully-separate parallel harness that duplicates `Main.vue`'s own composition (the
rejected alternatives from the original approach discussion).

**Real complication found while implementing, narrowing this checkpoint's actual
scope**: `MolstarViewport.vue` didn't trigger any of the side effects `Main.vue`'s
*other* components (`Tools`/`Controls`/`Timeline`/`StatusBar`) actually gate on --
all of them are behind `v-if="stageLoaded"` (`Controls.vue` additionally needs
`timelineLoaded`, which `Timeline.vue` sets itself once mounted, so that part cascades
for free). Without `setFlagStatus('stageLoaded', true)`, flipping the flag would have
left the entire rest of the UI absent, not just non-functional. Added the two calls
real `Viewport.vue`'s own `onMounted` makes that these siblings actually depend on:
`setFlagStatus('stageLoaded', true)` and `setCurrentRepresentation(null, ...)` (the
second only for a *new* file -- real project loading has no persisted-clip-id lookup
on the Molstar side yet, so it intentionally doesn't guess one there). Deliberately
NOT wired: `checkMouseSignals`-equivalent (click-driven distance/angle/label creation)
-- real click-modifier rewiring is Phase 7e's job, not this checkpoint's.

**A second real gap found while implementing**: `molstar/useComponents.js`'s
`loadFileToStage` never drew anything a persisted id pointed to -- it always ran
Molstar's own untracked auto "default" preset (fine for `/molstar-spike`'s own
ad hoc testing, but useless for exercising `Controls.vue`, which reads
`structureStorage.js`'s persisted clip/representation data, not the Molstar
preset). Gave it an `isProject` param mirroring `ngl/useComponents.js`'s own branch:
a *new* file (the case this checkpoint actually needs) now draws exactly the one
representation real `Viewport.vue`'s own new-project branch draws, with biomovies'
own init defaults, registered under the same bootstrap id
`structureStorage.js`'s module-level state already reserves for it
(`globals.representations.first_repr_id`) -- a real, editable, ref-tracked
representation instead of an untracked preset. An *existing* project still falls back
to the untracked default preset (full persisted-project loading on the Molstar side
remains real, separate, deferred work -- not attempted this pass). One more,
smaller gap surfaced by this: biomovies' own bootstrap style is `'licorice'`, one of
the 6 representation types with no confirmed Molstar mapping (Phase 2) -- substituted
`'ball+stick'` as a deliberate, documented stopgap (the closest confirmed type, per
Phase 2's own unverified guess) so the bootstrap representation exists and is editable
at all, not blocking on resolving real licorice fidelity now.

**A third gap, caught before it could bite**: an initial draft had `Main.vue`
statically `import MolstarViewport from ...`, meaning Molstar's entire module graph
would load on *every* app launch regardless of whether the flag is ever used --
unnecessary risk to the core app path, especially right after this same session hit a
real dev-mode-only circular-import bug from a Molstar deep import (7c-ii-e). Switched
to `defineAsyncComponent(() => import(...))` so it's only ever loaded the moment the
flag is actually flipped.

**Files**:
1. `src/modules/molstar/devBackendFlag.js` (new): a single reactive
   `useMolstarBackend` ref, flippable from DevTools via
   `window.__setMolstarBackend(true/false)` -- mirrors the existing
   `window.__molstarPhase2` debug-harness convention (raw window global,
   DevTools-only, never read from a production code path other than `Main.vue`'s own
   viewport selection).
2. `src/views/Main.vue`: `<component :is="ActiveViewport">` replaces the hardcoded
   `<Viewport>` tag; `ActiveViewport` is a computed resolving to `MolstarViewport`
   (lazy) or `Viewport` based on the flag.
3. `src/components/representation/MolstarViewport.vue`: `onMounted` now calls
   `setFlagStatus('stageLoaded', false)` (reset, mirroring `Viewport.vue`'s own),
   then `true` + `setCurrentRepresentation` after load (new-file case only), and
   passes `props.isProject` through to `loadFileToStage`.
4. `src/modules/molstar/useComponents.js`: `loadFileToStage` gained the `isProject`
   branch described above, using `resolveColorSchemeName` (7c-ii-d) to translate
   biomovies' own default color scheme id into a real Molstar theme name.

**Three more real, live-testing-only crashes found and fixed, in order, each only
surfacing once the previous one was cleared** (none reproducible from static reading
alone -- all required the user actually flipping the flag and opening a file):

1. **DOM-id coupling, wider than expected.** `Background.vue`'s `setup()` does an
   unguarded `document.querySelector("#viewport").style.backgroundColor = ...` --
   `MolstarViewport.vue`'s original template had no such id, so this threw
   immediately and, since it's synchronous and unguarded, corrupted the rest of
   `Tools.vue`'s own mount as a knock-on effect (`Handler.vue`'s *separate*,
   unrelated `#handler` query then also failed -- not two bugs, one root cause
   surfacing as two crashes). Auditing every `document.querySelector("#stage"/
   "#viewport"/"#viewport div canvas")` call site across the app (`Background.vue`/
   `Handler.vue`/`StatusBar.vue`/`Tools.vue`/`LetterboxingMattes.vue`,
   `commonRepresentations.js`/`useCaptions.js`/`useStructureHistory.js`) found this
   is a load-bearing convention far beyond just one component. Fixed by restructuring
   `MolstarViewport.vue`'s template to mirror real `Viewport.vue`'s exact DOM shape
   (`#stage` > `#viewport` > `div` > `canvas`, matching NGL's own extra wrapper div)
   instead of patching each caller -- the existing global CSS for those ids (part of
   the same bundle via `Viewport.vue`'s own unscoped `<style>` block) applies for
   free.
2. **The same class of bug, one level up: `getStage()` itself, not just DOM ids.**
   `Camera.vue`/`Tooltips.vue` (`Tools.vue`'s other children) call NGL's `getStage()`
   directly in `setup()` and invoke stage methods (`stage.setParameters(...)`)
   unconditionally, not behind any interaction guard -- `TypeError: stage.
   setParameters is not a function`, since `ngl/useStage.js`'s `stage` is never
   created when the Molstar backend is active. Given how many call sites this
   pattern could apply to (not fully enumerable ahead of time -- these two were only
   found by hitting them live), fixed at the source instead of hunting down each one:
   `getStage()` now returns an infinitely chainable no-op `Proxy` when NGL's own
   `createStage()` never ran -- any property access or method call on it (including
   chains like `stage.viewerControls.getOrientation()` or `stage.mouseObserver.
   signals.dragged.add(fn)`) silently returns itself instead of throwing. Same
   "silently no-op rather than crash" behavior already accepted for
   `DynamicRepresentation.vue`'s own buttons, just applied uniformly to every
   NGL-stage caller in the app instead of one at a time. This also incidentally
   resolves the `status-bar` IPC handler gap flagged in an earlier draft of this
   section (`getStage().handleResize()` now no-ops instead of throwing).
3. **A real, missing piece of state, not a defensive gap.** `structureStorage.js`'s
   `getRowKeyframes` threw `Cannot read properties of undefined (reading
   'keyframes')` -- real `Viewport.vue`'s own new-project branch also calls
   `storeNewRepresentation(...)` to seed `storedRepresentations` (a *separate*
   keyframe-tracking array from `representations.value`, which the module's own
   bootstrap state doesn't cover), and `molstar/useComponents.js`'s new branch had
   only ported the representation-drawing half. Added the matching
   `storeNewRepresentation`/`setProperty('initOrientation', ...)` calls, using a
   placeholder identity `Matrix4` for orientation (real Viewport.vue's equivalent is
   an NGL-matrix `stage.viewerControls.getOrientation()` value --
   `structureStorage.js`'s keyframes stay NGL-matrix-shaped everywhere until Phase
   7f/7h's real camera-format cutover, and this bootstrap moment has no
   user-customized orientation to preserve yet anyway).

**Manually verified** (by the user, in both `npm run electron:serve` and the packaged
app, after all three fixes above): flipping the dev-only flag and opening a new file
loads the structure via Molstar, `Controls.vue`/`Timeline.vue`/`Tools.vue`/
`StatusBar.vue` all mount without crashing, and the viewport itself is fully
interactive (orbit/zoom/click). Confirmed, and expected per this checkpoint's own
explicitly narrower scope (see below): `Controls.vue`'s sliders/buttons don't yet
visibly affect the Molstar viewport -- "mount safely," not "function," was this
checkpoint's actual goal.

**Explicitly NOT done this pass, by design**: `DynamicRepresentation.vue`'s own
live-mutation calls (opacity/color/radius/etc. sliders and buttons) still go through
the real, 100%-NGL `representations/useRepresentations.js` unchanged -- clicking them
with the Molstar backend active silently no-ops (looking up an id in
`ngl/useEntityRefs.js`'s map, which Molstar never registers into), confirmed not to
throw, but also confirmed not to visibly do anything yet. Wiring those through a
real backend-resolution seam is 7c-iii-a's job, the next checkpoint.

**Files, final**: `src/modules/molstar/devBackendFlag.js` (new); `src/views/Main.vue`;
`src/components/representation/MolstarViewport.vue`; `src/modules/molstar/
useComponents.js`; `src/modules/ngl/useStage.js`.

**Verified**: lint clean; `npm run electron:build:mac` + `codesign --verify` both
pass; manually verified end-to-end by the user as described above.

### 7c-iii-a (done, this pass)

**Goal**: wire `DynamicRepresentation.vue`'s own live-mutation calls (opacity/color/
radius/style sliders and the visibility toggle) through a real backend-resolution
seam, so they actually do something when the dev-only Molstar backend flag (7c-i-a)
is active, instead of silently no-oping against `ngl/useEntityRefs.js`'s map (which
Molstar never registers into).

**Scope narrowed on purpose, mirroring this phase's own established discipline**:
only the 5 functions with a confirmed, direct id-to-ref resolution and no persisted-
state gap are wired -- `setOpacityRepresentation`/`setRadiusRepresentation`/
`setColorRepresentation`/`setMolecularRepresentation` (style)/`setVisibilityRepresentation`.
Explicitly NOT wired, each for its own already-identified reason: `setSelectionRepresentation`
(Molstar has no arbitrary-selection-string/distance-based-selection parsing yet, see
Phase 3's own deferred list); clone (`commonRepresentations.js`'s `cloneRepresentation`,
a different module with different NGL-specific reconstruction-from-persisted-props
semantics, not the same shape as Molstar's live-param-copying `drawRepresentation.js`
clone from 7c-ii-e) and remove (same module); `centerInRepresentation` (camera-specific,
Phase 7f's job, not a representation mutation).

**Design**: rather than adding a new module, `src/modules/representations/
useRepresentations.js` itself becomes the seam -- exactly the fix for the gap the
Phase 7c intro's own research flagged ("a composable one level up... whose generic
name/location implies backend-agnosticism but which is 100% NGL-hardcoded under the
hood"). `DynamicRepresentation.vue` needed **zero import changes**: it already called
these 5 functions from this exact module: only the module's own internals changed,
branching on the same `useMolstarBackend` flag Main.vue's viewport swap (7c-i-a)
already reads. Defaults to the pre-existing NGL code path with zero behavior change
whenever the flag is off (every real user of this app, today).

**Real gap found and fixed while wiring style-switch through**: Molstar's
`setRepresentationType` (7c-ii-c) rebuilds the representation's whole params object
via `createStructureRepresentationParams`, which had already been taught to carry
over `colorTheme` (7c-ii-c's own fix) but not `alpha` (opacity) -- switching style
silently reset opacity to fully-opaque. This exact asymmetry with NGL's own
`setMolecularRepresentation` (which always re-passes the clip's current opacity into
the freshly-drawn representation) went unnoticed in 7c-ii-c because that checkpoint's
debug-harness testing never exercised opacity and style back-to-back on the same rep.
Fixed the same way `colorTheme` was threaded through: reading `old.type.params.alpha`
inside the update callback and passing it as `typeParams: { alpha }`, which
`createStructureRepresentationParams`'s own `createParamsProvider` merges over the new
type's PD defaults (confirmed by reading that function in full -- `typeParams` is a
real, already-supported override channel, no new plumbing needed).

**A second real gap, resolved by simplification rather than new plumbing**:
`setRepresentationType` needs the structure/selection ref a representation is
attached to, to compute correct type-appropriate defaults -- but that attachment is
only tracked in `MolstarViewport.vue`'s own throwaway debug-harness `Map`
(`attachedRefByRepRef`), not anywhere the real seam can reach. Rather than building a
persisted per-representation attachment store now (a real data-modeling task, and
exactly the kind of thing 7c-ii-b's own writeup already flagged as needed once
selections reach real UI wiring), confirmed this isn't actually needed yet: the real,
seam-reachable UI path today only ever has **one** representation at all (7c-i-a's
`isProject !== 'true'` bootstrap rep), always attached to the whole structure. Added a
single module-level "current structure ref" singleton to `molstar/useComponents.js`
(mirrors `useStage.js`'s own `stage` singleton), set once by `loadFileToStage`, read
by the seam -- accurate for everything reachable today, explicitly flagged to be
revisited once selections (7c-iii-b) or multi-clip creation land on the real
Molstar-backed UI path.

**A third gap, caught by testing the actual build rather than assumed from the code**:
the seam's first draft statically imported the Molstar-side modules it needs
(`molstar/useEntityRefs`, `molstar/useRepresentations`, `molstar/drawRepresentation`,
`molstar/useStage`, `molstar/useComponents`). Unlike every prior checkpoint's own new
Molstar-touching code (which only ever loaded from inside `MolstarViewport.vue`,
itself lazy via 7c-i-a's `defineAsyncComponent`), this module is imported
*unconditionally* by the always-mounted `DynamicRepresentation.vue` -- a static import
here would pull Molstar's entire module graph into every real launch regardless of
whether the flag is ever touched, silently defeating 7c-i-a's own stated reason for
using `defineAsyncComponent` in the first place. Switched to a lazily-resolved,
cached `Promise.all([import(...), ...])`, triggered only inside the `useMolstarBackend.
value` branches.

**Correcting a claim from 7c-i-a, found while verifying the above actually helps**:
built the packaged app both before and after this change (`git stash` + rebuild) to
check whether the fix achieves real chunk separation -- it doesn't. `npm run
electron:build:mac` produces a **single** renderer JS chunk (`index-*.js`, ~8.6MB)
containing the entire Molstar module graph regardless, both with and without this
checkpoint's changes, and this was already true on top of 7c-i-a alone, before this
checkpoint touched anything. Root cause (confirmed via Rollup's own build-time
warnings, not guessed): `MolstarViewport.vue` is dynamically imported by `Main.vue`
(7c-i-a) but is *also* statically imported by `src/router/index.js` (the pre-existing
`/molstar-spike` dev route) -- Rollup's own diagnostic states plainly that a module
reachable via both a static and a dynamic import path can't be split into a separate
chunk. So 7c-i-a's `defineAsyncComponent` switch never achieved its stated goal in the
packaged build; the dev route's own static import already pulls in the whole graph
unconditionally at bundle time, both before and after 7c-i-a. Not fixed this pass
(out of this checkpoint's own scope, and the dev route is expected to be removed
around 7h regardless) -- documented here since it corrects a specific, concrete claim
made in 7c-i-a's own writeup, and because it means this checkpoint's own lazy-import
choice is not the chunk-splitting win it was originally designed for. It's kept
anyway for a real, still-valid reason: in `npm run electron:serve` (dev mode, native
per-module ESM, no bundling), a dynamic `import()` genuinely does defer fetching/
evaluating the Molstar module graph until actually called -- and 7c-ii-e already found
a real dev-mode-only circular-import bug specific to Molstar's own module graph, so
keeping this always-unconditionally-loaded file's Molstar touch-points lazy reduces
its exposure to that same class of dev-mode-only breakage, even though it buys nothing
in the packaged build today.

**Files**:
1. `src/modules/molstar/useRepresentations.js`: `setRepresentationType` now threads
   `typeParams: { alpha: old.type?.params?.alpha }` through alongside the existing
   `colorTheme` carry-over; new `setRepresentationVisibility(plugin, ref, visible)`
   (explicit set via `plugin.state.data.updateCellState(ref, { isHidden: !visible })`,
   confirmed by reading Molstar's own `ToggleVisibility` command handler in
   `mol-plugin/behavior/static/state.js` that this is exactly what it does internally
   -- no dedicated "set" `PluginCommand` exists, only toggle).
2. `src/modules/molstar/useComponents.js`: new module-level `currentStructureRef`
   singleton + `getCurrentStructureRef()` export, set at the end of `loadFileToStage`.
3. `src/modules/representations/useRepresentations.js`: the seam itself -- the lazy
   `getMolstarModules()` loader, and `useMolstarBackend.value` branches added to
   `setOpacityRepresentation`/`setRadiusRepresentation`/`setColorRepresentation`/
   `setMolecularRepresentation`/`setVisibilityRepresentation`. Radius keeps the exact
   same `/10` scale NGL's own `setParameters({radius})` call already uses (consistency
   across backends, not because either scale is more "correct"); color routes a
   non-uniform `colorScheme` id through `resolveColorSchemeName` (7c-ii-d) first, same
   translation `molstar/useComponents.js`'s own bootstrap branch already does.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js` errors);
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`--verify --deep --strict` both pass. No automated UI drive attempted (per the user's
standing instruction to keep verification at lint/build/codesign, not Playwright) --
manually exercising the now-live sliders against the dev-only flag in
`npm run electron:serve` remains for the user, same division of labor as every prior
7c checkpoint's own live-testing pass.

**Two real bugs and one real gap found during the user's own manual testing of the
dev-flag flow, fixed same pass**: opacity and the visibility toggle both confirmed
working outright; color confirmed working for every mapped scheme; but:
- **Radius didn't correspond to anything sensible.** The initial `/10` (borrowed
  verbatim from NGL's own scale, "kept identical across backends" -- see above) was
  wrong on inspection, not just unverified: confirmed by reading both size themes'
  own PD defaults (`node_modules/molstar/lib/mol-theme/size/{uniform,physical}.js`)
  that `physical`.scale (ball+stick/spacefill's default theme, the only two
  Molstar-reachable types with `hasRadius` true and a *non*-`uniform` theme) is a
  *multiplier* on each atom's own real van-der-Waals radius, not an absolute size --
  a completely different concept from NGL's own absolute-radius convention that
  `/10` assumed applied uniformly. Fixed by normalizing the slider value against
  *this representation type's own biomovies-declared default* (`globals.js`'s
  `style[].radius.def`) instead of a flat constant, so the slider's default position
  always maps onto whichever theme's own natural "normal" appearance (both
  `uniform`.value and `physical`.scale happen to default to exactly 1.0) --
  correct for both themes at once without the seam needing to know which theme a
  given style resolves to. Needed threading `styleId` through as a 4th parameter
  (`setRadiusRepresentation`'s 3 call sites in `DynamicRepresentation.vue`), the same
  kind of extra discriminator `setColorRepresentation` already takes.
- **`atomindex` had no mapping, but does have a real one**: `element-index`'s own
  description ("Gives every element... a unique color based on the position (index)
  of the element in the list of elements in the structure") is exactly NGL's
  "atomindex" concept -- missed in 7c-ii-d's own original research pass (which found
  the superficially-similar but semantically different `atom-id`, and stopped
  there). Added to `COLOR_SCHEME_BY_ID`.
- **`random` genuinely has no equivalent** (re-confirmed by grepping every file
  under `mol-theme/color/` for "random" -- still nothing). Rather than leave it
  throwing when picked, `DynamicRepresentation.vue`'s own color dropdown now filters
  it out of the selectable options while the Molstar backend is active (NGL keeps
  the full list, unaffected) -- the seam's `setColorRepresentation` also now catches
  `resolveColorSchemeName`'s throw and `console.warn`s instead of leaving an
  unhandled promise rejection, as a defense against stale persisted state (a
  representation saved under NGL with `random` selected, then the flag flipped
  mid-session) rather than the primary fix.

**Files (extended)**:
1. `src/modules/molstar/useRepresentations.js`: `COLOR_SCHEME_BY_ID` gains
   `atomindex: 'element-index'`.
2. `src/modules/representations/useRepresentations.js`: `setRadiusRepresentation`
   takes a new `styleId` parameter, used to look up `globals.style[].radius.def` for
   the normalization above (falls back to the old `/10` if a style has no declared
   default, which shouldn't happen for any type actually reachable via
   `resolveMolstarType`); `setColorRepresentation`'s Molstar branch wraps
   `resolveColorSchemeName` in a try/catch.
3. `src/components/controls/DynamicRepresentation.vue`: the 3 `setRadiusRepresentation`
   call sites (main + transition in/out) now pass `settings.value.properties.style.id`;
   `listColor` is now a computed that filters `random` out of `globals.colorScheme`
   when `useMolstarBackend.value` is true.

**Verified**: lint clean; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify --deep --strict` both pass (again, after these fixes).
Manually re-confirming radius/atomindex against the dev flag in `electron:serve`
remains for the user.

**A third round, from testing the Mol. Representation (style) dropdown itself**: the
user reported the other 6 unmapped types the color/radius fixes above didn't touch --
`hyperball`/`licorice`/`ribbon`/`rope`/`trace`/`tube`/`base` -- all threw when
selected (same unhandled-throw-from-`resolveMolstarType`-inside-a-`.then()` shape as
the color/style gaps above, just not yet guarded). Re-checked Molstar's own structure-
representation registry in full this pass (`node_modules/molstar/lib/mol-repr/
structure/registry.js`'s `BuiltIn` list -- `cartoon, backbone, ball-and-stick,
carbohydrate, ellipsoid, gaussian-surface, gaussian-volume, label, line, molecular-
surface, orientation, plane, point, putty, spacefill`) to confirm, not just repeat
Phase 2's own finding: none of these 7 has a distinct built-in representation type at
all -- there's no spline/tube-along-backbone primitive (would cover ribbon/rope/
trace/tube) and no nucleotide-base primitive (base) in Molstar's registry, built-in
or otherwise. Per the user's own explicit instruction ("fix if possible or remove if
not"), and since none of the 7 is fixable with a real, confirmed mapping:
- `DynamicRepresentation.vue`'s style dropdown now filters all 7 out while the
  Molstar backend is active (`UNMAPPED_MOLSTAR_STYLES`, same filtering pattern as
  `listColor`'s own `random` exclusion) -- duplicated as a plain literal rather than
  imported from `drawRepresentation.js`'s `MOLSTAR_TYPE_BY_REPR` (the actual source
  of truth for which types are mapped), since importing anything from that module
  here would reintroduce the exact eager-Molstar-bundle problem this checkpoint's own
  lazy-import fix was built to avoid -- kept in sync by hand, flagged in a comment at
  the definition site.
- `setMolecularRepresentation`'s Molstar branch now also wraps `resolveMolstarType`
  in a try/catch (mirrors `setColorRepresentation`'s own guard) -- the dropdown
  filter should make this unreachable in normal use, but guards the same stale-
  persisted-state case (a representation saved under NGL with one of these 7 styles,
  then the flag flipped mid-session).
- **The real, user-flagged root cause**: the bootstrap representation's *live*
  geometry has been ball-and-stick since 7c-i-a's own stopgap, but its *persisted*
  `properties.style` was still whatever `globals.representations.initSettings.style`
  says -- `{id: 'licorice', ...}` -- since that persisted bootstrap entry is a
  hardcoded module-level default in `structureStorage.js`, shared verbatim by both
  backends, never actually rebuilt by the Molstar bootstrap path. So the style
  dropdown showed "Licorice" selected for a rep that was actually rendering as
  ball-and-stick -- confirmed by the user's own testing (selecting "Licorice" itself,
  already the apparent selection, still threw). Per the user's own explicit
  instruction, `molstar/useComponents.js`'s `loadFileToStage` now patches just this
  one bootstrap entry's persisted `style`/`radius` to the real `ball+stick` style
  object (via `updateRepresentationListProp`, the same function
  `DynamicRepresentation.vue`'s own setters already call) right after drawing it --
  `globals.js`'s shared `initSettings`/`initRepresentation` constants themselves are
  deliberately untouched, since licorice is a real, working NGL default and changing
  it globally would silently change every real NGL project's own bootstrap style,
  which nothing about this checkpoint calls for.

**Files (second extension)**:
1. `src/modules/molstar/useComponents.js`: `loadFileToStage`'s `isProject !== 'true'`
   branch now also imports `updateRepresentationListProp` from `structureStorage()`
   and patches the bootstrap entry's `style`/`radius` to `ball+stick`'s own values
   right after drawing it.
2. `src/modules/representations/useRepresentations.js`: `setMolecularRepresentation`'s
   Molstar branch wraps `resolveMolstarType` in a try/catch.
3. `src/components/controls/DynamicRepresentation.vue`: new `UNMAPPED_MOLSTAR_STYLES`
   constant; `listStyle` is now a computed filtering those out when
   `useMolstarBackend.value` is true (mirrors `listColor`'s own shape exactly).

**Verified**: lint clean; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify --deep --strict` both pass (a third time, after these
fixes). Manually re-confirming the style dropdown (including that the bootstrap
representation now shows "Ball and stick" rather than "Licorice") against the dev
flag in `electron:serve` remains for the user.

**Explicitly deferred**: `setSelectionRepresentation` real wiring (needs Molstar-side
custom-selection/distance-based-selection support that doesn't exist yet -- Phase
3's own deferred list); clone/remove real wiring (needs a persisted, not throwaway,
representation-to-structure-ref attachment map -- the same data-modeling gap
`setRepresentationType`'s single-structure simplification above is explicitly not a
substitute for once more than one representation/selection exists on the real UI
path); `centerInRepresentation` (camera, Phase 7f); the single-JS-chunk packaged-build
finding above (out of scope, likely moot once the dev route is removed at 7h).

### 7c-iii-b (done, this pass)

**Goal**: wire `DynamicRepresentation.vue`'s Selection dropdown through the same
seam, for the 14 biomovies keyword ids with a confirmed Molstar
`StructureSelectionQueries` match (Phase 3's `useSelections.js`).

**Real structural gap found while scoping, resolved by changing where the bootstrap
representation attaches rather than by building the persisted key-tracking map
7c-ii-b's own writeup predicted would be needed**: 7c-ii-b's "same key updates in
place" mechanism only works because the *representation* is already a child of the
*selection component* node in the state tree -- re-running `createComponentFromSelection`
with the same key updates that component, and the representation picks up the change
automatically because its parent edge never moved. But the bootstrap representation
(7c-i-a) was created attached directly to the raw `structureRef`, no selection
component in between at all -- confirmed by reading `mol-state/state/builder.js` in
full that there is no "reparent an existing node" operation, only `.update()` (own
params only) and delete+recreate (a new ref). So the first time a real selection
change reached this representation, there'd be nothing to update in place. Fixed at
the root instead of building bookkeeping around it: `molstar/useComponents.js`'s
bootstrap now always wraps the representation in a selection component from the
start (even for the persisted default, "All") keyed by the representation's own
persisted id -- since that id is already stable and unique, it doubles as the
selection component's key with no separate tracking map needed at all (simpler than
the debug harness's own throwaway `selectionKeyByRepRef`, and nothing to keep in sync
with `structureStorage.js`).

**Design**: `useSelections.js`'s `KEYWORD_TO_QUERY` was keyed by biomovies' display
*name* ('Water', 'All', ...) from Phase 3's own debug-harness-only usage -- but the
real UI threads `.id` through (`modelSelection.value.id`, e.g. 'water', '*'), the
same convention `resolveColorSchemeName`/`MOLSTAR_TYPE_BY_REPR` already use. Re-keyed
by id for consistency; only affects this table's own keys and manual DevTools testing
typed against it, not any persisted data or the underlying `StructureSelectionQueries`
values. `setSelectionRepresentation`'s Molstar branch needs no special-casing for
NGL's free-text/distance-based 'custom' mode -- `getKeywordSelection` just throws for
any id it doesn't recognize (custom text, an unmapped keyword, whatever), caught and
`console.warn`ed exactly like the color/style seam functions already do, so the
plain "not a recognized keyword" fallback naturally covers every case Phase 3 already
deferred without the seam needing to know NGL's grammar exists.

**Same fix-if-possible-else-remove treatment applied proactively this time**,
anticipating the same pattern as the color/style rounds rather than waiting for the
user to hit it: `DynamicRepresentation.vue`'s Selection dropdown now filters to just
the 14 mapped ids (plus excludes 'custom' outright -- its free-text/distance-based UI
has nothing to attach to on the Molstar side) while the backend flag is active.

**Files**:
1. `src/modules/molstar/useSelections.js`: `KEYWORD_TO_QUERY` re-keyed from name to
   id; `getKeywordSelection`'s param renamed to `keywordId` to match.
2. `src/modules/molstar/useComponents.js`: `loadFileToStage`'s bootstrap branch now
   calls `createComponentFromSelection` (wrapping `initSettings.selection.id`, i.e.
   `'*'`/All) before `drawNewRepresentation`, passing the resulting ref as
   `selectionRef` instead of `null`.
3. `src/modules/representations/useRepresentations.js`: `getMolstarModules()` also
   loads `molstar/useSelections`; `setSelectionRepresentation`'s Molstar branch
   resolves the keyword, creates/updates the selection component keyed by `repname`,
   wrapped in the same try/catch-and-warn pattern as the other seam functions.
4. `src/components/controls/DynamicRepresentation.vue`: new
   `MAPPED_MOLSTAR_SELECTIONS` constant; `listSelection` is now a computed filtering
   to just those ids (plus dropping 'custom') when `useMolstarBackend.value` is true.
5. `src/components/representation/MolstarViewport.vue`: updated the debug harness's
   own doc comment for `add()`'s `selection` param (id, not display name, as of this
   checkpoint).

**Verified**: lint clean; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify --deep --strict` both pass. Manually exercising the
Selection dropdown (and confirming the bootstrap rep's initial "All" selection still
shows correctly, and that a chain/residue-only custom selection remains out of
scope) against the dev flag in `electron:serve` remains for the user.

**A real, destructive bug found by the user's own manual testing, root-caused and
fixed same pass**: picking a mapped keyword that matches 0 atoms in the loaded
structure (e.g. "Nucleic" against a protein-only structure) surfaced the intended
clear warning ("Selection \"Nucleic\" matched 0 atoms in this structure" -- Phase
3's own empty-selection-clarity fix, [[feedback-molstar-empty-selection]], working
exactly as designed) but then broke every other control on that representation --
opacity/color/radius/further selection changes all silently stopped doing anything.
Root cause, confirmed by reading the actual Molstar builder in full rather than
assuming Phase 3's existing guard was sufficient: `tryCreateComponentFromSelection`
(`mol-plugin-state/builder/structure.js`'s `tryCreateComponent`) does not leave an
already-existing tagged node alone when the new query is empty -- it commits the new
(empty) selection onto that node first via `applyOrUpdateTagged`, *then* deletes the
node entirely once `elementCount === 0`. Phase 3 only ever exercised this on a
brand-new key (nothing existed yet to lose, so the delete was harmless); 7c-iii-b's
own in-place-update path (7c-ii-b's "same key updates in place" mechanism) re-keys an
ALREADY-existing component that the representation sits under as a child node --
Molstar's delete cascades to that child too, leaving the representation's own ref
pointing at nothing, with no code path that ever recreates it.
Fixed at the root in `useSelections.js`'s `createComponentFromSelection`: checks
emptiness itself *before* ever calling into Molstar's builder -- compiles and runs
the query directly against the structure's live data (`query.query(new
QueryContext(structureData))`, the same evaluation `StructureSelectionQuery.
getSelection()` does internally) and checks `StructureSelection.isEmpty(...)`.  An
empty selection is now rejected outright with the same clear error as before, but
without ever touching the existing (still-valid) component or the representation
attached to it -- the previous selection stays visibly in place instead of being
destroyed.

**Second, smaller correction from the same testing pass**: the user explicitly asked
to keep 'custom' selectable, overriding this checkpoint's own initial (proactive, not
yet user-requested) choice to filter it out alongside the 16 unmapped keywords --
correctly distinguishing it from the style/color removals: free-text/distance-based
selection is a real, open "not built yet" gap (NGL's grammar is plausibly
translatable to MolQL later), not a structural absence like the removed style/color
options, so the entry point should stay visible even though picking it still
silently no-ops today (already covered by `setSelectionRepresentation`'s existing
try/catch, which never reaches the fixed function above for an unrecognized
selection string -- `getKeywordSelection` throws first). `MAPPED_MOLSTAR_SELECTIONS`
in `DynamicRepresentation.vue` now includes `'custom'`.

**Files (extended)**:
1. `src/modules/molstar/useSelections.js`: `createComponentFromSelection` pre-checks
   emptiness via `QueryContext`/`StructureSelection.isEmpty` before calling
   `plugin.builders.structure.tryCreateComponentFromSelection`; new imports from
   `molstar/lib/mol-model/structure`.
2. `src/components/controls/DynamicRepresentation.vue`: `MAPPED_MOLSTAR_SELECTIONS`
   now includes `'custom'`.

**Verified (again)**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass. Manually
re-confirming that an empty-match keyword now warns without breaking the
representation, and that "Custom" is selectable again, remains for the user.

**Explicitly deferred**: the other 16 unmapped keywords (no standalone
`StructureSelectionQueries` match, same as Phase 3 found); free-text/distance-based
custom selection (needs NGL-grammar parsing or a structured chain/residue UI that
doesn't exist today -- real, separate work, though now explicitly kept visible in the
UI as a placeholder for it); clone/remove (still 7c-iii-a's own deferred item,
unrelated to selections specifically).

### 7c-iii-c (done, this pass)

**Goal**: wire `DynamicRepresentation.vue`'s clone and remove buttons through the
seam -- the last of its editing controls left deferred since 7c-iii-a.

**Real complication found while scoping: clone/remove don't go through
`representations/useRepresentations.js` at all.** `DynamicRepresentation.vue` calls
`commonRepresentations.js`'s own `cloneRepresentation`/`deleteRepresentation`
directly -- a separate module, general-purpose across representations, measurements,
labels, and captions, not just this one seam's own narrow scope. Rather than turning
the whole module backend-aware (far more than clone/remove need), only these two
functions gained a Molstar branch, mirroring the exact same dev-flag pattern.
Couldn't reuse `representations/useRepresentations.js`'s own `getMolstarModules()`
lazy loader, either -- that module already imports `commonRepresentations.js` (for
`cloneListOfRepresentations`/`cloneRepresentation`/`cloneListOfMeasurements`), so
importing anything back from it here would be a direct two-file cycle (same category
of constraint that made `resolveMolstarType` its own export back in Phase 2). A
second, small, independent lazy loader was duplicated here instead.

**Clone design**: reconstructs from the *persisted* props exactly like NGL's own path
does (`style`/`props.sele`/`props.radius`/`props.opacity`/`props.color`/`props.visible`,
the same shape `cloneCurrentRepresentation` already builds) rather than copying the
source's *live* params the way `drawRepresentation.js`'s own Phase-7c-ii-e clone
does -- deliberately different from that debug-harness-only helper, and reuses
already-built pieces instead of a new code path: `resolveMolstarType`/
`getKeywordSelection`/`createComponentFromSelection`/`drawNewRepresentation` (create,
attached to its own new selection component, same 7c-iii-b design) then
`setRepresentationOpacity`/`setRepresentationRadius`/`setRepresentationVisibility`
(apply the rest). Persisted and live state are already kept in sync by every other
seam function, so either clone strategy would produce the same visual result in
practice -- reconstruct-from-persisted just needed less new plumbing here (no source
ref to thread through, no separate colorTheme/sizeTheme reads). `props.sele` is
resolved through `getKeywordSelection` exactly like `setSelectionRepresentation`
already does -- an unmapped/custom selection warns and aborts the whole clone rather
than silently attaching to the whole structure (a real, surprising, silent change
from what was actually being cloned, not an acceptable fallback). `props.opacity` is
already Molstar's own 0-1 `alpha` scale, no rescaling needed; `props.radius` is
already on NGL's own `/10` scale from this shared function's own prop shape, so its
pre-`/10` raw value (`* 10`) is re-derived to feed 7c-iii-a's same
biomovies-default-normalization ratio (duplicated as one line, since importing that
helper directly would hit the cycle above).

**Remove design**: deletes the representation's own *wrapping* selection component
(7c-iii-b -- every representation reachable through the real seam has one, keyed by
its own id) rather than just the representation node -- confirmed via
`plugin.state.data.cells.get(ref)?.transform?.parent` that the parent ref is
reachable directly off the cell's own transform (same accessor `drawRepresentation.
js`'s own clone helper already reads `.transform.params`/`.transformer` from).
Deleting the parent cascades to the child representation too (the same state-tree
mechanism behind 7c-iii-b's own destructive-empty-selection bug, here used
deliberately instead of fought), removing both in one call with no orphaned, empty
selection-component node left behind. Falls back to deleting the representation ref
directly if the parent can't be resolved.

**Files**:
1. `src/modules/representations/commonRepresentations.js`: new lazy
   `getMolstarModules()` loader (independent from
   `representations/useRepresentations.js`'s own, see the cycle note above);
   `cloneRepresentation`/`deleteRepresentation` gain `useMolstarBackend.value`
   branches as described.

**Verified**: lint clean; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify --deep --strict` both pass. Manually exercising clone
(confirming the clone's color/radius/opacity match the source, and that changing the
clone afterward doesn't affect the original) and remove (confirming it actually
disappears, and that the "can't remove the last representation" guard still applies
-- clone-then-remove is the only way to reach remove at all today, since the
bootstrap clip starts with exactly one representation) against the dev flag in
`electron:serve` remains for the user.

**Explicitly deferred**: everything else `commonRepresentations.js` covers
(measurements, labels, captions, clip-level clone/remove via `cloneListOfRepresentations`/
`cloneAllMeasurements`/`cloneAllLabels`/`deleteAllRepresentations`/`deleteAllLabels`)
stays 100% NGL-only, unrelated to this checkpoint's own narrow scope and each its own
future phase's job (7c-iii's own representation-editing seam is now feature-complete
for what `DynamicRepresentation.vue` needs; measurements/labels are Phase 7e).

### 7c-iii-d (done, this pass)

**Goal**: found while scoping what's left of 7c-iii before moving on -- `Controls.vue`
has its own "add a new representation to the current clip" button
(`createNewRepresentation`), a separate creation path never touched by 7c-iii-a/b/c
(which only wired `DynamicRepresentation.vue`'s own editing/cloning controls). It
called `ngl/drawRepresentation.js`'s `drawNewRepresentation` directly -- under the
Molstar backend it would have silently done nothing useful (no Molstar equivalent
wired at all).

**Design: reuse, not a new branch.** `createNewRepresentation`'s own call shape --
reconstruct a representation from freshly-persisted props (`sele`/`radius`/`opacity`/
`visible`/`color`) -- is exactly the same shape `commonRepresentations.js`'s
`cloneRepresentation(stage, repname, style, props)` already handles for both backends
(7c-iii-c). Routed through that directly instead of duplicating a second Molstar
branch in `Controls.vue` itself -- the smallest possible fix, and the reason this
checkpoint has almost no new logic of its own.

**The one thing that did need repeating, not just reusing**: `globals.representations.
initRepresentation.style` ('licorice', no confirmed Molstar mapping) needed the same
substitution 7c-i-a's bootstrap already applies, and for the same reason 7c-iii-a's
third round found for that bootstrap -- the freshly-persisted entry's own `style`/
`radius` also needed patching to the real ball+stick values via
`updateRepresentationListProp`, otherwise this newly-added representation's own
dropdown would show "Licorice" for something actually rendering as ball-and-stick,
same latent bug, just on every representation added through this second path instead
of only the one bootstrap representation. Overrides `props.radius` to ball+stick's
own default directly (not derived proportionally from licorice's own default),
matching the bootstrap's own precedent of using the substitute type's own natural
default rather than scaling from the type being substituted away.

**Files**:
1. `src/components/controls/Controls.vue`: `createNewRepresentation` now calls
   `commonRepresentations()`'s `cloneRepresentation` instead of importing/calling
   `ngl/drawRepresentation.js`'s `drawNewRepresentation` directly; substitutes
   `ball+stick` for `licorice` and patches the persisted entry when
   `useMolstarBackend.value` is true, mirroring 7c-i-a's/7c-iii-a's own precedent.

**Verified**: lint clean; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify --deep --strict` both pass. Manually exercising the "add
new representation" button against the dev flag in `electron:serve` (confirming the
new representation renders as ball+stick, its dropdown shows "Ball and stick" not
"Licorice", and its opacity/radius/color/style/selection/clone/remove all work the
same as the bootstrap representation's own controls already do) remains for the
user.

**Explicitly deferred**: nothing new -- this closes the last representation-*creation*
gap in the real UI; the same deferred list from 7c-iii-a/b/c (custom/distance-based
selection, measurements/labels, camera-centering) still applies unchanged. This marks
7c-iii as feature-complete for `DynamicRepresentation.vue`/`Controls.vue`'s
representation-editing surface.

## Phase 7d (done, this pass)

**Goal**: real custom/distance-based selection through the seam -- the two items
7c-iii-b/c deferred from the roadmap's original one-liner for this phase.

**Design decided with the user before starting**: NGL's full custom-selection
grammar (ranges, atom names, insertion codes, boolean AND/OR/NOT combinators) is a
real grammar-to-MolQL compiler, multi-session-sized on its own -- not attempted this
pass. Scoped down to the common case instead: a residue number/range with an
optional chain (`'15'`, `'15:A'`, `'10-20'`, `'10-20:A'`, `':A'`). Anything outside
that subset throws a clear "not supported yet" error naming the accepted syntax
(same discipline as `getKeywordSelection`'s own unmapped-keyword error) rather than
guessing or silently misinterpreting it.

**Distance-based selection turned out to be the easy, well-defined half, once
Molstar's own idiom for it was found** -- not derived by guesswork.
`structure-selection-query.js`'s own built-in `surroundings`/`surroundingAtoms`
queries use exactly the composition needed: `exceptBy({0: includeSurroundings({0:
query, radius, 'as-whole-residues'}), by: query})` -- "surroundings" (radius-based
proximity, confirmed by reading its runtime in `mol-model/structure/query/queries/
modifiers.js` that each seed atom is trivially within radius of itself, which is
exactly why the `exceptBy` subtraction is needed at all) minus the seed selection
itself, matching `ngl/useStage.js`'s own `distanceBasedSelection` (surroundings-set
minus original, optionally expanded to whole residues) property-for-property. Also
settled a question this pass initially worried about -- whether whole-residue
expansion should happen before or after subtracting the seed -- by finding Molstar's
own canonical answer instead of picking one: their own built-in query puts
`'as-whole-residues'` *inside* `includeSurroundings`, not as a separate step
afterward, so that's the real intended ordering, not a workaround.

**A real, narrower "can't return a string" difference found while wiring the two
custom-selection UI paths (plain text vs. distance-based) through the same
function**: NGL's own `distanceBasedSelection` computes the pocket eagerly against
the live NGL atom set and hands back a plain NGL-syntax selection *string*, which
then flows into `setSelectionRepresentation` exactly like a keyword or plain custom
string would. Molstar has nothing equivalent to hand back the same way -- the pocket
has to be computed as a live MolQL query against the actual structure, which only
`setSelectionRepresentation`'s own Molstar branch has the plugin/structure access to
do. Fixed by having `DynamicRepresentation.vue`'s `getDistBasedSel()` return a plain
`{distBased: true, base, distance, wholeRes}` descriptor instead of a string when the
Molstar backend is active -- `setSelectionRepresentation` resolves `base` through the
same keyword-or-custom-parse fallback as any other selection, then wraps it with the
new `createDistanceBasedSelection`.

**Known, deliberately accepted narrow gap, not fixed this pass**: `distSelection`
(the persisted property several call sites write the computed pocket into) is
normally a plain NGL selection string; under the Molstar backend it's now that same
plain object instead, a real shape divergence in persisted data. Not fixed because
real project save/load under the Molstar dev flag isn't wired at all yet (no phase
has touched it) -- this is no worse than the status quo for that already-known gap,
and persisting a Molstar-only compact descriptor isn't meaningfully more "wrong" than
persisting an NGL-syntax string neither backend could cross-read anyway. Worth
revisiting once real project save/load under the Molstar backend becomes a real
target (7h-adjacent).

**Files**:
1. `src/modules/molstar/useSelections.js`: `createAtomGroupSelection` gains an
   optional `residueRange` (`[min, max]`, via `MS.core.rel.inRange`) alongside the
   existing exact `residue` match; new `parseCustomSelection(text)` (the range+chain
   regex parser) and `createDistanceBasedSelection(baseQuery, radius, wholeRes)`
   (the `exceptBy`/`includeSurroundings` composition above).
2. `src/modules/representations/useRepresentations.js`: new local
   `resolveMolstarSelectionQuery(m, text)` helper (keyword table first, custom-parse
   fallback); `setSelectionRepresentation`'s Molstar branch now handles both a plain
   string and a `{distBased, base, distance, wholeRes}` descriptor.
3. `src/components/controls/DynamicRepresentation.vue`: `getDistBasedSel()` returns
   the descriptor object instead of computing/stringifying an NGL atom set when the
   Molstar backend is active.

**Verified**: lint clean; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `--verify --deep --strict` both pass. Manually exercising a plain
range/chain custom selection (e.g. `"10-20:A"`), an out-of-scope custom string
(confirming a clear console warning, not a crash, and that the representation
survives untouched -- same discipline 7c-iii-b's empty-selection fix established),
and the distance-based slider/toggle against the dev flag in `electron:serve` remains
for the user.

**A real bug found by the user's own manual testing, root-caused and fixed same
pass**: the distance slider worked fine when clicked (a single discrete jump) but
broke when dragged -- first a "matched 0 atoms" warning (an intermediate low-distance
tick genuinely selecting nothing, not itself a bug), then a raw `Node '...' is not
present in the tree` error, after which the representation stopped responding to
anything. Root cause: dragging fires a burst of `setSelectionRepresentation` calls in
rapid succession (one per slider tick), each independently building and committing
its own selection-component update against the same key. Molstar's own
`state.updateTree()` does serialize the actual tree mutations internally
(`mol-state/state.js`'s own `AsyncQueue`), but that doesn't make a *burst* of
independently-built updates against the same node safe on its own -- confirmed
`tryCreateComponent`'s own delete-on-empty path (the same mechanism behind 7c-iii-b's
earlier destructive-empty-selection bug) is still reachable inside a fast enough
burst, and once one tick's build ends up targeting a ref an earlier tick's own commit
already invalidated, every later tick's build fails the same way. Rather than trying
to make every individual tick provably safe against every other, debounced
`setSelectionRepresentation` per representation id (`globals.timeOutHistory`, the
same 500ms constant already used for this codebase's own "wait for the user to stop"
history-push debouncing elsewhere) so only the *last* value in a burst ever reaches
Molstar -- at most one `createComponentFromSelection` call per representation is ever
in flight at a time, by construction, regardless of the exact internal mechanism.
Scoped to this one function only (not opacity/radius/color/type/visibility, which
are all plain in-place `.update()` calls with no delete/recreate path -- selection
changes are the one operation that can make a ref disappear out from under a later
call).

**Files (extended)**: `src/modules/representations/useRepresentations.js`:
`setSelectionRepresentation`'s Molstar branch now debounces per `repname` via a new
module-level `selectionUpdateTimers` map.

**Verified (again)**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass. Manually
re-confirming that dragging the distance slider no longer breaks the representation
remains for the user.

**Explicitly deferred**: full NGL-grammar parsing (atom names, insertion codes,
boolean combinators) -- a real, separate, much larger undertaking, decided with the
user up front rather than discovered as a surprise; the `distSelection` persisted-
shape divergence noted above; everything else already deferred from 7c-iii
(measurements/labels, camera-centering, clip-level clone/remove).

## Phase 7e (scoped this pass; checkpointed, in progress)

**Goal, per the roadmap's own one-liner**: measurements/labels UI cutover
(`ModalMeasurements.vue`/`DistancesList.vue`/`AnglesList.vue`/`ModalLabels.vue`/
`LabelsList.vue`) + real click-modifier rewiring in `Viewport.vue`.

**Research finding: less greenfield than 7c was.** A dedicated research pass (2
Explore agents, measurements/labels UI + click-modifier wiring) found the storage
layer is already backend-agnostic -- `structureStorage.js`'s `getMeasurements`/
`getLabels` are pure data-derivation, untouched by any backend concern, matching what
7b already established for representations. And the Molstar-side rendering primitives
already exist and work: `src/modules/molstar/useMeasurements.js` has real
`createDistance`/`createAngle`/`createLabel`/`removeMeasurement` on top of
`plugin.managers.structure.measurement`, exercised today by `MolstarViewport.vue`'s
Phase 4 debug harness (`window.__molstarPhase2`). What's actually missing is exactly
the two things the roadmap's one-liner names: (1) an edit-time seam -- today
`useMeasurementEditor.js` (shared by `DistancesList.vue`/`AnglesList.vue`) and
`LabelsList.vue`'s own inline mutators call NGL's `.setParameters()`/DOM-annotation
APIs directly, no Molstar branch, same shape gap 7c found in
`representations/useRepresentations.js` before 7c-iii built the seam; (2) real
click-driven creation wired into the live `Viewport.vue` -- the Phase 4 harness's own
comment (`MolstarViewport.vue:237-239`) is explicit that this was deliberately left
for 7e, not attempted early.

**Design decided with the user before starting: keep NGL's "all three gestures always
live, no mode switch" UX, not an explicit mode toggle.** The real constraint driving
this choice: Molstar's own default click bindings
(`node_modules/molstar/lib/mol-plugin/behavior/dynamic/representation.js`,
`DefaultFocusLociBindings`) reserve exact-match plain-click (`clickFocus`), exact
ctrl/cmd-click (`clickFocusAdd`), and exact shift-click (`clickFocusExtend`) for
Molstar's own residue-focus/zoom behavior -- confirmed by reading `Binding.match`'s
actual implementation (`ModifiersKeys.areEqual`, `mol-util/input/input-observer.js`),
not just empirically (the Phase 4 comment's "shift+click highlighted the whole
residue" observation). Two ways to route around that were considered: (a) toggle
`plugin.selectionMode = true` while a picking mode is active -- Molstar's
select-mode focus bindings are empty by default, so this frees every modifier key,
but requires an explicit mode-toggle UI (repurposing the existing
`tools/Measurements.vue`/`tools/Label.vue`/`CenterAtom.vue` toolbar buttons as
mutually-exclusive modes) -- a real UX change from NGL's simultaneous-gesture model;
(b) stack every gesture onto `alt`, which `areEqual`'s full-equality check proves is
*never* matched by any of the three reserved bindings regardless of what other
modifiers ride along with it (an `alt:true` click can never equal
`M.create({})`/`M.create({control:true})`/`M.create({shift:true})`, each of which
requires `alt:false`) -- meaning `alt` combined with any other modifier is just as
free as `alt` alone, not only the single alt-only chord the Phase 4 comment tested.
The user chose (b): preserve NGL's exact UX, no mode state.

**Resulting concrete chord mapping** (button axis x modifier axis, both read via
Molstar's own `ButtonsType`/`Binding`/`Binding.match` utilities rather than ad hoc
`e.modifiers?.alt` checks, so the new bindings are declared the same way Molstar
declares its own and get a free description string for tooltips/instructional text):
- **alt + left-click**: distance pick (2-atom buffer) -- replaces NGL's plain
  left-click, which is unavailable (reserved). When `flags.selectingAtom` is true,
  this chord instead triggers center-on-atom, exactly mirroring NGL's existing
  override logic in `Viewport.vue:133-136` (same chord, same if/else, just
  alt-qualified) rather than inventing a second chord for it.
- **alt + right-click**: angle pick (3-atom buffer) -- substitutes `alt` for NGL's
  now-reserved `ctrl`, keeping the right-button association NGL already uses for
  this gesture.
- **alt + shift + left-click**: label pick (1-atom) -- NGL used plain `alt+left` for
  this, now unavailable since `alt+left` is claimed by distance above; `shift` added
  to disambiguate, still unreserved per the `alt` proof above.

`DistancesList.vue`/`AnglesList.vue`/`LabelsList.vue`'s own instructional text (which
currently tells the user the *NGL* chords) needs updating to match, when this ships
for the Molstar backend.

**Draft checkpoint breakdown** (order chosen so the lower-risk, precedent-matching
work lands first; not yet started):
- **7e-i**: backend-resolution seam for measurement editing (size/color/remove) in
  `useMeasurementEditor.js`, mirroring 7c-iii-b/c's seam shape exactly (NGL default,
  Molstar only behind the existing dev-route flag).
- **7e-ii**: same seam for label editing (text/size/color/background/
  transparency/remove) in `LabelsList.vue`'s inline mutators + `useLabels.js`. Real
  wrinkle to resolve during this checkpoint, not before: NGL labels are a raw DOM
  overlay (`component.addAnnotation`, hand-styled `innerHTML`) while Molstar labels
  are a real 3D `Label3D` state-tree representation -- prop-for-prop parity
  (`background`/`opaque`/`size` in particular) isn't guaranteed to be a 1:1 mapping
  and needs checking against Molstar's actual `Label3D` params, not assumed.
- **7e-iii**: the click-modifier creation wiring above, in the real `Viewport.vue`
  (not just the dev-only harness) -- the three `Binding`-declared chords, plus
  `selectingAtom`'s override on the alt+left chord.
- **7e-iv**: the transition-crossfade bug for distance/angle labels (see 7b-iii-b's
  write-up above) -- legitimately in 7e's scope per the roadmap's own phase split,
  now unblocked since real distance/angle rendering on Molstar exists to fix it
  against.

### 7e-i (done, this pass)

**Goal**: the backend-resolution seam for measurement editing (size/color/remove) in
`useMeasurementEditor.js` (shared by `DistancesList.vue`/`AnglesList.vue`), mirroring
7c-iii-b/c's seam shape for representations.

**Real ordering wrinkle found while starting, not a surprise by the time it was hit**:
7c-iii's own edit checkpoints could be manually verified immediately because 7c-i-a's
bootstrap representation already existed on the Molstar side to edit. No equivalent
exists for measurements/labels -- nothing creates a persisted distance/angle/label
through Molstar yet (that's 7e-iii's job). So this checkpoint's Molstar branch is
additive/code-verified only this pass, same posture 7c-ii-a's own registry-only
checkpoint took ("no behavior change to verify manually beyond a quick sanity check")
-- real end-to-end manual verification (does dragging the size slider on an actual
Molstar-rendered distance really resize it) waits for 7e-iii to give it something
real to point at.

**Real params-shape research done before writing any code**: confirmed by reading
`node_modules/molstar/lib/mol-repr/shape/loci/{distance,angle,label}.js` that all
three widen the same `LociLabelTextParams` (`common.js`) -- `textSize`/`textColor`/
`backgroundColor`/`borderColor`/`customText` -- so one flat prop-name mapping
(`labelSize`->`textSize`, `labelBackgroundColor`->`backgroundColor`,
`labelBorderColor`->`borderColor`, `color`->`textColor`) covers distances, angles,
and (once 7e-ii lands) labels alike, not three separate mappings. Confirmed via
`useRepresentations.js`'s own prior finding (Phase 7c-ii-a/7c-iii-a) that a
measurement's transform has a FLAT params object (no nested `type.params`), so a
plain `Object.assign` onto the update draft is enough -- no per-field setter needed,
unlike `setRepresentationColor`/`Opacity`/`Radius`'s dedicated, narrower functions.

**Design choice: reuse the existing shared `molstar/useEntityRefs.js` map, not a new
one.** Confirmed by reading `ngl/useEntityRefs.js`'s own comment that NGL already
uses one shared map across every entity kind ("a Representation for clips/
transitions/distances/angles, an Annotation for labels") -- Molstar's own equivalent
should follow the same shape rather than fragmenting into a per-entity-kind registry.
`molstar/useMeasurements.js`'s `createDistance`/`createAngle`/`createLabel` each gained
an optional trailing `id` param that self-registers into it, mirroring
`drawRepresentation.js`'s own `drawNewRepresentation` precedent exactly (defaulted
last/null so the existing Phase 4 debug-harness call sites are unaffected).

**Files**:
1. `src/modules/molstar/useMeasurements.js`: `createDistance`/`createAngle`/
   `createLabel` gained an optional `id` param (self-registers via
   `useEntityRefs().registerRef`); new `updateMeasurement(plugin, ref, props)` (the
   flat `Object.assign`-onto-draft update); new exported `translateMeasurementProps`
   (the NGL-prop-name -> Molstar-prop-name + hex-string -> packed-`Color` mapping).
2. `src/modules/utils/useMeasurementEditor.js`: new lazy `getMolstarModules()`
   loader (same lazy-dynamic-import discipline as `commonRepresentations.js`'s own,
   for the same reason -- this composable is imported unconditionally by the
   always-mounted `DistancesList.vue`/`AnglesList.vue`); `changeSize`/
   `changeBackground`/`removeMeasurement` each branch on `useMolstarBackend` --
   storage writes (`updateDistance`/`checkTransAndModifyDist`/`checkTransAndDelDist`/
   `removeMeasurementFromClip`) always run regardless of backend (kept
   backend-agnostic, matching structureStorage.js's own existing posture), only the
   live-view propagation branches; the Molstar branch warns and no-ops (not throws)
   when `getMolstarRef(id)` finds nothing registered yet, same discipline as every
   other "surface a clear error instead of a confusing downstream failure" precedent
   in this migration.

**Deliberately not done, and not a regression**: mirroring an edit into a Molstar
transition clone -- `propagateToClone`'s NGL-specific mirroring has no Molstar
equivalent because no Molstar clip/transition system exists yet at all (`checkTrans-
AndModifyDist`/`checkTransAndDelDist` are still called under the Molstar branch too,
since they're pure storage bookkeeping, backend-agnostic already -- only the
live-stage mirroring step is skipped). Matches 7c-iii's own already-deferred
"clip-level clone/remove" gap, not a new one.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js` errors);
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`--verify --deep --strict` both pass. No manual UI verification attempted this pass,
per the ordering wrinkle above -- there is nothing real for the Molstar branch to
edit yet (no click-driven creation exists before 7e-iii), so this checkpoint's own
correctness rests on the params-shape research above plus code review, the same
honest posture 7c-ii-a's own purely-additive checkpoint took.

### 7e-ii (done, this pass)

**Goal**: the same backend-resolution seam as 7e-i, for label editing (text/size/
color/background/transparency/remove) in `LabelsList.vue`'s inline mutators.

**Real research finding, not assumed from 7e-i**: confirmed by reading
`node_modules/molstar/lib/mol-repr/shape/loci/label.js` that `LabelParams` widens
`...TextParams` (`distance.js`'s own alias for the same `LociLabelTextParams`
distance/angle already use) -- so labels land on the exact same flat
`textSize`/`textColor`/`backgroundColor`/`borderColor`/`customText` target
7e-i's `updateMeasurement` already knows how to apply. No new Molstar-side setter
needed, only a second, separate prop-name map (`LABEL_PROP_MAP`) -- NGL's *label*
props (`text`/`color`/`background`/`size`/`opaque`, from `useLabels.js`) use
different source names than NGL's *measurement* props (`labelSize`/
`labelBackgroundColor`/...), even though both target the same Molstar param names.

**A real, unresolved gap surfaced while writing the size mapping, not glossed
over**: NGL's label `size` is a screen-space CSS font-size in pixels (10-40,
constant on screen at any zoom -- it's a literal DOM overlay,
`elm.style.fontSize`), while Molstar's `textSize` is world-space 3D text geometry
(0.1-10, confirmed in `mol-repr/shape/loci/common.js` -- it scales with zoom like
any other 3D object, not a DOM element pinned to the viewport). No scale factor
makes those truly equivalent -- `translateLabelProps` maps NGL's own default (20)
onto Molstar's own default (0.5) proportionally as a starting point only, clamped
to Molstar's valid range, explicitly flagged in-code as needing real recalibration
by eye once 7e-iii makes an actual Molstar label visible to compare against. Not
attempted to "solve" further this pass -- there is no way to validate any specific
number without a live render, and guessing precision here would be worse than
being honest that it's a placeholder.

**Real semantic quirk confirmed by reading `useLabels.js`, not assumed from the
field's name**: NGL's `opaque` doesn't mean "fully opaque" -- `true` renders a
0.5-alpha translucent background box, `false` renders none at all (alpha 0).
`translateLabelProps` mirrors this exactly (`backgroundOpacity: opaque ? 0.5 : 0`)
rather than "fixing" the naming or reinterpreting it as a literal 0/1 toggle.

**Design choice: no new shared composable, unlike 7e-i.** `useMeasurementEditor.js`
exists as a module because two different `.vue` files (`DistancesList.vue`/
`AnglesList.vue`) already shared it before this migration touched it. Labels have
only ever had one consumer (`LabelsList.vue`), so the seam (the lazy
`getMolstarModules()` loader + a local `applyMolstarLabelProps` helper) is added
directly inside that file's own `setup()`, matching the codebase's own existing
choice not to extract a module until a second consumer actually exists.

**Files**:
1. `src/modules/molstar/useMeasurements.js`: new exported `translateLabelProps`
   (`LABEL_PROP_MAP` + the flagged-provisional size scale + the `opaque` ->
   `backgroundOpacity` mapping above) -- `updateMeasurement`/`removeMeasurement`
   from 7e-i are reused as-is, no changes needed.
2. `src/components/representation/modals/labels/LabelsList.vue`: new lazy
   `getMolstarModules()` loader (module scope, same lazy-dynamic-import discipline
   as 7e-i); new `applyMolstarLabelProps(id)` (re-reads the label's full current
   props from storage and pushes the whole translated set in one call, mirroring
   `updateLabelProperty`'s own "always re-render from current storage state"
   semantics rather than a per-field partial update); `changeText`/`changeSize`/
   `changeColor`/`changeBackground`/`changeTransparency`/`removeLabel` each branch
   on `useMolstarBackend` -- storage writes (`updateStorageLabel`/
   `checkTransAndModifyLbl`/`removeStorageLabel`/`checkTransAndDelLbl`) always run
   regardless of backend, matching 7e-i's own posture.

**Deliberately not done, and not a regression**: transition-clone mirroring under
Molstar (same already-logged gap as 7e-i -- no Molstar clip/transition system
exists yet).

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js` errors);
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`--verify --deep --strict` both pass. No manual UI verification attempted this
pass, same reason as 7e-i -- nothing real exists yet for the Molstar branch to
edit before 7e-iii wires real click-driven creation, including a real answer for
the size-scale placeholder above.

### 7e-iii (done, this pass)

**Goal**: real click-modifier creation wiring in the live Molstar viewport
(`MolstarViewport.vue`) -- the distance/angle/label/center-on-atom gestures the
scoping section above designed, replacing the Phase 4 debug harness's own
alt-only pick buffer.

**Real research done before writing the chord-matching code, not assumed from the
scoping pass's own reasoning**: confirmed button identity (left vs right) survives
intact from a real DOM `MouseEvent` through to `plugin.behaviors.interaction.click`
-- traced `getButton(event)` (`mol-util/input/input-observer.js`, `event.button`
0/2 -> `ButtonsType.Flag.Primary`/`Secondary`) through `onMouseUp` ->
`Canvas3dInteractionHelper.click()` -> `PluginContext`'s own forwarding
(`context.js:156`, `canvas3d.interaction.click.subscribe(e =>
this.behaviors.interaction.click.next(e))`) -- nothing along that path
re-synthesizes `button`, so a real right-click really does arrive as `Secondary`,
not something that needed re-deriving from raw event flags by hand. Also confirmed
Molstar's `DefaultInputObserverProps.noContextMenu: true` already suppresses the
native OS context menu on right-click globally, so the angle gesture's right-click
needed no new `preventDefault` wiring of its own.

**Declared the three chords via Molstar's own `Binding`/`Trigger`/`Binding.match`
utilities** (the same ones `FocusLoci` itself uses to match its own default
bindings), not ad hoc `e.modifiers?.alt` checks -- matches on `button` (singular,
confirmed by reading `FocusLoci`'s own subscription callback signature, not
`buttons`) the same principled way Molstar matches its own defaults, and each
binding is mutually exclusive by construction (`ModifiersKeys.areEqual`'s exact-match
semantics mean the label chord's extra `shift:true` can never also satisfy the
distance chord), so match order in the dispatcher doesn't matter.

**A real "storage expects NGL-shaped data" wrinkle, surfaced and resolved the same
way Phase 7d already accepted it, not newly discovered as a blocker**: `getMeasurements()`/
`addNewDistance()` (`structureStorage.js`) read/write `properties.atomPair`/
`atomTriple`/`labelSize`/`color` etc -- the literal NGL representation-props shape,
not a backend-neutral one. `buildDistanceProperties`/`buildAngleProperties`
(`molstar/mouseObserver.js`) reconstruct that same shape for storage-compatibility
only; nothing on the Molstar rendering side ever reads it back (Molstar resolves
everything through `molstar/useEntityRefs.js`'s ref map). The `sele`/`atomPair`
entries themselves are Molstar's own `lociLabel()` human-readable strings, not real
NGL selection syntax -- a real, deliberate format divergence in persisted data, the
same posture Phase 7d's own `distSelection` gap already accepted (not fixed because
real save/load under the Molstar backend isn't wired at all yet).

**Reused 7e-i/7e-ii's `translateMeasurementProps`/`translateLabelProps` for creation
too, not just editing**: `createDistance`/`createAngle`/`createLabel`
(`molstar/useMeasurements.js`) accept `options.labelParams`, spread directly onto
the transform's own flat params object (confirmed by reading
`StructureMeasurementManager.addDistance`/`addAngle`/`addLabel` in full) -- so the
same NGL-prop-name -> Molstar-prop-name translation 7e-i/7e-ii built for editing an
*existing* measurement's size/color also produces a valid creation-time params
object, with no separate creation-side mapping needed.

**Explicitly scoped out, matching the roadmap's own "click-modifier rewiring" vs.
Phase 7f split, not an oversight**: `checkMouseSignals`'s NGL-side hover-driven
legend updates and drag/scroll/dblclick-triggered keyframe-orientation saving are
neither click-modifier gestures nor built for this checkpoint -- the latter has no
real Molstar camera/keyframe system wired into the live editing UI yet (Phase 7f's
job). `selectAtom`'s Molstar version animates the camera via
`plugin.managers.camera.focusLoci` (the direct equivalent of NGL's
`component.autoView`) but does not save the resulting orientation into a keyframe,
for the same reason.

**Files**:
1. `src/modules/molstar/mouseObserver.js` (new): mirrors `ngl/mouseObserver.js`'s
   shape -- `getDistance`/`getAngle`/`addNewLabel`/`selectAtom`, each buffering
   picks the same way NGL's `atomPair`/`atomTriple` module state does; the three
   `Binding`-declared chords (`DISTANCE_BINDING`/`ANGLE_BINDING`/`LABEL_BINDING`);
   `bindClickPicking(plugin)`, the single-subscription dispatcher replacing NGL's
   three separate `stage.mouseControls.add()` calls.
2. `src/components/representation/MolstarViewport.vue`: `onMounted` now calls
   `bindClickPicking(stage)` instead of the Phase 4 debug harness's own alt-only
   buffer/subscription; `window.__molstarPhase2.addDistance`/`addAngle`/`addLabel`/
   `takeLastPicks` removed as superseded (the real gesture now does what those
   simulated by hand from DevTools) -- `removeMeasurement` and every
   representation-related debug entry are untouched.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js` errors);
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`--verify --deep --strict` both pass. Manually exercising all four gestures
(alt+left for distance, alt+right for angle, alt+shift+left for label, alt+left
with the CenterAtom.vue toggle active for center-on-atom) against the dev flag in
`electron:serve` -- and, now that real creation exists, re-confirming 7e-i/7e-ii's
own edit-time seams (size/color/text/background/transparency/remove) against an
actual Molstar-rendered measurement/label, including a real answer for 7e-ii's
label-size-scale placeholder -- remains for the user.

**Not yet done**: 7e-iv (the transition-crossfade bug fix) -- see the checkpoint
breakdown above.

**Four real bugs found by the user's own manual testing, root-caused and fixed same
pass**:

1. **Default sizes wrong**: distances/angles rendered too large (Molstar's own
   `textSize` scale is 0.1-10, and the original defaults just carried over NGL's own
   `labelSize` value of 5 unscaled -- never itself visually verified against
   Molstar's differently-proportioned text geometry); labels rendered too small.
   Retuned via the user's own eye against a real render, not recalculated from
   first principles: distance/angle `labelSize` default 5 -> 2; label `size` default
   20 -> 50, with its editable max raised 40 -> 80 to give headroom above the new
   default (`DistancesList`/`AnglesList`'s own editable bounds, 0-10, were left
   unchanged -- 2 already sits well inside that range).

2. **Distance/angle label border unreadable**: creating a measurement set
   `labelBorderColor` to the same value as the text/background color (`changeBackground`'s
   own long-standing NGL behavior, all three in lockstep), which on the Molstar side
   made the border blend into the text -- the exact opposite of a border's purpose.
   Root cause: `MEASUREMENT_PROP_MAP` (`molstar/useMeasurements.js`) mapped
   `labelBorderColor` -> `borderColor`, actively overriding Molstar's own built-in
   default (a fixed grey, confirmed in `mol-geo/geometry/text/text.js`) with
   whatever color the user picked. Labels never had this bug (`LABEL_PROP_MAP` never
   mapped a border color at all) -- confirmed via the user's own comparison that
   labels already showed a legible grey border "for free." Fixed by removing the
   `labelBorderColor` entry from `MEASUREMENT_PROP_MAP` entirely, so `borderColor`
   is simply never touched for distances/angles either, matching what labels already
   had.

3. **Label background never rendered at all**: `translateLabelProps` set
   `backgroundColor`/`backgroundOpacity` correctly but the background box never
   showed up regardless. Root cause, found by reading `Text.Params` in full
   (`mol-geo/geometry/text/text.js`): `background` is a *separate* boolean gate
   (`PD.Boolean(false)`, defaults off) independent of the color/opacity values --
   setting color/opacity alone was never enough to turn the box on at all. Fixed by
   also setting `out.background = !!props.opaque` in `translateLabelProps`, so
   NGL's own `opaque` toggle (already the UI's "should a background box show at
   all" control) now actually flips Molstar's real gate, not just its color.

4. **Atom-position display too verbose, needed `v-html` to render at all** (the
   `v-html` template fix itself was already made by the user, outside this pass --
   only the string-generation source needed a matching fix): `pickInfo`'s use of
   Molstar's own `lociLabel()` (`mol-theme/label.js`) produces a general-purpose UI
   label (residue/chain English names, `<small>`-tag-embedded formatting for
   multi-element selections), not a compact atom address -- far more information
   than NGL's own convention ever showed for this. Replaced with a new
   `compactLociLabel(loci)` that reads `StructureElement.Loci.getFirstLocation` +
   `StructureProperties.residue/chain/atom/unit`'s own `auth_*` accessors (the same
   PDB-file "author" ids NGL's own `pickingProxy.atom` fields already read) to build
   the exact same `resnum:chain.atomname/model` string
   `ngl/mouseObserver.js`'s own convention already uses -- not a new format
   invented for this, a match to what already exists.

**Files (extended)**:
1. `src/modules/molstar/useMeasurements.js`: `MEASUREMENT_PROP_MAP` drops the
   `labelBorderColor` entry (bug 2); `translateLabelProps` adds the `background`
   boolean-gate mapping alongside `backgroundOpacity` (bug 3).
2. `src/modules/molstar/mouseObserver.js`: `DEFAULT_DISTANCE_PROPS`/
   `DEFAULT_ANGLE_PROPS`/`DEFAULT_LABEL_PROPS` retuned (bug 1); `lociLabel` import
   replaced by the new `compactLociLabel` (bug 4).
3. `src/components/representation/modals/labels/LabelsList.vue`: label size
   `InputNumber`'s `:max` raised 40 -> 80 (bug 1).

**Verified (again)**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming all four fixes (default sizes, border legibility, label background
visibility, compact atom-position display) against a live re-test, and the still-
outstanding label-size-scale calibration beyond these two confirmed data points
(50/80), remains for the user.

**A fifth real bug found by the user's own manual testing, root-caused and fixed
same pass**: changing a distance/angle's color only ever changed its label text,
never the connecting line (distance) or vectors/arc/sector (angle) -- the actual
"distance"/"angle" geometry itself stayed a fixed default color regardless of what
the user picked. Root cause, found by re-reading NGL's own `createDistance`/
`createAngle` (`src/modules/structure/useMeasurements.js`) against what `MEASUREMENT_
PROP_MAP` had been doing: NGL's `color` prop is the LINE's color
(`component.addRepresentation("distance", {color: ap.color, ...})`) -- the label
TEXT itself is hardcoded white (`labelColor: 0xffffff`) and never driven by the
color picker at all. The Molstar-side translation had this backwards: `color` was
mapped to `textColor` (so the picker visibly changed the text, which happened to
look like it was "working," just for the wrong element), and nothing ever touched
the line/shape color at all. Fixed by mapping `color` to the correct LINE/shape
color param instead -- confirmed by reading each representation type's own Params
object rather than assuming a shared name: Distance exposes it as `linesColor`
(`mol-repr/shape/loci/distance.js`'s own `LineParams`), Angle exposes it as a
single shared `color` (`mol-repr/shape/loci/angle.js`'s own `SharedParams`, reused
by its vectors/arc/sector visuals alike) -- two different target names for the
same source field, not an oversight to unify. `textColor` is now left untouched
entirely (matching `labelColor`'s own always-white NGL behavior) -- Structure
MeasurementManager's own default state already initializes it to white
(`Color.fromRgb(255,255,255)`, confirmed in `measurement.js`), so there was nothing
to set there in the first place.

**Files (extended again)**:
1. `src/modules/molstar/useMeasurements.js`: `MEASUREMENT_PROP_MAP` drops the
   `color: 'textColor'` entry; new `LINE_COLOR_PARAM_BY_KIND` map;
   `translateMeasurementProps` gains a required `kind` (`'dist'|'angle'`) parameter
   used only to resolve `color`'s correct target field.
2. `src/modules/molstar/mouseObserver.js`: both `createDistanceEverywhere`/
   `createAngleEverywhere` now pass their own literal kind to
   `translateMeasurementProps`.
3. `src/modules/utils/useMeasurementEditor.js`: new `MEASUREMENT_KIND_BY_KEY`
   (mirrors `structureStorage.js`'s own `getMeasurements`'s `k === 'distances' ?
   'dist' : 'angle'` derivation) resolves `config.key` to the same kind string,
   threaded into `applyMolstarMeasurementProps`'s own `translateMeasurementProps`
   call.

**Verified (again)**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming that changing a distance/angle's color now updates the line/vectors
too, not just the label text, remains for the user.

**A sixth real bug, found by the user's own immediate follow-up testing of the
fifth fix**: the distance/angle label text rendered black, not white. Root cause:
the fifth fix's own reasoning that "leaving `textColor` untouched keeps Molstar's
already-white default" was itself wrong -- re-checked properly this time rather
than re-trusting the earlier trace: `addDistance`/`addAngle` seed `textColor` from
`this.state.options.textColor` (`StructureMeasurementParams.textColor`,
`measurement.js`), whose real default (`DefaultStructureMeasurementOptions =
PD.getDefaultValues(...)`) resolves to `MeasurementRepresentationCommonTextParams.
textColor`'s own default, `PD.Color(ColorNames.black)`
(`mol-repr/shape/loci/common.js`) -- black, not white. The earlier "white by
default" belief had conflated this with a completely unrelated feature: `Color.
fromRgb(255,255,255)` elsewhere in `measurement.js` belongs to the manager's own
numbered "Order" labels (a separate Label3D instance for sequencing multi-pick
measurements), not the default applied to `addDistance`/`addAngle`/`addLabel`.
Since Molstar's real default is black and NGL's own `labelColor: 0xffffff` is a
fixed, always-applied constant (never derived from the picked color), matching it
requires actually setting `textColor` unconditionally on every translate call, not
omitting it.

**Files (extended again)**: `src/modules/molstar/useMeasurements.js`:
`translateMeasurementProps` now always seeds its output with `textColor: WHITE` (a
new module-level `Color.fromRgb(255,255,255)` constant) before applying the rest
of the map, rather than never setting it at all.

**Verified (again)**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming the label text now renders white (matching NGL's own fixed
convention) regardless of the line/background color picked remains for the user.

**Design correction, not a bug -- the sixth fix's own "match NGL's fixed white"
premise was itself overridden by the user**: told directly, after confirming the
white-text fix worked, that the actually-wanted behavior for the Molstar backend
is both the line/vectors AND the label text following the same picked color --
not NGL's own split convention (line follows the picker, text hardcoded white)
carried over verbatim. `color` now maps to both `textColor` (unconditionally, any
time `color` is present) and the kind-specific line/shape param
(`LINE_COLOR_PARAM_BY_KIND`) in the same call, replacing the sixth fix's
hardcoded-white constant entirely.

**Files (extended again)**: `src/modules/molstar/useMeasurements.js`:
`translateMeasurementProps` drops the `WHITE` constant; `color`'s single packed
`Color` value is now written to both `textColor` and the line/shape param in one
pass.

**Verified (again)**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming that picking a color now recolors both the line/vectors and the
label text together remains for the user.

## Phase 7e-iv (done, this pass)

**Goal**: the transition-crossfade bug for distance/angle labels logged back in
Phase 7b-iii-b -- a pre-existing NGL bug, confirmed by the user then as not a
migration regression, deferred at the time to "when distance/angle rendering
moves to Molstar."

**Real finding that reframed this checkpoint's own scope, before writing anything**:
re-reading `ngl/transitionControls.js`'s `setRepresentationsOpacity` in full
showed this bug has nothing to do with Molstar at all, despite how the deferred
note read -- it's purely an NGL-side rendering bug in the function the real,
currently-shipping timeline already calls on every tick during a transition.
Molstar has no clip/transition system wired at all yet (the same gap 7e-i/ii/iii
each already logged for their own edit-time transition propagation), so there is
no Molstar-side equivalent of this function to fix in parallel -- this checkpoint
is a real, standalone NGL bug fix, not something that needed Molstar's own
measurement rendering to exist first (that earlier framing, in the Phase 7e
scoping section above, was itself imprecise).

**The actual bug, found by reading the function's own two branches side by
side**: representations (`o.kind === 'repr'`) and labels (the function's own
second loop) both crossfade smoothly, multiplying/interpolating a 0-1
`opacity[type]` value already computed per-tick by the timeline. Distance/angle
measurements (`o.kind !== 'repr'`) instead did `if(type == sector) item.setVisibility
(true); else item.setVisibility(false)` -- a hard on/off toggle keyed to whichever
half of the transition is currently deeper, not a fade. Fixed by replacing it with
`item.setParameters({ opacity: opacity[type] })`, mirroring the `repr` branch's own
pattern exactly, minus the `repr_opacity` multiplier (measurements have no
persisted per-item opacity field the way `repr` entries do) -- confirmed NGL's
`Representation` base class exposes a plain `opacity` parameter on every
representation type, distance/angle included, so no new capability was needed.

**Files**: `src/modules/ngl/transitionControls.js`: `setRepresentationsOpacity`'s
measurement branch now sets `opacity` continuously instead of toggling
`visible`.

**An unrelated real bug found while re-verifying lint for this checkpoint, fixed
alongside it**: the user's own most recent commit (`b27d9b1`, outside this
plan's own commits) added the same Mac/non-Mac "⌥/Alt" instructional-text feature
to `AnglesList.vue`/`DistancesList.vue` that `LabelsList.vue` already had, but
without `LabelsList.vue`'s own `const ipcRenderer = window.ipcRenderer` --
confirmed via `no-undef` lint errors on both files, and via grepping every other
`.vue` file in the app that touches `ipcRenderer` (all fourteen others declare it
from `window.ipcRenderer` first; none reference it bare) that this was a real
oversight, not an accepted bare-global pattern anywhere else in the codebase.
Fixed by adding the same one-line declaration to both files' `setup()`.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js`
errors); `npm run electron:build:mac` succeeds; `codesign --sign - --force --deep`
+ `--verify --deep --strict` both pass. Manually re-running a clip-to-clip
transition containing a distance/angle measurement, confirming it now fades in/out
smoothly instead of hard-cutting at the midpoint, remains for the user (real
project save/load and the timeline UI are both still NGL-only paths, so this is
exercisable in the real, currently-shipping app today, not gated behind the
Molstar dev flag).

This closes Phase 7e in full (7e-i through 7e-iv).

**Two more real bugs found by the user's own manual testing, root-caused and
fixed same pass (after 7e-iv, still within Phase 7e's own scope)**:

1. **Label size varied wildly by representation type** despite an identical
   `size` setting -- small under ball+stick/spacefill/surface, much bigger under
   backbone/cartoon/line. Root cause, found by reading `mol-repr/shape/loci/
   label.js`'s `buildText` in full: `LabelParams`'s own `scaleByRadius` defaults
   to `true`, multiplying the rendered size by the picked Loci's own bounding-
   sphere radius on top of `textSize` -- atom-level picking geometry
   (ball+stick/spacefill/surface) gives a tiny per-atom radius, while backbone/
   cartoon/line's coarser pickable geometry resolves a larger-radius Loci for the
   same click, so the *same* `textSize` rendered very differently depending on
   what was actually picked. NGL's own labels have no such radius-dependent
   sizing at all (`elm.style.fontSize` is a fixed CSS value regardless of what was
   clicked). Fixed by unconditionally setting `scaleByRadius: false` in
   `translateLabelProps`'s output, matching NGL's fixed-size convention rather
   than tuning per representation.

2. **A real crash in "line" representation when a click misses an atom**:
   `Uncaught TypeError: loci.elements is not iterable` inside `StructureElement.
   Loci.getFirstLocation`, called from `compactLociLabel`. Root cause: the click
   dispatcher's own guard only excluded `'empty-loci'`, not every non-atom Loci
   kind -- "line" has no clickable atom-sphere geometry (confirmed by reading
   NGL's own equivalent gap: it never renders individual atoms either), so an
   imprecise click resolves to a `'bond-loci'` instead (a different shape,
   `.bonds` not `.elements`), which `compactLociLabel`/`Loci.getFirstLocation`
   (built for element-loci specifically) isn't equipped to handle. Fixed by
   tightening the dispatcher's own guard to require `current.loci?.kind ===
   'element-loci'` exactly, mirroring NGL's own discipline of guarding every
   pick handler on `pickingProxy.atom` (silently no-op-ing on a bond/nothing
   pick) rather than trying to make every downstream consumer separately robust
   against every possible Loci kind. Warns (not throws) when a non-empty,
   non-atom pick is dismissed, so a genuinely imprecise click is distinguishable
   from a real error if it recurs.

**Files (extended)**:
1. `src/modules/molstar/useMeasurements.js`: `translateLabelProps` now always
   sets `scaleByRadius: false`.
2. `src/modules/molstar/mouseObserver.js`: `bindClickPicking`'s own guard
   tightened from excluding only `'empty-loci'` to requiring `'element-loci'`
   exactly, with a `console.warn` on any other non-empty kind.

**An unrelated real bug found while re-verifying lint for these two fixes, fixed
alongside them**: the user's own most recent commit (`b27d9b1`) added the same
Mac/non-Mac "⌥/Alt" instructional-text feature to `AnglesList.vue`/
`DistancesList.vue` that `LabelsList.vue` already had, but without
`LabelsList.vue`'s own `const ipcRenderer = window.ipcRenderer` -- confirmed via
`no-undef` lint errors on both files, and via grepping every other `.vue` file in
the app that touches `ipcRenderer` (all fourteen others declare it from
`window.ipcRenderer` first; none reference it bare) that this was a real
oversight, not an accepted bare-global pattern anywhere else in the codebase.
Fixed by adding the same one-line declaration to both files' `setup()`.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js`
errors); `npm run electron:build:mac` succeeds; `codesign --sign - --force --deep`
+ `--verify --deep --strict` both pass. Re-confirming label size now looks
consistent regardless of which representation was active when it was created, and
that clicking imprecisely on "line" (or any other representation with coarse
pickable geometry) now warns instead of crashing, remains for the user.

**Label size retuned again, same pass**: the `scaleByRadius:false` fix above
removed the per-representation amplification the earlier 50/80 default/max had
implicitly been tuned against, so the same default now looked small on its own,
confirmed by the user's own immediate follow-up testing. Retuned to 100/200 (same
`LABEL_SIZE_SCALE` ratio, only the NGL-facing input values) --
`DEFAULT_LABEL_PROPS.size` (`mouseObserver.js`) and `LabelsList.vue`'s size
`InputNumber` max.

## Phase 7f (scoped and checkpointed this pass)

**Goal, per the roadmap's own one-liner**: camera/recording pipeline cutover
(real HD/low-res export), using Phase 7a's converter.

**Research finding that reframed this phase's scope, before writing anything**:
a dedicated research pass (2 Explore agents -- the real NGL camera/recording
pipeline, and what Phases 5/7a already built on the Molstar side) found this
phase is *not* starting from scratch the way the roadmap's one-liner implies.
Already built and verified in isolation: real camera snapshot get/set against
Molstar's actual API (`useCamera.js`), real slerp-quality keyframe interpolation
faithfully ported from `structureStorage.js`'s own decompose/lerp+slerp/compose
approach (`useCameraMigration.js`), a working custom animation that drives it
through Molstar's real animation manager (`useCameraAnimation.js`), a frame
capture mechanism proven against Molstar's own screenshot helper
(`useRecorder.js`), and a complete, fixture-tested NGL-matrix-to-Molstar-snapshot
project migration covering all three real orientation storage locations
(`useProjectMigration.js`). None of it has a real call site anywhere in the app
yet -- it all exists only as pure functions proven in isolation or against a
dev-only debug harness.

**The real scoping fork found while planning the first checkpoint, not guessed
in advance**: NGL's own HD export has no separate "export camera math" at all --
`Timeline.vue`'s `record-hd` handler literally reuses the exact same live-
timeline-scrubbing interpolation path (`getFrameOrientation`/`setStageOrientation`)
frame-by-frame, just driven by `forceSetTime` instead of real-time playback (see
this phase's own research). Building the Molstar equivalent of that requires real
multi-clip timeline-driving to exist under the Molstar backend first (switching
clips, stepping through transitions) -- which isn't built at all yet;
`MolstarViewport.vue` only ever loads one structure, with no clip-switching
concept, and real project loading has no persisted-clip-id lookup on the Molstar
side either (per 7c-i-a's own already-logged gap). That work looks like it
belongs to Phase 7h/7i, not 7f.

**A second, separate wrinkle found while planning, also not guessed in
advance**: wiring Phase 7a's own `runMigrations`/`migrateCameraOrientations` into
the real, shared `checkVersion`/`background.js` load path is not safe to do now
regardless of the above -- `checkVersion` runs unconditionally for every project
load, NGL-backed or not, so converting every real project's camera orientations
to Molstar-snapshot shape today would break NGL's own `getFrameOrientation`
(which expects the raw-matrix shape) for every real user, immediately. This is
exactly why Phase 7a's own write-up (and 7b-iv's, independently) already deferred
this specific wiring to Phase 7i explicitly -- confirmed by re-reading both
sections rather than re-deciding it here.

**Design decided with the user before starting**: given both of the above, scope
7f down to only what's buildable and safe against what actually exists today --
(a) real keyframe-orientation *save* wiring under the Molstar backend (mirroring
NGL's own `saveOrientation`/`checkMouseSignals` drag/scroll/dblclick wiring), not
(b) real HD/low-res multi-clip export, and not (c) wiring the migration into the
real load path. (b)/(c) are deferred to a later checkpoint/phase once clip-
switching exists under the Molstar backend (7g/7h-adjacent) -- rejected
alternative: attempting a narrower "prove export end-to-end for one clip/
transition" slice now, which the user declined in favor of keeping 7f's own
scope honest and fully buildable today.

### 7f-i (done, this pass)

**Goal**: real keyframe-orientation save wiring in the live Molstar viewport --
the one piece of "camera... cutover" that's buildable today without clip-
switching or load-path changes, since it only needs a single loaded structure
(which `MolstarViewport.vue` already supports) and closes a gap 7e-iii's own
`selectAtom` explicitly deferred to "Phase 7f's job."

**Real API research done before writing any code**: Molstar's
`Canvas3dInteractionHelper` (already used for 7e-iii's own click wiring) only
exposes `hover`/`drag`/`click` -- no scroll-specific event, confirmed by
re-reading `interaction-events.js` in full. Rather than separately wiring `drag`
and hunting for a scroll-equivalent and a dblclick-equivalent (NGL's own three
separate signals: `dragged`/`scrolled`/`doubleClicked`), this subscribes to
`plugin.canvas3d.didDraw` (a real `BehaviorSubject` confirmed in
`mol-canvas3d/canvas3d.d.ts`, firing on every completed render regardless of
cause) debounced by the same `globals.timeOutHistory` constant already used
pervasively in this codebase for "wait for the user to stop" debouncing (7d's
own selection-slider fix, `useMeasurementEditor.js`'s history-push debouncing,
etc) -- catches every way the camera could actually change (drag-rotate,
drag-pan, scroll-zoom, pinch-zoom) uniformly, with no need to enumerate
Molstar's own gesture set one by one. Confirmed safe to debounce on a generic
"something rendered" signal rather than a discrete interaction-end event because
`saveOrientation`'s own `getKeyframe()` guard (see below) already no-ops
whenever nothing is selected, regardless of what triggered the render.

**Confirmed `structureStorage.js`'s `setKeyframeOrientation`/
`structureSettings.js`'s `getKeyframe` are already backend-agnostic** (pure data
functions, no NGL-specific calls, read in full before reusing) -- no seam or
branching needed at the storage layer, matching the same discipline every prior
Phase 7c/7d/7e checkpoint's own storage layer already established.

**Files**:
1. `src/modules/molstar/mouseObserver.js`: new `saveOrientation(plugin)` (mirrors
   `ngl/mouseObserver.js`'s own function -- writes `getCameraSnapshot(plugin)`
   into the current keyframe via `setKeyframeOrientation`, no-ops when
   `getKeyframe()` is falsy); new `bindOrientationSaving(plugin)` (the debounced
   `didDraw` subscription above); `selectAtom` now calls `saveOrientation`
   after its focus animation completes, mirroring NGL's own `selectAtom` (which
   calls `saveOrientation` and separately pushes its own `'center'` history
   entry right after) -- closes the gap that function's own comment previously
   deferred to "Phase 7f."
2. `src/components/representation/MolstarViewport.vue`: `onMounted` now also
   calls `bindOrientationSaving(stage)` alongside the existing
   `bindClickPicking(stage)`; `onBeforeUnmount` unsubscribes both.

**A real bug found by the user's own manual testing, root-caused and fixed same
pass -- correcting a wrong call this checkpoint's first draft made**: the first
draft persisted the raw Molstar `Camera.Snapshot` object directly into a
keyframe's `orientation` field, reasoning (wrongly) that this was "the same kind
of accepted persisted-shape divergence" as Phase 7d's `distSelection` or Phase
7e-iii's compact-atom-label. It isn't -- both of those are genuinely isolated to
Molstar-only consumption paths (a custom-selection descriptor and a display
string, neither read by anything NGL-side). Keyframe *orientation* is not
isolated: `Timeline.vue`'s own playback (`structureStorage.js`'s
`getFrameOrientation`/`decomposeMatrix4`) runs unconditionally for every
keyframe regardless of which viewport is currently active, so a Molstar-shaped
snapshot saved while the dev flag was on immediately broke real, currently-
shipping NGL playback for that keyframe -- confirmed by the user hitting
`Cannot read properties of undefined (reading 'reduce')` inside `arrayToMatrix`
on every frame of a transition touching that keyframe, then jumping straight
from the first frame to the last. Fixed by converting back through a new
`snapshotToMatrix` (`useCameraMigration.js`, the exact inverse of
`matrixToSnapshot`) before storing, so the keyframe always holds a genuine
`Matrix4` NGL's own playback can `decompose()` directly -- matching exactly what
NGL's own `saveOrientation` call sites already pass into
`setKeyframeOrientation`. Round-trip-verified with a real (non-identity)
rotation via a standalone Node script (not committed, same posture as Phase 7a's
own verification): `matrixToSnapshot` then `snapshotToMatrix` reproduces the
original matrix to within floating-point noise (~1e-14), and `interpolateSnapshots`
at `alpha=0`/`alpha=1` exactly reproduces each endpoint snapshot. Real project
save/load under the Molstar backend still isn't wired (so a project reloaded
from disk keeps whatever shape its keyframes were saved in on disk -- unaffected
either way by this fix), but the live, in-session value now stays universally
decomposable regardless of which backend last touched it -- a real fix, not a
persisted-shape divergence to accept.

**Files (extended)**: `src/modules/molstar/useCameraMigration.js`: new
`snapshotToMatrix`, exported alongside the existing converters;
`src/modules/molstar/mouseObserver.js`: `saveOrientation` now converts through
it before calling `setKeyframeOrientation`.

**Verified (again)**: lint clean (only the pre-existing, unrelated
`fs-module.js` errors); `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming that a keyframe's orientation saved under the Molstar backend now
plays back correctly on the real NGL timeline (no crash, smooth frame-to-frame
playback instead of jumping straight to the last frame) remains for the user.
Manually selecting a keyframe, then dragging/scrolling/zooming the Molstar
viewport and confirming the keyframe's orientation updates (and that centering
an atom via `CenterAtom.vue`'s toggle now
also saves), against the dev flag in `electron:serve`, remains for the user.

**Explicitly deferred**: real HD/low-res multi-clip video export, and wiring
Phase 7a's migration into the real load path -- both per the phase-level scoping
decision above, not this checkpoint's job.

### 7f-ii (done, this pass)

**Goal**: a real gap in 7f-i's own scope, found by the user's own manual
testing, not a new roadmap item -- 7f-i only ever wired the *save* direction
(drag on the Molstar viewport -> write into the currently-selected keyframe).
Nothing wired the *apply* direction (a keyframe gets selected, or the timeline
is scrubbed -> move Molstar's own live camera to match). Without it, selecting a
different keyframe or playing the timeline never visibly moved the Molstar
camera at all -- it just sat wherever it was last dragged, completely decoupled
from which keyframe was actually selected, which looked exactly like "every
keyframe shares the same orientation" (reported by the user testing a clip with
two keyframes: reorienting one appeared to reorient both).

**Real design simplification found while building, not assumed going in**: this
does *not* need a separate Molstar-side interpolation path at all.
`useTimeline.js`'s `setFrameActions` already computes the exact orientation
matrix to apply for both the `'kf'` (exact keyframe) and `'fr'` (mid-transition,
via `getFrameOrientation`'s own decompose/lerp+slerp/compose interpolation)
cases, entirely in NGL-agnostic-of-camera-backend terms -- a plain `Matrix4`,
correct regardless of which viewport will end up rendering it. So the seam only
needs to convert *that one already-computed matrix* through
`matrixToSnapshot` (Phase 7a) and apply it via `setCameraSnapshot`, once per
tick, rather than re-deriving or re-interpolating anything on the Molstar side.
This reuses NGL's own interpolation math for both backends simultaneously
(exactly the same "don't duplicate backend-agnostic math" discipline every
prior Phase 7 checkpoint's storage layer already established, now extended to
this one computation too) -- Molstar's own `interpolateSnapshots`
(`useCameraMigration.js`) remains reachable for later, Molstar-native uses (e.g.
a future multi-clip export path), but isn't needed here at all.

**Files**: `src/modules/timeline/useTimeline.js`: new lazy `getMolstarModules()`
loader (same lazy-dynamic-import discipline as `commonRepresentations.js`'s own,
for the same reason -- this composable backs the always-mounted `Timeline.vue`);
new `applyOrientationToMolstar(orientation)` (converts the already-computed
matrix via `matrixToSnapshot` and applies it via `setCameraSnapshot` with
`durationMs: 0`, matching NGL's own `animationControls.orient`'s instant-set
convention); both `setFrameActions` call sites (`'kf'`/`'fr'`) now also call it,
gated on `useMolstarBackend`, immediately after the existing
`setStageOrientation(stage, orientation)` call.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js`
errors); `npm run electron:build:mac` succeeds; `codesign --sign - --force --deep`
+ `--verify --deep --strict` both pass. Re-confirming that selecting each of a
clip's two keyframes now shows that keyframe's own distinct orientation (not the
same one for both), and that playing/scrubbing the timeline now visibly moves
the Molstar camera frame-to-frame, remains for the user.

This closes Phase 7f's own narrowed scope (7f-i, 7f-ii) -- real HD/low-res
multi-clip export and the real load-path migration wiring remain deferred to
7g/7h, per the phase-level scoping decision above.

### 7f-iii (done, this pass)

**Goal**: five real bugs found by the user's own manual testing of 7f-i/7f-ii
against a real clip with two keyframes -- root-caused and fixed (four of them),
one correctly identified as out of this phase's own scope rather than patched.

**Bug 1 -- structure loaded totally out of camera, not centered.** Root cause:
`molstar/useComponents.js`'s own bootstrap (Phase 7c-i-a) seeded a brand-new
clip's first keyframe orientation with a placeholder identity `Matrix4` --
already self-flagged in that code's own comment as a placeholder "until Phase
7f/7h's real camera-format cutover." Nothing ever *read* that placeholder back
before 7f-ii existed, so it was latent, not visible. An identity matrix decodes
to `distance: scale.z === 1` (`matrixToSnapshot`), an absurdly close camera a
few Angstroms from the origin regardless of the structure's real size -- exactly
"totally out of camera." Fixed by capturing Molstar's own real auto-framed
camera pose instead: `plugin.managers.camera.reset()` only *requests* a reset
(confirmed by reading `canvas3d.js`'s own `requestCameraReset`, which just sets
flags for the render loop to pick up on its next tick, not applied
synchronously), so the fix resets, waits for exactly one subsequent `didDraw`,
then reads the real resulting snapshot back and converts it via
`snapshotToMatrix` into the same NGL-matrix shape every other keyframe
orientation already uses -- mirroring real `Viewport.vue`'s own
`stage.viewerControls.getOrientation()` call at this exact bootstrap point, not
a new, Molstar-only convention.

**Bugs 2 and 5 -- clip resizing corrupted the wrong keyframe's orientation; undo/
redo broke for everything (clips, representations, labels, distances), not just
orientation.** Same root cause, found by reading `structureHistory.js`'s own
`pushToHistory` in full: it's a *full-state-snapshot* undo system (every call
`JSON.stringify`s the entire storage/timeline/settings state onto the stack),
not a per-field diff. 7f-i's own `bindOrientationSaving` subscribed to
`plugin.canvas3d.didDraw` -- which fires on *any* completed render, not just
direct camera manipulation. That included 7f-ii's own programmatic
`setCameraSnapshot` calls during timeline scrubbing/playback (so resizing a clip
-- which moves the cursor and re-triggers 7f-ii's per-tick orientation-apply --
could get picked up moments later and silently overwritten into whichever
keyframe happened to still be selected), *and* any unrelated re-render at all
(a representation/label/color edit, anything), each one pushing a spurious
`'orientation'`-type entry onto the undo stack moments later regardless of what
the user was actually doing. Fixed by subscribing to `plugin.canvas3d.input`'s
own raw `drag`/`wheel` streams instead (confirmed real via
`mol-util/input/input-observer.d.ts` -- `readonly drag: Observable<DragInput>`,
`readonly wheel: Observable<WheelInput>`) -- genuine user-gesture-only signals
that never fire for a programmatic camera set or an unrelated edit, only for an
actual mouse drag or scroll-wheel on the viewport itself. No Molstar equivalent
of NGL's `doubleClicked`-to-recenter gesture exists to mirror, so nothing was
wired for that one specifically.

**Bug 4 -- the Molstar viewport stayed interactive even with no keyframe
selected**, unlike NGL's own already-established convention
(`useTimeline.js`'s `onTimeChanged` calls `mouseControls.js`'s
`disableControls`/`enableControls` on every time change / clip-keyframe
selection respectively). Molstar's own trackball controls have no per-gesture
enable/disable API at any level (confirmed by reading `TrackballControlsParams`
and `canvas3d.d.ts` in full -- no "enabled" toggle exists anywhere), so the fix
instead gates all pointer interaction with the canvas element itself via the DOM
(`element.style.pointerEvents`) -- the one mechanism guaranteed to block every
gesture uniformly regardless of Molstar's own internal wiring.
`plugin.canvas3d.webgl.gl.canvas` is the same real `<canvas>` element
`MolstarViewport.vue`'s own `canvasEl` ref points to (a WebGL context always
exposes its own backing canvas via the standard `gl.canvas` property).

**Bug 3 -- the structure stays visible outside all clips, when nothing should be
shown.** Investigated, not fixed this pass, and not the same kind of gap as
1/2/4/5 above: this is fundamentally the same real multi-clip/timeline-driving
dependency the phase-level scoping decision already identified and deferred for
HD export (Molstar has no clip-switching concept at all yet -- `setComponent
Visibility`/`setRepresentationsVisibility` only ever operate on NGL's own
invisible stage). A narrow patch specific to just this one symptom (e.g. hiding
Molstar's single loaded structure during a `'bk'` blank-timeline moment) would
need reworking anyway once real multi-clip support exists, so it's left for
that work rather than built twice.

**Files**:
1. `src/modules/molstar/useComponents.js`: bootstrap keyframe orientation seed
   (bug 1) -- captures a real post-reset snapshot instead of `new Matrix4()`.
2. `src/modules/molstar/mouseObserver.js`: `bindOrientationSaving` (bugs 2/5) --
   subscribes to `plugin.canvas3d.input.drag`/`.wheel` instead of `didDraw`.
3. `src/modules/molstar/useStage.js`: new `setInteractionEnabled(plugin,
   enabled)` (bug 4).
4. `src/modules/timeline/useTimeline.js`: new `setMolstarInteractionEnabled`
   (bug 4), called alongside both existing `disableControls`/`enableControls`
   call sites, gated on `useMolstarBackend`.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js`
errors); `npm run electron:build:mac` succeeds; `codesign --sign - --force --deep`
+ `--verify --deep --strict` both pass. Bug 3 (structure visible outside clips)
remains a known, explicitly out-of-scope gap pending real multi-clip support.

**A crash in bug 1's own fix, found by the user's own immediate re-test, fixed
same pass**: `Cannot access 'sub' before initialization` in the new
`useComponents.js` code. Root cause: `plugin.canvas3d.didDraw` is a
`BehaviorSubject` (confirmed in `canvas3d.d.ts`), which fires its *current,
stale* value synchronously the instant `.subscribe()` is called -- before that
call even returns, so the callback's own `sub.unsubscribe()` referenced a `const`
that hadn't finished being assigned yet. Fixed by skipping exactly that first,
synchronous emission and only acting on the next one, which also fixed a second,
latent bug the crash had been masking: without the skip, the promise would have
resolved immediately with whatever camera state existed *before* `reset()` was
even called, not the real post-reset pose this function exists to capture.

**A real, pre-existing gap clarified, not a new regression**: "undo/redo doesn't
work" is not caused by anything in this pass -- confirmed by finding
`MolstarViewport.vue` never registers `ipcRenderer.on('undo'/'redo', ...)` at
all (only the real NGL `Viewport.vue` does). Undo/redo has never been wired for
the Molstar backend at any point in this migration; the `bindOrientationSaving`
fix above (bugs 2/5) is still correct and worth keeping on its own merits (it
stops spurious history entries and keyframe corruption regardless), but it
can't make undo/redo itself start working, because nothing is listening for the
IPC event in the first place. Real undo/redo under the Molstar backend needs a
Molstar-side equivalent of `useStructureHistory.js`'s `loadAndDraw`/`redrawStage`
(deleting and replaying every clip's representations/measurements/labels from a
restored history snapshot onto Molstar's own state) -- a substantial, separate
undertaking in the same category as real project load/save under the Molstar
backend (already deferred everywhere else in this migration), not a bug fix.
User confirmed: defer, matching that same posture.

**A real off-by-one bug found by the user's own save-then-reopen-in-NGL round-
trip test, root-caused and fixed same pass**: a label reloaded in the wrong
position, and distances didn't reload at all. Reopening under the Molstar flag
itself showing Molstar's own generic default preset (not even the app's own
default style) is the already-known, already-extensively-flagged "real project
loading isn't wired on the Molstar side at all yet" gap (confirmed unrelated to
this pass -- `molstar/useComponents.js`'s `isProject === 'true'` branch has
never read persisted representations), not a new issue. The *NGL*-reopen
symptoms were new and real, though: `compactLociLabel` (7e-iii's own compact
atom-address string) isn't purely a display string for labels --
`useLabels.js`'s `component.getCenterUntransformed(selection)` genuinely
re-parses it as a real NGL selection when a project reloads, and NGL's own
"distance"/"angle" representations similarly re-resolve `atomPair`/`atomTriple`
entries as selections when reconstructed from persisted data. Root cause:
`StructureProperties.unit.model_num` reads the raw, 1-based PDB/mmCIF model
number, but NGL's own `/model` selection suffix is 0-based -- confirmed by
finding NGL's own mmCIF-import code subtracting 1 from that same raw attribute
before ever building a selection string with it
(`node_modules/ngl/dist/ngl.esm.js`: `sele += '/' + (parseInt(getNamedItem(a,
'model')) - 1)`). The unconverted raw value pointed every selection at "model
1" -- nonexistent for any single-model file (model 0 is the only one that
exists) -- explaining both symptoms: NGL's atom lookup fails to resolve that
selection at all for the distance/angle case (nothing to draw), and falls back
oddly for the label case (present, wrong position). Fixed by subtracting 1 in
`compactLociLabel` to match NGL's own convention.

**Files (extended)**: `src/modules/molstar/mouseObserver.js`:
`compactLociLabel` now converts Molstar's 1-based `model_num` to NGL's 0-based
selection-suffix convention.

**Verified (again)**: lint clean (only the pre-existing, unrelated
`fs-module.js` errors); `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming a label/distance/angle created under the Molstar backend now
round-trips (save, reopen under NGL) to the correct position remains for the
user. Real project loading under the Molstar backend itself remains unbuilt,
per the already-established gap above -- not in scope for this fix.

**Confirmed by the user's own further testing**: reopening under the Molstar
flag shows Molstar's own generic default preset (cartoon, default color, no
labels/measurements) -- exactly the already-known "real project loading isn't
wired on the Molstar side at all" gap described above, not a new symptom.
Surfaced a real connection worth recording: this and the undo/redo gap
(7f-iii's own earlier finding) are the *same* underlying missing piece --
both need a "replay a stored project state onto Molstar" function (recreate
every clip's representations/measurements/labels from persisted data onto
Molstar's live state). User decided: defer both together, same posture as
every other "real project state under Molstar" gap already deferred throughout
this migration (7a's migration-wiring, 7c-iii's clip-level clone/remove,
7e-i/ii/iii's transition propagation) -- a real, substantial feature for a
future phase/checkpoint, not attempted this pass.

This closes Phase 7f (7f-i through 7f-iii) for this pass.

## Phase 7g: real clip/transition/fade data-model cutover (scoped this pass; not yet implemented -- start here next session)

**Why this section exists**: after 7f, the user reported transitions/fade not
working under the Molstar backend, a second clip's own representation
intermittently not showing, and both clips' representations "mixing" once a
transition existed between them. This session's own first-pass explanation --
"Molstar has no concept of clips" -- was corrected by the user: **neither does
NGL**. "Clip" and "transition" are a layer the app's *own* code builds on top
of NGL's lower-level Component/Representation API, not something either
rendering backend provides natively. A dedicated research pass (1 Explore
agent, full read of `useComponents.js`/`useRepresentations.js`/
`commonRepresentations.js`/`transitionControls.js`/`structureStorage.js`/
`useTransitions.js`) confirmed the exact mechanism, so a future port targets
the real thing instead of a guessed one.

**The real mechanism, confirmed by reading the code (not inferred from
naming)**:

- **One NGL Component for the whole project, always.** `loadFileToStage` calls
  `stage.loadFile(...)` exactly once; `currentComponent`/`currentComponentName`
  are singular module-level refs, not per-clip. Every clip's *and* every
  transition's representations/measurements attach to that same one Component,
  each as its own independently-addressable, uniquely-named live NGL object
  (`Representation` or `Annotation`), registered in one global id->object map
  (`ngl/useEntityRefs.js`). "Clip"/"transition" is pure application bookkeeping
  (`structureStorage.js`'s flat `representations.value` array, entries typed
  `'clip'`/`'trans'`) layered over a flat pool of otherwise-uncorrelated NGL
  objects -- NGL itself has no idea any of this grouping exists.

- **A transition is a full, independent deep clone**, not a reference to its
  neighbors. Creating one (`useTransitions.js`'s `createTransition`) deep-clones
  (`JSON.parse(JSON.stringify(...))`) both neighboring clips' own `list`
  (molecular reps)/`others` (measurements)/`labels`, gives every cloned item a
  brand-new opaque id, and tags each with `initial` (which side it came from)
  + `copy_of`/`copy_of_parent` (traceability). Each storage-level clone is then
  independently materialized as its own real, live NGL object
  (`cloneRepresentation`/`createDistance`/`createAngle`/`createLabelInTransition`)
  -- never a reference to the source clip's own object. A fade-in/out
  (`insertFadeToRepresentations`) is the same mechanism, one-sided.

- **Visibility during playback is a per-tick, whole-project sweep, not a
  targeted show/hide.** `setRepresentationsVisibility`/`setLabelsVisibility`
  (`representations/useRepresentations.js`) take "the current entity's id"
  (whichever clip *or transition* the playhead is inside) and, every tick: set
  every id belonging to that entity `.setVisibility(true)`, and every id
  belonging to *every other clip and transition in the whole project*
  `.setVisibility(false)`. While the playhead is inside a transition, both
  neighboring clips' own representations are fully hidden -- only the
  transition's own clone copies render at all.

- **Opacity fade during a transition applies only to the transition's own
  clones**, never to the source clips' own representations (which are simply
  invisible for the transition's whole duration). `getFrameOpacity`
  (`structureStorage.js`) derives a single scalar `position` (0-1) from the
  timeline position between the transition's two keyframes, giving
  `{init: 1-position, end: position}`; `transitionControls.js`'s
  `setRepresentationsOpacity` applies that to each of the transition's own
  clone items: `own_configured_opacity * opacity[initial ? 'init' : 'end']`
  for representations (own opacity scaled by the fade factor -- confirmed real,
  not the `sector`-based hard-toggle 7e-iv already fixed, which is dead/unused
  now), a bare `opacity[type]` for measurements (no persisted own-opacity), and
  a DOM `innerHTML`/`hex2rgba(color, opacity[type])` rewrite for labels
  (annotations fade via CSS, not `setParameters`).

**What this means for a future Molstar port** (not attempted this pass, per the
user's explicit choice to defer): the ref-registry side is *already* structurally
compatible -- `molstar/useEntityRefs.js` already mirrors `ngl/useEntityRefs.js`'s
exact one-global-map-per-id shape, and 7c-iii/7e-iii already register every
Molstar-created representation/measurement/label under its own persisted id.
What's missing is everything downstream of that registry: (1) a Molstar
equivalent of the full per-tick visibility sweep (currently 100% NGL-only, no
branch at all); (2) real transition-clone creation reaching Molstar (7c-iii-c's
`cloneRepresentation` already has a Molstar branch and *would* fire for a
transition's own clones today, which is the likely explanation for "both
representations mix" even *without* fade involved -- a second clip's own
representation, once created via the already-existing seam, has nothing that
ever hides it again, so it simply accumulates and stays visible forever
alongside the first); (3) a Molstar equivalent of the opacity-fade math for
representations/measurements, and labels specifically (no DOM annotation
concept on the Molstar side -- would need to apply to the Label3D transform's
own `textColor`/`backgroundOpacity` instead, mirroring 7e-ii's own
`translateLabelProps`). This is a real, substantial feature -- not a small fix --
and belongs with the other deferred "give Molstar's live session the same
project-state awareness NGL's Viewport.vue already has" work logged after
Phase 7f above (real project load, undo/redo). The "second representation
intermittently not showing" symptom specifically might additionally be its own,
narrower async-timing bug in the existing 7c-iii-c/d creation seam -- worth a
dedicated look whenever this work is picked back up, separate from the larger
visibility-sweep/clone-fade gap.

**Where this sits in the roadmap**: inserted as a new "Phase 7g" between camera
(7f) and trajectories -- trajectories and the final cutover both likely depend
on this existing first (see the updated "Phase 7 sub-roadmap" list above:
trajectories is now 7h, the actual switch is now 7i). The user confirmed:
plan this now as the next work, to start fresh in a new session.

**Re-verified precisely (not from memory) before writing this scoping, so the
next session starts from confirmed fact**: `commonRepresentations.js` currently
has `useMolstarBackend` branches on exactly two functions --
`cloneRepresentation` (7c-iii-c) and `deleteRepresentation` (7c-iii-c). Every
other function in that file -- `cloneListOfMeasurements`, `cloneAllMeasurements`,
`cloneAllLabels`, `cloneAllTransLabels`, `deleteAllRepresentations`,
`deleteAllLabels`, `drawAllCaptions`, `removeAllCaptions` -- is still 100%
NGL-only, no branch at all. Concretely: creating a transition today *does*
already reach Molstar for the transition's cloned *molecular representations*
(via `cloneListOfRepresentations` -> `cloneRepresentation`'s existing Molstar
branch) -- but never for the transition's cloned *measurements or labels*
(`cloneAllMeasurements`/`cloneAllLabels`/`cloneAllTransLabels` have no branch to
take). This is a real, previously-unstated asymmetry worth knowing going in:
representations and measurements/labels are not equally far along.

**A real simplification already available, confirmed by re-reading
`molstar/useRepresentations.js`'s own `setRepresentationOpacity`**: no new
per-entity-kind opacity setter is needed for the fade math. That function
already branches generically on whether a ref's own params object has a `type`
field (`old.type.params.alpha` for a plain structure representation) or not
(`old.alpha` directly) -- and a measurement/label's own flat params object
(Distance3D/Angle3D/Label3D, confirmed identically in 7e-i/7e-ii's own research)
already falls into the second branch, since `alpha` is a common param on every
representation's geometry regardless of kind. So `setRepresentationOpacity(plugin,
ref, value)` already works correctly for a representation, a measurement, *or*
a label ref alike -- the transition-fade checkpoint below doesn't need to
special-case labels the way NGL's own DOM-`innerHTML`-rewrite approach forced it
to.

**Draft checkpoint breakdown** (order chosen so each checkpoint has something
real to verify against once the previous one lands; boundaries not final --
scope each in detail immediately before starting, same discipline as every
prior Phase 7 sub-phase):
- **7g-i**: the visibility sweep itself -- a Molstar equivalent of
  `setRepresentationsVisibility`/`setLabelsVisibility` (full per-tick "show
  every ref belonging to the current clip/transition id, hide every ref
  belonging to everything else"), using `molstar/useEntityRefs.js`'s existing
  registry as the source of "every known ref" the way `ngl/useEntityRefs.js`'s
  registry already does for NGL. Wired into `useTimeline.js`'s existing call
  sites for both functions, gated on `useMolstarBackend` (same lazy-loader
  pattern 7f-ii already established in that file). This alone should already
  fix "both representations mix" for the non-transition case (two plain clips,
  no transition between them) -- there was never anything Molstar-specific
  broken in *creating* a second clip's representation, only in ever hiding
  either one again.
- **7g-ii**: transition-clone creation for measurements/labels -- add the
  missing `useMolstarBackend` branches to `cloneAllMeasurements`/
  `cloneAllLabels`/`cloneAllTransLabels` (and whichever of `cloneListOfMeasurements`/
  `deleteAllRepresentations`/`deleteAllLabels` turn out to matter for the real
  create/undo paths exercised), mirroring 7e-iii's own `createDistance`/
  `createAngle`/`createLabel` (with id registration) rather than inventing a
  second creation path. **Extended after 7g-i's own manual testing**: also add
  the branch to a fourth, previously-uncatalogued call site --
  `representations/useRepresentations.js`'s `cloneClip` calls `ngl/useLabels.js`'s
  `cloneLabel` directly, inline, unconditionally (not via any
  `commonRepresentations.js` function), and crashes under the Molstar backend
  the same way the other three would.
- **7g-iii**: the opacity-fade math itself -- a Molstar branch in (or a Molstar
  equivalent of) `transitionControls.js`'s `setRepresentationsOpacity`, applying
  `own_configured_opacity * opacity[initial ? 'init' : 'end']` (representations)
  and bare `opacity[type]` (measurements/labels) via the *already-generic*
  `setRepresentationOpacity` confirmed above -- likely the smallest of the three
  checkpoints, since the hard part (a working, kind-agnostic opacity setter)
  already exists.
- **7g-iv (maybe folded into 7g-i)**: the "second representation intermittently
  not showing" symptom -- investigate as its own narrow async-timing question in
  the existing 7c-iii-c/d creation seam, separate from the structural
  visibility-sweep gap 7g-i fixes.

**Not decided yet, needs confirming when the next session actually starts**:
whether `deleteAllRepresentations`/`deleteAllLabels` (used by undo/redo's own
`loadAndDraw`, per the earlier finding that real Molstar-side undo/redo is a
separate, larger, already-deferred feature) should get Molstar branches as part
of 7g-ii, or stay deferred alongside undo/redo itself -- 7g's own goal is live
multi-clip/transition editing under the Molstar backend, not full project-state
replay, so these two may not need to move together.

### 7g-i (done, this pass)

**Goal**: the visibility sweep itself, per the draft breakdown above -- a
Molstar equivalent of `setRepresentationsVisibility`/`setLabelsVisibility`,
wired into the same functions those already are (not new call sites).

**Design decided, following straight from the research above (no new
questions to resolve)**: `molstar/useEntityRefs.js` already mirrors `ngl/
useEntityRefs.js`'s exact id->ref shape, and the id *lists* to sweep
(`ownIds`/`otherIds`, derived from `getAllRepresentations()`/`getLabels()`) are
already fully backend-agnostic -- so the fix is only ever a second target for
an already-correct sweep, not new bookkeeping. Kept the exact same "derive the
lists once, then branch only on how each id gets resolved+set" structure as
the NGL version, rather than writing two independent implementations that could
drift.

**Files**: `src/modules/representations/useRepresentations.js`:
`setRepresentationsVisibility`/`setLabelsVisibility` each gained a
`useMolstarBackend` branch (same lazy `getMolstarModules()` loader this file
already established for every other representation setter, 7c-iii-a) that
resolves each id through `getMolstarRef` and calls `setRepresentationVisibility`
(already exists, `molstar/useRepresentations.js`) instead of NGL's own
`.setVisibility()`. No changes needed to `useTimeline.js`'s call sites --
they already pass the same backend-agnostic ids/status either way, matching
how every other representation setter in this file is already called from its
own UI without the call site needing to know about the backend flag.

**Verified**: lint clean (only the pre-existing, unrelated `fs-module.js`
errors); `npm run electron:build:mac` succeeds; `codesign --sign - --force --deep`
+ `--verify --deep --strict` both pass. Manually confirming that two plain
clips (no transition) now correctly show only the current clip's own
representation/labels under the Molstar backend, and that the earlier "both
representations mix" symptom is gone for this non-transition case, remains for
the user -- 7g-ii/7g-iii (transition-clone creation for measurements/labels,
and the opacity-fade math) still need to land before a transition's own
crossfade will show anything correct.

**A real, blocking gap found immediately by the user's own attempt to test
7g-i, fixed same pass**: with only ever one clip in a project, there was no
second clip to sweep visibility between at all. "New Clip" (`createNewClip`,
`representations/useRepresentations.js`) turned out to have exactly the same
gap `createNewClip`'s own sibling `createNewRepresentation` (Controls.vue,
7c-iii-d) already closed for adding a representation to an *existing* clip --
`createNewClip` still called `currComp.addRepresentation(...)` directly, a raw
NGL call with no Molstar branch at all, so a brand-new clip's storage/keyframe
metadata was created correctly but nothing was ever drawn under the Molstar
backend. Fixed by routing through the exact same `cloneRepresentation` seam
`createNewRepresentation` already uses, including the same licorice-has-no-
Molstar-mapping ball+stick substitution + persisted-style patch that checkpoint
already established -- not a new pattern, the same one applied a second place
it was missing. Also removed a real double-creation bug the fix would otherwise
have introduced: `cloneRepresentation`'s own NGL branch already fully replaces
the old raw `currComp.addRepresentation`/`registerRef` pair (it calls
`drawRepresentation.js`'s `drawNewRepresentation`, which creates *and*
registers the ref internally) -- keeping both would have created the NGL
representation twice.

**Files (extended)**: `src/modules/representations/useRepresentations.js`:
`createNewClip` now persists (`addFirstRepresentation`) before creating the
live representation (so a Molstar-active session can patch the persisted
style/radius first), then creates through `cloneRepresentation` for both
backends alike instead of a raw NGL call.

**A second, related gap found in the same test, NOT fixed this pass -- folded
into 7g-ii's already-planned scope, with one new call site added to it**:
"Clone Clip" (`cloneClip`, same file) still crashes under the Molstar backend
(`Cannot read properties of undefined (reading '_clientRect')` inside `ngl/
useLabels.js`'s `cloneLabel`). Root cause confirmed: `cloneClip` calls
`cloneListOfMeasurements` (already-known 7g-ii gap, no Molstar branch) *and*,
separately, loops over the source clip's own labels calling `ngl/useLabels.js`'s
`cloneLabel` **directly, inline, unconditionally** -- a fourth NGL-only
label-cloning call site this plan's own 7g-ii scoping hadn't previously
catalogued (the other three all live in `commonRepresentations.js`). Not
attempted this pass -- the user's immediate blocker (needing a second clip at
all to test 7g-i) is unblocked by "New Clip" alone; "Clone Clip" needs 7g-ii's
full measurements/labels seam work regardless, so fixing only this one inline
call site now would be a partial, throwaway fix. 7g-ii's own scope above is
updated to include this exact call site.

**Verified (again)**: lint clean (only the pre-existing, unrelated
`fs-module.js` errors); `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming "New Clip" now shows a real ball+stick representation for the
new clip, and that switching the timeline cursor between the two clips now
correctly shows only one at a time, remains for the user. Use "New Clip" (not
"Clone Clip") to create a second clip for this testing until 7g-ii lands.

**One more real bug found by the user's own immediate re-test, root-caused and
fixed same pass**: the new clip's own representation appeared "zoomed" instead
of at the previous clip's own last-keyframe orientation on the very first
render -- only correcting itself once the timeline cursor moved again. Not a
wrong orientation value (confirmed by the user's own observation that moving
the cursor fixed it) -- a race. `cloneRepresentation`
(`commonRepresentations.js`) fires its Molstar-side representation creation
fire-and-forget (`getMolstarModules().then(...)`, never returning the promise),
so `createNewClip`'s own subsequent synchronous code
(`setKeyframe`/`timeline.object.setTime`, which triggers `useTimeline.js`'s own
`applyOrientationToMolstar` -- setting the camera to exactly this orientation)
used to run *while* the new representation's own creation was still in flight.
The camera got set correctly, then whatever incidental camera/clipping-plane
effects Molstar's own rendering pipeline has when a brand-new representation
appears moments later could still visibly disturb the view afterward. Fixed by
having `cloneRepresentation` return its own promise chain (`await`s instead of
a bare `.then()` + immediate `return`) and awaiting it in `createNewClip`
before the orientation-setting code runs -- existing fire-and-forget callers
(`DynamicRepresentation.vue`, `Controls.vue`'s own `createNewRepresentation`,
`cloneListOfRepresentations`) are unaffected, since a returned-but-unawaited
promise behaves exactly like the old fire-and-forget call did for them.

**Files (extended)**: `src/modules/representations/commonRepresentations.js`:
`cloneRepresentation` is now `async`, returning its own Molstar-branch promise
chain instead of firing it and returning immediately.
`src/modules/representations/useRepresentations.js`: `createNewClip` is now
`async` and awaits `cloneRepresentation` before proceeding.

**Verified (again)**: lint clean (only the pre-existing, unrelated
`fs-module.js` errors); `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming the new clip's representation now shows at the correct
orientation immediately, with no "zoomed" flash before the cursor moves,
remains for the user.

### 7g-ii (done, this pass)

**Goal**: per the draft breakdown above (extended after 7g-i's own manual
testing) -- close the four catalogued NGL-only label/measurement clone gaps so
"Clone Clip" works under the Molstar backend: `commonRepresentations.js`'s
`cloneListOfMeasurements` (no branch at all), plus the inline, unconditional
`cloneLabel` call `useRepresentations.js`'s own `cloneClip` makes directly
(the immediate crash the user hit). `cloneAllMeasurements`/`cloneAllLabels`/
`cloneAllTransLabels` (the OTHER three originally-catalogued gaps) turned out
to belong to `useStructureHistory.js`'s `redrawStage` only -- full-project
redraw for project load/undo-redo, not live clip/transition editing -- so
these stay deferred alongside real Molstar undo/redo itself, per the "not
decided yet" note above; 7g's own goal is live editing, not project-state
replay.

**Found by the user's own manual re-test of the first pass at this checkpoint,
same underlying race 7g-i's own follow-up already root-caused once**: an
initial version of this fix made `structure/useLabels.js`'s `cloneLabel`
Molstar-aware but left its own Molstar branch fire-and-forget
(`getMolstarModules().then(...)`, never returning the promise) -- reproducing
the exact same "zoomed" camera-race symptom 7g-i's follow-up already fixed
once for `cloneRepresentation`, now via a second, independent fire-and-forget
call site instead of the first one. The user also caught that measurements
were silently dropped entirely (`cloneListOfMeasurements` had no Molstar
branch yet at that point). Both fixed together this pass, not two separate
passes, since they're the same class of gap (an uncovered NGL-only call
`cloneClip` makes inline) found by the same test.

**Design**:
- `molstar/useMeasurements.js`: added `cloneDistance`/`cloneAngle` alongside
  the existing `cloneLabel` (itself unchanged in its own Loci-reconstruction
  logic), sharing a new `lociListFromRef(plugin, sourceRef)` helper generalized
  from `cloneLabel`'s own original approach: walk from a tracked measurement/
  label ref up to its parent `MultiStructureSelectionFromBundle` selection
  node, read back the `StructureElement.Bundle`(s) Molstar's own
  addDistance/addAngle/addLabel already serialize every picked Loci into, and
  reconstitute real Loci via `StructureElement.Bundle.toLoci` -- 1 bundle for
  a label, 2 for a distance, 3 for an angle, confirmed by reading
  mol-plugin-state/manager/structure/measurement.js's own addDistance/addAngle/
  addLabel in full. No new NGL-selection-string-to-Loci parser needed (there
  still isn't one anywhere in this codebase) -- cloning reuses the SOURCE
  measurement's own already-live Molstar node instead.
- `structureStorage.js`: `cloneRepresentationFromClip` now also returns an
  `others: [{old, new}]` id mapping, mirroring the `labels` mapping it already
  returned -- needed because its own `clp.others.forEach` loop overwrites each
  item's id in place before any caller gets a chance to resolve the SOURCE
  measurement's live Molstar ref (the same reason the `labels` mapping already
  existed; `others` just never needed an old id for NGL's own recreate-from-
  scratch clone path, until now).
- `commonRepresentations.js`: `cloneListOfMeasurements` gained a
  `useMolstarBackend` branch resolving each item's source ref via `o.copy_of`
  (already set by `useRepresentations.js`'s transition-association path,
  `associateClipTrans`) falling back to the new `others` old/new map (for
  `cloneClip`'s own call site, which has no `copy_of`) -- one lookup covers
  both of `cloneListOfMeasurements`'s real call sites without two different
  branches. `cloneListOfRepresentations` and `cloneListOfMeasurements` both
  now return their own aggregate `Promise.all(...)`, mirroring
  `cloneRepresentation`'s own 7g-i-follow-up fix -- existing unawaited callers
  (`useTransitions.js`, `useStructureHistory.js`'s `redrawStage`) are
  unaffected, same "returned-but-unawaited behaves like fire-and-forget"
  guarantee used throughout this migration.
- `structure/useLabels.js`: `cloneLabel` is now `async`, `await`ing
  `getMolstarModules()`/`cloneMolstarLabel` directly instead of the
  `.then()`-without-returning shape the first draft of this pass had --
  matching `cloneRepresentation`'s own established style exactly rather than
  a second, subtly-different async convention.
- `useRepresentations.js`: `cloneClip` is now `async` and `await`s
  `cloneListOfRepresentations`, `cloneListOfMeasurements`, and
  `Promise.all(...)` over its own label-clone loop, all before the
  orientation-setting code (`timeline.object.setTime`) at the end -- the same
  fix shape `createNewClip` already got in 7g-i's own follow-up, now applied
  to the second function with the same structural race.

**Not attempted this pass, a related but unconfirmed gap found while reading
`associateClipTrans` (`useRepresentations.js`, same file) for the `copy_of`
convention**: that function also clones representations/measurements/labels
under the Molstar backend (lines ~661-671) and also sets the camera
immediately after (`timeline.object.setTime`, line ~676) without awaiting any
of them -- structurally the same race, in a third function. Deferred rather
than fixed blindly: unlike `cloneClip`, this path hasn't been exercised by the
user's own manual testing yet, so whether it actually manifests (and exactly
how) isn't confirmed fact the way the other two were before their fixes.

**Files**: `src/modules/molstar/useMeasurements.js` (`lociListFromRef`,
`cloneDistance`, `cloneAngle`); `src/modules/structure/structureStorage.js`
(`cloneRepresentationFromClip`'s `others` mapping); `src/modules/
representations/commonRepresentations.js` (`cloneListOfMeasurements`'s
Molstar branch, both clone functions now returning `Promise.all`); `src/
modules/structure/useLabels.js` (`cloneLabel` now `async`/`await`-based);
`src/modules/representations/useRepresentations.js` (`cloneClip` now `async`,
awaits all three clone steps before setting the camera).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Manually confirming "Clone Clip" now shows the cloned measurements/labels
under the Molstar backend with no crash, and no "zoomed" flash before the
cursor moves, remains for the user.

**User confirmed ("new clip working, clone clip working, move on")**: both the
`createNewClip` race fix (7g-i follow-up) and this checkpoint's own
measurements/labels + race fix hold up under real manual testing. Moving on
to 7g-iii per the draft breakdown above.

### 7g-iii (done, this pass)

**Goal**: per the draft breakdown above -- the opacity-fade math itself, a
Molstar branch in (or equivalent of) `ngl/transitionControls.js`'s
`setRepresentationsOpacity`, the per-tick crossfade `useTimeline.js` already
calls unconditionally (like `setRepresentationsVisibility`/`setLabelsVisibility`,
no call-site changes needed) whenever the timeline cursor is inside a
transition.

**Design**: confirmed, not re-derived -- the "real simplification already
available" finding logged in this phase's own intro research (re-reading
`molstar/useRepresentations.js`'s `setRepresentationOpacity`, 7c-iii-a) turned
out to hold exactly as expected: that function already branches generically on
whether a ref's own params object has a `type` field (a plain structure
representation, `type.params.alpha`) or not (a flat Distance3D/Angle3D/Label3D
transform -- measurements AND labels alike, confirmed identically in 7e-i/
7e-ii's own research -- top-level `alpha`). So unlike NGL's own three separate
code paths (`item.setParameters` for representations, again for measurements,
plus a hand-rolled `innerHTML` rewrite blending hex+alpha for labels -- a DOM-
overlay-only concern, since NGL labels have no real alpha channel of their
own), ONE already-existing setter fades all three kinds alike under Molstar.
Added the branch INSIDE `setRepresentationsOpacity` itself (not a new function,
not a change at either `useTimeline.js` call site) -- same shape 7g-i's own
`setRepresentationsVisibility`/`setLabelsVisibility` branches took, and the
same per-tick fire-and-forget convention (no `await`) `useTimeline.js`'s own
sibling per-tick Molstar calls already use (`applyOrientationToMolstar`/
`setMolstarInteractionEnabled`, Phase 7f) -- this runs every tick during a
transition and no caller needs to know when any single id's fade commits.

**Files**: `src/modules/ngl/transitionControls.js`: `setRepresentationsOpacity`
gained a `useMolstarBackend` branch (new, file-local lazy `getMolstarModules()`
loader mirroring every other Phase 7 checkpoint's own) that resolves each
representation/measurement/label id via `getMolstarRef` and calls
`setRepresentationOpacity(plugin, ref, value)`, computing the exact same
`o.opacity * opacity[type]` (representations) / bare `opacity[type]`
(measurements, labels) NGL's own branch already computes -- no separate
Molstar-side math.

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Manually confirming a transition's own crossfade now shows correctly under
the Molstar backend (representations, measurements, and labels alike fading
in/out together) remains for the user -- this closes 7g's own three planned
checkpoints (7g-i/7g-ii/7g-iii); 7g-iv (the separate "second representation
intermittently not showing" symptom) and the `associateClipTrans` race gap
noted under 7g-ii both remain open, unconfirmed/deferred.

### 7g-iii follow-up (done, this pass)

**Found by the user's own manual testing of a real transition (not a fade),
two bugs**: (1) the same "zoomed at first render, self-corrects once the
cursor moves" race already fixed twice before (7g-i's `createNewClip`, 7g-ii's
`cloneClip`) -- a THIRD, independent instance of the identical pattern, this
time in `useTransitions.js`. (2) transition measurements/labels invisible for
the transition's entire duration, only showing the surrounding clips' own
versions right at the two boundary keyframes.

**Root-caused, not guessed**: `useTransitions.js`'s `createTransition`/
`createFadeIn`/`createFadeOut` are three structurally-identical functions
(confirmed by reading all three in full), each firing `cloneListOfRepresentations`
un-awaited and then calling `timeline.object.setTime` synchronously right
after (bug 1's exact mechanism), AND each cloning its own transition's
measurements via 100% NGL-only inline code (`getMeasurements(...)`+
`createDistance`/`createAngle` from `structure/useMeasurements.js` directly,
never going through `commonRepresentations.js`'s own `cloneListOfMeasurements`
seam) -- so no Molstar node was ever created for a transition's own measurement
clone, and the per-tick visibility/opacity sweeps (7g-i/7g-iii) had nothing to
resolve a ref for (bug 2's mechanism for measurements). Their own label-clone
call (`cloneLabel`) already goes through the real, Molstar-aware seam (7g-ii)
-- unconfirmed whether labels shared bug 2 for the same reason or a different
one, since fixing this pass may resolve it as a side effect of correct
sequencing; flagged to the user to re-test and report back if labels still
don't show.

**Fix**: all three functions are now `async`, `await`ing `cloneListOfRepresentations`,
a new `await cloneListOfMeasurements(new_trans, stage, 'trans')` call (replacing
each function's own duplicated inline measurement-creation block -- confirmed safe
to reuse directly, not just structurally similar: `insertTransitionToRepresentations`/
`insertFadeToRepresentations` (`structureStorage.js`) already stamp `copy_of` on
every cloned `others`/`labels` item for a brand-new transition/fade, exactly the
field `cloneListOfMeasurements`'s own Molstar branch (7g-ii) already reads first --
so this needed zero changes to `commonRepresentations.js` itself, only reusing
what 7g-ii already built), and `Promise.all(...)` over each function's own
label-clone loop -- all before the `timeline.object.setTime` call at the end of
each function.

**Files**: `src/modules/representations/useTransitions.js`: `createTransition`/
`createFadeIn`/`createFadeOut` all `async` now; each awaits
`cloneListOfRepresentations`, a new `cloneListOfMeasurements` call, and its own
label-clone `Promise.all`. Removed the now-dead direct `structure/useMeasurements.js`
import/`getMeasurements` destructure this file no longer needs.

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming a real transition (not just a fade) now shows measurements
correctly for its whole duration, with no "zoomed" flash, and separately
confirming whether labels are now fixed too (or need a further, different
fix) both remain for the user.

### 7g-iii follow-up 2 (done, this pass)

**Found by the user's own manual testing, three more gaps, all the same root
shape as everything else in 7g -- a real NGL-vs-Molstar asymmetry the user
pointed at directly ("changing representations in clips associated with
transitions works, so check it")**:

1. A measurement/label added to a clip *after* it already has an associated
   transition never appeared in that transition at all under Molstar (worked
   fine if created *before* the transition existed, since that path goes
   through the already-fixed clone seam). Only reproduced for
   measurements/labels -- representations already had this wired.
2. Editing an existing label/measurement's properties (size, color, ...)
   never updated its transition clone under Molstar -- entering the
   transition showed the pre-edit state. Again, representations already had
   this wired (`DynamicRepresentation.vue`'s color/opacity/radius handlers
   already re-apply the SAME backend-generic setter to `trans.in`/`trans.out`
   unconditionally).
3. Removing one of the two clips associated with a transition should leave a
   "half-orphan" transition that behaves like a fade in/out for the
   surviving clip -- instead it kept showing the *removed* clip's own
   representation/measurement/label under Molstar, or an odd mix of both.

**Root-caused, not guessed, all three**:

1. `ngl/mouseObserver.js`'s own `createDistanceEverywhere`/`createAngleEverywhere`/
   `createLabelEverywhere` already draw `trans.in`/`trans.out` too when
   `checkTransAndInsertDist`/`checkTransAndInsertLbl` (structureStorage.js)
   return one -- `molstar/mouseObserver.js`'s own equivalents discarded that
   same return value entirely (a comment there even said so explicitly:
   "storage-side bookkeeping only -- no Molstar clip/transition rendering
   system exists yet to mirror into", written before 7g-i/7g-ii built exactly
   that system).
2. `LabelsList.vue`'s `changeText`/`changeSize`/`changeColor`/`changeBackground`/
   `changeTransparency` and `useMeasurementEditor.js`'s `changeSize`/
   `changeBackground` each had `if(useMolstarBackend.value) { applyMolstar*Props(id, ...); return }`
   -- the Molstar branch flat-out never called the NGL branch's own
   `propagateToClone(trans, ...)` equivalent. `checkTransAndModifyLbl`/
   `checkTransAndModifyDist` (already called before the branch, unconditionally)
   already write the SAME property into each clone's own storage entry --
   `getLabelById(transKey).props`/re-reading via `applyMolstar*Props` is
   already the post-write value, so this needed no new storage logic, only
   calling the existing apply function again per clone id.
3. `useRepresentations.js`'s `removeRegisteredRepresentations`/
   `removeRegisteredLabels` (shared by `removeClip` and `associateClipTrans`)
   were 100% NGL-only, despite already being fed a backend-agnostic exact id
   list by `cleanClipStorage`/`removeClipStorage` (which already correctly
   nulls the removed clip's own `init`/`end` reference and strips its own
   clone entries out of storage -- confirmed by reading `cleanClipStorage` in
   full: a half-orphaned transition ends up in the EXACT same shape a
   genuine fade already has, one side null, only the surviving side's clones
   left). So the data model was already correct; only the *live* removal
   never reached Molstar, leaving the removed clip's own transition-clone
   nodes rendered forever.

**Fix**:
1. `molstar/mouseObserver.js`: all three creation functions now capture
   `checkTransAndInsertDist`/`checkTransAndInsertLbl`'s return value and, for
   each of `trans.in`/`trans.out` present, call 7g-ii's own `cloneDistance`/
   `cloneAngle`/`cloneLabel` (molstar/useMeasurements.js) using the
   just-created original's own live ref as the clone source -- reusing the
   exact same Loci-reconstruction machinery 7g-ii already built, not a new
   creation path.
2. `LabelsList.vue`: new `applyMolstarLabelPropsWithClones(id, trans)` calls
   `applyMolstarLabelProps` for `id` and each of `trans.in`/`trans.out`
   present; all 5 modify handlers now call this instead of
   `applyMolstarLabelProps(id)` alone. `useMeasurementEditor.js`: same shape,
   `applyMolstarMeasurementPropsWithClones(id, trans, nglProps)`, used by
   `changeSize`/`changeBackground`. Also fixed the adjacent, same-shaped gap
   found while touching this code: `removeLabel`/`removeMeasurement`'s own
   Molstar branches only ever removed `id` itself, leaking each clone's live
   Molstar node on delete -- both now loop over `[id, trans.in, trans.out]`
   too, mirroring their own NGL branches exactly.
3. `useRepresentations.js`: new `removeMolstarEntities(ids)` (parent-aware
   deletion, same reasoning as `deleteRepresentation`'s own -- kept local
   rather than delegating to it since that function's own NGL branch calls a
   representation-specific `.dispose()`, not the annotation-specific
   `component.removeAnnotation()` labels need); `removeRegisteredRepresentations`/
   `removeRegisteredLabels` both gained a `useMolstarBackend` branch calling
   it.

**Files**: `src/modules/molstar/mouseObserver.js` (new `useEntityRefs`
import, `cloneDistance`/`cloneAngle`/`cloneLabel` destructured, all 3
creation functions); `src/components/representation/modals/labels/LabelsList.vue`
(`applyMolstarLabelPropsWithClones`, 5 call sites, `removeLabel`);
`src/modules/utils/useMeasurementEditor.js` (`applyMolstarMeasurementPropsWithClones`,
2 call sites, `removeMeasurement`); `src/modules/representations/useRepresentations.js`
(`removeMolstarEntities`, `removeRegisteredRepresentations`/`removeRegisteredLabels`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming all three scenarios (measurement/label added after a
transition exists, edited after cloning, and a clip removed from an
associated transition) under the Molstar backend remains for the user.
`associateClipTrans`'s own unawaited-clone-before-camera-set race (noted
under 7g-ii, a third instance of the same pattern `createNewClip`/`cloneClip`/
`createTransition` already had fixed) remains open and deferred -- not
reported by the user's own testing yet.

**Immediate bug found by the user's own re-test, fixed same pass**:
`Uncaught (in promise) TypeError: m.removeMolstarRef is not a function` when
removing a clip. Root cause: `useRepresentations.js`'s OWN `getMolstarModules()`
loader (distinct from `commonRepresentations.js`'s own, separately-maintained
loader of the same name/shape) never exposed `removeMolstarRef` at all --
`removeMolstarEntities` (new this pass) was the first caller in this
particular file to ever need it. Fixed by adding
`removeMolstarRef: entityRefsMod.default().removeRef` to that loader's
returned object, mirroring the entry `commonRepresentations.js`'s own loader
already has. Re-verified: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.

### associateClipTrans race (done, this pass, proactive)

**User's own call**: given the choice between starting Phase 7h (trajectories),
investigating the still-unconfirmed 7g-iv symptom, or fixing this race
proactively, picked the race fix -- same confirmed pattern already fixed 3
times this phase (`createNewClip`/`cloneClip`/`createTransition`+siblings),
just not yet exercised by the user's own testing in this specific function.

**Fix**: `associateClipTrans` is now `async`, `await`s `Promise.all(...)`
over its own representation-clone loop, `await`s `cloneListOfMeasurements`,
and `await`s `Promise.all(...)` over its own label-clone loop -- all before
`timeline.object.setTime` at the end, same shape as every other fix in this
phase.

**Also fixed, found while touching this code**: `cloneListOfMeasurements(new_trans_params, stage, 't')`
passed `'t'`, not `'trans'` -- `structureStorage.js`'s own `getMeasurements`
type filter only ever matches `'trans'`/`'clip'` (confirmed by reading it),
so this never matched anything; under NGL this would have crashed
(`createDistance(undefined, ...)`) the first time this path actually had a
measurement to carry over. A pre-existing, backend-independent bug, unrelated
to the Molstar migration itself but found and fixed alongside the race.

**Files**: `src/modules/representations/useRepresentations.js`:
`associateClipTrans`.

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Not yet exercised by the user's own manual testing (proactive fix, no
reported symptom to re-confirm against).

**7g-iv status check, same pass**: asked the user directly; their own
observation is that the "second representation intermittently not showing"
symptom does not currently seem to happen. **Explicitly NOT marked resolved**
-- never deliberately reproduced/re-tested, so this is "hasn't been seen,"
not "confirmed fixed." Plausible it was fixed as a side effect of the several
unawaited-creation races found and fixed elsewhere in 7g (same suspected root
cause, per this symptom's own original scoping note above), but that's a
guess. Left open in the roadmap; revisit with a deliberate repro attempt if it
resurfaces.

**User's own call**: move on to Phase 7h (trajectories) rather than chase
7g-iv further right now.

## Phase 7h: trajectories (scoped this pass; not yet implemented -- confirm checkpoints before starting)

**Goal**: give the Molstar backend a real trajectory-playback equivalent to
NGL's, wired into the actual app (real UI trigger, real storage bookkeeping,
real per-tick seek) -- not the standalone Phase 6 spike, which only proves
the raw Molstar API calls work in isolation behind a dev-only route.

**Research done this pass, precise, not from memory** (full agent report
available if needed; summarizing the load-bearing facts below):

**Two playback modes exist under NGL today, and they are NOT equally real**:
1. **"Fit clip in timeline" (`settingsFit.fit === true`, the `fitFrames`
   computed in `useTimeline.js`/`TrajectoryControls.vue`)**: an **explicit
   seek every tick** -- `Timeline.vue`'s own `playTimeline()` `setInterval`
   (the SAME clock that already drives camera orientation every tick, wired
   for Molstar back in Phase 7f) -> `onTimeChanged` -> `setFrameActions` ->
   `frameFit(timer, moment)` (`useTimeline.js`) computes a target trajectory
   frame purely from `timer` and the clip's `settingsFit` (`step`/`timeout`/
   `range`/`bounce`), then calls `setCurrentFrame(currTraj.value, currTrjFr)`.
   No drift possible by construction -- it's continuous re-seeking, not
   autoplay. This is the mode `TrajectoryControls.vue`'s own UI (range/step/
   timeout/bounce/fit sliders) is built entirely around; it's the *only* mode
   with a real, exercised UI surface.
2. **"Unfitted" free-run (`settingsFit.fit === false`, the default)**: NGL's
   own `TrajectoryPlayer` (`ngl/useStage.js`) free-runs on its own internal
   clock, decoupled from biomovies's own `timer.value`. biomovies only ever
   calls `playTrajectory()`/`pauseTrajectory()` **once**, on a 'kf'/'fr'
   moment transition -- and NGL's own `frameChanged` signal is never wired
   back into biomovies's state (`ngl/useComponents.js`, fully commented out),
   so `player.frame` doesn't even track what's actually showing while this
   mode runs. `TrajectoryControls.vue`'s own direct `playTrajectory()`/
   `pauseTrajectory()`/`updatePlayerSetting()` call sites are themselves
   commented out in the master play/pause toggle -- this mode is
   half-vestigial under NGL itself today, not just unported to Molstar.

**Trajectories inside transitions are entirely disabled under NGL today,
not just unported**: both the 'kf' and 'fr' cases in `useTimeline.js`'s
`setFrameActions` have their transition-trajectory sub-branch fully
commented out, and `getTransTrajectoryStatus` (`structureStorage.js`) has no
live caller anywhere. `structureStorage.js`'s own transition-creation code
still carries a literal `// TODO TRAJECTORIES!!!!!` comment. Confirmed real,
pre-existing, backend-independent gap -- out of scope for "give Molstar
parity with NGL," since there is no NGL behavior to have parity with here.

**Molstar's existing Phase 6 spike (`molstar/useComponents.js`'s
`loadTrajectoryToStage`, `molstar/useTrajectories.js`'s `getModelRef`/
`setFrame`/`getFrameCount`) proves the raw API works but is not wired to the
real app**: `MolstarViewport.vue` only calls it when `props.trajPath` is
truthy, and `trajPath` is a prop **only ever populated by the standalone
`/molstar-spike?path=...&trajPath=...` dev route** -- the real `Main.vue`
(which swaps viewports via `useMolstarBackend`) passes `isTraj` down but
never `trajPath`, so the real dev-flag-toggle path can never reach
`loadTrajectoryToStage` today. The spike function itself also never
registers into `getCurrentStructureRef` (so nothing else in
`molstar/useComponents.js` knows a trajectory-backed structure exists) and
never touches `structureStorage.js` (no `frameCount`/`settingsFit`
bookkeeping the way NGL's own `loadFileToStage` trajectory branch already
does).

**Molstar has no `TrajectoryPlayer`-equivalent object to call `.play()`/
`.pause()` on**: `molstar/useTrajectories.js`'s own header comment already
confirms (from reading Molstar's built-in `AnimateModelIndex` animation in
full) that setting a model's `modelIndex` param directly IS the real
seek-to-frame primitive -- there's no abstraction layer to build against for
autoplay; a free-running mode would need either biomovies's own interval
calling `setFrame` repeatedly, or genuinely driving Molstar's own
`AnimateModelIndex` through `plugin.managers.animation` (a materially new
integration, not present anywhere in this codebase yet).

**The IPC/file-loading layer is already fully backend-agnostic, reusable
as-is**: `openTrajectoryFiles`/the `'new-project-traj'` message/`shared.trajPath`/
the real `'traj-content'` IPC handler (`background.js`/`fs-module.js`) have
nothing NGL-specific about them on the main-process side -- they just read
raw bytes and set `shared.trajPath`/`shared.isTraj`, then send `file-open`.
Only the renderer side (today, only `ngl/useComponents.js`'s own
`loadFileToStage` trajectory branch) needs a Molstar equivalent call site.
One real wrinkle: the extension->format remapping table is backend-specific
(`settings.trajectory_equivalences`, NGL ids like `nc`, vs. Molstar's own
already-existing `COORDINATES_FORMAT_BY_EXTENSION` in
`molstar/useComponents.js`, ids like `nctraj`) -- not reusable verbatim
between backends, but Molstar's own table already exists from Phase 6.

**Draft checkpoint breakdown** (mode 2 -- free-running "unfitted" playback --
deliberately excluded from this breakdown; see reasoning below; scope each
checkpoint in detail immediately before starting, same discipline as every
prior phase):
- **7h-i**: real trajectory loading reaching Molstar through the actual app
  flow, not the dev-only spike route -- `MolstarViewport.vue`'s real
  `onMounted` path branches on `isTraj`/`shared.trajPath` the same way
  `ngl/useComponents.js`'s `loadFileToStage` already does (reusing the real
  `'traj-content'` IPC handler, not the dev-only `molstar-dev-read-binary-file`
  one), calls the existing `loadTrajectoryToStage`, registers the resulting
  structure into whatever `useComponents.js` uses for "the current structure"
  (today: `currentStructureRef`, currently only set by `loadFileToStage`), and
  performs the same `structureStorage.js` bookkeeping NGL's own branch does
  (`setControlFrames(..., 'frameCount')`, `setTrajectorySettingsPropFit`/
  `setTrajectorySettingsFit` for a fresh vs. project load, `setAllFrameCount`
  for template frame-count mismatches).
- **7h-ii**: the real, exercised playback path -- `frameFit`'s own
  `setCurrentFrame(currTraj.value, currTrjFr)` call gains a `useMolstarBackend`
  branch calling `molstar/useTrajectories.js`'s `setFrame(plugin, modelRef,
  frameIndex)` instead, mirroring exactly how Phase 7f already gave
  `applyOrientationToMolstar` a second target for the same per-tick clock.
  This alone covers the ONLY mode `TrajectoryControls.vue`'s own real UI
  drives.
- **7h-iii (maybe descoped entirely, needs a decision before starting)**:
  mode 2 (unfitted free-run) for Molstar. Given it's already half-vestigial
  under NGL itself (dead UI call sites, unobserved frame-changed signal) and
  Molstar has no ready-made player-object equivalent to lean on, this may not
  be worth building real parity for -- an option worth raising with the user
  explicitly rather than assuming: either (a) build it properly (biomovies's
  own interval driving repeated `setFrame`, reimplementing NGL's step/
  timeout/bounce/loop math against Molstar), (b) leave it NGL-only for now
  (Molstar branch just no-ops or warns), matching how transitions+trajectories
  are ALSO NGL-only-and-incomplete today, or (c) use this as the opportunity
  to actually wire Molstar's own `AnimateModelIndex` animation (closer to
  NGL's real decoupled-clock behavior, but new integration surface).

**Not decided yet, needs confirming when this phase actually starts**: whether
7h-i's real IPC wiring should also finally connect `checkTrajectory`-style
readiness waiting (NGL's own `useTrajectories.js` has this but its own
`loadFileToStage` branch never calls it either, so parity doesn't obviously
require it) or is safe to treat as synchronous like the Molstar spike's own
`getFrameCount` already does.

**7h-iii decided**: the user's own call -- descope mode 2 (unfitted
free-run) for Molstar for now. It's already half-vestigial under NGL itself
(dead UI call sites, no frame-changed feedback wired), so building real
parity has low payoff relative to the cost. The Molstar branch, wherever it
would apply, no-ops or warns rather than silently doing nothing unexplained
-- matching this migration's own established discipline (Molstar empty-
selection errors, `[[feedback_molstar_empty_selection]]`) of surfacing gaps
with a clear, specific message rather than a silent no-op. 7h-i/7h-ii (below)
are the only checkpoints being implemented this phase.

### 7h-i/7h-ii (done, this pass; real-flow assumptions not yet live-tested)

**Design, following straight from the research above**:

- `molstar/useComponents.js`: extracted `loadFileToStage`'s own non-project
  branch (createModel -> createStructure -> selection+representation ->
  storage bookkeeping -> real auto-framed initial orientation) into a shared
  `createBootstrapRepresentation(plugin, trajectory)`, unchanged in its own
  logic. `loadTrajectoryToStage` now calls this too (instead of the Phase 6
  spike's own `applyPreset(trajectory, 'default')`) once it has built the
  combined model+coordinates `trajectory` cell -- confirmed safe by reading
  Molstar's own reference `Viewer.loadTrajectory()` (`node_modules/molstar/
  lib/apps/viewer/app.js`) in full: it feeds that SAME kind of combined cell
  into `applyPreset` exactly the way a plain `parseTrajectory()` result would
  go, and `createModel`/`createStructure` (read in full too) don't read back
  which transformer produced their input -- so reusing the exact bootstrap
  path a trajectory-less load already uses (proven across all of Phase 7's
  own manual testing) should behave identically. **Not yet live-verified**:
  whether `createStructure` against a model built from
  `TrajectoryFromModelAndCoordinates` renders/behaves identically to one
  built from a plain `parseTrajectory()` -- reasoned from reading the
  builders' own source, not observed. `loadTrajectoryToStage` also now
  performs the same `frameCount`/`settingsFit.range` storage bookkeeping
  `ngl/useComponents.js`'s own trajectory branch already does (via
  `getFrameCount` reading the trajectory cell synchronously, no
  `checkTrajectory`-style wait needed, matching the Phase 6 spike's own
  assumption), and returns `{trajectoryRef, structureRef, modelRef}` directly
  instead of a raw cell the caller had to re-derive `modelRef` from via
  `getModelRef`'s own hierarchy-manager lookup.
- New `currentModelRef`/`getCurrentModelRef()` module-level singleton
  (`molstar/useComponents.js`), mirroring `currentStructureRef`/
  `getCurrentStructureRef()`'s own existing pattern exactly -- needed so
  `useTimeline.js`'s `frameFit` (7h-ii) can reach "the current model" without
  MolstarViewport.vue having to thread it through explicitly.
- `MolstarViewport.vue`: `onMounted` now also checks `props.isTraj === 'true'`
  (the real signal `Main.vue` already passes down, same as real
  `Viewport.vue`), fetching trajectory content via the real `'traj-content'`
  IPC handler (`background.js`, no path argument -- the main process resolves
  `shared.trajPath` itself) instead of only ever reaching
  `loadTrajectoryToStage` through the dev-only `trajPath` query param's
  `molstar-dev-read-binary-file` handler. That dev-only route (the standalone
  `/molstar-spike?...&trajPath=...` harness) is left intact, just updated to
  match `loadTrajectoryToStage`'s new return shape -- both routes now funnel
  through the exact same function.
- `useTimeline.js`: `frameFit`'s own `setCurrentFrame(currTraj.value,
  currTrjFr)` call gained a `useMolstarBackend` branch calling
  `molstar/useTrajectories.js`'s `setFrame(plugin, modelRef, currTrjFr - 1)`
  (the `- 1` converts `currTrjFr`'s own 1-indexed convention, confirmed from
  this same function's "traj starts at 1" comments, to Molstar's 0-indexed
  `modelIndex`, confirmed from `ModelFromTrajectory`'s own `{modelIndex: 0}`
  default) -- mirrors exactly how Phase 7f already gave
  `applyOrientationToMolstar` a second target for the same per-tick clock, no
  new design needed.
- Also fixed, found while wiring 7h-ii: enabling real `isTraj` for Molstar
  makes `setFrameActions`'s own mode-2 call sites (`playTrajectory()`/
  `pauseTrajectory()`, gated on `!fitFrames.value`) newly reachable under the
  Molstar backend for the first time -- previously unreachable, since
  `isTraj` could never be true for Molstar at all before this pass. Those
  call NGL's own `player.object.play()/.pause()` directly, and `player.object`
  is always null under Molstar (no NGL trajectory player is ever created
  there) -- would throw. New `playOrPauseTrajectory(play)` guards all three
  real call sites ('kf'/'fr'/'bk' cases), warning once instead of silently
  no-oping, matching 7h-iii's own descope decision (mode 2 stays NGL-only)
  with a clear message rather than a crash.

**Files**: `src/modules/molstar/useComponents.js` (`createBootstrapRepresentation`
extracted; `currentModelRef`/`getCurrentModelRef`; `loadTrajectoryToStage`
rewritten); `src/components/representation/MolstarViewport.vue` (`onMounted`'s
`isTraj`/dev-route branching, updated return-shape handling); `src/modules/
timeline/useTimeline.js` (`getMolstarModules` loader extended;
`playOrPauseTrajectory`; `frameFit`'s Molstar branch).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet exercised by the user's own manual testing** -- this is genuinely
new integration surface (the `createStructure`-from-combined-model question
flagged above specifically), unlike most of this migration's other fixes
which reused already-proven call shapes. Loading a real project with a real
trajectory under the Molstar backend, and scrubbing/fitting it in the
timeline, is the real test.

**Real bug found immediately by the user's own re-test, fixed same pass --
blank screen, not the `createStructure`-from-combined-model question**:
`Timeline.vue`'s own toolbar frame counter (`totalTrjFrames`, its own
`{{ currTrjFrame }} / {{ totalTrjFrames }}` template interpolations) called
`getFrameCount()` (`ngl/useTrajectories.js`) unconditionally on every render
-- reads NGL's own live player object directly, which is always null under
Molstar (no NGL player is ever created there), so it threw `Cannot read
properties of null (reading 'traj')` the instant the toolbar rendered with a
real trajectory loaded. Vue has no error boundary here, so the uncaught
render error blanked the whole app. Root-caused, not guessed, from the
stack trace: the crash fired from inside `Timeline.vue`'s render, triggered
by `MolstarViewport.vue`'s own `setFlagStatus('stageLoaded', true)` --
meaning `loadTrajectoryToStage` itself (the genuinely new, previously-
unverified part) had already completed without error by that point. Good
signal that the `createStructure`-from-combined-model assumption held.

Fixed by having `totalTrjFrames` read the exact same `settingsFit.frameCount`
out of storage `trjRange` (right next to it, unaffected, already worked
correctly for both backends) already does, instead of NGL's live player --
correct for both backends since Phase 7h-i's own `loadTrajectoryToStage`
already writes this value into storage for Molstar too. `getFrameCount` is
now unused in `Timeline.vue` and was dropped from its own `useTrajectories()`
destructure. Did not touch two adjacent, still-dead `pauseTrajectory()`/
`playTrajectory()` call sites found while reading this file
(`Timeline.vue`'s own `modelFitFrames` setter; `TrajectoryControls.vue`'s own
`modelPlayer` setter) -- both sit behind UI that's already commented out of
their own templates, unreachable regardless of backend, not a live crash risk.

**Files**: `src/components/timeline/Timeline.vue` (`totalTrjFrames`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming the trajectory actually loads and displays correctly (not just
"no longer crashes") remains for the user.

**User confirmed dcd/netcdf/xtc all load and display correctly.** Second
crash found by the user's own immediate follow-up test -- adding a real
transition (not a fade) between two clips that both have trajectories:

Uncaught in `getTrajectorySettingsPropFit` (`structureStorage.js`), same
blank-screen-via-uncaught-render-error shape as the first bug. Root cause: a
transition built from two clips stores its trajectory as separate
`init_traj`/`end_traj` blocks (`insertTransitionToRepresentations`,
confirmed earlier in this phase's own research), not the single
`.trajectory` every clip/fade has -- `getTrajectorySettingsPropFit` assumes
the latter unconditionally. `currTimelineClip` (`getControlFrames`) becomes
a transition's own id the instant the cursor is anywhere within one
(`setFrameActions`'s own `setControlFrames(moment.representation,
'currentTimelineClip')`, unconditional, not gated on whether
trajectories-in-transitions logic ever runs) -- so `trjRange` and the new
`totalTrjFrames` (this same pass) both threw the moment the cursor entered a
two-clip transition, regardless of backend. **A real, pre-existing gap in
this same file, not something this pass introduced** -- confirmed by finding
that the sibling `trjIsActive` computed, right next to both, ALREADY guards
its own equivalent read (`getTrajectoryStatus`) with a try/catch for exactly
this reason; `trjRange` (pre-existing) and `totalTrjFrames` (this phase) just
never had the same guard. It never surfaced before because nothing rendered
these two specific computeds' values while the cursor sat inside a two-clip
transition with a real trajectory loaded until this exact test.

Fixed by adding the same try/catch guard `trjIsActive` already has to both
`trjRange` and `totalTrjFrames`, falling back to `[0, 0]`/`0` respectively --
consistent with 7g's own "trajectories inside transitions are entirely
disabled, out of scope" finding: no real per-side value to show for a true
two-clip transition anyway, so degrading gracefully is correct, not a
stopgap.

**Files**: `src/components/timeline/Timeline.vue` (`trjRange`,
`totalTrjFrames`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
User confirmed the transition itself displays/works correctly visually;
re-confirming the toolbar no longer crashes when the cursor is inside it,
and re-confirming playback (the user's own next reported test, same
underlying crash) remain to re-check.

**Both confirmed working by the user's own re-test** -- toolbar no longer
crashes with the cursor inside a two-clip trajectory transition, and
playback runs through one cleanly. This closes Phase 7h's own two
implemented checkpoints (7h-i/7h-ii); 7h-iii (mode 2, unfitted free-run)
stays deliberately descoped per the earlier decision. **Phase 7h is done.**

## Phase 7i-prep: real project loading for Molstar (scoped and implemented this pass)

**Why "7i-prep", not "7i"**: the roadmap calls Phase 7i "the actual switch" --
removing the dev-only backend flag entirely. Opening an existing saved
project under Molstar (this checkpoint) and real undo/redo (explicitly
deferred, see below) are both real prerequisites for that, not the switch
itself -- `loadFileToStage`'s own `isProject === 'true'` branch fell back to
Molstar's untracked default preset before this pass, with nothing persisted
ever replayed.

**Research done this pass, precise, not from memory** (full agent report
available if needed; summarizing the load-bearing facts):

- NGL's own project-open path (`ngl/useComponents.js`'s `loadFileToStage`,
  `isProject === 'true'` branch) is a **separate, hand-duplicated
  implementation** -- it does NOT call `useStructureHistory.js`'s
  `redrawStage`/`loadAndDraw` at all. Those two are the **undo/redo** path
  only (`loadAndDraw` re-runs `setStructureStorage` from an in-memory history
  snapshot, tears down via `deleteAllRepresentations`/`deleteAllLabels`, then
  calls `redrawStage`).
- The persisted project JSON reaching `structureStorage.js` (`Home.vue`'s own
  `'file-open'` handler calling `setStructureStorage(...)`) happens entirely
  BEFORE either viewport even mounts, and is already 100% backend-agnostic --
  no work needed there.
- Camera-orientation replay during playback (`useTimeline.js`'s
  `setFrameActions` -> `applyOrientationToMolstar`) is **already
  backend-aware** from Phase 7f -- not part of this gap at all.
- **`commonRepresentations.js` was NOT 100% NGL-only the way earlier phases'
  own notes assumed** -- `cloneRepresentation`/`cloneListOfRepresentations`
  (used by `redrawStage` for the representation-cloning step) already have
  real Molstar support from 7c-iii-c/7g. Only `cloneAllMeasurements`/
  `cloneAllLabels`/`cloneAllTransLabels` (measurements/labels) and
  `deleteAllRepresentations`/`deleteAllLabels` (teardown) -- the functions
  `redrawStage`/`loadAndDraw` specifically use, not the ones `cloneClip`/
  transitions use -- were still 100% NGL-only.
- `drawAllCaptions`/`removeAllCaptions` are pure DOM (`document.querySelector`),
  never NGL-coupled at all -- no fix needed.
- Nothing currently blocks a user from toggling Molstar then opening a
  project -- it just silently lands in the untracked-preset fallback with
  nothing persisted rendered, no crash, no warning.

**Two scope decisions made with the user before implementing**:
1. **Project loading only, not undo/redo wiring** -- `redrawStage` becoming
   Molstar-capable also happens to unblock real Molstar undo/redo (it's the
   shared rebuild mechanism), but the `undo`/`redo` IPC listeners themselves
   are never wired up for `MolstarViewport.vue` at all, and stay that way --
   a separate, later checkpoint.
2. **Project-without-trajectory first** -- opening a project that also has a
   trajectory is a real, compounding edge case (`loadTrajectoryToStage`
   always builds its own bootstrap representation, which would duplicate
   what `redrawStage` replays) -- structurally, `MolstarViewport.vue`'s own
   `isTraj` branch already runs BEFORE the `isProject` branch and is
   untouched this pass, so this combination continues to behave exactly as
   before (trajectory wins, project's own persisted representations aren't
   replayed) -- an existing, already-flagged gap, not newly introduced or
   silently papered over.

**A third gap found mid-research, also decided with the user**: redrawing
measurements/labels from scratch (project reopen) needs a real NGL-atom-
selector-string -> Molstar-Loci parser that doesn't exist anywhere in this
codebase -- every other measurement/label fix in this migration worked by
reading a Loci back off an ALREADY-LIVE Molstar node (cloning), which doesn't
apply when nothing has been drawn yet. **Decided: defer, ship the rest** --
representations/clips/keyframes/camera/teardown work now; measurement/label
redraw warns once per call (not per item) instead of crashing or silently
doing nothing, a separate, explicitly-flagged follow-up.

**Design/implementation**:
- `molstar/useEntityRefs.js`: new `getAllRefs()` -- full-teardown needs to
  enumerate every currently-registered `[id, ref]` pair; there's no
  Molstar-side equivalent of NGL's `Component.removeAllRepresentations()` to
  ask directly.
- `commonRepresentations.js`: `deleteAllRepresentations`'s Molstar branch
  wipes EVERY registered ref (parent-aware deletion, mirroring
  `deleteRepresentation`'s own established reasoning) since
  `molstar/useEntityRefs.js` is one shared registry across every entity kind
  (unlike NGL's own reprList/annotations split) -- `deleteAllLabels`'s own
  Molstar branch is consequently a no-op, not an oversight.
  `cloneAllMeasurements`/`cloneAllLabels`/`cloneAllTransLabels` each warn
  once and return under Molstar (the deferred gap above).
- `useStructureHistory.js`: `redrawStage` now actually `await`s its own
  per-clip `cloneListOfRepresentations` call (it was already declared
  `async` but never awaited anything -- under Molstar that call is genuinely
  async, so the auto-fit camera reset used to fire before anything existed,
  the same "zoomed" race already found and fixed repeatedly this phase) and
  gained a `useMolstarBackend` branch on its own trailing `stage.autoView()`
  (`plugin.managers.camera.reset()`, the same equivalent established in
  Phase 7h-i). `redrawStage` is now exported from the composable.
- `molstar/useComponents.js`: `loadFileToStage`'s `isProject === 'true'`
  branch now creates the model/structure only (`createModel`+`createStructure`,
  no bootstrap representation -- a project has its own real persisted
  representation ids, not the hardcoded bootstrap one) and stops there,
  deliberately leaving representation replay to the caller.
- `MolstarViewport.vue`: after `loadFileToStage` returns for a real project
  load, `await`s `useStructureHistory.js`'s own `redrawStage(stage)` directly
  -- NOT called from inside `molstar/useComponents.js` itself, since that
  would be a real circular import (`useStructureHistory.js` ->
  `commonRepresentations.js` -> its own `getMolstarModules()` already
  dynamically imports `molstar/useComponents.js`). `setCurrentRepresentation`
  now resolves `getFirstClip()` for a real project load too (same accessor
  real `Viewport.vue`'s own project branch already uses), instead of only
  ever working for a fresh non-project file.

**Files**: `src/modules/molstar/useEntityRefs.js` (`getAllRefs`);
`src/modules/representations/commonRepresentations.js`
(`deleteAllRepresentations`/`deleteAllLabels`/`cloneAllMeasurements`/
`cloneAllLabels`/`cloneAllTransLabels`, `getMolstarModules()` loader
extended); `src/modules/structure/useStructureHistory.js` (`redrawStage`
awaited + Molstar branch, new lazy loader, exported); `src/modules/molstar/
useComponents.js` (`loadFileToStage`'s `isProject` branch);
`src/components/representation/MolstarViewport.vue` (`onMounted`'s project
branch, `setCurrentRepresentation`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds (no new
circular-import warnings from the new `useStructureHistory`/
`useEntityRefs`-derived import paths); `codesign --sign - --force --deep` +
`--verify --deep --strict` both pass. **Not yet exercised by the user's own
manual testing** -- opening a real saved project under the Molstar backend
(representations/clips/keyframes/camera all replaying correctly, no
measurements/labels expected to appear per the deferred gap above) is the
real test.

### Phase 7i-prep follow-up (done, this pass)

**User's own re-test of a basic project (no distances/labels/trajectory
yet)**: representations/clips/keyframes/camera all replayed correctly.
Two real gaps found, both fixed same pass:

1. **Captions never appeared at all on reopen.** Root cause: nothing
   Molstar-specific -- `MolstarViewport.vue` simply never called
   `useCaptions.js`'s own `drawCaptions`/`getAllCaptions` anywhere in its
   `onMounted`, unlike real `Viewport.vue`, which always has. Confirmed
   `drawCaptions`/`getAllCaptions` (and the whole caption stack underneath,
   `commonRepresentations.js`'s `drawAllCaptions`) are pure
   `document.querySelector`/storage reads, never NGL-coupled at all -- no
   backend branch needed, just the missing call site. Fixed by adding the
   same call `Viewport.vue` already makes, right after `setCurrentRepresentation`.

2. **The whole structure stays visible when the timeline cursor is in a blank
   region (no clip/transition active) -- should hide, matching NGL.** Root
   cause: the 'bk' case in `setFrameActions` (`useTimeline.js`) only ever
   called `setComponentVisibility(false, stage)` (`ngl/useComponents.js`),
   which calls `.setVisibility()` on the CURRENT NGL Component -- but `stage`
   here is `useTimeline.js`'s own top-level `getStage()` (the NGL stage
   singleton), which is never created at all while Molstar is active (only
   real `Viewport.vue`'s own `onMounted` ever calls NGL's `createStage()`,
   and it never mounts alongside `MolstarViewport.vue`). So this silently did
   nothing under Molstar -- not a crash, just a structural no-op, exactly
   matching the reported symptom. Deeper reason it needs its OWN fix rather
   than reusing the 7g-i visibility sweep as-is: NGL has a single
   Component-level visibility switch layered on top of every representation's
   own visibility (which is what "hide everything" means there); Molstar has
   no equivalent master switch, only each representation's own. Fixed with a
   new `setAllMolstarRepresentationsVisible(status)` (mirrors
   `applyOrientationToMolstar`/`setMolstarInteractionEnabled`'s own shape) that
   hides every currently-registered ref directly (representations,
   measurements, AND labels alike -- one shared registry). Confirmed safe
   regardless of ordering with the 'kf'/'fr' cases' own
   `setRepresentationsVisibility`/`setLabelsVisibility` sweeps (7g-i): both are
   already ABSOLUTE sweeps over every known id (own -> visible, everyone else
   -> hidden), not toggles, so moving from blank back into a clip/transition
   re-derives full visibility from scratch regardless of what this left hidden.

**Files**: `src/components/representation/MolstarViewport.vue` (captions);
`src/modules/timeline/useTimeline.js` (`setAllMolstarRepresentationsVisible`,
wired into the 'bk' case, `getMolstarModules()` loader extended).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming both fixes, and testing with distances/labels/trajectories in
a reopened project (distances/labels expected to still not appear, per the
already-deferred parser gap; trajectory+project interaction also still
deferred), remain for the user.

**Both confirmed working. New, more serious bug found by the user's own
re-test with a project containing transitions/fades**: reopening such a
project under Molstar shows the WRONG representation (looks like an
uninitialized/default one, not the saved one) at what the user describes as
"the 1st frame," fails to apply opacity during the fade-in (shows at 100%
instead of fading), then loses the representation entirely for the fade-in's
own clip and shows NOTHING for the rest of the project (transition, new
clip, fade-out) -- a single-structure project with the same features
(captions, fades) works correctly.

**Root cause not 100% confirmed via live testing (can't run the app myself),
but two concrete, real gaps found by reading the code, both plausible
matches for "everything after some point in the timeline breaks"**:

1. `redrawStage`'s own per-clip `for`-loop (`useStructureHistory.js`) had NO
   error isolation around `await cloneListOfRepresentations(clp, stage)` --
   if even ONE clip/transition's own representation-cloning throws or
   rejects (see #2), the `await` propagates the failure straight out of the
   `for`-loop, silently abandoning every clip/transition still left to
   process. This is an exact structural match for "no more representation in
   the rest of the project" -- whatever failed, everything AFTER it in
   iteration order would show nothing, while everything BEFORE it would have
   already been drawn correctly.
2. `cloneListOfRepresentations`'s own per-representation `.map()` callback
   (`commonRepresentations.js`) had no try/catch either -- a single
   representation's `newProps`-building code throwing synchronously (before
   `cloneRepresentation`'s own internal try/catch, Molstar branch, even runs)
   would reject the whole `Promise.all` for that clip, which is exactly what
   #1 then propagates further.

Neither of these needed to be Molstar-specific to explain the symptom --
NGL's OWN `redrawStage`/`cloneListOfRepresentations` had the identical
missing-error-isolation gap, just never manifested since NGL's own branch of
`cloneRepresentation` doesn't call through Molstar's own keyword-selection
resolver at all (a different, established code path -- less prone to hitting
whatever specific input `getKeywordSelection`/`resolveMolstarType` might
reject that NGL's own `drawNewRepresentation` tolerates).

**Fixed proactively -- error isolation added at both layers**, logging
clearly via `console.error` instead of failing silently, so remaining
clips/representations still get processed AND the real underlying failure
(if this doesn't fully resolve the symptom) will be visible in DevTools on
the next test, rather than a silent, total loss of everything downstream.

**A second, separate, CONFIRMED bug found while investigating (not
speculative)**: `Timeline.vue`'s own project-load initial-orientation code
(`if(isProject.value == 'true') { ... setStageOrientation(stage, init_orientation) ... }`)
calls the NGL-only `setStageOrientation` unconditionally, on `stage` (this
file's own `getStage()` -- always the NGL singleton, never created while
Molstar is active, same "silent no-op" category as the 'bk'-visibility bug
fixed earlier this phase). The initial camera pose on a reopened project's
first keyframe was never applied under Molstar at all. Fixed by also calling
`applyOrientationToMolstar` (now exported from `useTimeline.js`, same
seam `setFrameActions`'s own 'kf'/'fr' cases already use, Phase 7f-ii) when
`useMolstarBackend.value`.

**Files**: `src/modules/representations/commonRepresentations.js`
(`cloneListOfRepresentations`'s per-item try/catch);
`src/modules/structure/useStructureHistory.js` (`redrawStage`'s per-clip
try/catch); `src/modules/timeline/useTimeline.js` (`applyOrientationToMolstar`
exported); `src/components/timeline/Timeline.vue` (project-load initial
orientation now Molstar-aware).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user** -- whether the error isolation actually
resolves the transition/fade project-reopen symptom, or merely surfaces the
real underlying error more clearly for a further fix, is the open question.

**Clarified by the user's own follow-up (no error messages, similar
behavior)**: the previous report's exact scenario was mis-described in
retelling -- LIVE-creating a transition with a trajectory loaded works
correctly (trajectory pausing during a fade/transition is the already-known,
accepted 7h-iii limitation, confirmed no issue there). The actual, reproducible
bug is specifically: a project with a trajectory and NO transitions at all,
which works fine while editing live, but breaks on save+reopen. This is
exactly the "project+trajectory" combination explicitly deferred when 7i-prep
was first scoped ("project-without-trajectory first"), now confirmed as the
root cause of every symptom reported, not a new mystery:
`MolstarViewport.vue`'s own `isTraj` branch ran BEFORE (and instead of) the
`isProject` branch's own `redrawStage` call -- `loadTrajectoryToStage` always
called `createBootstrapRepresentation` regardless of `isProject`, so a
reopened trajectory project always got a brand-new, untracked ball+stick/
secondary-structure bootstrap representation (registered under the fixed
`globals.representations.first_repr_id`, which matches no real persisted
clip) instead of ever replaying the project's own real one. The real
representation's storage was completely unaffected (why the Representation
box always showed the correct saved values) -- it was simply never drawn.
The untracked bootstrap rep's id belongs to no clip, so the visibility sweep
never manages it consistently, explaining the inconsistent
showing/disappearing throughout playback.

## Phase 7i-prep, project+trajectory (done, this pass)

**Design**: mirrors `loadFileToStage`'s own `isProject` branch exactly.
`loadTrajectoryToStage` gained an `isProject` param -- when `'true'`, builds
the model/structure only (`createModel`+`createStructure` off the combined
`TrajectoryFromModelAndCoordinates` cell, no representation) instead of
calling `createBootstrapRepresentation`, and skips backfilling `range`/
`frameCount` (a reopened project's own clip(s) already persisted their real
values when last saved -- nothing to derive). `MolstarViewport.vue`'s own
`redrawStage(stage)` call is pulled out of the plain-file `else` branch into
an unconditional check after all three loading branches (`trajPath`
dev-route, real `isTraj`, plain file), so a reopened project gets its real
representations replayed regardless of whether it also has a trajectory.

**Files**: `src/modules/molstar/useComponents.js` (`loadTrajectoryToStage`'s
new `isProject` param/branch); `src/components/representation/MolstarViewport.vue`
(`redrawStage` call site moved, `isProject` threaded into both trajectory
loading branches).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet exercised by the user's own manual testing** -- saving and
reopening a project with a trajectory (no transitions) is the real test;
the earlier two structural fixes (redrawStage/cloneListOfRepresentations
error isolation) remain in place as defense-in-depth regardless.

**User confirmed working. Moved on to real undo/redo wiring for Molstar**
(the user's own choice among three options: this, the measurement/label
parser, or scoping the actual 7i cutover).

## Real undo/redo for Molstar (done, this pass)

**Design**: `redrawStage`/`deleteAllRepresentations`/`deleteAllLabels`
already had real Molstar support from earlier this phase -- the only actual
gap was that `MolstarViewport.vue` never wired the `"undo"`/`"redo"` IPC
listeners at all (real `Viewport.vue`'s own `onMounted` always has). Added
them the same way, calling `undo(stage)`/`redo(stage)`
(`useStructureHistory.js`) with the Molstar plugin as `stage` -- every
Molstar-aware branch those functions reach resolves the live plugin
internally and ignores this argument entirely, the same "harmless to pass"
convention already established throughout this migration. Also added
listener cleanup in `onBeforeUnmount` (this file has no `"project-close"`
handler the way real `Viewport.vue` does -- a much larger, unrelated block
covering recording/HD export/etc, out of scope here -- but removing just the
two listeners just added avoids leaking a stale closure over this mount's
own disposed `stage` if the same renderer later mounts a fresh instance).

**Two more real gaps found and fixed while making this genuinely exercised
for the first time** (both were previously "off the hook" since nothing
ever called `loadAndDraw` under Molstar before this):
1. `loadAndDraw` (`useStructureHistory.js`) called `deleteAllRepresentations`/
   `redrawStage` without awaiting either, and `deleteAllRepresentations`'s
   own Molstar branch was itself fire-and-forget (`.then()` without
   returning it) -- the same "zoomed"-race class of bug already fixed
   repeatedly in this migration for CREATION, here in reverse: the redrawn
   representations could start being created before the old ones had
   actually finished being torn down. Fixed by having
   `deleteAllRepresentations` return its own promise and `loadAndDraw` await
   both steps in order (now itself `async`; `undo`/`redo` await it in turn).
2. `loadAndDraw`'s own `stage.setParameters({ cameraType: ... })` is an
   NGL Stage method, called unconditionally -- `stage` is the Molstar plugin
   under that backend, which would throw. No direct Molstar equivalent
   exists (camera projection mode is carried per-orientation-snapshot there,
   `matrixToSnapshot`'s own `mode` param, Phase 7f-ii, not a persistent
   stage-level setting) -- guarded to skip for Molstar rather than invent one.

**Files**: `src/components/representation/MolstarViewport.vue` (`undo`/`redo`
IPC wiring + cleanup); `src/modules/structure/useStructureHistory.js`
(`loadAndDraw` now `async`/awaited, `stage.setParameters` guarded; `undo`/
`redo` await it); `src/modules/representations/commonRepresentations.js`
(`deleteAllRepresentations` returns its own promise).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet exercised by the user's own manual testing** -- undo/redo under
the Molstar backend (representations/measurements-and-labels-per-the-
deferred-gap/captions/camera all expected to replay the same way project
reopen already does) is the real test.

**User confirmed working. Moved on to the deferred measurement/label
redraw parser** (the user's own choice between this and scoping the actual
7i cutover).

## Measurement/label redraw parser (done, this pass)

**Design**: `molstar/useSelections.js` gained the real parser this migration
had deferred since Phase 3 -- NGL's own persisted single-atom selector
(`${resnum}:${chain}.${atomname}/${model}`, confirmed by reading every
producer of the string: `ngl/mouseObserver.js`'s click-to-create,
`structure/useLabels.js`'s `createLabel`, `structure/useMeasurements.js`'s
`createDistance`/`createAngle`) is a much narrower grammar than NGL's own
full selection language -- exactly one atom, no boolean combinators -- so
this is its own small parser (`parseAtomSelector`/`createAtomSelectorQuery`),
not an extension of the existing `parseCustomSelection` (a different grammar,
residue/range selections for whole representations). Built the query via
`MS.struct.generator.atomGroups` with `auth_asym_id`/`auth_seq_id` (already
confirmed valid, `createAtomGroupSelection`'s own precedent) plus two newly
confirmed atom-property keys read directly from Molstar's own
`structure-query.js` symbol table rather than guessed: `auth_atom_id` (atom
name) and `modelIndex` (ANDed into the same `atom-test` slot -- `atomGroups`
has no dedicated model slot, and it's just a boolean expression, so combining
is harmless). New `getLociForAtomSelector(plugin, structureRef, selector)`
evaluates the query against the live structure data (reusing
`createComponentFromSelection`'s own established evaluate-then-check-
emptiness idiom) and converts via `StructureSelection.toLociWithSourceUnits`
-- the confirmed inverse of `Bundle.fromLoci`'s own `serializeLoci`, so the
result is exactly as usable as a real click-pick's own Loci to every
existing caller downstream (`createDistance`/`createAngle`/`createLabel`,
unchanged).

`commonRepresentations.js`'s `cloneAllMeasurements`/`cloneAllLabels` (both
were warn-and-skip stubs) now resolve each item's own Loci this way and
create fresh via `createMolstarDistance`/`createMolstarAngle`/
`createMolstarLabel` (new entries in this file's own `getMolstarModules()`
map). `cloneAllTransLabels` does NOT use the new parser at all -- confirmed
by reading NGL's own branch that a transition's own label clone is a real,
different case: `createLabelInTransition` never touches
`lbl.properties.selection`, it copies the SOURCE label's own already-
resolved 3D position directly (`getRef(label.name)?.position`). Mirrored
with 7g-ii's own `cloneLabel` (clone from an already-live node, no parsing
needed) instead, resolving the source via `lbl.copy_of` -- safe because
`cloneAllLabels` always runs before `cloneAllTransLabels` in `redrawStage`'s
own call order, so the source is guaranteed already-live by the time this
runs. `cloneAllMeasurements` itself needed no such clip/transition branch --
confirmed by reading NGL's own version that both clip- and transition-owned
measurements already go through the identical `createDistance`/`createAngle`-
from-selectors path there too (`type` is only ever a metadata tag, not a
different code path), so the SAME new parser-based branch covers both calls
uniformly.

Each item is wrapped in its own try/catch (same discipline as this phase's
earlier `cloneListOfRepresentations`/`redrawStage` error-isolation fixes) --
one bad selector logs clearly and skips, the rest of the batch still
processes.

**Files**: `src/modules/molstar/useSelections.js` (`parseAtomSelector`,
`createAtomSelectorQuery`, `getLociForAtomSelector`);
`src/modules/representations/commonRepresentations.js`
(`cloneAllMeasurements`/`cloneAllLabels`/`cloneAllTransLabels` real Molstar
branches, `getMolstarModules()` loader extended).

**Verified**: lint clean; `npm run electron:build:mac` succeeds (confirms
`MS.ammp('auth_atom_id')`/`MS.ammp('modelIndex')`/`MS.core.logic.and` all
resolve as valid Molstar APIs at build time -- does not confirm they
correctly match real atoms at runtime); `codesign --sign - --force --deep` +
`--verify --deep --strict` both pass. **Not yet exercised by the user's own
manual testing** -- this is the least-proven code in this whole phase (a
genuinely new parser, not a reused call shape) -- a project/history entry
with real distances, angles, and labels, reopened or undone/redone under the
Molstar backend, is the real test.

**Real bug found immediately by the user's own manual testing, fixed same
pass**: `cloneAllMeasurements: ... _ammp[p] is not a function` on undo/redo
and on project reopen alike, for every measurement. Root cause confirmed by
reading `mol-script/language/builder.js` in full: `MS.ammp(p)` only reaches
`structure-query.js`'s own `atomProperty.macromolecular` section
(`_ammp = MolScriptBuilder.struct.atomProperty.macromolecular`) --
`auth_atom_id` really does live there (that part was correct), but
`modelIndex` is declared under that table's SIBLING `core` section instead,
reached through the builder's own separate `MS.acp` accessor
(`_acp = ...atomProperty.core`), not `MS.ammp`. The exact same failure mode
`createAtomGroupSelection`'s own comment already documents for a wrong KEY
(`MS.ammp('chainId')`) -- this time a wrong NAMESPACE for a key that does
exist, just filed under a different one. Fixed by calling `MS.acp('modelIndex')`
instead of `MS.ammp('modelIndex')` -- everything else in the query
(chain/residue/atom-name tests) was already correct, confirmed by this being
the ONLY reported failure across every measurement.

**Files**: `src/modules/molstar/useSelections.js` (`createAtomSelectorQuery`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
Re-confirming real distances/angles/labels redraw correctly (both via
undo/redo and via project reopen) remains for the user.

**New bug found by the user's own re-test**: undo alone works for both
labels and distances; redo of the exact same edit throws `Atom selector
"..." matched 0 atoms in this structure` for every measurement/label,
consistently, not intermittently. **Root cause diagnosed by reasoning, not
confirmed live** (can't run the app myself) -- the query/parser itself was
just proven correct (undo succeeded moments earlier against the identical
selector), and the underlying structure data never changes across
undo/redo history states (same PDB, same atoms, regardless of position in
edit history), so a genuinely broken query was ruled out. The real
suspect: `cloneAllMeasurements`/`cloneAllLabels`/`cloneAllTransLabels`'s own
Molstar branches were fire-and-forget (`.then()` without returning the
promise) despite `redrawStage` (`useStructureHistory.js`) calling them
un-awaited -- so clicking undo then redo in quick succession could let
redo's own `deleteAllRepresentations` (wiping the ENTIRE shared entity-ref
registry) run while undo's own measurement/label creation was still
in-flight, exactly the same creation-vs-teardown overlap already fixed
repeatedly elsewhere in this migration, just not yet applied to these three
functions specifically.

**Fixed**: all three now return their own promise; `redrawStage` awaits all
four calls (both `cloneAllMeasurements` calls, then `cloneAllLabels`, then
`cloneAllTransLabels`) in sequence -- the sequential ordering between
`cloneAllLabels` and `cloneAllTransLabels` specifically isn't just
defense-in-depth, it's a real dependency (`cloneAllTransLabels`'s own
Molstar branch clones from whatever `cloneAllLabels` just drew, via
`copy_of`), now guaranteed regardless of backend rather than by accident of
fire-and-forget timing.

**Files**: `src/modules/representations/commonRepresentations.js`
(`cloneAllMeasurements`/`cloneAllLabels`/`cloneAllTransLabels` return their
own promise); `src/modules/structure/useStructureHistory.js` (`redrawStage`
awaits all four calls in sequence).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user** -- this is a reasoned diagnosis, not a
confirmed one; if redo still fails the same way after this fix, the timing-
race explanation is wrong and needs a different diagnosis (worth checking
specifically: does waiting a moment between undo and redo change the
outcome, which would directly confirm or rule out timing as the cause).

### Phase 7i follow-up: `label_atom_id` fix for the "0 atoms matched" bug (2026-08-12)

**Timing-race hypothesis disproven by the user's own re-test**: the exact
same "Atom selector ... matched 0 atoms in this structure" error persisted
even after waiting several seconds between undo and redo, AND the identical
error occurred on a fresh project reopen with no undo/redo involved at all
-- ruling out any overlap between an in-flight redraw and a following
teardown. The user also found that with multiple items together (e.g. a
label + a distance + an angle), even the FIRST undo crashed, not just redo
-- a genuinely deterministic, backend-timing-independent failure, not a
race. Every reported failure was on an atom named "O" specifically, across
every test the user ran.

**Root cause**: `createAtomSelectorQuery` (`useSelections.js`) was testing
atom-name equality against `auth_atom_id` (the raw, author-provided PDB
atom name). Grepped every REAL, shipped Molstar built-in query that matches
a specific atom name by string equality
(`mol-plugin-state/helpers/structure-selection-query.js`'s own protein/
nucleic/backbone/disulfide/salt-bridge definitions) -- every single one
uses `label_atom_id` (the cleaned, mmCIF-normalized atom name), NONE uses
`auth_atom_id`, including single-character names ('N', 'P'), which already
ruled out a "short name" theory. `auth_atom_id` can retain PDB-specific
formatting Molstar's own internal matching logic doesn't expect;
`label_atom_id` is what every real built-in relies on for this exact
purpose.

**Fixed**: switched `MS.ammp('auth_atom_id')` to `MS.ammp('label_atom_id')`
in the atom-test slot. Also dropped the `modelIndex`/`MS.acp('modelIndex')`
test entirely, along with the `model` field it depended on
(`parseAtomSelector` no longer returns it) -- a deliberate simplification,
not an oversight: NGL's own model index is 0 for the overwhelming majority
of real files (single-model structures), and having two unverified query
pieces at once made it harder to isolate which one was actually still wrong
during this diagnosis. Trade-off worth knowing about: a genuinely
multi-model structure could now match more than one atom (one per model)
for the same residue/chain/atom-name combination instead of exactly one --
worth revisiting as its own follow-up if that ever turns out to matter in
practice, but not blocking the common single-model case on it.

**Files**: `src/modules/molstar/useSelections.js` (`parseAtomSelector`,
`createAtomSelectorQuery`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user** -- awaiting confirmation on undo, redo,
and fresh project reopen, with labels/distances/angles (both single items
and multiple together).

**User confirmed fixed. Committed as `67a1727`.** This closes out the
deferred measurement/label redraw parser gap entirely -- undo/redo and
project reopen now correctly replay distances/angles/labels under Molstar.

**What's left before the migration is done**:
- **The actual Phase 7i cutover** (not yet scoped) -- making Molstar the
  default/only backend (`useDevBackendFlag`'s dev-only swap in `Main.vue`
  is still how Molstar gets exercised at all) and deciding what happens to
  the NGL codepaths (retire vs. keep as fallback). This is the last item
  from the "undo/redo vs. measurement/label parser vs. scope 7i cutover"
  three-way choice the user was offered twice; the other two are now both
  done. **Start here next session.**
- Multi-model structures: the `modelIndex` test was deliberately dropped
  this pass (see above) -- a real multi-model atom selector could now
  match more than one atom. Only worth revisiting if it turns out to
  matter in practice.
- Full NGL-grammar atom-selector parsing (multi-atom/boolean selections,
  insertion codes) remains explicitly out of scope -- the parser only
  covers the single-atom selector shape NGL itself persists for
  measurements/labels, which is all that's actually needed.
- Real HD/low-res multi-clip video export under Molstar remains deferred
  (flagged back in Phase 7f-i, never revisited since).

## Video/GIF export wiring (done, this pass)

**Newly discovered gap, not from a prior checkpoint's own scoping**: found by
the user's own manual testing that low-res video/GIF export (full-screen +
desktop-capture MediaRecorder while the timeline auto-plays) didn't work
under Molstar at all, and wasn't mentioned anywhere in this plan. Root cause,
confirmed by reading the code: none of `Viewport.vue`'s own recording/export
IPC listeners (`"full-screen"`, `"start-record-low"`, `"stop-record-low"`,
`"stop-record-hd"`, `"query-timeline-lenght"`, `"hd-raw-images"`) or its
`initFFmpeg()` call were ever ported to `MolstarViewport.vue` -- a comment
already flagged this exact gap as deliberately out of scope back when the
undo/redo listener cleanup was added ("a much larger, unrelated block
covering recording/HD export/etc, out of scope here").

**Design**: almost none of this is actually Molstar-specific.
- Low-res video/GIF (`videos/useRecorder.js`'s `getStream`/`handleStop`) is
  pure desktop-capture `MediaRecorder` + ffmpeg on whatever's on screen --
  genuinely backend-agnostic, doesn't know or care which renderer drew it.
- HD export's per-frame capture (`saveRawFrame`) reads `#stage #viewport
  canvas` via plain DOM query and composites label/caption HTML overlays on
  top -- `MolstarViewport.vue`'s template was already deliberately built to
  match that exact `#stage`/`#viewport`/canvas structure (Phase 7c-i-a's own
  comment), so this needed no changes at all. Confirmed Molstar's own
  distance/angle/label measurements render as WebGL geometry baked directly
  into the canvas (mol-repr's own text/shape representations, not HTML), so
  `saveRawFrame`'s `getSiblings(canvas).after` label-compositing loop simply
  finds nothing to do under Molstar -- correct behavior (avoids double-
  drawing), not a gap. Movie captions (a separate, always-DOM-based overlay
  system, `useCaptions.js`) still composite the same way regardless of
  backend.
- Timeline playback during recording (`Timeline.vue`'s `"start-play-
  timeline"`/`forceSetTime`) was already backend-agnostic -- core to
  everything else this migration has fixed so far.

Ported `Viewport.vue`'s recording/export IPC wiring into
`MolstarViewport.vue` as-is: `initFFmpeg()` + `platform.value` fetch added to
`onMounted`; all six listeners added (mirroring the same DOM manipulation and
`useRecorder`/`structureSettings`/`structureStorage` calls verbatim, aliased
as `useVideoRecorder` since `useRecorder` was already taken by the unrelated
Phase 5 camera-animation debug harness); `startsWithFadeIn()` duplicated
locally (small, self-contained, matching the existing full-duplication
relationship between the two viewport files rather than a shared component);
all six listeners added to `onBeforeUnmount`'s existing cleanup list
alongside undo/redo.

**One real Molstar-specific fix needed**: `Timeline.vue`'s own `"record-hd"`
handler called `waitForRender(stage)` unconditionally -- an NGL-only helper
(`ngl/useStage.js`), operating on `stage` (this file's own top-level
`getStage()`, always the NGL singleton). Added `waitForMolstarRender()`
(`useTimeline.js`, alongside `applyOrientationToMolstar`/
`setMolstarInteractionEnabled`'s own established `getMolstarModules()`-lazy-
load pattern) -- mirrors `useComponents.js`'s own `canvas3d.didDraw`
skip-first-then-resolve idiom (`didDraw` is a `BehaviorSubject`: it fires its
current, stale value synchronously on `.subscribe()`, before a genuinely new
render has happened) already proven for exactly this "wait for the next real
render" need elsewhere. `record-hd`'s handler now branches on
`useMolstarBackend.value` between the two.

**Files**: `src/components/representation/MolstarViewport.vue` (recording/
export IPC wiring, `initFFmpeg`/`platform`, `startsWithFadeIn`, cleanup);
`src/modules/timeline/useTimeline.js` (`waitForMolstarRender`, exported);
`src/components/timeline/Timeline.vue` (`"record-hd"` handler branches by
backend).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet tested by the user** -- low-res video, GIF, and HD export under
Molstar (single-structure project first, per this migration's own
established "simplest case first" testing order) all remain to be
manually verified.

### Video/GIF export wiring follow-up: disable axes widget during HD export (done, this pass)

**Ask**: Molstar draws its own camera-orientation axes widget by default
(small RGB axis triad, bottom-left) -- NGL never had one, so there was no
existing setting to hide it. It shows up in every captured HD frame; the
user asked to disable it specifically for HD export (confirmed scope via
AskUserQuestion -- not low-res video/GIF, not a permanent viewport setting).

**Design**: `canvas3d`'s own `camera.helper.axes` prop is a MappedStatic
`'on'`/`'off'` param -- setting it back to `'on'` needs a COMPLETE params
object (confirmed by reading `camera-helper.js`'s own `setProps`: it
multiplies `params.scale`/`labelScale` by `pixelRatio` unconditionally when
`name === 'on'`, so a partial/guessed params object would throw or corrupt
the scale). Rather than guessing Molstar's own defaults, `setMolstarAxesVisible`
(`useTimeline.js`, same `getMolstarModules()`-lazy-load seam as
`applyOrientationToMolstar`/`waitForMolstarRender`) reads the CURRENT value
via `canvas3d.props.camera.helper.axes` before turning it off, stashes it in
a module-level var (mirrors `molstarModulesPromise`'s own singleton
reasoning -- only one plugin instance is ever alive), and replays that exact
object on the way back in.

Turned off at `Timeline.vue`'s own `"record-hd"` handler, once, at
`frame === 0` (alongside the existing fullscreen-settle wait), guarded by
`useMolstarBackend.value`.

**First restore attempt wrong, found by the user's own manual testing**:
initially restored from `MolstarViewport.vue`'s own `"stop-record-hd"`
handler -- but that channel is only sent when the renderer explicitly clicks
a "stop recording" toggle (`VideoMenu.vue`'s own `recording.value` flip), NOT
on normal frame-capture completion (`background.js`'s own `save-image-hd`
handler sends `"hd-raw-images"`/`"start-hd-video-generation"` on completion,
never `"stop-record-hd"`) -- so the axes stayed off after closing the HD
window in the reported case. Fixed by moving the restore to `"full-screen"`/
`false` instead (`MolstarViewport.vue`'s existing handler, `else` branch) --
`main-process/windows-module.js`'s own `openLowResVideo`/`openGIFVideo`/
`openHDVideo` all send this unconditionally in their own window `"closed"`
handler, the one point genuinely common to every "back to editing" path
(normal completion, cancel, or closing the window directly) across all three
export types. `setMolstarAxesVisible(true)` is a no-op if the axes were never
turned off (the low-res/GIF close path also fires `"full-screen"`/`false`),
so calling it unconditionally there is safe.

**Files**: `src/modules/timeline/useTimeline.js` (`setMolstarAxesVisible`,
exported); `src/components/timeline/Timeline.vue` (`"record-hd"` handler);
`src/components/representation/MolstarViewport.vue` (`"full-screen"`/`false`
branch restores axes; `"stop-record-hd"` handler back to a no-op;
`useTimeline` import).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user** -- confirming the axes widget now reappears
after closing the HD window (and stays working for the case that already
passed: axes gone from captured HD frames) remains.

## Closing out the two remaining measurement/label-parser gaps (done, this pass)

**Ask**: before starting the actual Phase 7i cutover, close out the two
open items the "Measurement/label redraw parser" checkpoint's own write-up
left as known limitations rather than real bugs.

### Multi-model modelIndex re-added

Proactive fix, no concrete failure reported -- re-added the `modelIndex`
test dropped during the earlier `auth_atom_id`/`label_atom_id` diagnosis
(same checkpoint, same file). Safe to bring back now that `label_atom_id`
is confirmed correct by the user's own re-test: only one unverified query
piece at a time was the whole reason it was dropped in the first place.
Uses `MS.acp('modelIndex')`, not `MS.ammp('modelIndex')` -- this migration's
own already-confirmed fix for the exact same key elsewhere in this file
(`modelIndex` lives under `structure-query.js`'s `atomProperty.core` section,
reached via `MS.acp`; `MS.ammp` only reaches `atomProperty.macromolecular`).
ANDed into the same `'atom-test'` slot via `MS.core.logic.and` alongside the
atom-name check, since `atomGroups`'s own params have no dedicated model
slot.

### Full NGL-grammar parsing gap -- closed out, one real bug found in the process

Confirmed by re-reading every real producer of this persisted string
(`ngl/mouseObserver.js`'s four pick handlers, all four using the identical
`${resnum}:${chain}.${atomname}/${model}` template; `structure/useLabels.js`/
`structure/useMeasurements.js` both just store whatever string they're
handed, no independent producer) that NGL itself NEVER generates anything
but this exact single-atom shape for measurement/label selectors -- there is
no code path, old or new, that could ever hand the parser a multi-atom or
boolean selector. The "full NGL-grammar parsing" gap is therefore a
permanent, correct scope boundary, not a temporary limitation -- closed, not
deferred.

While confirming that, found a real (if rare) bug in the parser's own
regex: `ATOM_SELECTOR_PATTERN` required `\d+` for the residue number,
with no allowance for a leading `-` -- but `mouseObserver.js` interpolates
`pickingProxy.atom.resno` (a plain signed int) with no guard, and real PDB
files occasionally do have negative residue numbers (engineered constructs,
pro-peptide numbering). Any atom picked at such a residue would have thrown
`"... is not a supported atom selector"` on every redraw (undo/redo/reopen)
despite being a perfectly ordinary single-atom selector, not an out-of-scope
one. Fixed: `ATOM_SELECTOR_PATTERN` now allows an optional leading `-` on
the residue group only (model index stays unsigned -- nothing produces a
negative one).

Unsupported-shape errors (should any ever occur) already surface clearly --
confirmed the existing per-item try/catch in `cloneAllMeasurements`/
`cloneAllLabels`/`cloneAllTransLabels` logs the parser's own specific message
via `console.error`, not a generic downstream failure, matching this
project's own established convention for empty/invalid Molstar selections.
No change needed there.

**Files**: `src/modules/molstar/useSelections.js` (`parseAtomSelector`,
`ATOM_SELECTOR_PATTERN`, `createAtomSelectorQuery`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet tested by the user.**

---

## START HERE for a new session: Phase 7i cutover brief

Everything above this line is a chronological log of completed work, written
for whoever's picking this up next -- read it if you need the reasoning
behind a specific fix, but this section is the self-contained summary. If
you're starting the actual Phase 7i cutover, read this section first, then
skim the log above for anything that sounds relevant to whatever comes up.

### What Phase 7i actually is

Every checkpoint so far (Phases 0/2-7h, plus the 7i-prep/7i work above) built
Molstar feature parity with NGL *behind a dev-only switch*
(`src/modules/molstar/devBackendFlag.js`'s `useMolstarBackend` ref). As of
2026-08-13 (see "Interim step taken" below) that ref defaults to `true` --
Molstar is the real, everyday default now, with
`window.__setMolstarBackend(false)` as a DevTools-only fallback to NGL during
this testing phase. `Main.vue` (`src/views/Main.vue:80`) picks
`MolstarViewport.vue` or the real NGL-backed `Viewport.vue` based on that
flag. **Phase 7i's own remaining, not-yet-started work is the actual
removal** -- deleting `ngl/*`/`Viewport.vue`/`devBackendFlag.js` itself and
collapsing every `useMolstarBackend.value ? molstarBranch : nglBranch` guard
scattered through `useStructureHistory.js`/`commonRepresentations.js`/
`useTimeline.js`/etc down to just the Molstar side -- see "Open design
questions -- RESOLVED" below for why this is now a settled decision, not an
open one.

### What's confirmed working under Molstar (manually verified by the user)

- Core viewing: load a structure, orbit/zoom/pan, representation
  create/clone/edit (type/color/opacity/radius/visibility) for every mapped
  scheme.
- Selections: keyword selections, chain/residue sub-selections, click-driven
  distance/angle/label creation (real click-modifier gestures, not a debug
  harness).
- Camera: per-keyframe orientation save/apply, playback interpolation,
  live orientation-drag saving.
- Timeline-driven redraw: keyframe/transition/fade visibility and opacity
  sweeps, blank-region ("bk") visibility.
- Trajectories: dcd/netcdf/xtc load and display correctly, frame stepping,
  trajectory+transition interaction (pausing during fade is an accepted
  limitation, not a bug).
- Project save/reopen: representations, captions, measurements, labels,
  trajectories, and combinations thereof (including project+trajectory,
  project+transitions) all replay correctly.
- Real undo/redo (not project-reopen-shaped -- actual history stack
  undo/redo), including measurements/labels redrawing correctly on
  undo/redo/reopen via the atom-selector parser (`useSelections.js`).
- Clip/transition/fade CRUD: create/clone/edit/remove, association,
  reordering, all with real-time-race fixes applied throughout.
- Video/GIF/HD export (recording wiring, axes-widget hide/restore on HD
  export) -- fully confirmed working, including the fullscreen-based
  axes-restore fix.
- Every Tools.vue action: Center, Background, Camera (live perspective/
  orthographic switch), CenterAtom (Molstar's own native click-to-focus now
  disabled, this button is the only way to center), Tooltips/Legend
  (hover-driven, mounted in `MolstarViewport.vue`'s template), Rotations/
  KFActions (per-axis rotate/translate, also newly mounted), Letterboxing
  (mounted, rescales correctly via a debounced `ResizeObserver` -- fixed a
  real, backend-agnostic staleness bug in the process).

### Known-safe, low-risk work with no reported symptom either way

- Multi-model `modelIndex` re-add and the negative-residue-number regex fix
  in `useSelections.js` -- proactive fixes, nothing to re-confirm.

### Known open items to carry forward (not blockers, but don't forget)

- **"Second representation intermittently not showing" (7g-iv)** -- never
  deliberately reproduced since the user's own last check said it "doesn't
  currently seem to happen," but explicitly NOT marked resolved (no
  deliberate repro attempt, several unawaited-creation races were fixed
  around the same time that plausibly explain it as a side effect). If it
  resurfaces during 7i's own regression pass, this is likely the same
  pre-existing issue, not a new one.
- **NGL-internals dependencies flagged in the original scoping pass**
  (`docs/molstar-migration-scoping.md`) -- `annotation._clientRect`,
  `annotation.offsetX`/`offsetY`, `stage.compList`/`trajList` -- explicitly
  noted there as "moot once NGL is gone." Worth a final grep sweep as part
  of 7i's own NGL-removal step (if that's the direction chosen), not before.
- **Camera-orientation project-file format**: `.biomovies` projects persist
  orientation in NGL's own matrix format; `matrixToSnapshot`/`snapshotToMatrix`
  (Phase 7f) already convert both directions live, so this is NOT an open
  migration gap -- just worth knowing the stored format itself never changed,
  only how it's interpreted per-backend.
- Real HD/multi-clip export performance at scale, and the ES-module-import
  spike concerns from the original scoping pass, were both effectively
  resolved as side effects of everything built since (electron-vite/Vite
  already bundles `molstar` with zero config, confirmed since Phase 0) --
  no separate action needed.

### Open design questions -- RESOLVED (2026-08-13)

1. **Fallback or full removal? -- Full removal, eventually.** User's own
   explicit direction: "the project should work only on [Molstar], so [NGL]
   will be eventually removed." Not immediately -- see the interim step
   below -- but the end state is Molstar-only: `ngl/*`, the real NGL-backed
   `Viewport.vue`, and every `useMolstarBackend.value ? ... : ...` branch
   scattered through `useStructureHistory.js`/`commonRepresentations.js`/
   `useTimeline.js`/etc all eventually collapse to just the Molstar side.
2. **How does the switch reach real users? -- It doesn't need to.** User's
   own explicit direction: "We don't need to worry about users... The
   project hasn't been yet released." No Settings-menu toggle, no staged
   rollout -- once NGL is actually removed, there's no switch left at all,
   just the Molstar path unconditionally.
3. **Validation strategy -- unchanged.** Still checkpoint-level manual
   testing per the user's own standing lint/build/codesign-only preference,
   no systematic full re-pass mandated.
4. **Existing users' saved projects -- not a concern.** User's own explicit
   direction: "neither about compatibility between old ngl projects and the
   new ones." No pre-migration real-project compatibility test needed.

### Interim step taken (2026-08-13): Molstar flipped to the default, NGL now the fallback

Before doing the actual removal work, `src/modules/molstar/devBackendFlag.js`'s
`useMolstarBackend` ref default was flipped from `false` to `true` --
proposed by the user as "the most easy way (less cost) to move on" during
the testing phase, letting Molstar be exercised as the REAL, everyday
default (not just a manually-flagged-on dev path) while still keeping NGL
one `window.__setMolstarBackend(false)` DevTools call away as an escape
hatch if a real bug surfaces during ordinary use, without yet committing to
the bigger removal work above. `Main.vue`'s own viewport-selection logic
(`ActiveViewport`) is completely untouched -- this is purely the default
value of the flag it already reads.

**Files**: `src/modules/molstar/devBackendFlag.js`.

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.

### Where to look

- This file, chronologically, for the reasoning/root-cause behind any
  specific fix.
- `docs/molstar-migration-scoping.md` for the original NGL-usage inventory
  Phase 0 was scoped against.
- `src/modules/molstar/devBackendFlag.js` for the current dev-only switch.
- `src/views/Main.vue:77-80` for where the switch is actually consulted.

## Tools.vue action parity for Molstar (done, this pass)

**Ask**: before starting the Phase 7i cutover, the user flagged seven
Tools.vue actions (Center/Background/Camera/CenterAtom/Tooltips/Rotations/
Letterboxing) needing to actually work under the Molstar backend, each with
its own short behavior spec. None of this was a crash risk -- `ngl/
useStage.js`'s own `getStage()` already falls back to an infinitely
chainable no-op Proxy under the Molstar backend (found the hard way during
7c-i-a, per its own comment) -- these buttons simply did nothing at all
under Molstar until now, not broken, just never built.

### Center

`plugin.managers.camera.reset(undefined, 500)` -- confirmed by reading
`mol-plugin/behavior/static/camera.js` that this is the LITERAL same call
`PluginCommands.Camera.Reset` (Molstar's own "click on nothing" gesture)
makes, not just a similar-looking one, matching the button's own spec
exactly ("same action as clicking outside the structure in molstar"). New
`centerView(plugin)` in `molstar/mouseObserver.js`, mirroring `selectAtom`'s
own shape (reset, wait 500ms, `saveOrientation` + history push).

### CenterAtom

Already worked via `selectAtom` (built in an earlier phase) -- the real gap
was the OTHER half of the spec: "the change of orientation must be
preserved, as if the user does a zoom with the mouse." Root cause: Molstar's
own native click-to-focus/reset behaviors (`Camera.FocusLoci`/
`Representation.FocusLoci`, deliberately KEPT registered -- confirmed by
reading `DISTANCE_BINDING`'s own existing comment, which explains this
app's own click gestures use `alt` specifically so they don't collide with
these) animate the camera on a plain click without going through either
`bindOrientationSaving`'s drag/wheel subscription or `selectAtom`'s own
explicit save -- so a plain click's resulting camera pose was silently never
persisted, unlike an equivalent manual zoom/drag. Fixed by hoisting
`bindOrientationSaving`'s debounce timer into a shared
`scheduleOrientationSave(plugin)`, called from `bindClickPicking`'s own
`else` branch (none of this app's own alt-qualified bindings matched) and
its empty-loci branch -- the same debounced save, triggered by one more
class of camera-moving gesture.

### Camera

Crash-avoidance was already covered by the no-op stage; missing was an
actual LIVE camera-mode switch. `Camera.Snapshot.mode` already carries
'perspective'/'orthographic' (the exact same strings `cameraType` uses,
already relied on by `matrixToSnapshot`/`applyOrientationToMolstar`, Phase
7f-ii, for per-keyframe playback) -- switching the live camera is just
re-requesting the current snapshot with `mode` overridden
(`setCameraSnapshot(plugin, { ...getCameraSnapshot(plugin), mode: camT })`),
applied instantly (durationMs 0) to match NGL's own non-animated toggle.

### Background

Crash-avoidance already covered; missing was any visible effect at all --
confirmed by reading `mol-gl/renderer.js` that Molstar's own WebGL canvas
paints its own opaque background every render (`renderer.backgroundColor`),
so the existing CSS-only approach (setting `#viewport`'s background-color)
is invisible under Molstar regardless of the flag. Fixed by additionally
calling `plugin.canvas3d.setProps({ renderer: { backgroundColor:
Color.fromHexStyle('#' + hex) } })` on init and on every color-picker
change -- `structureSettings`'s own `bgColor` is stored as a bare hex string
with no leading `#` (matches `useRecorder.js`'s own ffmpeg-filter
convention), so the `#` is added here the same way `DynamicRepresentation.vue`
already does before any other Molstar color API call.

### Tooltips (Legend)

`stage.setParameters({ tooltip: ... })` is NGL's own separate, native
hover-tooltip (redundant with this app's own Legend overlay, which
`legendEnabled` actually drives) -- guarded off for Molstar (meaningless
there, no equivalent exists). The real, substantial gap: nothing populated
Molstar's own hover events into the shared Legend overlay
(`viewport/useLegend.js`) at all. New `bindHoverLegend(plugin)`
(`molstar/mouseObserver.js`), subscribing to `plugin.behaviors.
interaction.hover` (confirmed to emit the same `{ current, ... }` shape
`.click` already does) and calling `updateLegend()` with the same fields
NGL's own `drawLegend` derives from a `pickingProxy.atom`, read here instead
from a `StructureElement.Loci` via `StructureProperties.*` accessors
(mirroring the existing `compactLociLabel`'s own pattern). Simplified NGL's
own isProtein()/isNucleic() gate down to "found in the `aminoacids` dict, or
not" -- that dict IS the whitelist of recognized residue codes, so
membership already implies the same thing without needing a separate
Molstar polymer-type API. "(disable when recording)" turned out to need no
extra work at all -- `Legend.vue` already hides its own DOM element on
`"full-screen"`/true for every export type, entirely backend-agnostic,
already wired.

### Rotations (KFActions.vue)

`Rotations.vue` itself was already backend-agnostic (a plain flag toggle);
the real gap was `KFActions.vue`'s own per-axis rotate/translate sliders,
100% NGL (`stage.viewerControls.spin/translate/getOrientation`). Re-derived
NGL's own `ViewerControls.prototype.spin`/`translate`
(`node_modules/ngl/dist/ngl.esm.js:57314-57359`) algebraically against this
migration's own existing orientation-decompose machinery
(`useCameraMigration.js`'s `snapshotToOrientationParams`/
`orientationParamsToSnapshot`, already proven for keyframe playback) instead
of inventing new Molstar-side camera math: NGL's `spin(axis, angle)`
pre-transforms `axis` by the current rotation's own inverse before a
LOCAL-space `rotateOnAxis` -- algebraically equivalent (by conjugation) to a
plain WORLD-space rotation pre-multiplied onto the current orientation, so
that's what's reproduced directly (`spinSnapshot`). `translate(vector)` adds
directly to NGL's own translation component with no basis transform, mirrored
the same way (`translateSnapshot`). Both new, pure functions in
`useCameraMigration.js`; `spinCamera`/`translateCamera` (`molstar/
mouseObserver.js`) wrap them with the actual get/set-snapshot + `saveOrientation`
call, matching NGL's own "every slider tick, immediate -- not debounced"
behavior (`KFActions.vue`'s own separate timer only debounces the
setSaved/pushToHistory half, unchanged on both backends).

### Letterboxing

`LetterboxingMattes.vue`/`Letterboxing.vue` were already fully
backend-agnostic (pure DOM/`flags.letterboxingEnabled`) -- the entire gap
was that `MolstarViewport.vue` never mounted `<LetterboxingMattes>` at all
(its own template comment already listed it among the components assuming
`#stage`/`#viewport`/canvas exist, anticipating this, but it was never
actually added). Ported verbatim: `<LetterboxingMattes v-if="loadLetterBoxing" />`
+ a `loadLetterBoxing` ref set `true` at the equivalent point in this file's
own load sequence real `Viewport.vue`'s own `onMounted` sets it. No new
"HD movie" wiring was needed for the "shown if enabled previously" spec --
letterboxing is a pure preview overlay (HD export's own real cropping math
lives entirely in `saveRawFrame`, unaffected by this DOM element's
visibility), and nothing anywhere resets `flags.letterboxingEnabled` when
starting a new HD movie, so it already stays whatever the user last set it
to.

**Files**: `src/modules/molstar/mouseObserver.js` (`centerView`,
`spinCamera`, `translateCamera`, `bindHoverLegend`, `legendInfoForLoci`,
`scheduleOrientationSave` hoisted out of `bindOrientationSaving`,
`bindClickPicking`'s new fallback branches); `src/modules/molstar/
useCameraMigration.js` (`spinSnapshot`, `translateSnapshot`);
`src/components/representation/tools/Center.vue`, `Background.vue`,
`Camera.vue`, `Tooltips.vue` (Molstar branches, lazily-loaded module
pattern matching this migration's own established convention);
`src/components/representation/KFActions.vue` (Molstar branch for
rotate/translate); `src/components/representation/MolstarViewport.vue`
(`LetterboxingMattes` mounted, `bindHoverLegend` wired, `loadLetterBoxing`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet tested by the user** -- all seven actions, under the Molstar dev
flag, remain to be manually exercised.

## Tools.vue action parity follow-up: real bugs from the user's own re-test (done, this pass)

**Four real bugs found by the user's own manual testing of the checkpoint
above**, all root-caused and fixed:

### Center: "No PrimeVue Toast provided!" crash

Root cause: `mouseObserver()`'s own factory transitively calls the shared
`representations/useRepresentations.js` (for `currentRepresentationName`),
which calls PrimeVue's `useToast()` unconditionally at its own top level.
`useToast()` relies on Vue's `inject()`, which needs an active component
instance -- fine when `mouseObserver()` runs synchronously inside
`MolstarViewport.vue`'s own `setup()` (Phase 7e-iii), but Center.vue's own
lazy dynamic-import loader re-invoked the WHOLE factory again from inside a
`.then()` callback -- no active instance exists there at all, so
`useToast()` threw. Fixed by splitting `saveOrientation`/`centerView`/
`spinCamera`/`translateCamera` out of `mouseObserver.js` into a new,
dependency-light `useCameraActions.js` (depends only on
`structureSettings`/`structureStorage`/`structureHistory`/`useCamera`/
`useCameraMigration` -- none of which touch `useToast`), and pointing
Center.vue's/KFActions.vue's own lazy loaders at that instead. This also
explains (and silently fixes) "KFActions: does nothing" for the SAME
underlying reason -- `spinCamera`/`translateCamera` were reached the exact
same broken way.

### CenterAtom: "disable the molstar default behavior and leave this button as only way to center"

Reverses the earlier checkpoint's own "keep Molstar's native focus, just
save its result" design, per the user's own explicit follow-up ask.
`useStage.js`'s own `createStage` now excludes `Camera.FocusLoci`/
`Representation.FocusLoci` from `DefaultPluginSpec()`'s own `behaviors`
array entirely (both confirmed, by reading each one's own source, to move
the camera on a plain click or a few other chords with no params-only way to
opt out) -- nothing else in this app relies on either. With native focus
gone, plain left-click is free again; `bindClickPicking`
(`mouseObserver.js`) now checks `flags.selectingAtom` against a new
`PLAIN_CLICK_BINDING` FIRST (before the three alt-qualified bindings),
matching NGL's own plain-left-click convention for this exact gesture
(`ngl/mouseObserver.js`'s `'clickPick+left'`). The now-unnecessary
"native focus might have moved the camera, save it anyway" fallback
branches added in the previous pass (`bindClickPicking`'s `else`/
empty-loci cases) are removed -- dead weight now that nothing native moves
the camera on click. "Once centered, the spinning icon should stop" needed
no separate fix -- `selectAtom` already clears `flags.selectingAtom` after
its own 500ms timeout; it just never used to actually RUN on a plain click
before this fix (the native behavior silently intercepted it first).

### Legend/KFActions: "does nothing"

Root cause, confirmed by reading `Viewport.vue`'s own template: `<Legend />`
and `<KFActions v-if="stageLoaded" />` are mounted THERE, as siblings of
`#viewport` inside `#stage` -- `MolstarViewport.vue` never mounted either
one at all. `bindHoverLegend` could update `legend.value` all day and
`spinCamera`/`translateCamera` could move the camera all day -- there was
simply no `<Legend>`/`<KFActions>` component instance anywhere in the DOM
tree to render either effect. Ported both into `MolstarViewport.vue`'s
template verbatim (plus a local `stageLoaded` computed, mirroring real
`Viewport.vue`'s own, for `KFActions`'s `v-if`) -- both components are
already fully backend-agnostic (Legend.vue) or Molstar-aware as of the
checkpoint above (KFActions.vue), so mounting them was the entire fix.

### Letterboxing: doesn't rescale on DevTools toggle / entering movie-mode fullscreen

A real, backend-agnostic gap in `LetterboxingMattes.vue` itself, surfaced
now only because Letterboxing is finally being exercised at all under
Molstar -- not a regression from anything in this pass. Root cause:
`window`'s own `"resize"` event only fires for actual OS/browser window
dimension changes, never for an internal element's own CSS size changing.
Both the app's own `"full-screen"` IPC handlers (NGL's `Viewport.vue`'s own
and this pass's `MolstarViewport.vue`'s) only ever resize `#split-stg`/
`#split-top` via inline style -- no real window resize, so no `"resize"`
event -- and neither `letterboxingEnabled` nor `disableByFS` changes value
for an HD/movie-mode entry specifically (only for gif/low), so `onUpdated`'s
own reactive re-render never fires either. Fixed with a `ResizeObserver` on
`#viewport` itself, the same robust, element-level mechanism Molstar's own
`InputObserver` already uses internally for its own canvas resize handling
(confirmed by reading `mol-util/input/input-observer.js`, which prefers
`ResizeObserver` over a window-level listener there too) -- fires for ANY
of the reported cases (splitter drag, movie-mode fullscreen CSS toggle,
DevTools docking change, actual window resize), not just the ones a
`window`-level listener happens to catch.

**Files**: `src/modules/molstar/useCameraActions.js` (new);
`src/modules/molstar/mouseObserver.js` (`saveOrientation`/`centerView`/
`spinCamera`/`translateCamera` removed, delegates to `useCameraActions`;
`PLAIN_CLICK_BINDING`; `bindClickPicking`'s CenterAtom-first check and
fallback-branch removal); `src/modules/molstar/useStage.js`
(`disableNativeFocusLoci`); `src/components/representation/tools/Center.vue`,
`src/components/representation/KFActions.vue` (lazy loaders point at
`useCameraActions` instead of `mouseObserver`); `src/components/
representation/MolstarViewport.vue` (`<Legend>`/`<KFActions>` mounted,
`stageLoaded`); `src/components/representation/LetterboxingMattes.vue`
(`ResizeObserver`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.

**User confirmed all four fixed except Letterboxing, still broken in a more
specific way**: "keeps the same size when changing the window size. Then,
when I close the movie window, it shows the size it should have shown in
the fullscreen" -- the recalculation IS running (unlike before), but reading
STALE canvas measurements, consistently one resize-step behind. Root cause:
`#viewport`'s own CSS box (what the `ResizeObserver` added above watches)
updates immediately/synchronously with whatever triggered it, but the
Molstar canvas's own actual rendered size -- what `createMattes()` measures
via `#viewport div canvas`'s own `offsetWidth`/`offsetHeight` -- is driven
by Molstar's own internal resize handling, deliberately debounced/throttled
(`canvas3d.input.resize`'s own `debounceTime(50)` + `throttleTime(100, ...,
{ trailing: true })`, confirmed by reading `mol-plugin/context.js`) to avoid
thrashing on rapid resize sequences. Recalculating synchronously off the
container's own immediate resize measures the canvas before Molstar's own
debounced resize has actually caught up to it -- exactly the "one step
behind" symptom, both for real window resizes and for the fullscreen
enter/exit case (the `onUpdated`-driven recalculation on `disableByFS`
toggling, for gif/low, has the identical race).

**Fixed**: both the `ResizeObserver` callback and `onUpdated`'s own
recalculation now go through a shared, debounced `resizeHandler` (250ms --
comfortably longer than Molstar's own 50+100ms window) instead of calling
`createMattes()`/`updateCaptions()` directly, so the canvas is always
measured after Molstar's own resize has actually settled, regardless of
which trigger fired.

**Files**: `src/components/representation/LetterboxingMattes.vue`
(`resizeHandler` debounced via `recalculate`, `onUpdated` routed through it
too).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user.**

## HD export regression: frame capture hangs indefinitely, plus a real caption-compositing bug (done, this pass)

**Ask**: the user reported HD movie export getting stuck before saving all
frames -- intermittent, sometimes stopping right after the second frame,
with no console errors/warnings/logs at all. Confirmed as a real regression
against their own own reference point: worked correctly right after
`8276b1d` (the original "Video/GIF/HD export wiring" commit); broke
somewhere in the "Tools.vue action parity" work since.

**Root cause, diagnosed by reading Molstar's own render-loop source, not
confirmed via live testing (can't run the app myself)**: `waitForMolstarRender`
(`useTimeline.js`) waits on `plugin.canvas3d.didDraw`'s *next* emission after
skipping its own stale, synchronous-on-subscribe one. `didDraw` only fires
when Canvas3D's own continuously-ticking render loop finds something
actually dirty to redraw (confirmed by reading `canvas3d.js`'s own
`render`/`draw` -- `didDraw.next(...)` is gated behind `render()` returning
`true`, i.e. something was actually marked dirty and re-drawn that tick).
If a given HD frame's own `forceSetTime` call happens to compute the exact
same visual state as the previous frame (a static hold, the flattened tail
of an interpolation, etc. -- content-dependent, not a fixed frame index),
nothing requests a new render and `didDraw` never fires again -- the promise
was waiting on unconditionally, with no error path, so it just hung forever.
This exact risk has existed since `waitForMolstarRender` was first written
(`8276b1d` itself) -- it's a real, pre-existing latent bug, not something
introduced by the Tools.vue action-parity pass specifically; the user's own
"worked at 8276b1d" reference point most likely just happened not to hit a
no-visual-change frame boundary in whatever they tested then, and/or the
newly-mounted Legend/KFActions/hover-highlight interactions (surfaced by
that same pass) now change the render-timing landscape enough to make it
easier to hit.

**Fixed**: `waitForMolstarRender` now races the `didDraw` wait against a
500ms timeout (comfortably longer than a single ~16ms render tick) --
`forceSetTime` has already applied the correct state synchronously
regardless; the ONLY reason to wait on `didDraw` at all is to let an actual
visual change finish rendering before capturing, so when there's genuinely
nothing to render, timing out and capturing anyway is correct, not merely a
safety net.

**A second, real, separate bug found while investigating (not the hang
itself, but would have surfaced as visible corruption once frames stopped
hanging)**: `saveRawFrame`'s own caption-compositing (`videos/useRecorder.js`)
identifies "captions" as *every* DOM sibling after `#viewport`, unfiltered.
`MolstarViewport.vue`'s own template (this same Tools.vue action-parity
pass) now mounts `<Legend>`/`<KFActions>` there too, alongside the
Phase-5-debug `framesEl` div, which has never been gated behind any `v-if`
at all -- all three would get swept up and fed into `drawCaption()` as if
they were real captions, producing garbage output for each (not a crash,
just visually wrong -- empty/`NaN` style properties silently ignored by
Canvas's own font-string parsing). Confirmed real captions always carry a
shared `'caption'` class (`useCaptions.js`'s own `classList.add('caption',
'caption-<position>')` on every one it creates) -- filtered `saveRawFrame`'s
own sibling list down to that. This bug is NOT Molstar-specific -- NGL's own
`Viewport.vue` template mounts `<Legend>`/`<KFActions>` as siblings of
`#viewport` too, and always has; it just usually didn't trigger visibly
since neither renders any DOM when hidden (`v-if`), unlike the unconditional
`framesEl` div, which is new to `MolstarViewport.vue` specifically.

**Files**: `src/modules/timeline/useTimeline.js` (`waitForMolstarRender`
timeout); `src/modules/videos/useRecorder.js` (`saveRawFrame`'s `captions`
filtered to the `'caption'` class).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user** -- re-running the same HD export that
previously hung, and inspecting the resulting video for caption
correctness, both remain.

## Regression: modelIndex re-add broke every measurement/label redraw (done, this pass)

**Ask**: the user reported the exact "Atom selector ... matched 0 atoms in
this structure" error for every label/measurement again on project reopen
-- confirmed as a real regression against their own reference point, since
it worked at `67a1727` (the original measurement/label redraw parser
commit, before `modelIndex` was ever re-added).

**Root cause, confirmed by reading Molstar's own runtime source, not
guessed**: the "close out remaining atom-selector parser gaps" pass
re-added a `modelIndex` check to `createAtomSelectorQuery`
(`useSelections.js`), comparing `MS.acp('modelIndex')` directly against the
selector's own zero-based `model` field. `MS.acp('modelIndex')` maps
(`mol-script/runtime/query/table.js`) to `StructureProperties.unit.model_index`,
which `mol-model/structure/structure/properties.js` defines as the exact
same raw field as `model_num` -- `l.unit.model.modelNum`, the 1-based
mmCIF/PDB model number, NOT a true zero-based index despite the property's
own misleading name. The persisted selector's `model` field is zero-based
(NGL's own `/model` convention, confirmed via NGL's own mmCIF import
subtracting 1 from the raw attribute before ever building a selection
string) -- so the comparison was off by exactly one for EVERY file,
including ordinary single-model ones (`model_num` is always 1 there, the
selector's `model` is always 0, `1 == 0` never matches) -- not a genuinely
multi-model-only edge case as the previous pass assumed.

**Fixed**: compares against `model + 1` instead.

**Files**: `src/modules/molstar/useSelections.js` (`createAtomSelectorQuery`).

**Verified**: lint clean; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `--verify --deep --strict` both pass.
**Not yet re-tested by the user.**

---

## START HERE for a new session: current status (2026-08-13, supersedes the earlier "Phase 7i cutover brief" above for navigation)

> **Superseded for navigation by "START HERE: current status (2026-10-08)" at the END of this file.** The 2026-08-13 text below is still accurate background.

**Current phase: open-ended bug-fixing during the testing phase, NOT the
Phase 7i NGL-removal cutover yet.** The earlier "Phase 7i cutover brief"
section above (search for that heading) still has accurate background on
what Phase 7i eventually means and the resolved design decisions -- read it
for context, but the immediate task right now is different from what that
section describes starting.

### What actually happened since that brief was written

1. **Tools.vue action parity for Molstar** -- Center/Background/Camera/
   CenterAtom/Tooltips(Legend)/Rotations(KFActions)/Letterboxing all wired
   up for the first time under Molstar. Several real follow-up bugs found
   and fixed in the same pass (a PrimeVue-Toast crash from a lazy-import
   pattern, Molstar's own native click-to-focus conflicting with
   CenterAtom, Legend/KFActions never being mounted in `MolstarViewport.vue`
   at all, Letterboxing's mattes not rescaling).
2. **The user, per their own explicit direction, resolved the "how does
   this eventually ship" design questions**: NGL will be fully removed
   eventually (not yet); no user-facing rollout or old-project-compatibility
   concerns exist (project unreleased). As an interim, low-cost step toward
   that, **`devBackendFlag.js`'s `useMolstarBackend` now defaults to `true`
   -- Molstar is the real, everyday backend now**, with
   `window.__setMolstarBackend(false)` as a DevTools-only fallback to NGL
   during this testing phase.
3. **Two real regressions found by the user's own everyday use since that
   flip, both root-caused and fixed**:
   - HD movie export hanging indefinitely, silently, with no console error
     -- `waitForMolstarRender` waited unconditionally on Molstar's own
     `didDraw` render signal, which doesn't fire if a given frame's state
     happens to be visually identical to the previous one. Now times out
     after 500ms and captures anyway. A second, related bug found in the
     same investigation -- HD export's own caption compositing was sweeping
     up `<Legend>`/`<KFActions>`/a debug overlay div as if they were real
     captions -- fixed by filtering to elements that actually carry the
     `caption` class.
   - Every measurement/label failing to redraw on project reopen again
     (`"Atom selector ... matched 0 atoms"`) -- an off-by-one in the
     `modelIndex` check added during the atom-selector-parser-gaps pass:
     Molstar's own `modelIndex` property is actually 1-based despite its
     name, compared directly against the persisted selector's own
     zero-based `model` field. Fixed.

### The actual current task: keep fixing bugs as they're found, nothing systematic

There is no punch-list or checklist being worked through right now -- the
user is using the app normally (Molstar as the real default) and reporting
whatever breaks, in whatever order they hit it. The established, working
pattern for this (used throughout this entire migration, keep following
it):
1. User reports a symptom (often with a browser console stack trace/error
   message, sometimes just a description of wrong behavior).
2. Diagnose the root cause by reading the actual code/Molstar source
   involved -- this migration's own log (search this file) is full of
   precedent for exactly this kind of investigation (e.g. the `modelIndex`
   off-by-one above was found by reading Molstar's own runtime source, not
   guessed) -- don't guess when the real source is one grep away.
3. Fix it, run the full verification cycle every time: `npx eslint
   <changed files>` -> `npx electron-vite build` -> `npm run
   electron:build:mac` -> `codesign --sign - --force --deep
   dist_electron/mac-arm64/biomovies.app` -> `codesign --verify --deep
   --strict dist_electron/mac-arm64/biomovies.app`. No Playwright/automated
   UI testing -- that's the user's own standing preference; they test
   manually in the running app themselves.
4. Append a dated section to the END of this file (`docs/plans/melodic-frolicking-naur.md`, in the repo)
   documenting the symptom, root cause, and fix -- this file is the durable
   memory across sessions, keep it current.
5. Report back to the user with a concise summary and wait for them to
   confirm the fix (by testing themselves) before considering it closed.
6. **Only commit when the user explicitly says "commit"** -- never assume,
   even after a fix is confirmed working.

### Where to look

- This file, chronologically, for the reasoning/root-cause behind any past
  fix -- search for symptom keywords or component names.
- `src/modules/molstar/devBackendFlag.js` -- the backend-selection flag
  (now defaults to Molstar; `window.__setMolstarBackend(false)` reverts to
  NGL from DevTools if something needs comparing against the old behavior).
- `git log --oneline` -- every commit message on this branch summarizes one
  checkpoint's own fix; useful for finding exactly when something changed if
  the user references "it worked in commit X."

## 2026-08-13: HD export opacity "jump" near the end of a ball+stick<->spacefill transition

**Symptom (user-reported, with a real project + exported HD frames as
evidence, `opacities.biomovies` / `new-image-*.png` / `alphas.mp4`):** during
a ball+stick -> spacefill transition, the spacefill's opacity visibly lagged
well behind where the math said it should be for most of the transition
(frame 37, value 1480 of a 1040-1520 transition -- alpha should already be
11/12 = 0.917, near-fully-opaque -- but rendered clearly translucent, more
like ~0.5-0.6), then POPPED to fully opaque one frame later (frame 38, the
transition's own last/boundary keyframe, which hard-sets opacity to exactly 1
by design). Visually reads as a sudden "jump" right at the end -- exactly the
kind of defect that was one of the original motivations for the NGL->Molstar
migration in the first place, so this one mattered.

**First hypothesis, tried and DISPROVEN by the user's own re-test:** suspected
an async race -- `transitionControls.js`'s `setRepresentationsOpacity`
(Molstar branch) set each transition representation's alpha via a real
Molstar state-tree commit (`plugin.build().to(ref).update(...).commit()`)
fired-and-forgotten (never awaited, nothing returned to the caller), while
`Timeline.vue`'s HD-export frame-capture loop (`forceSetTime` ->
`waitForMolstarRender`) ran its own unrelated didDraw-wait/500ms-timeout race
with no idea a commit was even in flight, risking a capture before that
commit had actually landed. Made `setRepresentationsOpacity` return a real
`Promise.all` of its commits and had `waitForMolstarRender` await it first
(`pendingMolstarOpacityCommit` in `useTimeline.js`). **User re-tested: exactly
the same visual jump, plus HD export now visibly slower.** Since awaiting the
commit changed nothing about the artifact, timing was never the cause --
reverted this change entirely (`git checkout` on both files) rather than keep
paying the extra latency for no benefit.

**Actual root cause (the user's own hypothesis, confirmed by reading
Molstar's own transparency-pass source):** Molstar defaults to `'wboit'`
(Weighted, Blended Order-Independent Transparency) on every non-iOS platform
(`mol-plugin/features.js`'s `PluginFeatureDetection.defaultTransparency` --
`is_iOS() ? 'blended' : 'wboit'`) -- this app never overrode it. WBOIT is a
single-pass *approximation*: for a representation with deeply self-overlapping
alpha<1 geometry along the same view ray (exactly what a filled-in `spacefill`
of a whole protein is -- dozens of overlapping spheres per pixel), its
weighted-average reconstruction visibly under-represents true accumulated
opacity compared to naive expectation, well before alpha reaches 1. The
instant alpha hits EXACTLY 1 (the transition's own last/boundary keyframe,
hard-set, not interpolated), Molstar skips the transparency pass entirely and
renders through its normal opaque path (unlimited depth complexity, correct
per-pixel occlusion) -- a real, categorical rendering-path change, not just a
bigger alpha value, which is what makes the "catch-up" read as a sudden pop
rather than the last step of a smooth ramp. NGL (built on three.js) was doing
plain sequential alpha blending the whole time, with no such approximation --
this is a genuine regression class the migration was supposed to fix, not
introduce, matching the user's own recollection that opacity blending was
part of why NGL got replaced.

**Fix attempt #1 (wrong object, disproven by the user's own re-test -- "no
difference"):** `plugin.canvas3d.setProps({ transparency: 'blended' })` right
after `plugin.initViewerAsync(...)`. Silently a no-op: `transparency` lives on
`Canvas3DContext.Params` (`mol-canvas3d/canvas3d.js`), not `Canvas3DParams`
(what `Canvas3D.setProps` -- i.e. `plugin.canvas3d.setProps` -- actually
validates against and handles; that schema has no `transparency` key at all).
Calling `.setProps` with an unknown key is just ignored, so the plugin kept
running on the default `'wboit'` the whole time and nothing could have
changed -- exactly matching what the user saw.

**Fix attempt #2 (the actual fix, same target object Molstar's own XR
entry/exit path uses for the identical toggle -- `canvas3d.js` `~line 379`,
`ctx.setProps({ transparency: 'blended' })` on the context, not `canvas3d`):**
`src/modules/molstar/useStage.js`'s `createStage`, right after
`plugin.initViewerAsync(...)` succeeds:
`plugin.canvas3dContext.setProps({ transparency: 'blended' })`. Switches the
whole plugin instance to plain sequential alpha blending -- no fixed
per-pixel layer budget to run out of -- matching NGL/three.js's own prior
behavior. Trade-off: 'blended' draws transparent primitives in whatever order
Molstar's own Scene already submits them (no explicit back-to-front sort), so
two DIFFERENT transparent objects can occasionally mix color in the "wrong"
order -- but total opacity (the `over` operator's alpha term) is
order-independent, so the reported defect (opacity magnitude, not color)
should be fixed regardless.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference); **not yet re-tested by the user with a real HD export of the
`opacities.biomovies` project** -- this is the second attempt at this same bug
(the first, `canvas3d.setProps`, provably never took effect), so treat "still
no difference" from the user as a real signal this whole 'wboit' theory may be
wrong, not just "try a third transparency mode" -- re-open the investigation
from scratch (maybe read Molstar's actual pixel output via a headless
capture, or ask the user to check Mol* Viewer's own live Canvas3D "Transparent
rendering" settings panel dropdown in-app -- if it visibly changes something
there, this code path is confirmed reachable; if not, look elsewhere entirely,
e.g. the representation's own type params -- doubleSided/xrayShaded/
sizeFactor for spacefill specifically -- rather than the canvas-wide
transparency algorithm).

## 2026-08-14: switching representation style (ball+stick -> spacefill) silently zooms the camera

**Symptom (user-reported):** changing a representation's style, specifically
ball+stick -> spacefill, sometimes snaps the camera to a noticeably different
(zoomed-in) view, with no app action anywhere asking for that. User correctly
suspected "some kind of molstar effect."

**Root cause, confirmed by reading Molstar's own render-loop source
(`mol-canvas3d/canvas3d.js`):** every scene commit -- any representation add/
update/Recreate, which is exactly what `setRepresentationType`'s style switch
goes through (`molstar/useRepresentations.js`'s `setRepresentationType`) --
runs through `commitScene`, which does:
```
if (!p.camera.manualReset && (reprCount.value === 0 || shouldResetCamera())) {
    cameraResetRequested = true;
}
```
`camera.manualReset` defaults to `false` and this app never set it.
`shouldResetCamera()` returns true once some renderable's own bounding sphere
no longer fits inside what the camera was already framing -- concretely,
`b.radius > camera.state.radiusMax`, which is exactly what happens switching
from ball+stick (radius 3) to spacefill (radius 15): the new representation's
bounding sphere is much bigger, trips the check, and Molstar auto-requests a
camera reset that reframes to the new bounding sphere on its own next render
tick. A real, silent Molstar behavior, not anything this app's own code was
doing.

**Fix:** `src/modules/molstar/useStage.js`'s `createStage`, alongside the
transparency fix above: `plugin.canvas3d.setProps({ camera: { manualReset:
true } })`. Unlike `transparency`, `manualReset` genuinely lives on
`Canvas3DParams` (confirmed by reading `canvas3d.js`'s own `setProps`:
`if (props.camera?.manualReset !== undefined) p.camera.manualReset =
props.camera.manualReset`), so `plugin.canvas3d.setProps` is the correct
target here (no repeat of the wrong-object mistake from the transparency fix
above). This only turns off Molstar's own SILENT auto-reset-on-commit path --
every deliberate camera reset this app already does explicitly
(`useComponents.js`'s initial-load `plugin.managers.camera.reset()`,
`useCameraActions.js`'s "Center" tool action) goes through
`requestCameraReset` directly, which is unconditional on `manualReset`
(confirmed by reading its own implementation) -- so those keep working
exactly as before.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user** -- given the transparency fix
above took two attempts (first silently no-op'd on the wrong object) before
even reaching a real test, don't assume this one is right just because the
reasoning traces cleanly through the source; wait for the user's own
in-app re-test of a ball+stick -> spacefill style switch before treating this
as closed.

## 2026-08-14: Fade Out (and, by the same root cause, Fade In / new Transitions) can seed themselves from a stale, pre-rotation camera orientation

**Symptom (user-reported, clarified via follow-up questions):** clicking
"Fade Out" sometimes creates the fade using the WRONG camera orientation --
not the one the selected keyframe currently has (visibly, on screen), but an
older one, specifically "the pose captured when the structure was first
loaded." Happens right at Fade Out's own creation time, not later during
playback. Not always -- only in some cases.

**Root cause:** `settings.selectedKeyframe` (`getProperty('selectedKeyframe')`,
what `createFadeOut`/`createFadeIn` read as `cKF`) is a SNAPSHOT taken once,
back when the keyframe was selected in the timeline UI
(`useTimeline.js`'s own `setProperty('selectedKeyframe', { id, clip, val,
orientation })`, two call sites). Its own `.orientation` field is never
refreshed after that. Meanwhile, a plain mouse-drag orbit on the canvas
ALREADY autosaves to the keyframe's REAL, authoritative orientation with no
separate "confirm" step (`molstar/mouseObserver.js`'s own
`bindOrientationSaving` -> debounced `saveOrientation` ->
`structureStorage.js`'s `setKeyframeOrientation`, which writes directly into
`storedRepresentations`, the actual source of truth `getKeyframeOrientation`
reads from during playback). So: select a clip's last keyframe -> rotate the
view a bit (exactly what you'd naturally do right before adding a fade-out)
-> click "Fade Out" -> the REAL keyframe orientation is already updated by
the rotation, but the STALE `cKF.orientation` snapshot from the original
selection (often, if that keyframe had never been individually reoriented
before, literally the structure's original load-time orientation, inherited
through however many clip-clones/new-clips it descended from) is what
actually gets copied into the new fade's own two keyframes
(`structureStorage.js`'s `storeNewFade`, `orientation: kf.orientation`) --
"sometimes," exactly because it only shows up if you rotate AFTER selecting
and BEFORE creating the fade, without an intervening reselect that would
refresh the cache. The exact same snapshot-staleness exists for
`settings.kfPair` (`createTransition`'s own equivalent, seeded by
`useTimeline.js`'s `setProperty('kfPair', { kfs: suitable.kfs, ... })`) --
same bug, same fix shape, not yet reported by the user but fixed here too
since leaving a sibling function broken in the identical way would just be
the next bug report.

**Fix (`src/modules/representations/useTransitions.js`):** added
`getKeyframeOrientation` to this file's `structureStorage()` destructure, and
at each of the three call sites that actually consume the stale
`.orientation` field (`createTransition`'s `storeNewTransition`,
`createFadeIn`/`createFadeOut`'s `storeNewFade`), rebuild a fresh copy with
`.orientation` re-read live via `getKeyframeOrientation(id)` right before
that one call -- not a general refactor, `cKF`/`kfPair.value`'s other fields
(id/clip/val) are stable and used correctly elsewhere in these same
functions, only `.orientation` goes stale.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user** -- specifically, re-test the
originally reported repro (select a clip's last keyframe, rotate the camera,
click Fade Out immediately without reselecting) and, since it was fixed
proactively rather than reported, the equivalent for Fade In and for a
regular Transition between two clips.

## 2026-08-14: a representation with a custom selection ("10-22", ":A", ...) comes back invisible and permanently "dead" on project reopen

**Symptom (user-reported, with the real console error/stack):** a
representation using a custom residue/chain selection works fine right when
created, but after saving and reopening the project it's invisible, and the
console shows `"10-22" has no confirmed Molstar equivalent yet (see
molstar-migration plan, Phase 3)` (also seen for `":A"`) from
`commonRepresentations.js:120`, via `cloneListOfRepresentations` /
`useStructureHistory.js` (plain reopen) and separately via `useTransitions.js`
(cloning a clip that has one). Once broken this way the representation is
permanently "dead" -- changing its style, changing its selection to a
built-in keyword (All, backbone, ...), even cloning it, all do nothing, it
stays invisible. The ONLY way to revive it: change its selection to a
built-in keyword, save, and reopen -- at which point it works.

**Root cause:** two independent copies of the same "resolve a biomovies
selection value into a Molstar query" logic existed, and only one of them was
correct. The live "change selection" path
(`useRepresentations.js`'s `setSelectionRepresentation`, what "working
properly when it's created" goes through) already tries
`getKeywordSelection` (a fixed table of ~14 built-in keywords, `useSelections.js`)
first and falls back to `parseCustomSelection` (the free-text residue-range/
chain parser, also `useSelections.js`) for anything else -- exactly the
custom-selection case. But `commonRepresentations.js`'s `cloneRepresentation`
-- the function EVERY reopen (`useStructureHistory.js`'s `redrawStage`) and
EVERY clip-clone (`createFadeIn`/`createFadeOut`/`createTransition`, all
`useTransitions.js`) goes through to recreate a representation from scratch --
called `getKeywordSelection` directly, with no fallback at all. For a custom
selection this threw immediately, caught by `cloneRepresentation`'s own outer
try/catch, which just `console.warn`s and returns -- so the Molstar
representation, and critically its entry in `useEntityRefs.js`'s ref
registry, never gets created at all. That explains the "permanently dead"
half of the symptom too: every other setter (`setSelectionRepresentation`,
style/opacity/radius setters) starts with `const ref = m.getMolstarRef(repname);
if(!ref) return` -- with no ref ever registered, every one of those silently
no-ops, no matter what you change it to. Only a fresh `cloneRepresentation`
call (triggered by save + reopen) gets another chance to create the ref --
which only succeeds if the CURRENT selection happens to resolve (e.g. after
switching it to a built-in keyword first).

**Fix:** lifted the try-keyword-then-fall-back-to-custom-text logic itself
out of `useRepresentations.js`'s local, correct copy
(`resolveMolstarSelectionQuery`) into a new shared `resolveSelectionQuery` in
`src/modules/molstar/useSelections.js` (the common base both files already
import through `getMolstarModules()`), so there's exactly one canonical
resolver instead of two that can (and did) diverge:
- `src/modules/molstar/useSelections.js`: new exported `resolveSelectionQuery`.
- `src/modules/representations/useRepresentations.js`: removed the now-
  redundant local `resolveMolstarSelectionQuery`, both call sites in
  `setSelectionRepresentation` now call `m.resolveSelectionQuery(...)`
  directly.
- `src/modules/representations/commonRepresentations.js`: `cloneRepresentation`'s
  Molstar branch now calls `m.resolveSelectionQuery(props.sele)` instead of
  `m.getKeywordSelection(props.sele)` -- the actual fix.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user** -- re-test needs a project
saved with a custom-selection representation, reopened fresh (the original
repro), AND cloning a clip/creating a fade/transition that has one (the
second stack trace the user showed, a separate call site through the exact
same now-shared fix).

## 2026-08-14: "Element" color scheme shows carbon atoms colored by chain instead of grey

**Symptom (user-reported):** with the "Element" color scheme, carbon atoms
show up colored by chain (green, orange, ...) instead of the expected
neutral color; asked whether carbons could "always be represented in grey."

**Root cause, confirmed by reading Molstar's own theme source
(`node_modules/molstar/lib/commonjs/mol-theme/color/element-symbol.js`):**
biomovies' "Element" scheme maps to Molstar's built-in `'element-symbol'`
color theme (`useRepresentations.js`'s own `COLOR_SCHEME_BY_ID`). That theme
already colors every non-carbon element correctly from its own built-in
per-element table (N blue, O red, S yellow, carbon's own entry in that same
table is grey, `0x909090`, the standard Jmol/CPK convention) -- but carbon
specifically is special-cased through a separate `carbonColor` sub-theme
(`ElementSymbolColorThemeParams`), which defaults to `'chain-id'` when no
explicit params are given. `resolveColorTheme` (this app's own central
"biomovies color value -> Molstar colorTheme {name,params}" translator, used
by both representation creation and color changes) was passing `params: {}`
for every named scheme, so 'element-symbol' silently ran with Molstar's own
default -- chain coloring for carbon, correct element colors for everything
else, exactly the reported symptom.

**Fix:** `src/modules/molstar/useRepresentations.js`'s `resolveColorTheme` --
when the resolved theme name is `'element-symbol'`, now explicitly passes
`carbonColor: { name: 'element-symbol', params: {} }`, routing carbon through
that SAME built-in per-element table (reusing its own existing grey value,
not a new hardcoded constant) instead of Molstar's default chain-id
sub-theme. `resolveColorTheme` is the one shared function both
`drawRepresentation.js` (creation) and `setRepresentationColor` (color
changes) go through, so this covers both without touching either caller;
`setRepresentationType` (style switches) already just carries over whatever
`colorTheme.params` a representation already has, so it inherits this too
with no separate change needed.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user** -- check the "Element" scheme
on a multi-chain structure: carbons should now be a uniform grey regardless
of chain, other elements (N/O/S/...) should look exactly as before.

## 2026-08-14: custom-selection grammar extension (user-requested feature, not a bug) -- 'not', comma-separated terms, single-atom terms

**Request:** the custom-selection text field (`parseCustomSelection`,
`useSelections.js`) only supported a single residue/range with an optional
chain ("15", "10-20", "10-20:A", ":A" -- Phase 7d's own deliberately narrow
subset of NGL's grammar). User asked for three additions: a `not` operator
("not :M" = every chain except M), comma-separated multiple/discontiguous
residue terms ("10,12-18,53"), and single-atom terms ("10:A.C2"), including
multiple atom terms together ("10:A.C2, 10:A.O, 12:B.C13").

**Implementation (`src/modules/molstar/useSelections.js`):**
- New `ATOM_TERM_PATTERN` (`/^(\d+):(\w+)\.([^.,]+)$/`) recognizes a single
  atom term; new `createAtomNameSelection` builds its query the same way
  `parseAtomSelector`'s own `createAtomSelectorQuery` does (`label_atom_id`,
  not `auth_atom_id` -- that file's own comment already explains why, a
  real confirmed-live bug for the OTHER atom-selector grammar this reuses
  the fix for), just with no model-index test (this is a representation's
  own selection over the current model, not a measurement's
  disambiguated-by-model single-atom pick).
- `parseCustomSelection` now: strips a leading `not `/`Not ` (case-
  insensitive) and remembers it; splits the remainder on `,` into
  independent terms, each parsed by the existing range/chain-only logic OR
  the new atom-term logic (`parseSelectionTerm`); unions every term's query
  via Molstar's own `struct.combinator.merge` (confirmed by reading its
  built-in PyMOL/VMD/Jmol selection-language transpilers, `mol-script/
  transpilers/*/operators.js` -- this is literally their own OR operator's
  implementation, not a guessed API); if negated, wraps the merged result in
  `struct.modifier.exceptBy` against `StructureSelectionQueries.all` (the
  same "all atoms" query the `'*'` keyword already resolves to elsewhere in
  this file) -- `not` applies to the WHOLE unioned selection, not per-term
  (undocumented in the request, a deliberate design choice: "not :M" and
  "not 10-22,:B" both read as "everything except [all of this combined]").
- Sanity-checked the pure regex/term-splitting logic standalone (Node,
  outside the app, since this environment can't drive the real UI) against
  all three of the user's own example strings plus the pre-existing
  single-term cases -- every one parsed into the expected term list/negation
  flag before this was ever built into the app.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference) -- build/codesign confirms it compiles and the packaged app is
valid, NOT that the actual Molstar queries render the expected atoms (no
way to drive the real UI/GPU output from here). **Not yet tested by the user
in the app at all** -- this is new functionality, not a regression fix, so
treat it as genuinely unverified until the user tries all three: `not :X`,
a comma-separated residue list, and comma-separated atom terms, ideally each
on a real multi-chain structure.

## 2026-08-14: empty custom-selection text box threw instead of showing everything

**Symptom (user-reported, direct follow-up on the grammar extension above):**
clearing the custom-selection text box (or leaving only whitespace) threw
`"" is not a supported custom selection yet...` instead of behaving like
`'*'` (show the whole structure) -- the natural expectation when clearing a
selection filter.

**Fix:** `src/modules/molstar/useSelections.js`'s `parseCustomSelection` now
checks the trimmed text first -- empty or whitespace-only returns
`getKeywordSelection('*')` directly, before any of the `not`/comma-splitting
logic runs. Verified via lint -> build -> codesign only. **Not yet tested by
the user.**

## 2026-08-14: "Maximum call stack size exceeded" in Vue's `toRaw`, seen randomly across the app

**Symptom (user-reported, with the real stack trace):** an intermittent
`RangeError: Maximum call stack size exceeded`, the trace showing Vue's own
`toRaw` calling itself repeatedly, bottoming out in `Object.get` at
`useStage.js:29:14`. Not tied to any one feature -- the user had seen it
before, unprompted, and it resurfaced after several rounds of custom-
selection UI changes (though the root cause turned out to be unrelated to
selections specifically).

**Root cause:** `src/modules/ngl/useStage.js`'s `NOOP_STAGE` -- the
deliberately infinitely-chainable no-op Proxy `getStage()` falls back to
under the Molstar backend (Phase 7c-i-a's own design: every NGL-side caller
still unconditionally calls methods/chains properties on whatever
`getStage()` returns, so this proxy answers any property access or call
with itself rather than throwing). Its `get` trap only excluded
`Symbol.toPrimitive`/`'then'` (avoiding false-positive Promise/primitive
duck-typing) -- everything else, including Vue's OWN internal reactivity
marker keys (`__v_raw`, `__v_isReactive`, `__v_isReadonly`, `__v_isShallow`,
`__v_skip`, `__v_isRef`, `__isVue`), also resolved to the proxy itself. Vue's
`toRaw(observed)` is `observed["__v_raw"] ? toRaw(observed["__v_raw"]) :
observed` -- since `NOOP_STAGE["__v_raw"]` returned `NOOP_STAGE` (truthy),
`toRaw` recursed on the exact same value forever, the instant Vue's own
reactivity system (ref/reactive/watch/computed internals routinely probe
these keys) ever touched a value that traced back to this proxy anywhere in
the app -- which is why it looked random/unrelated to any one feature: it's
a property of the shared NOOP_STAGE singleton, triggered by ANY code path
that hands a stale NGL `getStage()` result to something Vue-reactive.

**Fix:** `src/modules/ngl/useStage.js`'s `createNoopStage`'s `get` trap now
also excludes Vue's own reactivity marker keys (a `VUE_REACTIVITY_PROBE_KEYS`
set), returning `undefined` for those the same way it already did for
`Symbol.toPrimitive`/`'then'` -- these were never real "stage" properties
this proxy is meant to stand in for, just another library's own
introspection probes.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user** -- this was reported as
happening "randomly," so there's no known deterministic repro to re-run;
treat continued absence of this specific RangeError during normal use as the
signal it's fixed, not a specific reproduction.

## 2026-08-14: new feature -- per-representation "Show interactions" toggle (Molstar-only)

**Request:** Molstar's own default click-to-focus behavior draws a ball+stick
overlay plus non-covalent interactions (hydrogen bonds, ionic, hydrophobic,
pi-stacking, halogen bonds, metal coordination) as dashed cylinders for
whatever gets clicked, always ball+stick regardless of the structure's own
real style -- disabled app-wide earlier in this migration, per the user's own
explicit request (`useStage.js`'s `disableNativeFocusLoci`). User asked for
this back as an explicit, per-representation, opt-in toggle in
`DynamicRepresentation.vue`, scoped to that representation's own selection
(a single residue -> bonds for that residue; a whole chain/"All" -> bonds for
everything selected, no automatic expansion to unselected neighbors). Asked
(via a clarifying question) whether to restrict to literally just hydrogen
bonds or the fuller non-covalent set -- user chose the fuller set and renamed
the toggle to "Show interactions" accordingly.

**Design, confirmed by reading Molstar's own native implementation
(`mol-plugin/behavior/dynamic/selection/structure-focus-representation.js`)
before building the equivalent by hand:**
- Both overlay nodes (a `ball-and-stick` "target" repr, an `interactions`
  "nci" repr using `InteractionsRepresentationProvider`/
  `InteractionTypeColorThemeProvider`) attach to the SAME selection component
  the representation's own primary repr is already attached to (resolved as
  `plugin.state.data.cells.get(ref)?.transform?.parent`), not a separate one.
  Deliberate: a later selection change already re-derives every child
  representation of that selection node for free, and removing the
  representation already cascades to the whole subtree
  (`commonRepresentations.js`'s own `deleteRepresentation` already deletes
  the PARENT selection node, not just the leaf repr) -- so no extra
  selection-sync or cleanup code needed anywhere for either case. Style
  changes (`setRepresentationType`) only ever update the PRIMARY node's own
  params in place, never touching siblings, which is exactly why this always
  stays ball+stick regardless of the representation's own chosen style.
- Both overlay nodes are TAGGED (`biomovies-interactions-target`/
  `-nci`, not tracked via `useEntityRefs.js`'s own id registry) so toggling
  off then on again, or restoring `showInteractions: true` on project
  reopen/clip-clone, finds and reuses the same node
  (`StateSelection.findTagInSubtree`, the same lookup Molstar's own
  structure-focus-representation.js uses for its own equivalent
  re-entrancy) instead of creating a duplicate. Skips creating anything at
  all if toggled straight to hidden with nothing ever created (avoids the
  comparatively expensive interactions computation for a selection that's
  never actually been shown).
- Molstar-only: NGL has no equivalent mechanism, so the toggle itself is
  hidden under NGL (`v-if="useMolstarBackend"` in the template) rather than
  shown as a dead switch.

**Files touched:**
- `src/globals.js` -- new `initSettings.showInteractions: false` default.
- `src/modules/structure/structureStorage.js` -- `showInteractions` added to
  all 4 places a representation's default `properties` shape is built
  (module bootstrap state, `addFirstRepresentation`, `resetStructureStorage`,
  `addNewRepresentation`), plus `cloneRepresentationFromList` (the "Clone
  representation" button's own data copy).
- `src/modules/molstar/useRepresentations.js` -- new `setInteractionsVisible(plugin,
  ref, visible)`, the actual create-or-reuse-and-toggle logic described above.
- `src/modules/representations/useRepresentations.js` -- new
  `setInteractionsRepresentation(stage, repname, visible)`, the backend-
  dispatching wrapper (Molstar branch calls into the above; no NGL branch).
- `src/modules/representations/commonRepresentations.js` -- `cloneRepresentation`
  (project reopen / clip-clone path) now also restores the overlay when
  `properties.showInteractions` is true; `cloneListOfRepresentations` passes
  that field through into `newProps`.
- `src/components/controls/DynamicRepresentation.vue` -- new `showInteractions`
  computed (mirrors `modelResidues`'s own get/set-plus-transition-propagation
  shape exactly) wired to a new `InputSwitch` row labeled "Show interactions",
  gated on `useMolstarBackend`; `cloneCurrentRepresentation`'s own manually-
  built `newProps` also now carries `showInteractions` over.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference) -- confirms it compiles and the packaged app is valid, NOT that
toggling it in the real app actually draws the expected ball+stick/dashed-
cylinder overlay (no way to drive the real UI/GPU output from here).
**Not yet tested by the user at all** -- this is substantial new
functionality across 5 files, not a small fix; test the core cases
explicitly: toggle on/off on a single-residue selection, on a whole chain, on
"All" (expect this one to be visibly slower -- interactions computed over
the whole structure), toggle while a different style (e.g. cartoon) is
selected (ball+stick overlay should appear ADDITIONALLY, not replace it),
save+reopen with the toggle on, and clone a representation that has it on.

## 2026-08-14: "Show interactions" round 2 -- two real bugs found by the user's own re-test, with screenshots

**Symptom:** re-testing the feature above -- a single selected residue showed
its own bare ball+stick with no bonds at all (user's own "not ok" screenshot);
several selected residues showed an unrelated, unexplained bright cartoon
ribbon on top of everything (a second "not ok" screenshot); neither matched
the reference "ok" screenshot (the user's own example of what Molstar's real
native focus behavior looks like -- target residue AND several nearby
residues/waters, all in ball+stick, connected by dashed bonds).

**Root cause #1, confirmed by comparing this file's own first draft against
Molstar's real reference implementation line by line
(`structure-focus-representation.js`):** the "nci" (interactions)
representation's own `nciParams` passed `size: 'uniform'` -- a bare STRING --
copying only PART of the reference code's own `size:
SizeTheme.BuiltIn.uniform` (the actual SizeTheme PROVIDER OBJECT).
`createStructureRepresentationParams` branches on whether ANY of
type/color/size is a plain string: `type`/`color` here were ALREADY correct
raw provider objects (deliberately, to bypass needing 'interactions'
registered in the plugin's own representation registry at all), but that one
stray string for `size` still tripped the string-branch check, routing the
WHOLE call through `createParamsByName` instead --
`ctx.representation.structure.registry.get(InteractionsRepresentationProvider)`
(a registry lookup keyed by NAME, given an object) found nothing, and
silently fell back to `registry.default.provider` -- Molstar's own built-in
structure representation registry's default, `'cartoon'`. A bare single
residue has too little backbone continuity for cartoon to render anything
visible (matching "shows nothing"); several residues' worth does (matching
the mystery ribbon). **Both screenshots were the exact same bug**, just
looking different depending on how much backbone happened to be selected.
Fixed by importing the real `SizeTheme` (`molstar/lib/mol-theme/size`) and
using `SizeTheme.BuiltIn.uniform`, matching type/color's own already-correct
object form.

**Root cause #2, confirmed by comparing against the reference screenshot:** a
bare single-residue selection has nothing else in the same structure passed
to the interactions computation to bond WITH, so no hydrogen bonds could ever
be found regardless of bug #1 -- Molstar's own native version always expands
the target to a radius (5 Å, used here too) neighborhood of surrounding
atoms first (`MS.struct.modifier.includeSurroundings`, which already
includes the target's own atoms in its result -- this file's own
`createDistanceBasedSelection` already established that same fact). This
migration's own first draft attached target+nci directly to the
representation's own EXACT selection (no expansion), which is why the
reference image's own extra nearby residues/waters never had anywhere to
come from.

**Fix (`src/modules/molstar/useRepresentations.js`):**
- New imports: `MolScriptBuilder as MS`, `Structure`/`StructureElement`
  (`molstar/lib/mol-model/structure`), `SizeTheme`.
- `setInteractionsVisible` now builds ONE combined target+surroundings
  selection (a NEW sibling component under the shared structure root, tagged
  `` `biomovies-interactions-surroundings-${ref}` `` -- per-representation-
  unique, since `applyOrUpdateTagged`/`findTagInSubtree` only ever search
  within whatever node they're pointed at, confirmed by reading
  `mol-state/state/builder.js`'s own implementation, so a fixed non-unique
  tag would have one representation's toggle silently reuse/overwrite a
  different representation's own selection) instead of reusing the
  representation's own narrow selection node directly. Target/nci
  representations attach to THIS combined selection now, with fixed tags
  (safe without per-representation scoping, since their own parent is
  already unique).
- New companion `removeInteractionsRepresentation(plugin, ref)`: this
  combined selection is a SEPARATE sibling, not a child of the
  representation's own selection/repr subtree, so it needs its own explicit
  cleanup -- wired into both `commonRepresentations.js`'s
  `deleteRepresentation` (single) and `deleteAllRepresentations` (bulk
  teardown for undo/redo/project reload, which only ever iterated registered
  representation refs and would otherwise have leaked one orphaned
  surroundings node per representation per teardown cycle). Both call sites
  run it BEFORE deleting the representation's own parent -- it needs `ref`
  to still resolve to a live cell to walk back up to the structure root.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference) -- confirms it compiles, NOT that it now matches the reference
screenshot (no way to drive the real UI/GPU output from here). **Not yet
re-tested by the user** -- re-run the exact same repro (single residue, then
several residues) and compare against the "ok" reference screenshot again;
also worth checking that deleting a representation with the toggle on
doesn't leave anything behind (open the state tree / re-toggle a fresh
representation and confirm no stale leftover geometry).

## 2026-08-14: "Show interactions" round 3 -- tag-prefix mismatch meant toggle-off/delete never actually found anything to hide or remove

**Symptom (user-reported, with screenshots):** style/appearance now correct
(round 2's fix worked), but the actual interactions shown didn't match the
current selection at all -- for residue 129, a whole cluster of bonds
elsewhere, unrelated to 129; for a range (100-129), bonds covering almost the
entire structure. Toggling the switch off left the interactions on screen.
Deleting the representation and adding a fresh one (interactions off) still
showed the old ones -- they were never removed from the viewport at all.

**Root cause, confirmed by reading `tryCreateComponentFromExpression`'s own
implementation (`mol-plugin-state/builder/structure.js`):** the combined
target+surroundings selection component is created via
`tryCreateComponentFromExpression(structureRef, expression, surrKey)` --
internally, this tags the created node with `` `structure-component-${key}` ``,
NOT the bare `key` string handed to it. This file's own lookups
(`StateSelection.findTagInSubtree`, both in `setInteractionsVisible` and
`removeInteractionsRepresentation`) searched for the bare `surrKey`, which
never matched -- every call believed the node had never been created.
Concretely, that meant:
- Toggle-ON: the "nothing exists, create it" branch ran every single time
  (Molstar's own internal `applyOrUpdateTagged`, using its own correctly-
  prefixed tag, still found and updated the SAME real node under the hood --
  so no visible duplicates from this alone -- but every toggle wastefully
  recomputed the whole surroundings expression from scratch).
- Toggle-OFF: the early-return guard ("nothing to hide") at the top of the
  function fired EVERY time (since it also relied on the same broken lookup)
  -- so the function returned before ever reaching the `setRepresentationVisibility`
  calls at the bottom. Toggling off was a complete no-op.
- Delete: `removeInteractionsRepresentation`'s own matching lookup, same bug
  -- silently found nothing to delete, every time, leaving the node behind
  permanently.
Combined, this meant the viewport accumulated every "wrong" toggle attempt
from this feature's entire testing history so far (this session's and the
user's own) as permanently-visible, never-removed geometry -- which is
exactly why what was on screen didn't correspond to the CURRENT selection:
the user was looking at a pile of leftovers from every previous attempt, not
a fresh, wrong computation for residue 129 specifically.

**Fix:** pass `surrKey` itself as an explicit additional tag
(`{ tags: [surrKey] }`) to `tryCreateComponentFromExpression`, so this file's
own lookups find the node by the exact string they already search for,
instead of needing to hardcode or guess Molstar's own internal `structure-
component-` prefixing convention (an implementation detail that could change
across Molstar versions -- tagging explicitly sidesteps depending on it at
all).

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user.** Important: any stale
geometry already accumulated in the CURRENTLY RUNNING app instance from the
broken version only lives in that live Molstar session's in-memory state, not
in the saved project file (only the `showInteractions` boolean itself is
persisted) -- reopening the project or restarting the app with this fixed
build starts from a clean slate, no manual cleanup needed. Re-test the exact
same repro (residue 129 alone, then the 100-129 range) and confirm: bonds
actually cluster around the selected residue(s) this time, toggling off
actually hides them, and deleting+recreating a representation leaves nothing
behind.

## 2026-08-14: "Show interactions" round 4 -- the surroundings query was only ever computed ONCE per representation, never refreshed

**Symptom (user-reported, with screenshots):** interactions still didn't
match the selected residue(s) at all (129 alone showed bonds elsewhere;
100-129 showed bonds covering almost the whole structure) -- AND changing
the selection while the toggle was already on kept showing the OLD
selection's bonds, even after switching off and back on.

**Root cause:** `setInteractionsVisible` only ever built the target+
surroundings query inside its `if(!surrRef) {...}` branch -- i.e. exactly
once, the first time this representation's own tagged surroundings
component didn't exist yet. Every call after that (including toggle-off-
then-on, since the tagged node persists once created) found the ALREADY-
EXISTING node via its tag and reused it completely as-is, query untouched.
Given this session's own testing history (multiple different selections
tried against what was very likely the same representation/ref across
several rounds of back-and-forth), what was on screen was frozen at whatever
selection happened to be active the FIRST time the toggle was ever switched
on for that representation -- not a fresh miscomputation for the CURRENT
selection. Separately, and independently: NOTHING called
`setInteractionsRepresentation` at all when the selection itself changed
(dropdown, custom text, distance-based params) -- only the toggle switch's
own setter ever called it -- so even with the staleness above fixed, changing
selection while already-on had no trigger to refresh in the first place.

**Fix:**
- `src/modules/molstar/useRepresentations.js`'s `setInteractionsVisible`:
  restructured into two clean branches -- hiding just toggles existing
  target/nci refs off (if any) with no query work; showing ALWAYS rebuilds
  the target+surroundings expression fresh from the representation's own
  CURRENT selection data and updates the existing tagged component in place
  (`applyOrUpdateTagged` handles create-vs-update transparently either way,
  so this is not wasteful beyond the query rebuild itself).
- `src/modules/representations/useRepresentations.js`'s
  `setSelectionRepresentation` now returns a Promise resolving once its own
  (debounced) update has actually committed, instead of firing-and-forgetting
  with no way for a caller to know when it's safe to act on the new
  selection -- NGL branch returns an already-resolved `Promise.resolve()` for
  the same reason, so every caller can chain `.then(...)` regardless of
  backend without a defensive wrapper.
- `src/components/controls/DynamicRepresentation.vue`: new
  `refreshInteractionsIfShown` helper, chained via `.then(...)` after every
  place that changes THIS representation's own selection (`selectSelection`,
  `switchSelection`, `modelCustomSelection`, `toggleDistSelection`,
  `distance`, `modelResidues`) -- deliberately scoped to the primary
  representation only, not `trans.in`/`trans.out` (a transition's own
  independent copy could separately have its own `showInteractions` on, but
  refreshing that too on a selection change is a real, not-yet-reported edge
  case left for later rather than expanding this fix further).

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user.** Same caveat as round 3: any
stale geometry from the CURRENTLY RUNNING session predates this fix and only
exists in that live process's memory, not the saved project -- reopen/restart
for a clean slate before judging. Re-test: toggle on for residue 129 alone
(bonds should now cluster around 129, matching the reference screenshot),
change the selection to something else while still on (bonds should follow,
not stay frozen on 129), and toggle off/on again after a selection change.

## 2026-08-14: "Show interactions" round 5 -- THE wrong-residues bug: missing substructure->parent loci remap

**Symptom (user-reported, same two screenshots as round 4):** toggle on/off
and selection-change refresh now both work correctly (rounds 3/4 fixed
those), but the interactions still rendered a plausible-looking, contiguous
cluster of residues in COMPLETELY the wrong place -- nowhere near the
actually-selected residue 129, which was separately visible in its own style
elsewhere in the same screenshot.

**Root cause (confirmed by reading Molstar's own source, three files, rather
than guessing a fourth time):** `StructureElement.Bundle` identifies atoms as
`(unit id, UNIT-LOCAL element index)` pairs -- those indices are positions
into `unit.elements`, NOT global atom ids (confirmed by reading
`Bundle.fromLoci`/`Bundle.toExpression`, `mol-model/structure/structure/
element/bundle.js`). A selection component's own substructure keeps its
parent's unit *ids* but has a much SMALLER `unit.elements` array, so
unit-local index N in the substructure refers to an entirely different atom
than index N in the parent structure. This code built the bundle from the
substructure's own loci (`Structure.toStructureElementLoci(targetData)`,
where `targetData` is the selection component's data) and then evaluated the
resulting expression against the PARENT structure
(`tryCreateComponentFromExpression(structureRef, ...)`) -- reading the right
indices out of the wrong array. Hence a real, valid, contiguous set of
residues that has nothing to do with the actual selection: not a random
glitch, a systematic off-by-a-different-indexing-basis error.

`StructureElement.Loci.remap(loci, structure)` is exactly the missing
translation step -- it re-resolves each unit by id in the target structure
and maps indices across the two `elements` arrays via
`OrderedSet.indexedIntersect` (`mol-model/structure/structure/element/
loci.js`). And critically: Molstar's own native focus behavior -- the exact
feature this whole thing re-implements -- already does
`StructureElement.Loci.remap(sourceLoci, parent.obj.data)` as the FIRST line
of its own `focus()` (`mol-plugin/behavior/dynamic/selection/
structure-focus-representation.js`), for precisely this reason. Round 2 of
this feature copied that function's `targetParams`/`nciParams` but not its
own loci-preparation lines -- that omission is this bug.

**Fix (`src/modules/molstar/useRepresentations.js`'s `setInteractionsVisible`):**
resolve the parent structure's own data alongside the selection's, then build
the target loci as
`StructureElement.Loci.extendToWholeResidues(StructureElement.Loci.remap(
Structure.toStructureElementLoci(targetData), structureData))` before
converting to a bundle/expression. `extendToWholeResidues` mirrors that same
reference implementation's own next line, so a partial-residue selection
(e.g. a single-atom custom selection like "10:A.C2") still shows its whole
residue in ball+stick the way the user's own reference screenshot does.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference) -- this is a data-indexing fix whose correctness genuinely can't
be observed without rendering, so it's confirmed only as far as "compiles and
the reasoning traces cleanly through three files of Molstar's own source."
**Not yet re-tested by the user.** Same restart caveat as rounds 3/4 (stale
geometry from the running session predates the fix). If this one is STILL
wrong, the next thing to check is whether `unit.id` is even preserved
between the substructure and its parent for this app's own selection
components (`remap` silently drops any unit whose id isn't found in the
target structure's `unitMap` -- a silent empty result rather than an error),
which would point at how `createComponentFromSelection` builds these
components rather than at the loci math itself.

## 2026-08-14: "Center in this representation" button did nothing under Molstar

**Symptom (user-reported):** `DynamicRepresentation.vue`'s "Center in this
representation" button (bullseye icon) silently did nothing.

**Root cause:** 100% NGL-only code -- `comp.autoView(sele, 500)` on `stage`
(`ngl/useStage.js`'s own `getStage()`, resolved once at the top of this
component's `setup()`), which under the Molstar backend always returns the
infinitely-chainable NGL no-op stage (see the earlier "Maximum call stack
size exceeded" fix's own comment for that proxy's full reasoning) -- every
call silently no-ops, no error, matching "does nothing" exactly.

**Fix:**
- `src/modules/molstar/useCameraActions.js` -- new `centerOnRepresentation(plugin,
  ref)`: resolves the representation's own selection component
  (`ref`'s `transform.parent`, the same resolution `setInteractionsVisible`
  already established) and calls `plugin.managers.camera.focusLoci` on its
  structure data. No manual `StructureElement.Loci.remap` needed here the
  way `setInteractionsVisible` needed it for building a query expression --
  confirmed by reading `focusLoci`'s own `transformedLoci` helper
  (mol-plugin-state/manager/camera.js), it already remaps a substructure's
  loci back to its parent before computing the bounding sphere it frames on.
- `src/components/controls/DynamicRepresentation.vue` -- new lazy Molstar-
  module loader (mirrors Center.vue's own, importing `useCameraActions`
  specifically rather than `molstar/mouseObserver.js`, for the same
  PrimeVue-Toast-crash reason documented in `useCameraActions.js`'s own
  file-level comment); `centerInRepresentation` now branches on
  `useMolstarBackend` first.

Verified via lint -> build -> codesign only (no Playwright, per standing
preference). **Not yet re-tested by the user.**

## 2026-09-02: transition opacity -- wrong first frame, and protein rendering "behind" the membrane mid-fade

**Symptom (user-reported, with a real HD export as evidence --
`/Users/gbayarri/Downloads/mages/mem.mp4` plus its own per-frame PNGs
`new-image-*.png` -- a membrane project):** three distinct odd behaviors,
which turned out to be TWO independent root causes.

1. `new-image-311.png` is the first frame of a transition (structure should
   be at its own opacity, ligand at 0) but rendered the ligand at full
   opacity and the structure washed out; `new-image-312.png` onward is
   correct.
2. `new-image-400.png` is the first frame of a second transition (structure
   should be at 50%, membrane at 0) but rendered BOTH at full opacity;
   `new-image-401.png` onward is correct.
3. Every frame between `new-image-400.png` and `new-image-439.png` renders
   the protein as if it were BEHIND the lipid membrane; at
   `new-image-440.png`, the moment both reach opacity 1, the protein snaps
   in front, reading as an obvious and annoying "jump".

Crucially, (1) and (2) reproduce during ordinary timeline playback and
cursor-dragging too, not just in HD export -- and only *sometimes*, which
is what identified them as a race rather than a math error.

### Root cause #1 (symptoms 1 and 2): the per-tick fade lost a race with the visibility write, every time

Confirmed by reading Molstar's own source, not guessed. Within ONE timeline
tick, `useTimeline.js`'s `setFrameActions` writes the transition's
visibility BEFORE its opacity (`setRepresentationsVisibility` at `:451`/
`:508`, then `setRepresentationsOpacity` at `:470`/`:524`) -- and the two
writes have completely different latencies:

- `molstar/useRepresentations.js`'s `setRepresentationVisibility` is a plain
  `plugin.state.data.updateCellState(ref, { isHidden })`, which fires
  `events.cell.stateUpdated` **synchronously** (`mol-state/state.js`
  `~line 88` -- a bare rx `Subject.next`) straight into Molstar's own
  `UpdateRepresentationVisibility` behavior ->
  `canvas3d.syncVisibility()` -> `requestDraw()`
  (`mol-plugin/behavior/static/representation.js`).
- `setRepresentationOpacity` went through
  `plugin.build().to(ref).update(...).commit()` -- a real state-tree
  transaction, run as a Molstar Task, which yields to the event loop.

So on the frame a transition first becomes current, the newly-unhidden
representations were **always** drawn at their un-faded alpha at least one
animation frame before the correct value landed. Whether a frame actually
got painted in that window is exactly why this reproduced only
"sometimes" during playback/dragging -- and why HD export made it
systematic: `waitForMolstarRender` resolves on `didDraw`, and the draw it
was waiting for was the visibility one.

Two further contributing details, both real:
- `ngl/transitionControls.js`'s Molstar branch deferred the whole fade
  behind its own lazy `getMolstarModules()` promise, whose cache is
  SEPARATE from the visibility sweep's (`representations/useRepresentations.js`).
  The visibility one is warm from every ordinary clip tick; the fade one was
  only ever warmed by the first `setRepresentationsOpacity` call of the
  session -- so the very first transition frame of a session additionally
  paid a cold dynamic `import()`, a real macrotask.
- Transition representations are created with no fade alpha at all
  (`molstar/drawRepresentation.js` passes only type/color) and are
  registered into the ref map before `commonRepresentations.js`'s
  `cloneRepresentation` sets even the persisted opacity -- a second window
  where a transition representation exists, is visible, is discoverable by
  the tick sweep, and has alpha 1.

**Fixed** by switching the per-tick crossfade off the state tree entirely,
onto Molstar's own per-representation `alphaFactor` multiplier -- which is
held on the live `Representation` object (`mol-repr/representation.js`'s
`Representation.State`/`createState`) rather than in the state tree, so
setting it is a plain synchronous field write plus `canvas3d.update`. It
therefore lands in the SAME event-loop turn as the visibility write it was
losing to, and the window no longer exists.

Verified `alphaFactor` is a complete substitute for the `alpha` param for
fade purposes, by reading both halves of the renderer: `Scene`'s
opaque-vs-transparent classification reads `alpha * state.alphaFactor`
(`mol-gl/scene.js`'s `calculateOpacityAverage`/`calculateTransparencyMin`/
`calculateHasOpaque`) and so does the per-object uniform alpha the shaders
receive (`mol-gl/renderer.js`, same clamped product). Every representation
kind this app registers a ref for forwards it to its visuals: structure
representations via `units-representation.js`/`complex-representation.js`'s
own `setState`, measurements' and labels' Shape representations via
`mol-repr/shape/representation.js`'s.

Because `alphaFactor` MULTIPLIES the node's own persisted
`type.params.alpha`, the fade now passes the bare `opacity[type]` factor
instead of the previous `o.opacity * opacity[type]` product -- verified to
give the identical final alpha: a transition representation's node alpha is
set to its own persisted opacity at clone time
(`commonRepresentations.js`'s `cloneRepresentation`) and kept in sync by
`setOpacityRepresentation` (whose only call site,
`DynamicRepresentation.vue`'s opacity slider, updates persisted storage AND
propagates to the associated transition's clones via
`checkTransAndModifyReprProp`), while measurements and labels are created
with no alpha at all, i.e. 1. Side benefit: this removes one whole
state-tree commit per faded entity per frame, which every transition frame
in the editor and in HD export was paying.

Also warmed `transitionControls.js`'s lazy import at composable-construction
time, but ONLY when `useMolstarBackend.value` is true -- the laziness exists
purely so the NGL backend never transitively pulls the real `molstar`
package in through always-mounted `useTimeline.js`, and that stays true.

### Root cause #2 (symptom 3): a real, understated cost of the 2026-08-13 'blended' fix

This one is a direct consequence of the previous entry in this file. That
fix switched Molstar off `'wboit'` onto `'blended'` to fix opacity
MAGNITUDE, and recorded the trade-off as *"only risks minor hue-mixing
artifacts between distinct transparent objects"*. That was badly
understated. `mol-gl/renderer.js`'s own `renderBlendedTransparent` does
`state.depthMask(false)` and then walks `group.renderables` in whatever
order `Scene` already holds them, with **no back-to-front sort whatsoever**.
With two overlapping alpha<1 representations -- exactly a protein and a
lipid membrane both mid-fade -- whichever Molstar happens to submit LAST
wins every shared pixel regardless of actual depth. That is not a subtle
hue artifact, it is wholesale wrong occlusion. At alpha exactly 1 both
become opaque (`scene.js`'s `calculateHasOpaque`), get real depth testing,
and the correct order appears in a single frame: the reported "jump".

**Fixed** by moving to `'dpoit'` (Depth Peeling order-independent
transparency), the third mode Molstar offers and the only one that gets both
properties right: dual depth peeling resolves transparent fragments per
pixel in true depth order and composites them with the ordinary `over`
operator (`mol-canvas3d/passes/{draw,dpoit}.js`), so occlusion order is
correct AND accumulated opacity is exact -- unlike WBOIT's single-pass
weighted average, which caused the original magnitude bug. Safe to request
unconditionally: `DrawPass` falls back to `'blended'` on its own if the
required WebGL extensions are missing (`draw.js`'s
`this.transparencyMode = this.dpoit.supported ? 'dpoit' : 'blended'`), so
the worst case is exactly the 2026-08-13 behavior.

**The one real limit to watch:** `dpoitIterations` (`Canvas3DParams`,
default 2) caps how many transparent layers per pixel get resolved, and
anything deeper is dropped -- which would read as under-opacity again, the
original complaint. A whole lipid membrane is easily deep enough to matter,
so that is the knob to turn first if any magnitude problem comes back. Not
raised pre-emptively because each iteration costs a full extra
transparent-geometry pass.

Since this is now the THIRD attempt at picking a transparency mode and the
choice is a purely visual judgement on real projects, it is now also exposed
DevTools-only, the same way `devBackendFlag.js` exposes the NGL/Molstar
switch: **`window.__setMolstarTransparency('wboit'|'blended'|'dpoit', iterations?)`**,
which logs the mode `DrawPass` actually ended up in (not necessarily the one
requested, per the fallback above) plus the active `dpoitIterations`. No
rebuild needed per comparison.

**Files**:
- `src/modules/molstar/useRepresentations.js` -- new
  `setRepresentationAlphaFactor` (+ exported).
- `src/modules/ngl/transitionControls.js` -- Molstar branch of
  `setRepresentationsOpacity` now uses it, runs synchronously when the
  modules are already resolved, and warms that lazy import under Molstar.
- `src/modules/molstar/useStage.js` -- `transparency: 'dpoit'` and the new
  `window.__setMolstarTransparency` DevTools hook.

**Verified**: `npx eslint` on all three files clean; `npx electron-vite
build` succeeds; `npm run electron:build:mac` succeeds; `codesign --sign -
--force --deep` + `codesign --verify --deep --strict` both pass.
**Not yet re-tested by the user** -- re-running the same HD export of the
membrane project and checking (a) frames 311/400 for correct first-frame
opacity, (b) frames 400-440 for correct protein/membrane occlusion order
with no end-of-transition pop, and (c) that overall opacity magnitude has
not regressed under `dpoit`'s peel budget, all remain.

## 2026-09-02 (second pass): the crossfade itself -- coverage dip, and Molstar's SSAO switching off mid-transition

**Confirmation first:** the user re-tested the previous entry's fixes on the
membrane project and reported the first-frame-opacity and
occlusion-order/end-of-transition-pop bugs as fixed. `alphaFactor` and
`'dpoit'` both stay.

**Symptom (user-reported, two more real HD exports as evidence --
`/Users/gbayarri/Downloads/mages/ds.mp4` and
`/Users/gbayarri/Downloads/mages2/video.mp4`, both with per-frame PNGs):**

- `ds.mp4`, a transition over frames 26-39 where ONLY the colour changes
  (uniform white -> secondary structure, same molecular representation on both
  sides): a "big difference of opacity" between frames 31 and 32; the
  secondary-structure colouring appearing to "start" only at frame 33 rather
  than gradually from the beginning; and something looking like added
  "shadowing" between 38 and 39. All three read as sudden jumps instead of a
  smooth transition. The user's own diagnosis -- *"probably the problem is the
  way the transitions are designed, they should be as smooth as possible"* --
  was right.
- `video.mp4`, frames 66-80: a transition where one side is `ball+stick` +
  secondary-structure colour, and the other is the SAME `ball+stick` +
  secondary-structure colour PLUS a `spacefill` on one chain. Everything
  except that one chain is therefore a transition between two EXACTLY equal
  representations, which should be completely invisible. Instead, around
  frame 73, both are clearly not at 100% opacity.

Two independent root causes, both established arithmetically rather than by
inspection.

### Root cause #1: the symmetric crossfade cannot reach full coverage -- this is algebra, not a bug to tune

The schedule was the obvious symmetric one, `{init: 1-t, end: t}`
(`structureStorage.js`'s `getFrameOpacity`). Two overlapping layers
composited with the standard `over` operator have combined coverage
`a1 + a2 - a1*a2`, so at the midpoint that is `0.5 + 0.5 - 0.25` = **0.75**:
a quarter of the background bleeds straight through the middle of EVERY
transition. That is exactly `mages2`'s frame 73, and it is also half of the
`ds.mp4` washout.

Solving `a1 + a2 - a1*a2 = 1` gives `(1 - a1)(1 - a2) = 0` -- full coverage
**requires one of the two sides to be exactly opaque**. No symmetric
crossfade can hold coverage at 1; there is no curve to pick that fixes this.
Presented that constraint to the user with the three real options; they chose
the style-aware schedule.

**Fixed** with a coverage-preserving schedule in
`ngl/transitionControls.js`'s new `getCoverageOpacity`. Exactly one side
fades and the other is held opaque underneath it -- and WHICH one fades is
not arbitrary: for the perceived mix to still be `(1-t) : t`, the side held
opaque has to be the one BEHIND, which for two representations of the same
atoms is the less bulky one (a cartoon ribbon sits inside a spacefill surface
of the same residues). Working the `over` algebra through both cases:

    end side outer:   a_end = t,     a_init = 1  -> visible end = t,
                                                   visible init = 1*(1-t) = 1-t
    init side outer:  a_init = 1-t,  a_end = 1   -> visible init = 1-t,
                                                   visible end = 1*(1-(1-t)) = t

Both give the intended linear mix at coverage **exactly 1 on every frame**,
verified numerically for both directions before building. The difference is
direction, and both directions now read as a real transformation: a GROWING
transition (cartoon -> spacefill) has the incoming side outer, so the new
representation grows in over a solid old one; a SHRINKING one
(spacefill -> cartoon) has the outgoing side outer, so the old representation
dissolves to reveal a solid new one underneath. The old schedule managed
neither.

Details that matter:
- Bulk ranking is a new `STYLE_BULK_RANK` table covering every id in
  `globals.style` (not just the six with a confirmed Molstar equivalent, so
  the NGL branch is ranked identically). Deliberately coarse: everything from
  `ball+stick` through `cartoon`/`ribbon`/`tube` shares ONE rank, because no
  honest ordering exists between an all-atom stick model and a smoothed
  backbone ribbon (side chains stick out past the ribbon; the ribbon is
  thicker along the backbone). Ties resolve to "end side outer", i.e. the
  incoming look fades in over a solid outgoing one -- which for two identical
  sides is indistinguishable from no transition at all, exactly the reported
  requirement for `mages2`.
- The held-opaque inner side drops to 0 at the exact instant the outer side
  reaches alpha 1, rather than staying opaque. At that moment its own
  perceived contribution is already `1 - 1 = 0`, so this is continuous in
  what the viewer sees, while leaving it rendered would mean two fully opaque
  coincident surfaces fighting over the same depth values.
- `t` is read straight back off the existing `opacity.end` (which IS `t`, by
  construction in `useTimeline.js`/`getFrameOpacity`, boundary keyframes
  included), so the per-tick call signature is unchanged.
- Applies to `kind === 'repr'` ONLY. Measurements and labels keep the plain
  linear crossfade: the entire reason representations needed a different
  schedule is combined COVERAGE, and a distance/angle/label is a sparse
  overlay (a dashed line, a text sprite) with no second solid layer
  underneath to lose coverage against -- a symmetric fade is what a label
  crossfading between two clips should look like.
- A side with NO representations (a real Fade In/Fade Out) falls back to the
  linear fade: nothing to hold opaque, nothing to enclose, and no second
  layer to lose coverage against.
- `structureStorage.js`'s `getTransitionTypes` now also returns each repr's
  `style`, which is what the ranking reads. Nothing else consumes it.

### Root cause #2: Molstar turns ambient occlusion off for exactly the middle fifth of every transition

This is what the frame 31 -> 32 "big difference of opacity" actually was --
nothing about the opacity changed at those frames at all, the shading
disappeared.

Molstar enables SSAO by DEFAULT (`PostprocessingParams.occlusion` is
`PD.MappedStatic('on', ...)`, `mol-canvas3d/passes/postprocessing.js`) and
this app has never configured postprocessing at all, so it inherits that.
Whether AO also covers TRANSPARENT geometry is then re-decided every frame by
`SsaoPass.isTransparentEnabled` (`mol-canvas3d/passes/ssao.js`):

    scene.opacityAverage < 1 && scene.transparencyMin < props.transparentThreshold

with `transparentThreshold` defaulting to **0.4**. `scene.transparencyMin`
(`mol-gl/scene.js`'s `calculateTransparencyMin`) is the smallest `1 - alpha`
over the visible primitives, so under the old symmetric crossfade it was
`min(t, 1-t)` -- which rises above 0.4 for exactly the middle fifth of every
transition. Computed against the user's own frame numbers for the 26-39
transition: AO on through frame 31, **OFF at 32 and 33**, back on at 34. An
exact match for the two frames they flagged, including why the colouring
seemed to "start" at 33.

**Fixed** in `molstar/useStage.js` by setting `transparentThreshold: 1`, so
the test becomes `transparencyMin < 1` -- true whenever anything on screen is
transparent at all, and therefore no longer able to switch itself on and off
partway through a fade. This only ever WIDENS when transparent AO applies; it
cannot disable AO anywhere it already worked. Note `canvas3d.setProps` merges
`postprocessing` with a shallow `Object.assign` (`canvas3d.js` `~line 1116`),
so the whole `occlusion` mapped-static value has to be handed over intact
rather than just the one param -- hence spreading the live params, and
carrying the existing `name` through instead of hardcoding `'on'`, so this
only ever adjusts the threshold and never silently switches the effect itself
on or off.

The two fixes are complementary: the coverage-preserving schedule
independently guarantees one side of every transition is fully opaque, which
keeps the OPAQUE half of the same pass fed with a real depth buffer
throughout -- so the 38 -> 39 "shadowing" pop (transparent SSAO's coarser
single-layer approximation giving way to true opaque SSAO) largely goes away
as well, which the threshold change alone could not have done.

**Files**:
- `src/modules/ngl/transitionControls.js` -- new `STYLE_BULK_RANK` +
  `getCoverageOpacity`; both the Molstar and NGL branches of
  `setRepresentationsOpacity` now use it for `kind === 'repr'` and the
  original linear values for measurements/labels.
- `src/modules/structure/structureStorage.js` -- `getTransitionTypes` returns
  `style` per representation.
- `src/modules/molstar/useStage.js` -- explicit
  `postprocessing.occlusion.params.transparentThreshold = 1`.

**Verified**: `npx eslint` on all three files clean; the new schedule checked
numerically for both fade directions (coverage exactly 1.000 on every frame,
perceived contributions exactly linear, transparent AO continuously on);
`npx electron-vite build` succeeds; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `codesign --verify --deep --strict` both
pass. **Not yet re-tested by the user** -- re-exporting both projects and
checking that (a) `mages2`'s identical-representation transition is now
completely invisible, (b) `ds.mp4`'s colour-only transition ramps smoothly
with no jump at 31/32, 33 or 38/39, and (c) a real SHRINKING transition
(spacefill -> cartoon) still looks right under the reversed schedule, all
remain. (c) is the one with no evidence behind it yet -- the ranking picked
the direction, but no exported frames have exercised it.

## 2026-09-02 (third pass): the held-opaque side was still dropping 100->0 in one frame

**Confirmation first:** the user re-tested and reported the
identical-representations bug (`mages2`) as FIXED. The coverage-preserving
schedule and the SSAO `transparentThreshold` fix both stay. The colour-change
transition (`ds.mp4`) was NOT fixed.

**Symptom (user-reported, from their own systematic manual sweep of the real
style pairs -- the most useful evidence in this whole file, worth re-reading
in their words above):** the previous pass's schedule holds the inner side at
a hard alpha 1 and then drops it to 0 the instant the outer side reaches 1.
That is only continuous where the outer side actually COVERS the inner one.
The user enumerated exactly where it does not:

- every pair with the same molecular representation and the second radius
  LOWER OR EQUAL to the first (spacefill->spacefill 15->10, etc.)
- backbone<->ball+stick, backbone<->cartoon, ball+stick<->cartoon (both
  directions of each)
- line->backbone, line->cartoon
- spacefill->surface (their "worst"), while surface->spacefill was "weird but
  better"

and their own explanation of the mechanism, which is the correct one: *"when
the first representation fits into the second one there is no problem. Ie
ball+sticks fits into spacefill. But when first is cartoon and the second is
spacefill with low radius, the problem persists because part of the cartoon
representation overflows the spacefill one (the 100 to 0 opacity in one frame
is visible)."*

They also asked directly whether spacefill/surface had been special-cased.
**They had not** -- those cases worked purely by accident: their high bulk
rank happened to select the "outgoing fades out gradually" pattern, which is
the pattern that actually works. Confirmed by tabulating their whole list
against the old rule: EVERY reported failure was the held-then-dropped
pattern, and EVERY working instance of that pattern was one where the
incoming side genuinely envelops the outgoing one.

### Fix 1: stop claiming thin styles envelop each other

The old `STYLE_BULK_RANK` ranked all 13 styles of `globals.style` by apparent
bulk (line < licorice < ball+stick/cartoon < hyperball < spacefill <
surface). That conflates thickness with atom coverage and is simply wrong: a
`line` covers every side chain a `backbone` omits; an all-atom stick model
sticks out past a smoothed backbone ribbon while the ribbon is thicker along
the backbone. Replaced by `STYLE_ENVELOPE_RANK`, where only the two
space-filling styles rank at all and everything else shares the bottom rank --
and the pattern is now chosen by a STRICT rank increase, so every same-rank
pair takes the outgoing-fades-out pattern.

`spacefill` and `surface` share ONE rank rather than surface ranking above
spacefill, again on the user's evidence (spacefill->surface jumping while
surface->spacefill was better). A molecular surface lies outside the van der
Waals spheres in the open, which makes ranking it higher look defensible on
paper, but its probe-radius smoothing cuts into those spheres in crevices, so
it does not actually envelop a spacefill -- and a direction-dependent artifact
is exactly the signature of a wrongly-claimed envelope.

Radius now breaks the tie when (and only when) both sides are the same single
style, straight from the user's own report about the second radius being
greater vs. lower-or-equal. Equal radii fall to the outgoing-fades pattern,
which is safe for the identical-representation case they already confirmed
fixed -- when both sides look the same, any schedule holding coverage at 1 is
equally invisible. Radius is deliberately NOT compared across different
styles: `properties.radius` is not comparable there, since
molstar/useRepresentations.js's setRepresentationRadius rescales it per style
('uniform' sizeTheme takes an absolute size, 'physical' takes a multiplier on
each atom's own van der Waals radius).

### Fix 2: soften the hold from a hard 1 to `1 - t^p`

Even with the pattern chosen correctly, `spacefill->surface`-style cases
remain where the outer side only mostly envelops the inner one. So the held
side no longer sits at a hard 1: it follows `1 - t^p` (and
`1 - (1-t)^p` in the mirrored pattern), which is exactly 1 at t=0, exactly 0
at t=1, stays near 1 for most of the transition and then eases down -- no
piecewise corner anywhere, and no special-casing needed at the boundary
keyframes (the old form needed `t < 1 ? 1 : 0`).

**This is a real trade-off, not a free win, and the arithmetic says it cannot
be avoided.** Bleed is `(1 - a_init)(1 - a_end)` and full coverage needs one
side exactly 1, so softening the held side away from 1 MUST cost some bleed.
For `1 - t^p` the worst case is `(1/(p+1)) * (p/(p+1))^p` -- ~10.5% at p=3,
~8.2% at p=4, ~5.7% at p=6, against the 25% of the original symmetric
crossfade. It peaks at t = p/(p+1), i.e. late, where the outer side is already
at 75-86% alpha and visually dominant, which is the cheapest place to spend
it. Two exponents, by whether an envelope actually exists:
- `enveloped: 6` (a real rank gap) -- the inner side's fade is hidden anyway,
  so stay close to a hard hold and keep bleed at ~5.7%.
- `mutual: 3` (same rank) -- the held side really is visible where it
  overflows, so buy a gradual fade there for ~10.5% bleed.

Since which point on that trade-off looks best is a visual judgement on real
projects, and the user explicitly asked to "experiment with some kind of
asymmetrical fade", both exponents are tunable live, DevTools-only, the same
way devBackendFlag.js exposes the backend and useStage.js the transparency
mode: **`window.__setTransitionHoldExponents(enveloped, mutual)`**, which logs
the resulting worst-case bleed for each. Takes effect on the next timeline
tick (scrub across a transition to see it). 1 = the plain symmetric crossfade,
i.e. the original bug.

**Verified numerically before building**, against the user's full list: every
pair they reported broken now takes the outgoing-fades-out pattern with a
LINEAR outgoing fade (biggest single-frame drop 0.077 = 1/13 on a 13-frame
transition, the smoothest that frame count allows, down from 1.0), every pair
they reported working keeps the pattern it already had, and the softened hold
reduces the worst single-frame drop in the remaining held-side cases from 1.0
to 0.381. Minimum coverage 0.895 (same-rank) / 0.944 (enveloped), vs 0.75
originally.

**Files**:
- `src/modules/ngl/transitionControls.js` -- `STYLE_BULK_RANK` replaced by
  `STYLE_ENVELOPE_RANK` + `THIN_ENVELOPE_RANK`; new `holdExponent`;
  `getCoverageOpacity` rewritten (strict rank comparison, same-style radius
  tiebreak, softened hold curve); new
  `window.__setTransitionHoldExponents` hook.
- `src/modules/structure/structureStorage.js` -- `getTransitionTypes` now also
  returns `radius` per representation (alongside `style` from the previous
  pass).

**Verified**: `npx eslint` clean on both files; schedule checked numerically
across the user's whole reported list; `npx electron-vite build` succeeds;
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`codesign --verify --deep --strict` both pass. **Not yet re-tested by the
user** -- the whole style-pair sweep needs re-running, and the two hold
exponents are the numbers most likely to want adjusting from the DevTools hook
rather than being right first time.

## 2026-09-03 (fourth pass): softening the held side was the wrong trade -- alpha is categorical in Molstar, not a dial

**Two symptoms, one root cause, and the previous pass's own fix was the cause.**

1. **Identical representations fade again.** The user: *"When both
   representations are exactly equal it still does the alpha. There are a
   couple of frames where both representations are less than 100%."* They also
   described the behaviour they want, which turned out to be exactly what the
   fix below produces: *"just R1 at 100% and R2 at 0%, one or 2 frames with
   both at 100% and then R1 at 0% and R2 at 100% directly."* Plus a caveat
   worth keeping in mind: clip1 with R1, clip2 with R2 (identical to R1) AND
   R3 (completely different) -- R3 must still transition while R1->R2 does not.
2. **New regression: `spacefill -> ball+stick` (and `-> backbone`, `-> cartoon`,
   `-> line`, plus some `surface ->` cases) render the incoming representation
   visibly "CUT"** -- see `/Users/gbayarri/Downloads/spacefill-balls.png`,
   where the ball+stick's sticks are chopped into disconnected fragments behind
   the translucent spacefill spheres. The following frame, where the outgoing
   side is at 0% and the incoming at 100%, is fine. The user's instinct
   (*"probably something related with the depth in webgl"*) and their
   observation that *"I think they worked in the previous iteration"* were both
   correct.

### Root cause: `alpha === 1` is a categorical rendering-path switch, not a smooth dial

The third pass softened the held-opaque side from a hard `1` to `1 - t^p`,
accepting ~5-10% coverage bleed as the price of removing a one-frame drop.
That reasoning treated alpha as a continuous quantity. It is not.
`mol-gl/renderer.js`'s `checkOpaque` requires

    clamp(r.values.alpha * r.state.alphaFactor, 0, 1) === 1

**exactly**. At 0.999 a representation leaves the opaque pass entirely and
joins the transparent one -- which under `'dpoit'` is capped at
`dpoitIterations` (default 2) peeled layers per pixel, with everything deeper
silently DROPPED. Softening put BOTH sides of every transition into that
capped pass for the whole duration, so a spacefill's many overlapping
translucent spheres exhausted the peel budget and the ball+stick behind them
lost its deeper fragments: precisely the "cut" in the screenshot. The same
change independently reintroduced enough bleed to make an
identical-representation transition visible again -- undoing the pass-2 win.

So the softening cost two real things to buy one cosmetic improvement. Reverted
in favour of a shape that needs no trade at all.

### Fix: hand the opaque role over mid-transition

Split each transition at `s` and swap which side is exactly opaque:

    t <= s:  a_init = 1,                  a_end = t / s            (incoming fades in)
    t >= s:  a_init = (1 - t) / (1 - s),  a_end = 1                (outgoing fades out)

Both sides fade gradually, and one side is ALWAYS at exactly 1. Verified
numerically across every style pair the user has reported over all four passes,
before building:

- **Coverage is exactly 1 on every frame** (max bleed 0.000000 over a 1001-point
  sweep, for all three splits). One side is always exactly 1, so the
  `(1 - a_init)(1 - a_end)` bleed term is identically zero -- not approximated.
- **Exactly ONE side is ever below 1** (0 frames out of 1001 with both below,
  for all three splits). So only one side is ever in the capped transparent
  pass, and the other keeps the opaque pass and its real depth buffer
  populated. This is what fixes the "cut", and it keeps `scene.hasOpaque` true
  throughout, which also stabilises ambient occlusion.
- **No one-frame jumps anywhere**: both fades are plain linear ramps. Worst
  single-frame alpha step across every reported case, on a 13-frame transition:
  **0.192**. For comparison -- original symmetric crossfade 0.077 (but 25%
  bleed), pass-3 attempt 1 (hard hold) 1.000, pass-3 attempt 2 (`1 - t^p`)
  0.381 plus bleed plus the peel-budget cut.
- **Both boundary keyframes come out exact** (t=0 -> {1,0}, t=1 -> {0,1}) with
  no special-casing, unlike attempt 1's `t < 1 ? 1 : 0` form.
- **Identical representations are invisible for free, with no identical-pair
  detection anywhere in the code**: one of them is always fully opaque and the
  other looks exactly the same, so no mixture of the two can differ from
  either. Because this falls out of the schedule rather than being a special
  case, it also handles the user's awkward variant (a side carrying both an
  identical representation and a completely different one) -- the identical
  pair stays invisible while the odd one out really does fade.

`s` now only divides the duration between the two fades and cannot break either
guarantee whatever it is set to. Set to a **mild** lean (0.6 / 0.4, evenly 0.5
when neither side envelops the other) rather than something like 0.75/0.25,
because the nominally-hidden phase is only hidden to the extent the envelope is
real -- and the user's pass-3 report shows it often is not ("part of the cartoon
representation overflows the spacefill one"). The mild split keeps every step
under ~0.19 where 0.75/0.25 would have pushed the short phase to ~0.31.

`window.__setTransitionHoldExponents` is gone (the exponents no longer exist),
replaced by **`window.__setTransitionPhaseSplit(endEnvelops, initEnvelops, mutual)`**
-- same DevTools-only pattern, and safe to scrub through since no value can
break the coverage or single-transparent-side invariants.

**Files**: `src/modules/ngl/transitionControls.js` only (`holdExponent` ->
`phaseSplit`; `getCoverageOpacity`'s return rewritten as the two-phase
handover; the DevTools hook swapped). `STYLE_ENVELOPE_RANK`, the strict-rank
comparison and the same-style radius tiebreak from the third pass are all
unchanged and still doing their job -- they now pick `s` instead of picking
between two whole patterns.

**Verified**: `npx eslint` clean; invariants checked numerically across every
reported style pair (coverage exactly 1, never both sides below 1, worst step
0.192); `npx electron-vite build` succeeds; `npm run electron:build:mac`
succeeds; `codesign --sign - --force --deep` + `codesign --verify --deep
--strict` both pass. **Not yet re-tested by the user.** Worth re-checking in
particular: the `spacefill -> ball+stick/backbone/cartoon/line` group that
regressed (the "cut" should be gone, since the incoming side is now opaque for
the whole second phase), the identical-representation case, and the
R1/R2-identical-plus-R3 variant they flagged.

## 2026-09-03 (fifth pass): coincident geometry cannot use the phase handover at all

**Confirmation first:** the user re-tested the fourth pass and reported BOTH of
its target bugs fixed -- identical representations no longer fade, and the
"cut" in `spacefill -> ball+stick/backbone/cartoon/line` is gone. The two-phase
handover stays.

**Symptom (user-reported):** *"now there is no transition when both
representations have the same molecular representation (same mol repr and same
radius) but different color. This worked in the previous iteration."*

### Root cause: the transparent-vs-opaque depth test is STRICT

Read out of Molstar's own dpoit fragment shader
(`mol-gl/shader/chunks/dpoit-write.glsl.js`), not guessed. A transparent
fragment survives only if

    preFogAlpha != 1.0 && fragmentDepth < getDepth(coords)

-- i.e. only if it is **strictly** in front of the opaque depth already
written; otherwise it falls through to that branch's `else { discard; }`.

Same style plus same radius means the two sides render *exactly coincident*
geometry, hence exactly equal depths. So the moment the handover makes one side
opaque, the other side is discarded outright rather than blended -- you see
only whichever side currently holds the opaque role, and the picture flips in
the single frame where the roles swap at `t = s`. Precisely "no transition".

This is a genuine blind spot in the fourth pass's reasoning, not a tuning
problem: the whole handover depends on the fading side being visible *through*
or *beside* the opaque one, and coincident geometry gives it neither.

The same shader confirms the converse, which is what makes the fix work:
coincident fragments that are BOTH transparent do survive each other, via its
`fragmentDepth == nearestDepth` branch.

### Fix: one narrow branch, for coincident geometry that actually looks different

`getCoverageOpacity` now detects a coincident pair (same single style on both
sides AND equal radius) whose appearance differs, and for that case only keeps
both sides strictly below 1 -- `{init: 1 - t, end: 1 - (1-t)^p}`, exactly the
shape from the third pass that the user confirmed produced a good colour
transition. That necessarily costs coverage bleed (full coverage requires one
side at exactly 1, which is what discards the other here), bounded at
`t * (1-t)^p` -- worst case ~10.5% at p=3.

Scoped as tightly as the evidence allows, so neither earlier fix regresses:
- Coincident geometry that looks the SAME on both sides deliberately does NOT
  take this branch. It falls through to the handover, where it is invisible at
  zero bleed -- the identical-representations case, which must stay that way.
  Blending is only needed when there is genuinely something different to blend.
- Everything non-coincident keeps the handover untouched, so the peel-budget
  "cut" cannot come back.

"Looks different" is decided on a `color` key now returned by
`getTransitionTypes`, collapsed exactly the way
`commonRepresentations.js`'s `cloneListOfRepresentations` already collapses it
when creating the clone (a uniform scheme identified by its hex colour, any
other scheme by its scheme id), so the two agree on what "same appearance"
means rather than each having its own notion.

`window.__setTransitionPhaseSplit` gained a fourth argument for this branch's
exponent (`endEnvelops, initEnvelops, mutual, coincidentBlendExponent`) and now
logs the resulting worst-case bleed alongside the splits.

**Verified numerically across every case reported over all five passes**, with
each branch checked against the invariant it is actually responsible for:
- coincident + different colour -> the blend branch, both sides below 1 on 12 of
  14 frames (so a real, visible crossfade rather than a cut), min coverage
  0.895, worst step 0.213
- coincident + same colour (identical) -> handover, coverage exactly 1.000,
  never both sides below 1, worst step 0.192 -> still invisible, zero bleed
- every non-coincident pair -> handover, coverage exactly 1.000, never both
  sides below 1 -> no peel-budget cut

**Files**: `src/modules/ngl/transitionControls.js` (new coincident branch, new
`phaseSplit.coincidentBlendExponent`, `sameSet` helper, extended DevTools hook);
`src/modules/structure/structureStorage.js` (`getTransitionTypes` also returns
`color`).

**Verified**: `npx eslint` clean on both files; numeric branch verification as
above; `npx electron-vite build` succeeds; `npm run electron:build:mac`
succeeds; `codesign --sign - --force --deep` + `codesign --verify --deep
--strict` both pass. **Not yet re-tested by the user** -- the same-style
same-radius different-colour case is the one to check, plus a re-confirmation
that identical representations and the spacefill-> group did not regress.

**Note for a future pass, not yet reported as a bug:** a `spacefill ->
spacefill` colour change now puts two full spacefills in the capped transparent
pass simultaneously, which is the same condition that produced the fourth
pass's "cut" artifact. It may well exceed `dpoitIterations` (default 2) on a
large structure. Unavoidable given the strict depth test above -- the knob if it
shows up is `plugin.canvas3d.setProps({ dpoitIterations: n })`, reachable via
`window.__setMolstarTransparency('dpoit', n)`.

## 2026-09-03 (sixth pass): break the exact coincidence instead of working around it

**Confirmation first:** the user re-tested the fifth pass -- `spacefill ->
spacefill` and the coincident colour change now transition properly. One
remaining defect.

**Symptom (user-reported, with two exported frames as evidence,
`/Users/gbayarri/Downloads/next-to-last.png` and `last.png`):** a "jump" on the
LAST frame of a transition between two representations with the same molecular
representation and the SAME radius but different colours -- *"there seems to be
a new shadow or a change in illumination ... as if the structure has been
darkened from one frame to the next one"*. Happens for every style, `line ->
line` included. Their key observation: *"just changing the radius of one of the
representations, this does not happen. Only when the radius is the same."*

Measured off their own two frames to confirm it is real and is shading rather
than colour or coverage: mean brightness of the structure pixels **181.4 ->
163.4**, standard deviation 37.5 -> 42.7, fraction of dark (<130) pixels
**12.2% -> 22.7%**. Geometry and hue identical; the last frame simply gains
contact shading in every crevice. That is ambient occlusion appearing.

### Root cause: the coincident-blend branch was the only place where NOTHING is opaque

Ambient occlusion reaches opaque and transparent geometry through two separate
paths in Molstar's own `postprocessing.frag.js`: the opaque branch is gated on
`if (!isOpaqueBackground)` and reads `tSsaoDepth`, the transparent one on
`dOcclusionIncludeTransparency` reading a different texture,
`tSsaoDepthTransparent`. With no opaque geometry anywhere in the scene,
`opaqueDepth` is background everywhere and that whole branch is skipped.

The fifth pass's coincident branch kept BOTH sides below 1 for the entire
transition -- deliberately, since making either side opaque discards the other
at exactly equal depth. But that made it the ONLY schedule in which
`scene.hasOpaque` is false throughout, so the structure spent the whole
transition on the weaker transparent-AO path and picked up real occlusion on the
one frame it finally became opaque. Which also explains the user's radius
observation exactly: any radius difference routes the pair to the handover
instead, and the handover always keeps one side at exactly 1.

Rescheduling cannot fix this. Making the opaque entry happen earlier only moves
the jump, and it has to happen at t=1 regardless because the next clip's own
representation is opaque.

### Fix: stop working around the exact coincidence and break it

Offered the user the three real options (tiny geometry offset / disable ambient
occlusion globally / accept and document); they chose the offset.

New `setRepresentationScale` in `molstar/useRepresentations.js` applies a tiny
uniform scale about `plugin.canvas3d.boundingSphereVisible.center` via
`repr.setState({ transform })` -- `transform` being a first-class field of
`mol-repr/representation.js`'s own `Representation.State`, forwarded to the
render objects by `Visual.setTransform`, so this uses the exact same synchronous
mechanism as `setRepresentationAlphaFactor` and cannot lose the per-tick race
that one documents. The coincident branch shrinks the OUTGOING side by 0.1%,
which makes the incoming side strictly in front of it and therefore no longer
discardable by the shader's strict `fragmentDepth < getDepth(coords)` test.

That buys back the ordinary hold-one-side-opaque schedule for this case:
`{init: 1, end: t}` -- the outgoing side stays at exactly 1 for the WHOLE
transition while the incoming one fades in over it across the full duration. The
outgoing side is left at 1 at t=1 rather than dropped, because by then the
incoming side is both opaque and slightly larger, so it covers it entirely.

Scaling about the centre of what is actually on screen matters: during a
transition that is precisely these two coincident representations, so their
common centre is a fixed point of the transform and the nudged copy stays
concentric rather than sliding. Verified the matrix numerically -- the centre
comes back exactly, a surface 30 A from the centre moves inward by **0.03 A**
(far below one pixel), and `factor === 1` restores the identity exactly, which
is what lets callers drive it declaratively.

The scale write is guarded by a module-level `appliedScale` map of the last
value pushed per representation id. Unlike the alpha write this one is not free
-- it invalidates the transform and makes Molstar re-upload it -- so it must not
run every tick. The map also means any representation that was nudged gets
driven back to identity as soon as a schedule that does not want the nudge
applies.

### Verified

Numerically, across every case reported over all six passes, with a new column
for the invariant this pass is about -- **frames on which neither side is at
exactly 1 (i.e. nothing opaque, the AO jump): 0 for every case**, where the
fifth pass had that true for the whole coincident transition. Also unchanged
from before: coverage exactly 1.000 everywhere, never both sides below 1. The
coincident case's worst single-frame step improves to **0.077** (a full linear
fade across all 13 frames, the smoothest that frame count allows) from 0.213.

`window.__setTransitionPhaseSplit`'s fourth argument is now
`coincidentInnerScale` instead of the removed blend exponent, and clears
`appliedScale` when changed so a new value actually takes effect.

**Files**: `src/modules/molstar/useRepresentations.js` (new
`setRepresentationScale` + Mat4/Vec3 import + export);
`src/modules/ngl/transitionControls.js` (`coincidentBlendExponent` ->
`coincidentInnerScale`, coincident branch returns `initScale`, `appliedScale`
guard at the fade call site, DevTools hook updated).

**Verified**: `npx eslint` clean on both files; transform math smoke-tested
against the real Molstar Mat4/Vec3; schedule matrix verified numerically;
`npx electron-vite build` succeeds; `npm run electron:build:mac` succeeds;
`codesign --sign - --force --deep` + `codesign --verify --deep --strict` both
pass. **Not yet re-tested by the user** -- the same-style same-radius
different-colour case across several styles (including `line -> line`, which
they specifically called out) is what to check, plus a confirmation that
identical representations and the spacefill-> group did not regress.

## 2026-09-03 (seventh pass): geometry offset REVERTED; ambient-occlusion switch added to the Tools menu instead

**The sixth pass's fix was wrong and is reverted** (`git checkout` back to
6729ff5, the fifth-pass state the user had described as "works fine except for
one thing"). Evidence: `/Users/gbayarri/Downloads/ugly.png`, where a
`ball+stick` transition renders visibly DOUBLED -- both copies side by side at
full opacity.

**Why the offset failed, and it is obvious in hindsight:** a uniform scale about
the scene centre displaces geometry RADIALLY, which near the silhouette and for
any thin tube is largely LATERAL with respect to the view. A 0.1% size increase
cannot hide a lateral offset. The "the slightly larger copy covers the smaller
one" reasoning only holds for closed, convex-ish surfaces where the surface
normal is radial -- i.e. spacefill and surface, not `ball+stick`, `line`,
`licorice`, `cartoon`. The sixth pass generalised from the one case it reasoned
about to every case. Do not retry this.

### The real mechanism, now confirmed rather than inferred

The sixth pass blamed "nothing in the scene is opaque, so the opaque-AO branch
in postprocessing.frag is skipped". That was incomplete. The actual coupling,
read out of `mol-gl/shader/ssao.frag.js`:

    sampleOcc = max(sampleOcc, step(...) * smootherstep(...) * sampleDepthWithAlpha.y);

(lines 252 and 292) -- a TRANSPARENT occluder's occlusion contribution is
multiplied by **that occluder's own alpha**. Combined with `gl.LESS` as the
depth function (`mol-gl/renderer.js` only ever changes it inside
`renderDepthOpaqueBack`, restoring it immediately), at exactly equal depth the
FIRST-submitted fragment wins the `renderDepthTransparent` write -- the outgoing
side, created first -- so the stored occluder alpha is the outgoing side's alpha.

In the coincident branch that alpha is `1 - t`. So ambient occlusion does not
merely switch paths at the end: **it fades out in step with the outgoing side's
alpha across the whole transition, then snaps back to full when the incoming
side goes opaque at t=1.**

And that alpha *must* fall, because under dpoit's MAX front-colour blend
(`dpoit-write.glsl.js`, `fragmentDepth == nearestDepth` branch, front-colour
attachment blended with MAX per the shader's own comment) two coincident
fragments do not composite -- the brighter-weighted one wins per channel. So the
colour only changes as the outgoing side's contribution decays. Occlusion
strength and the colour crossfade are hard-wired to the same number in opposite
directions. **No alpha schedule can satisfy both, and no geometric trick is
available.** This is a genuine dead end, not a tuning problem.

### What was done instead: a user-facing switch

Offered the user four options (weaken AO globally / keep-and-document / disable
AO globally / Overpaint for uniform-colour targets only). They asked instead for
a switch so the default look stays good but the jump can be turned off, and
asked whether it could be per-representation.

**It cannot be per-representation, and this is settled, not a judgement call:**
ambient occlusion is a screen-space post-process computed from the whole canvas
depth buffer (`Canvas3DParams.postprocessing.occlusion`), and
`mol-repr/representation.js`'s own `Representation.State` has no occlusion field
-- confirmed by grepping every file under `mol-repr/` for "occlusion", which
returns nothing. So it is global, which is the fallback the user themselves
proposed.

Wired following the Camera.vue / Background.vue precedent exactly -- both are
render-appearance toggles that affect export, both persist to the project file
and push history, and ambient occlusion is the same category, so no design
question needed answering:

1. `molstar/useStage.js` -- new `setAmbientOcclusion(plugin, enabled)`, plus a
   module-level `occlusionOnParams` captured in `createStage` while the effect is
   still in its default ON state. That capture is load-bearing: Molstar models
   `occlusion` as a MappedStatic whose 'off' branch is `PD.Group({})`, so
   switching the effect off DISCARDS its params and re-enabling has to hand a
   complete set back (an empty object would leave SSAO running with no radius,
   bias or sample count). No explicit redraw needed -- `canvas3d.setProps` ends
   in its own `requestDraw()`.
2. New `src/components/representation/tools/AmbientOcclusion.vue`, modelled on
   `Camera.vue`: same lazy `getMolstarModules()` seam, `setSaved(false)` +
   `pushToHistory('settings', { item_type: 'ambientOcclusion', ... })`, and a
   setup-time apply which IS the project-reopen path (Tools.vue mounts from
   `Main.vue` behind `v-if="stageLoaded"`, i.e. only after the stage exists and
   the project JSON has already been through `setStructureSettings`). Disabled
   under the NGL backend, which has no ambient-occlusion equivalent at all.
   Icons `fa-circle-half-stroke` / `fa-circle`, both verified present in the
   installed FontAwesome 6.
3. `Tools.vue` -- registered (tag, import, `components` entry).
4. `structureSettings.js` -- `ambientOcclusion: true` default, restored in
   `setStructureSettings` as `_settings.ambientOcclusion ?? true`, reset to
   `true` in `resetStructureSettings`. The `?? true` matters: every project file
   saved before this setting existed has no such key, and `undefined` would read
   as "off" and silently disable the effect on reopen for all of them. Saving is
   automatic -- `utils/common.js`'s `generateStructure` serialises the whole
   `settings` object.
5. `useStructureHistory.js` -- undo/redo re-applies it (this file already lazily
   imports `molstar/useStage`, so only the extra export was needed). Required
   because nothing else would ever resync `settings.ambientOcclusion` with what
   is on screen: the tool button only applies on mount. Note `cameraType` on the
   line above has this same gap under Molstar, deliberately left alone as out of
   scope.

**Files**: `src/modules/molstar/useStage.js`,
`src/components/representation/tools/AmbientOcclusion.vue` (new),
`src/components/representation/Tools.vue`,
`src/modules/structure/structureSettings.js`,
`src/modules/structure/useStructureHistory.js`.

**Verified**: `npx eslint` clean on all five; both FontAwesome icon names
confirmed present in the installed package; `npx electron-vite build` succeeds;
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`codesign --verify --deep --strict` both pass. **Not yet re-tested by the
user** -- worth checking the button appears and toggles, that the state
survives save/reopen, that undo/redo re-applies it, and that with AO off the
coincident-colour-change transition is smooth end to end.

## 2026-09-03 (eighth pass): mutative "does not contain any draft" console warning on style switch

**Confirmations from the user first:** `spacefill -> spacefill` shows no error,
and the phase-split / pacing numbers are fine as they are. The transition work
from passes 4-7 is settled; committed as ead8f27, 6729ff5, f387fbb.

**Symptom (user-reported):** switching a representation's style repeatedly logs

    useRepresentations.js:276 The return value does not contain any draft,
    please use 'rawReturn()' to wrap the return value to improve performance.

with a stack through `useRepresentations.js:1063/1048` ->
`DynamicRepresentation.vue:661/68`, i.e. the style dropdown ->
`setMolecularRepresentation` -> `molstar/useRepresentations.js`'s
`setRepresentationType`.

**Root cause.** Molstar 5.x routes its `produce` through **mutative**
(`mol-util/produce.js` wraps mutative's `create`; the message itself is
`mutative.esm.js` `~line 1335`). A producer recipe is expected either to mutate
the draft and return nothing, or to return a new value built from the draft.
`setRepresentationType`'s recipe did neither usefully: it returned whatever
`createStructureRepresentationParams` built, and that function COPIES the
draft's values into a completely fresh object
(`createParamsProvider`'s own `Object.assign(colorDefaultParams, props.colorParams)`),
so the returned value contained no draft at all and mutative had to scan it to
discover that. **Purely a performance advisory, never a correctness problem** --
which is why it only ever surfaced as console noise.

Checked every other `.update((old) => ...)` recipe in `src/modules/molstar/`
(useRepresentations.js's setRepresentationColor/Opacity/Radius,
useMeasurements.js, useTrajectories.js): all of them mutate the draft and return
undefined, i.e. already the correct form. Line 276 was the only one returning a
fresh object.

**Fixed** by not running a producer at all. The current params are now read from
`plugin.state.data.tree.transforms.get(ref)?.params` -- the exact same source
builder.js's own producer reads (`this.state.tree.transforms.get(this.ref).params`),
via `State`'s public `get tree()` -- the new params are built from those outside
any recipe, and `.update()` is handed a plain object.

Passing a plain object makes `.update()` REPLACE the whole params object rather
than merge it (builder.js's `update()`: only the callback form calls `produce`).
That is normally the trap documented on `setRepresentationColor`, but a full
replacement is exactly right here and is precisely what this function already
did -- `createStructureRepresentationParams` returns the complete
`{type, colorTheme, sizeTheme}` shape a StructureRepresentation3D takes
(verified by reading `createParamsProvider`'s own return), so nothing is
dropped. Behaviour is unchanged; only the warning goes away, along with
mutative's wasted draft scan on every style switch.

**Files**: `src/modules/molstar/useRepresentations.js` (`setRepresentationType`).

**Verified**: `npx eslint` clean; `npx electron-vite build` succeeds;
`npm run electron:build:mac` succeeds; `codesign --sign - --force --deep` +
`codesign --verify --deep --strict` both pass. **Not yet re-tested by the
user** -- switching style repeatedly should no longer log anything, and style
switches must still preserve the representation's opacity and colour theme
(the whole reason this function threads `typeParams.alpha` and `colorTheme`
through in the first place).

## 2026-09-16: added `scripts/analyze-frames.js` -- numeric frame analysis for visual bugs

This script was written by a session model that could not view images or videos,
so it was built to MEASURE the exported HD frames (`new-image-*.png`, standard
8-bit RGBA from canvas `toBlob`) instead of seeing them. (Later sessions CAN view
images directly -- the Read tool displays PNG/JPG -- so screenshots and frames can
be inspected visually; this script remains useful for exact numbers such as alpha
ramps and frame-to-frame diffs.)

- `node scripts/analyze-frames.js <frames-dir-or-png>` -- per frame: mean
  luma, mean/min/max alpha, % fully transparent / fully opaque pixels
- `--region x,y,w,h` (w/h may be % of frame) -- same stats over a
  sub-rectangle (e.g. check a protein's actual alpha ramp through a
  transition against the math's expected ramp)
- `--diff A B` (frame ids or filenames) -- pixel-level difference between two
  frames (pixels differing, max/mean channel delta) -- answers "did frame N+1
  actually change from frame N" (the didDraw-identical-frame question)
- `--pixel x,y` (exact RGBA at a point), `--alpha T` (% pixels under an alpha
  threshold), `--from/--to/--step`, `--list`
- `pngjs` added as a devDependency (decoding only; not bundled into the app,
  no app code touched, no rebuild needed)

Workflow for the next visual bug: user points at the frame directory (or the
exported frames for a project), script prints the numbers, hypothesis is
confirmed or refuted on the data. Verified end-to-end against a synthetic
alpha-ramp frame set (ramp recovered exactly) plus the repo's own test
snapshots; `npx eslint scripts/analyze-frames.js` clean.

## 2026-10-07: Fade In / Fade Out -- ball+stick invisible until the last frame (same cause as the transition "cut")

**Symptom (user-reported, `/Users/gbayarri/Downloads/transtions-fades.biomovies`
plus `fadein01/02.png`, `fadeout01/02.png`):** the two transitions in that project
were fine, but the Fade In (`id_4`) and Fade Out (`id_20`) were wrong: the
ball+stick was not visible until the very last frame of the fade in, and the
mirror image on the fade out. Each fade holds an all-atom ball+stick (opacity 1,
secondary-structure colour) and a teal spacefill (opacity 0.16, radius 15) on the
same atoms. In the supplied frames the sticks inside the spacefill are faint on
the frame before the last one and crisp on the last one (and the reverse for the
fade out).

**Root cause.** Fades were never given the transition fixes' schedule.
`getCoverageOpacity` returns the plain linear `{init: 1-t, end: t}` whenever one
side has no representations (`if(!init || !end) return opacity`), which is every
fade. That was fine as far as coverage goes, but not for Molstar's categorical
alpha: `checkOpaque` needs `alpha === 1` exactly, so on the first tick the
ball+stick drops below 1, leaves the opaque pass and joins the capped `dpoit`
transparent pass, where a dense translucent spacefill on the same atoms uses up
the `dpoitIterations` peel budget and the sticks behind it are silently dropped.
They reappear only on the frame their alpha is exactly 1 again. This is the same
"ball+stick chopped by spacefill spheres in front" artifact recorded in the
2026-09-02 passes; the transitions escaped it because the handover always keeps
one side at exactly 1.

**Fix** (`src/modules/ngl/transitionControls.js`, Molstar branch only): new
`getFadeAlpha`, the one-sided counterpart of the handover. Within a fade, the
representations at the side's lowest envelope rank (thin styles) fade over the
first `phaseSplit.fade` (0.6) of a fade IN / the last of a fade OUT, and the
bulkier ones (spacefill/surface, rank 2) take the rest -- so only one group is ever
below 1: the other is exactly 1 (opaque pass, real depth buffer) or exactly 0 (not
drawn). One formula serves both directions in terms of the side's own factor `a`
(0->1 on a fade in, 1->0 on a fade out): thin `min(1, a/s)`, bulky
`max(0, (a-s)/(1-s))`. Returns null (plain linear fade, unchanged) when every
representation on the side shares one rank, or the transition has two sides.
Measurements/labels keep their linear fade. NGL path untouched. `fade` is tunable
live: `window.__setTransitionPhaseSplit(undefined, undefined, undefined,
undefined, fade)`.

**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep
--strict` all pass. **Not yet re-tested by the user** -- reopen
`transtions-fades.biomovies` and check the fade in/out: the ball+stick should now
appear gradually first, with the faint spacefill fading in over it, and the
reverse on the fade out. If it looks wrong, quick check of the peel-budget theory:
`window.__setMolstarTransparency('dpoit', 8)` in DevTools; and tune `fade`.

## 2026-10-08: project reopens SOMETIMES, randomly, absurdly zoomed in (`distances.blink2.biomovies`)

**Symptom (user-reported, `wrong.png` vs `ok.png`, project
`/Users/gbayarri/Downloads/distances.blink2.biomovies`, 1kx5.pdb, ball+stick):**
most opens show the whole nucleosome, but randomly one shows a dense close-up of a
small part of it (a ~20 A window onto a ~200 A object). Same file, same saved
camera (`initOrientation` scale ~259, i.e. a 259 A camera distance).

**Root cause** (read out of `mol-canvas3d/canvas3d.js` and `controls/trackball.js`,
not guessed). `resolveCameraReset` resolves EVERY camera reset request on the render
loop's next tick, against `scene.boundingSphereVisible` AS IT IS THEN. With
`trackball.autoAdjustMinMaxDistance` on (the default) it first runs
`controls.setProps({ maxDistance: max(10 * radius, 20) })` -- before its own
`radius > 0` check. A reset that lands while the structure is still being committed
(empty or partial sphere) pins `maxDistance` to 20 A, and the trackball's
`checkDistances` then pulls the eye back to that distance on the next frame,
whatever the keyframe's camera distance is. Requests that can land early: the
`plugin.managers.camera.reset()` at the end of `loadFileToStage` (runs before ANY
representation exists, so radius is always 0 there), the project's initial
`requestCameraReset`, and `syncVisibility`'s own `radiusMax === 0` fallback (NOT
gated by `manualReset`). Whether a later, correctly-timed reset repairs it is a race
between the commit queue and the render loop -- hence "sometimes".

Two sibling defects from the same code, fixed in the same pass:
- `resolveCameraReset` applies a snapshot only `if (radius > 0)` but clears the
  pending snapshot unconditionally, so a `setCameraSnapshot` issued while nothing
  visible is committed yet is silently DROPPED.
- With `manualReset: true` (set in 2026-08-14's zoom fix), Molstar's own
  `commitScene` skips `camera.setState({ radiusMax: getSceneRadius() })`, so
  `radiusMax` is only written by a reset from a possibly partial scene, and
  `checkDistances` also caps the eye at `radiusMax * 1000`.

**Fix.**
1. `molstar/useStage.js`: `trackball: { minDistance: 5, autoAdjustMinMaxDistance:
   { name: 'off' } }` -- the app owns camera framing, so Molstar's per-reset
   distance clamp is off. `minDistance` 5 is exactly what the auto mode always
   produced (0 * radius + padding 5); `maxDistance` falls back to its 1e150 default.
2. `molstar/useStage.js`: a `canvas3d.commited` subscription that keeps
   `camera.radiusMax` in step with the committed scene (same formula and zero-
   duration `setState` Molstar uses itself when `manualReset` is off).
3. `molstar/useCamera.js`: `setCameraSnapshot` holds a snapshot back until
   `boundingSphereVisible.radius > 0` (re-checked on each `didDraw`), latest wins
   via a module-level subscription, instead of letting the request be dropped.
   When something is already visible it is applied immediately as before, so
   playback is unchanged.

**Verified**: `npx eslint` clean on both files; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet re-tested by the user**, and the bug is a race, so one good open
proves little: reopen `distances.blink2.biomovies` repeatedly (a dozen or so) and
check it always frames the whole structure; also that scroll-zooming in still stops
around 5 A, and that zooming far out is no longer limited to ~10x the structure.

## 2026-10-08 (second entry): moving a clip keyframe wipes the frames of OTHER clips/transitions whose id merely starts with the same text

**Symptom (user-reported, `distances.blink2.biomovies` and `membrane.biomovies`):**
in distances.blink2, moving clip 1's second keyframe away from the first
transition made that transition "disappear" (nothing shown on any of its frames),
moving it back did not restore it, "Associate transition to clip" then did
nothing, undo sometimes made a clip-3 representation show up on clip 1, and
playback got jerky over the transitions. Only that ONE of the four clip/transition
connections misbehaved. In membrane.biomovies, disconnecting the initial fade in
from clip 1 broke most of the remaining clips and transitions. Hard to reproduce
in a fresh file.

**Root cause (found by reading the data, not by guessing).** `mapFrames`,
`mapFramesC`, `delClipFrames` and `delCaptionFrames` in `structureStorage.js`
removed a clip's old frames from `mappedFrames` with `value.indexOf(r) !== -1`,
where each value is `${owner}_${time}`. That is a SUBSTRING test:
`'id_14_1080'.indexOf('id_1') !== -1`. `setKeyframeValue` calls `mapFrames(..., clip)`
on every keyframe move (every pixel of a drag), so moving clip `id_1` deleted the
frames of `id_14` too -- and only `id_1`'s own frames are ever regenerated, so
`id_14`'s never came back, even after moving the keyframe back. With no entry in
`mappedFrames`, `checkTimer` returns blank for every frame of the transition, i.e.
everything hidden. Checked against the real files: blink2's clip `id_1` is a
prefix of transition `id_14` (moving `id_1` wiped 12 of `id_14`'s frames), and
membrane's `id_1` is a prefix of `id_11`, `id_13`, `id_15` and `id_18` (the "rest
of the project"; likewise `id_3` vs `id_32`/`id_38`). The other three blink2
connections (`id_3`/`id_9`/`id_7`/`id_14`) have no id that is a prefix of another's,
which is why they were fine. The same family of bug had already been fixed once for
`copiedFromClip` (the `repr_1`-vs-`repr_10` comment); these four were missed. The
saved project files themselves are consistent (checked: every `mappedFrames` entry
matches what the stored keyframes imply), so the damage is runtime-only and never
reached disk.

**Fix.** `structureStorage.js`: new `ownsFrame(value, owner)` comparing the owner
parsed with `globals.timeline.f_regex` (the same regex `checkTimer` already uses to
read the owner back) for equality; used by all four functions.

**Not explained, honestly:** the "undo moves a clip-3 representation and its
orientation onto clip 1" symptom. The visibility sweeps and `deleteAllRepresentations`
all use exact ids and the live ref registry, so nothing there matches by substring;
it is most likely downstream of the wiped frames (history snapshots taken after the
corruption capture the broken `mappedFrames`), but I could not show that. If it
still happens once the frames stop being wiped, it is a separate bug and needs a
reproduction.

**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet re-tested by the user** -- repeat the exact steps on
distances.blink2 (move clip 1's keyframe 2 away from, then back to, the first
transition) and on membrane.biomovies (move the fade in's keyframe away from clip 1):
the transitions/clips should keep playing and showing their frames.

## 2026-10-08 (third entry): CORRECTION -- two of the first entry's camera fixes were wrong (stale bounding spheres); plus a stale Molstar ref registry

**Symptoms (user-reported, after the previous two fixes landed):** moving the
keyframe back left the whole file without rotations; opening
`distance.blink.biomovies`/`distances.blink2.biomovies`/`membrane.biomovies` after a
close, "most of the time", left the structure static at its initial pose; sometimes
blink2's `id_19` was missing from the stage AND from the clip's list; a fresh
`wrong.png` (correct distance, ~1.8x zoom, off-centre); and the packaged
`dist_electron/.../biomovies.app` showed nothing at all for any file. Files on disk
were checked and are healthy (`id_19` present, 3 distinct orientations, frame map
consistent), so all of it is runtime state.

**Root cause #1 -- my own bug.** The first entry's fixes 2 and 3 read
`canvas3d.boundingSphere` / `canvas3d.boundingSphereVisible`. Canvas3D exposes those
as plain properties evaluated ONCE at creation (`canvas3d.js ~1029`:
`boundingSphere: scene.boundingSphere`), i.e. the scene's shared Sphere3D object,
which is recomputed lazily and ONLY when Molstar's own code calls the scene getter
(a commit, a reset). Read from outside it is stale -- typically 0. So:
- `setCameraSnapshot` deferred every snapshot behind "radius > 0", which could stay
  false forever: the camera stopped following the timeline (static structure, no
  rotations), or the snapshot landed late/at the wrong moment (the off-centre
  `wrong.png`: a plain auto-reset framing a partial scene). Whether it worked depended
  on whether some internal call happened to refresh the object, hence random,
  "sometimes fixed by restarting", and the earlier 15 clean opens.
- The `commited` subscription wrote `radiusMax` from that stale sphere.

**Fix #1.** `molstar/useCamera.js`: the "is anything visible yet" gate now walks the
live scene with `canvas3d.getRenderObjects()` (`state.visible`, `drawCount`,
`boundingSphere` -- the same conditions `calculateBoundingSphere` uses) instead of
the stale property. `molstar/useStage.js`: the `radiusMax` subscription is REMOVED
(not essential: resets still set `radiusMax` from the fresh scene); the
`autoAdjustMinMaxDistance: off` / `minDistance: 5` part of the first entry stays, it
does not read any sphere.

**Root cause #2 -- stale Molstar entity-ref registry.** `Home.vue`'s project-close
clears `ngl/useEntityRefs` only; `molstar/useEntityRefs`' id -> state-tree-ref map
survived project close and pointed into the disposed plugin. Ids repeat across
projects (`id_2`, `id_19`, ...), so a project reopened in the same session started
with every id already "registered" to a dead node, which visibility sweeps, per-tick
fades and undo's delete-everything pass resolve through before the new
representations exist. This fits "close, reopen in the same session -> broken;
restart -> fine". It is NOT shown to be the cause of the missing `id_19` -- that list
is read straight from storage -- only a plausible contributor; if `id_19` goes missing
again it needs a reproduction with the console open.
**Fix #2.** `MolstarViewport.vue` `onBeforeUnmount` now calls the Molstar registry's
`clearRefs()` right where the plugin is disposed.

**Packaged app showing nothing:** not reproduced or confirmed. Most likely the same
stale-gate bug (the reset at load runs before any representation exists, so the
camera depended entirely on the gated snapshot), but unverified -- retest it.

**Verified**: `npx eslint` clean on the four touched files; `npx electron-vite
build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify
--deep --strict` all pass. **Not yet re-tested by the user.**

## 2026-10-08 (fourth entry): undo/redo -- overlapping redraws leak untracked representations ("id_19 on clips 1 and 2", slowdown, "Could not find node")

**Symptom (user-reported, `crash.mp4`, `crash2.mp4`, console output):** in the
complex projects (`distances.blink`, `distances.blink2`, `membrane`) -- never in simple
ones -- pressing Cmd+Z several times made clip 3's `id_19` representation appear on
the stage on clips 1 and 2 (stage only, never in the representation list), froze the
rotations again, logged `commonRepresentations.js:137` warnings ("Could not find node
'...'", "Parent '...' must be present in the tree") and
`cloneAllTransLabels: no live Molstar label found for source "id_5"`, and left the
timeline slower after every undo (a leak). Moving clips/keyframes and moving them back
WITHOUT undo was fine. The user's own reading: the base structure gets corrupted by
many undo/redo cycles.

**Root cause.** Nothing serialised undo/redo. `MolstarViewport.vue` calls
`undo(stage)` straight from the IPC listener, and each one is `loadAndDraw`: tear down
every live node, then rebuild all of them, awaiting real Molstar state commits. On a
complex project that takes long enough that a held or repeated Cmd+Z starts the next
redraw while the previous one is still creating representations. The second teardown
deletes nodes the first rebuild is mid-way through creating (exactly the "Could not
find node" / "Parent must be present" warnings, which `cloneRepresentation` catches and
logs), and its `clearRefs()` wipes the id -> ref registry under the first. Anything the
first redraw creates after that is a LIVE node no id points to: the visibility sweeps
only touch registered ids, so it is never hidden (it just shows -- `id_19` on clips 1
and 2), and `deleteAllRepresentations` only walks registered refs, so it is never
deleted either (one more leaked node set per overlapped undo = the slowdown/memory
growth). The missing label source `id_5` is the same thing seen from the label side.
Heavier projects take longer per redraw, so they overlap more often -- hence "only
complicated files". Not a stored-data corruption: the structure in memory is restored
correctly from each history snapshot; it is the LIVE Molstar scene that diverges.

**Fix.**
1. `structure/useStructureHistory.js`: undo/redo move the history index synchronously
   (no press is lost) but only ONE redraw runs at a time (module-level `redrawLoop`);
   presses made meanwhile just mark "draw again", and the loop draws whatever the index
   is when it gets there, so intermediate states are skipped (also faster). The loop is
   started on a microtask so its `finally` cannot run before the assignment.
2. `representations/commonRepresentations.js`: `deleteAllRepresentations`' Molstar loop
   now catches per ref and continues, so one already-gone node can no longer abort the
   teardown and leave the rest alive and untracked.

**Not done / caveats.** This stops NEW leaks; a session already holding leaked nodes
keeps them until the project is reopened. I did not add a "sweep every untracked node"
safety net -- if the extra representation still appears after this, that is the next
step, and the console warnings at that moment would say what overlapped.

**Verified**: `npx eslint` clean on both files; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet re-tested by the user** -- repeat the crash.mp4 sequence on
`distances.blink2` (move clips/keyframes, then hold or mash Cmd+Z), and Cmd+Shift+Z
back: no extra `id_19`, rotations keep working, no "Could not find node" warnings, no
slowdown across repeated undos.

## START HERE: current status (2026-10-08) -- superseded for navigation by "START HERE: current status (2026-10-09)" at the END of this file

> The text below is still accurate background (working agreement, pitfalls); its "NGL removal not started" line is OUTDATED -- NGL is fully removed, see the 2026-10-09 status at the end.

**Phase:** still open-ended bug fixing under Molstar as the default backend (NGL only
via `window.__setMolstarBackend(false)` in DevTools); NGL removal (Phase 7i cutover)
not started. Work is on `molstar-migration`; last code commit of this stretch is `4ea1382`
(camera, frame-owner, ref-registry, undo/redo, the whole transition-alpha series, the untracked-node
sweep, haze handling, live transition copies and the keyframe-orientation sync are all committed;
this note is the only thing after it).

**This file lives in the repo: `docs/plans/melodic-frolicking-naur.md`.** Append dated
sections to the END of THIS copy (the old `~/.claude/plans/` copy is no longer used).
It is ~8.5k lines: grep the `##` headings rather than reading it whole.

### Working agreement (unchanged except where noted)
1. User reports a symptom (console output, screenshots, files); diagnose from the
   actual code / Molstar source (`node_modules/molstar/lib/...`), never guess.
2. Fix, then run: `npx eslint <files>` -> `npx electron-vite build` ->
   `npm run electron:build:mac` -> `codesign --sign - --force --deep
   dist_electron/mac-arm64/biomovies.app` -> `codesign --verify --deep --strict ...`.
   No Playwright. The user tests by hand, in `npm run electron:serve` and sometimes
   the packaged `.app`.
3. Append a dated section here (symptom, root cause, fix, "not yet re-tested").
4. Commit ONLY when the user says "commit"; one commit per fix is the preferred shape.
5. **New:** the session CAN view images (Read displays PNG/JPG), so screenshots and
   exported frames are useful; it CANNOT view videos. For project files:
   `.biomovies` is a zip -- `unzip` it into the scratchpad and read `project.json`.
   `scripts/analyze-frames.js` still gives exact numbers for exported frames.

### Where the 2026-10-07/08 stretch landed (all committed, all user-confirmed unless noted)
- Fade In / Fade Out schedule (`getFadeAlpha`, transitionControls.js) -- confirmed.
- Random zoom on project open: trackball `autoAdjustMinMaxDistance` off + snapshots held
  back until the live scene has visible geometry (useCamera.js / useStage.js) --
  confirmed after a correction (see below).
- Moving a clip keyframe wiped other clips'/transitions' frames: `mapFrames` & co matched
  by substring (structureStorage.js) -- confirmed.
- Stale Molstar entity-ref registry across close/open -- fixed (MolstarViewport.vue).
- Undo/redo overlapping redraws leaked untracked representations (useStructureHistory.js
  `redrawLoop`, commonRepresentations.js) -- first tests good, user wants MORE intensive
  testing before calling it closed.
- **Transition/fade alpha, finished (2026-10-08, commits `9063827`, `bd97e1e`, `d555abd`,
  all user-confirmed):** `transitionControls.js` runs every transition/fade as six stages
  across both sides so only ONE group (thin / opaque-bulky / "haze" = bulky with own opacity
  < 1) is strictly between 0 and 1 at a time (`getSequencedAlpha`; haze out first, incoming
  haze last; stages hidden behind an identical twin on the other side shrink to 10%; a haze
  is kept out of the envelope/coincidence checks). Tunable live:
  `window.__setTransitionPhaseSplit(endEnvelops, initEnvelops, mutual, coincidentBlendExponent,
  fade, translucent, hidden)`. `window.__debugTransitions = true` logs, per tick, what was
  applied vs what the renderer holds. Known trade-off kept on purpose: a haze is absent for
  most of a transition (cheap and predictable; the alternative, raising `dpoitIterations`
  during transitions, costs a full transparent pass per iteration).
- **2026-10-09, all committed:** untracked-node sweep at the start of every full redraw
  (`removeUntrackedNodes`, warns when it removes anything -- a leak is now visible in the
  console); haze handling (identical clips are a no-op, the coincident-colour blend runs between
  haze-out and haze-in, a Fade In/Out gives its haze a real share via `fadeHaze`; optional
  `window.__setTransitionKeepHaze(true)`, off by default, only useful with a larger
  `dpoitIterations` -- UNTESTED); adding/cloning a representation next to a transition or fade now
  draws the live transition copy through `cloneRepresentation` (it used an NGL-only helper that did
  nothing under Molstar, so "Associate transition to clip" was needed); "Align first/last keyframe"
  fixed by keeping keyframe orientation in sync between `storedRepresentations` and the timeline
  model (`setKeyframeOrientation` is the single writer; the cause was found by reading, never
  reproduced -- the user reports it works).

### Pitfalls learned the hard way (check these before assuming a new cause)
- **`canvas3d.boundingSphere` / `boundingSphereVisible` are STALE.** Canvas3D exposes
  them as plain properties captured once at creation (shared, lazily-recomputed Sphere3D
  objects only refreshed by Molstar's own internal getter calls). Never read them from
  app code; use `canvas3d.getRenderObjects()` (live) or Molstar's own reset path. One of
  this stretch's own fixes was wrong because of this (see the "third entry" correction).
- **`requestCameraReset` is a request with ONE shared slot.** It is resolved on the next
  render tick against the visible sphere at that moment, applies a snapshot only if
  `radius > 0` but clears it regardless, and a later plain `reset()` overwrites a pending
  snapshot. `manualReset: true` does NOT gate `syncVisibility`'s `radiusMax === 0` reset.
- **Never match ids by substring** (`id_1` is a prefix of `id_10`..`id_19`, `id_3` of
  `id_30`..): compare exact owners. Already bitten three times (`copiedFromClip`,
  `mapFrames` family).
- **Module-level singletons survive project close** (entity-ref registry, lazy module
  caches, `useCamera`'s pending subscription). Anything holding ids/refs/plugin handles
  must be cleared where the plugin is disposed (`MolstarViewport.vue` onBeforeUnmount).
- **Undo/redo redraws are slow and async**: never start one while another runs; any new
  teardown/rebuild path must go through `redrawToCurrent`.
- **Alpha is categorical in Molstar, and float32 on the GPU.** `checkOpaque` needs
  `alpha === 1` exactly (JS double), so anything below goes to the capped `dpoit` transparent
  pass; but the shader uniform is a 32-bit float, and the dpoit write shader DISCARDS any
  fragment with `preFogAlpha == 1.0`. A factor like `0.99999999999999978` is "transparent" in
  JS yet exactly 1.0 on the GPU, so NEITHER pass draws it (a whole representation vanishes for
  a frame). Never write an alpha factor that is within ~1e-6 of 0/1 without being exact:
  `setRepresentationAlphaFactor` snaps, and every alpha-factor write must go through it.
  Symptom pattern worth remembering: a glitch that depends on the PARITY / length of a
  transition points at a stage boundary landing exactly on a frame.
- **The transparent pass has a layer budget.** Under `dpoit` (`dpoitIterations`, default 2)
  only the nearest few layers per pixel are resolved; a dense translucent representation (a
  10% spacefill is dozens of layers deep) drops everything mid-fade behind it, which then
  "pops" in at exactly alpha 1 (opaque pass, no budget). Alpha 0 is excluded entirely
  (`alpha !== 0` in `renderer.js`), so a group held at 0 costs nothing. Any new fade/transition
  logic must keep at most one group strictly between 0 and 1.
- **Never compute a frame index with a bare `Math.ceil` of a float ratio.**
  `calculateAlphaInterpolation` was wrong ~12,000 times over ~1,600 realistic spans (a frame
  repeated/skipped mid-transition, for fades AND camera interpolation); it now subtracts 1e-6.
  Same family: schedule stage boundaries (e.g. `0.62/1.24`) are not exact either -- compare with
  a tolerance or snap, never rely on `===`.
- **Test schedules with the real functions.** `scratchpad`-style Node harness: load the source
  between `const STYLE_ENVELOPE_RANK` and `export default function transitionControls` with
  `new Function(...)` and call `getCoverageOpacity` / `getSequencedAlpha` directly (invariant:
  never more than one group mid-fade; boundary frames exact; sweep N = 2..200 frames, because
  several bugs only appear for particular frame counts).
- Saved `.biomovies` files are NOT where the "corruption" lives in these bugs -- check
  the file first (consistency of `mappedFrames` vs `storedRepresentations`, distinct
  orientations); in this stretch every case was runtime state.

### Open items to carry forward

**Standing rule (user, 2026-10-09):** bugs listed here, and every fix above that is still marked
"not yet re-tested", stay ON HOLD -- the user's intensive testing of the whole phase will show
whether each one is really gone, reproduced, or can be dropped. Fixed-pending-testing as of today:
undo/redo overlap + the untracked-node sweep, the frame-index rounding and the float32 alpha snap, the
haze/transition schedule, the live transition copy for added representations, and the Align
keyframe buttons (user's quick check: works). **Removing NGL (Phase 7i) waits until the end of this
phase and must happen BEFORE merging `molstar-migration` to `master`.**

- **Missing `id_19`** (clip 3 of `distances.blink2`) sometimes absent from stage AND the
  clip's list after close/reopen: NOT explained (the list is read straight from storage,
  the file on disk is healthy). Possibly the stale-ref registry, possibly not. Needs a
  console log from the moment it happens.
- **"Associate transition to clip" did nothing in the broken state** -- never
  investigated separately; likely downstream of the wiped frames, unverified.
- **Choppy playback over transitions** in that state -- unverified whether it was the
  wiped frames, the undo leak, or the (now fixed) repeated/skipped frame indices; retest
  playback on the old problem files before closing it.
- **No sweep for untracked live nodes.** If an extra representation shows up again after
  undo, the next step is a safety net that deletes every state-tree node under the
  structure that no registered id points to.
- Undo/redo (and the whole stretch) wants longer, rougher manual testing: hold/mash
  Cmd+Z / Cmd+Shift+Z on `distances.blink`, `distances.blink2`, `membrane`.
- Possible polish, only if a real project asks for it: a haze of high opacity (>= ~40%)
  visibly dips during a transition (see the eighth/ninth entries); `translucent` and `fade`
  weights are the cheap knobs.
- `history`/`storedRepresentations` aliasing: `fitToTimeline` carries an old comment that
  "storedRepresentations AND timelineModel ARE LINKED BEFORE DOING SOME UNDO";
  `setStructureStorage` assigns the parsed snapshot objects directly. Not shown to cause
  anything, but it is the first place to look if state ever DOES diverge across undos.

## 2026-10-08 (fifth entry): transition alpha -- thin representations dropped under a dense translucent one (chungui-transition)

**Symptom (user-reported, `chungui-transition.biomovies` + `f1..f4.png`):** transition
c1 -> c2, c1 = one ball+stick; c2 = ball+stick, cartoon, a 10%-opacity spacefill over the
WHOLE structure (`id_6`) and a 100% spacefill over residues 6-26 (`id_7`). Frame f1 has no
cartoon at all; the very next frame f2 has it fully -- the cartoon jumps 0 -> 100% in one
frame. Disabling `id_6` removes the problem. Replacing `id_6`'s spacefill by a surface
removes the cartoon problem, but then `id_7` shows a similar one (f3 -> f4).

**Reading the frames.** f1/f2: the cartoon is absent while end-side alpha < 1 and
present at exactly 1 (opaque pass). f3/f4 (zoomed crops): in f3 the dense cyan spacefill
is translucent with broken "shards" inside the spheres (incomplete depth peeling); in f4
it is solid.

**Root cause (same mechanism as the Fade In/Out entry above and the 2026-09-02/03 "cut"
passes).** `getCoverageOpacity` only divides the duration between the two SIDES; every
representation on a side then shares that side's factor. During the end side's fade-in
the cartoon, ball+stick and both spacefills are all at 0 < alpha < 1, i.e. all in
`dpoit`'s transparent pass, capped at `dpoitIterations` layers per pixel. A 10% spacefill
over the whole structure is dozens of layers deep, so it uses the entire budget and the
(single-layer) cartoon is silently dropped, until alpha is exactly 1 and it pops into the
opaque pass.

**Fix** (`ngl/transitionControls.js`, Molstar branch only): `getFadeAlpha` (Fade In/Out
only) is generalised into `getSequencedAlpha`, applied to EVERY side of EVERY
transition/fade that mixes thin styles with spacefill/surface. Inside such a side the
thin representations (lowest envelope rank) take the first `phaseSplit.fade` (0.6) of the
side's own factor, the bulky ones the rest: thin `min(1, a/s)`, bulky `max(0, (a-s)/(1-s))`.
Bulky geometry therefore always fades over thin geometry that is already exactly opaque,
and while the thin ones fade the bulky ones sit at alpha 0 (excluded from the transparent
pass entirely -- `renderer.js` `alpha !== 0` -- so no peel budget used). On chungui at the
default split: cartoon/ball+stick reach 1 at t=0.36, the spacefills ramp over t=0.36-0.60.
Sides with one rank, and the coincident-geometry blend branch (now flagged `blend`), are
untouched. NGL untouched. `window.__setTransitionPhaseSplit(..., fade)` still tunes it.

**Known limit, NOT solved:** the f3/f4 spacefill-shard look. A dense spacefill that is
itself fading in (here `id_7`, alpha 1 at the end) is rendered in the transparent pass
with incomplete peeling while 0 < alpha < 1, then turns solid at exactly 1. Sequencing
cannot fix that -- the sphere cluster is the only transparent thing left and is still
deeper than the budget. Candidate next step: raise `dpoitIterations` (cost: one full
transparent-geometry pass per iteration). Quick test for the user, no rebuild:
`window.__setMolstarTransparency('dpoit', 6)` in DevTools on the f3/f4 frames.

**Verified**: `npx eslint` clean; schedule checked numerically on the chungui numbers;
`npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force
--deep` + `--verify --deep --strict` all pass. **Not yet re-tested by the user.**

## 2026-10-08 (sixth entry): transition alpha -- one group mid-fade at a time, across BOTH sides (haze last/first)

**Context.** The fifth entry's within-side sequencing fixed the cartoon jump (confirmed by
the user). Two things were still wrong on `chungui-transition`: (a) the 100% spacefill over
a few residues (`id_7`) still looked shattered while fading in; (b) with clip 2's ball+stick
disabled, the OUTGOING ball+stick from clip 1 vanished in one frame (two screenshots,
16:01:19 -> 16:01:25: solid sticks, then almost none). The user proposed separating the
100%-opacity bulky representations from the <100% ones and keeping them from overlapping.

**Root cause of (b).** The fifth entry only sequenced a side that is FADING IN with its own
factor. In the second half of a transition the end side is held at factor 1, but a
representation whose own opacity is < 1 (the 10% spacefill over the whole structure, `id_6`)
is still translucent at factor 1 -- it sits in `dpoit`'s capped transparent pass for the whole
second half, dozens of layers deep, and the outgoing ball+stick that is now at 0 < alpha < 1
is dropped behind it on the first frame it leaves the opaque pass. Same mechanism again;
this time the budget hog is the other side's permanent haze.

**Fix** (`ngl/transitionControls.js`, Molstar only): `getSequencedAlpha` is rewritten as one
timeline across both sides with exactly one group strictly between 0 and 1 at any moment.
Groups per side: `thin`, `bo` (bulky -- spacefill/surface -- with own opacity 1), `bt`
(bulky with own opacity < 1: the haze, the only thing that is translucent even when fully
in). Six stages, in order: 1 init `bt` out (outgoing haze first, alone) -> 2 end `thin` in ->
3 end `bo` in -> 4 init `bo` out -> 5 init `thin` out -> 6 end `bt` in (incoming haze last,
alone, over fully opaque geometry). Stages 2-3 and 4-5 are `getCoverageOpacity`'s existing
two-phase handover (its split `s` now rides on the returned pair as `split`) subdivided with
`phaseSplit.fade`; stages 1 and 6 are `phaseSplit.translucent` (0.12, relative to 1 for the
whole handover). A side's "primary" group is the first of thin/bo/bt it has and runs in the
ordinary stage 2/5, so a side with a single group, or only a haze, is unchanged -- a plain
transition returns null from `getSequencedAlpha` and keeps its exact schedule (checked). A
one-sided fade is the same list with the empty side's stages absent. Coincident-geometry
blend branch untouched. NGL untouched.

**Checked numerically against the real functions** (a Node harness that loads the source
between `STYLE_ENVELOPE_RANK` and `export default`): never more than one group mid-fade
across 201 sampled t on chungui (with and without clip 2's ball+stick), haze on both sides,
and the fade in/out of the transtions-fades project; boundary frames exact (t=0, t=1).
On chungui: cartoon/ball+stick in over t 0-0.32, `id_7` over 0.32-0.54, outgoing ball+stick
out over 0.54-0.89, haze in over 0.89-1.

**Behaviour change to be aware of:** Fade In/Out of a ball+stick + faint spacefill now
brings the faint spacefill in during the last ~11% (was the last 40%) and takes it out in
the first ~11%. `window.__setTransitionPhaseSplit(undefined, undefined, undefined,
undefined, fade, translucent)` tunes both live.

**Still NOT solved:** (a) `id_7`'s shards while it fades in. It now ramps ALONE in the
transparent pass (everything else is opaque or at 0), but a dense cluster of ~20 residues of
spacefill is itself deeper than `dpoitIterations`, so it still renders incompletely until it
is exactly 1. Next candidate: raise `dpoitIterations` (cost: one full transparent-geometry
pass per iteration), e.g. only while a transition is current. Quick check without a rebuild:
`window.__setMolstarTransparency('dpoit', 6)` in DevTools on those frames.

**Verified**: `npx eslint` clean; schedule harness as above; `npx electron-vite build`, `npm
run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all
pass. **Not yet re-tested by the user.**

## 2026-10-08 (seventh entry): sequenced transitions -- stages that change nothing on screen no longer eat the duration

**Symptom (user-reported, `chungui-transition`, 20 frames, end side WITH ball+stick):** the
cascade added in the sixth entry is good when clip 2's ball+stick is disabled, but with it
enabled there were ~7 frames in which nothing visibly happened, then the cyan spacefill
(`id_7`) appeared in a couple of frames, "suddenly".

**Cause.** The six-stage timeline gave every stage its normal share. Stage 5 (outgoing
thin group out) is the outgoing ball+stick of clip 1 -- and clip 2 has an IDENTICAL
ball+stick (same style, radius, colour, atoms), held at exactly 1 while it fades. The fade
happens entirely underneath its twin and changes nothing on screen, yet it took ~36% of the
duration (~7 frames of 20) while the visible stages were squeezed.

**Fix** (`ngl/transitionControls.js` + one field in `structureStorage.js`'s
`getTransitionTypes`): a primary stage whose representations ALL have an identical twin on
the other side (`sameAppearance`: style, radius, colour, atoms, own opacity) keeps only
`phaseSplit.hidden` (0.1) of its normal weight. It must still exist so the group reaches
exactly 0/1, but it now lasts about a frame. `getTransitionTypes` gained a `sele` string
(selection id/text/distance-based descriptor) so "same atoms" is part of "identical"; nothing
else reads it. Applies to both `endP` and `initP`, and only inside the sequenced path (a plain
transition still returns null from `getSequencedAlpha` and is unchanged). Tunable live as the
7th argument of `window.__setTransitionPhaseSplit`.
Resulting 20-frame timeline on chungui (checked with the real functions): cartoon/ball+stick
in over frames 1-9, `id_7` over 10-16 (was ~2-4), outgoing ball+stick out in ~1 frame
(invisible), haze over 17-20. A twin on a DIFFERENT selection is not "identical" and keeps its
normal share (checked).

**Vocabulary** (used in the sixth entry and the user asked): "haze" = a bulky
(spacefill/surface) representation whose own opacity is < 1, i.e. translucent even in its
final state (here the 10% spacefill `id_6`). "Haze on both sides" was only a stress scenario
in the schedule harness (clips 1 and 2 each carrying one), not something in the user's file.

**Verified**: `npx eslint` clean on both files; schedule harness (invariant: never more than
one group mid-fade, boundary frames exact); `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all pass.
**Not yet re-tested by the user.** Still open from the sixth entry: `id_7`'s shards while it
fades (it now has 6 frames and fades alone, but is deeper than `dpoitIterations`).

## 2026-10-08 (eighth entry): "haze on both sides" -- a haze must not decide the envelope or the coincidence check

**Request (user):** develop the haze-on-both-sides case (a transition whose outgoing AND
incoming clips each carry a bulky representation with own opacity < 1; they had `id_6` on
clip 2 only). Confirmed first: `id_7`'s shards are fine now.

**Found by running the case through the real schedule (harness, 20 frames).** With a red 10%
spacefill haze on clip 1 and a blue 10% one on clip 2 (plus ball+stick -> cartoon underneath)
`getSequencedAlpha` did NOT run at all. `getCoverageOpacity`'s `profileOf` takes the highest
envelope rank per side, so the hazes (rank 2) became the profile of both sides; same style, same
radius, different colour = "coincident, looks different" -> the coincident blend branch, which
returns ONE alpha pair for the whole side. That sent the cartoon and ball+stick through the
same transparent pass as the deep hazes again (the original dropped-behind-haze bug) and
disabled the haze-first/haze-last stages. A haze also set the envelope split `s` for every
transition it appeared in, though a 10% haze envelops nothing.

**Fix** (`ngl/transitionControls.js`): new shared `isHaze(o)` (bulky + own opacity < 1).
`profileOf` now leaves hazes out of a side's profile whenever the side has any solid
representation (a side made ONLY of haze still profiles on it, so haze -> haze with nothing
else keeps the existing coincident colour blend). Effects: the envelope split and the
coincidence test are decided by the solid geometry; a haze can no longer hijack a transition
into the blend branch. Unchanged: chungui (its end profile was already decided by the 100%
spacefill; checked frame by frame), plain transitions (still `null`), haze-only transitions.
(`getCoverageOpacity` is shared with NGL, which gets the same envelope decision.)

**Resulting behaviour, 20 frames, ball+stick + haze -> cartoon + haze (checked):**
outgoing haze out in frames 0-2, alone; cartoon in over 2-10; ball+stick out over 10-18;
incoming haze in over 18-20, alone. Identical hazes on both sides (same style/radius/colour/
atoms/opacity) follow the same schedule.

**Known trade-off, not changed:** the haze is absent for ~85% of the transition, even when
the two hazes are identical (it goes out in the first frames and returns in the last).
That is the price of keeping every fading group out of `dpoit`'s capped pass: a haze present
throughout would drop the thin groups behind it again. Visible only for hazes of noticeable
opacity (10% is subtle). Options if it bothers: keep an identical-twin haze on screen and
accept dropped layers; or raise `dpoitIterations` while a transition is current and then keep
hazes on screen. Not done without the user's call.

**Verified**: `npx eslint` clean; harness (never more than one group mid-fade, across all
scenarios including the new ones); `npx electron-vite build`, `npm run electron:build:mac`,
`codesign --sign - --force --deep` + `--verify --deep --strict` all pass. **Not yet re-tested
by the user** (needs a project with a haze on both clips).

## 2026-10-08 (ninth entry): frame-index rounding bug (repeated/skipped frames) + diagnostic for a one-frame ball+stick vanish

**Symptom (user-reported, `blink-structure.biomovies`, `f1..f4.png`):** transition ball+stick +
33% surface -> cartoon + 15% spacefill (a haze-on-both-sides case), stretched to 42 frames with
the "move selected frames" tool. In the middle of the transition the whole ball+stick (dots
included) is gone for exactly one frame (f2), back the next (f3), then starts fading (f4).

**Checked first, clean:** the saved file's `mappedKeyframes`/`mappedFrames` are consistent with its
keyframes (no stray mapping from the frame-move tool), and the transition holds exactly its 4
representations. The schedule (real functions, harness) is monotonic and never has the ball+stick
below 1 before the outgoing stage: ball+stick 1 until frame 21, 0.941 at 22, ... The cartoon reaches
exactly 1 at frame 21, so frame 22 is the first frame the ball+stick is in the transparent pass.

**Found and FIXED -- a real, pre-existing bug on the way:** `calculateAlphaInterpolation`
(structureStorage.js) computes the frame index as `Math.ceil(((timer-k0)/total) * num_frames)`.
For an on-grid timer that ratio is an exact integer in real arithmetic but in floating point can
come out a hair above it (22.000000000000004), and `ceil` jumps a whole frame. On this 42-frame
transition t repeated on frames 23/24 and 27/28 (the frame before each repeat jumped two frames
ahead). Over 1,596 realistic spans (steps 20/25/40/50, 2-400 frames) the old formula gave the
wrong frame index 11,924 times; with `- 1e-6` inside the `ceil` it gives 0, and off-grid timers
(the +1 ms "dirty trick") still round up exactly as before. The same function drives the camera
orientation interpolation (`getFrameOrientation`) and `checkTransitionSector`, so every
transition's fades AND camera moves had random one-frame stalls. This is a likely cause of the
earlier "playback gets a little stuck over transitions" remark (distances.blink2 session) that was
put down to corruption -- not verified, but the mechanism is real.

**NOT root-caused: the one-frame ball+stick vanish.** It is not the schedule (see above) and not
the saved mapping. It coincides exactly with the first frame the outgoing ball+stick leaves the
opaque pass, but the Molstar source I read (`draw.js` `_renderDpoit`, `scene.js` caches,
`renderer.js` checkOpaque/checkTransparent, `shader-manager.js`) shows no reason for a one-frame
drop, and I would rather not guess a fix. Added a DevTools-only diagnostic instead:
`window.__debugTransitions = true`, then scrub/step through the bad frame: every tick logs, per
representation of the transition, the alpha APPLIED next to what the renderer holds afterwards
(per render object: visible flag and values.alpha * state.alphaFactor). If the table shows
ball+stick applied 0.941 / visible / effective 0.941 on the bad frame, the drop is on the
renderer side (next step: compare `window.__setMolstarTransparency('blended')` and `'wboit'`
on that frame to see whether it is dpoit-specific); if it shows something else, that is the
bug. Not yet seen by the user.

**Verified**: `npx eslint` clean; frame-index change checked numerically as above; `npx
electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` +
`--verify --deep --strict` all pass. **Not yet re-tested by the user.**

## 2026-10-08 (tenth entry): ROOT CAUSE of the one-frame ball+stick vanish -- alpha 0.99999999999999978 is "transparent" in JS and exactly 1.0 in the shader

**User's clue:** "it has something to do with the length of the transition... 17 frames works, 16
or 18 fail, always at the middle frame."

**Root cause (reproduced in the schedule harness, full precision).** With an even frame count
there is a frame at exactly t = 0.5, and on this transition (ball+stick + 33% surface ->
cartoon + 15% spacefill) the schedule has a stage boundary at exactly 0.5 (outgoing haze 0.12,
cartoon-in 0.5, ball+stick-out 0.5, incoming haze 0.12; boundary = 0.62/1.24). That quotient is not
exact in floating point and lands just under 0.5, so at t = 0.5 the ball+stick factor is
`0.99999999999999978` instead of 1. In JavaScript that is `!== 1`, so Molstar's
`checkOpaque` (needs `alpha === 1`) sends the object to the TRANSPARENT pass; but the shader's
`uAlpha` is a 32-bit float, where that value IS exactly 1.0, and the dpoit write shader discards
every fragment with `preFogAlpha == 1.0` (`dpoit-write.glsl.js`: `preFogAlpha != 1.0 && ...`).
Neither pass drew it -- a whole representation (dots included) missing for exactly that one
frame. Odd frame counts never put a frame on 0.5 and so never showed it. (The earlier
"first transparent frame" suspicion in the ninth entry was wrong; the diagnostic added there
was not needed for this.)

**How widespread:** counted over N = 2..200 frames: in the two haze scenarios 108 frames across
103 of 199 frame counts (every even count) had an alpha within 1e-6 of 0/1 but not exactly 0/1;
ball+stick -> cartoon + 100% spacefill: 14 frames (counts like 5, 10, 20, 40, 65, ...); the plain
fade in: 0. Any stage boundary landing on a frame can do it.

**Fix** (`molstar/useRepresentations.js`, `setRepresentationAlphaFactor` -- the single point
every alpha-factor write goes through, so fades, transitions, measurements and labels are all
covered): the factor is snapped to exactly 1 when >= 1 - 1e-6 and to exactly 0 when <= 1e-6.
Within 1e-6 of 1 is indistinguishable from 1 on screen (and lands in the opaque pass, which is
where it was meant to be); near 0 the same rounding would leave an invisible object in the
transparent pass using depth-peeling budget (Molstar skips only alpha === 0 exactly).

**Verified**: `npx eslint` clean; harness counts above; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all pass.
**Not yet re-tested by the user** -- 16- and 18-frame versions of blink-structure should now keep
the ball+stick on the middle frame. `window.__debugTransitions` stays available.

## 2026-10-09: safety net -- sweep untracked live nodes at the start of every full redraw

**Why.** The undo/redo overlap bug (2026-10-08, fourth entry) showed that a leaked live node (one
created after the id -> ref registry was cleared) is invisible to everything that works through
the registry: visibility sweeps never hide it, per-tick fades never touch it, and
`deleteAllRepresentations` only walks registered refs, so it stays on screen and slows every frame
until the project is closed. The cause is fixed (serialised redraws), but a leak is silent and
cumulative, so the user asked for a net under it.

**Where the app's nodes live in Molstar's state tree (read from the source).** (1) Everything
hanging off the structure node: selection components with their representations, and the "Show
interactions" sibling nodes. (2) Distances, angles and labels are NOT under the structure: the
measurement manager puts them under a "Measurements" group at the ROOT of the tree, tagged
`MeasurementGroupTag` (`measurement.js` `getGroup`, which re-finds the group by tag and
re-creates it if missing).

**Fix.** `molstar/useRepresentations.js`: new `removeUntrackedNodes(plugin, structureRef)` deletes
every child of the structure node and every child of the Measurements group (not the structure,
the model above it, or the group itself) in ONE state commit and returns the count.
`representations/commonRepresentations.js`: `deleteAllRepresentations`' Molstar branch calls it
after the per-ref deletes and before `clearMolstarRefs()` -- at that moment every tracked node is
gone, so whatever remains is an orphan by definition, and the redraw that follows recreates the
real ones. `deleteAllRepresentations` is only reached from undo/redo (`loadAndDraw`), which is
serialised, so the sweep cannot race a redraw in progress. If anything is swept it logs
`deleteAllRepresentations: swept N untracked node(s) left over from an earlier redraw`, so a leak
is now visible in the console instead of silent; a failure of the sweep itself is caught and
logged, and never blocks the redraw.

**Deliberately not done:** no sweep during normal editing (there tracked and untracked cannot be
told apart without the registry's ancestors), and no dry-run/diagnostic helper -- the warning
above is the diagnostic. Not covered: nodes under the root that are neither under the structure
nor in the Measurements group (the app creates none).

**Verified**: `npx eslint` clean on both files; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all pass.
**Not yet tested by the user** -- normal undo/redo should behave exactly as before and print
nothing; the warning only appears if a leak ever happens (e.g. mash Cmd+Z on `distances.blink2`).
Also decided today with the user: bugs listed as open stay on hold (to be reproduced or dropped
as testing goes on), the old "not re-tested" notes stay as they are, and removing NGL waits
until the end of this phase, just before merging the branch to master.

## 2026-10-09 (second entry): hazes in transitions -- identical clips, the coincident-colour blend, and an optional "keep haze" mode

**Reported by the user, three cases (`f1/f2.png` first two frames, `l1/l2.png` last two):**
1. Two identical clips (ball+stick sstruc + 10% spacefill): in the transition the haze appears
   and disappears. "As both hazes are identical there should be no transition between them."
2. Clip 1 ball+stick sstruc + haze, clip 2 ball+stick hydrophobicity (same radius) + the same
   haze: the haze stays (fine) but the ball+stick -> ball+stick transition is bad: in the
   frames, the first ball+stick is almost gone on the 2nd frame and the new one is fragmentary
   until the last frame. Keeping a haze on only ONE clip gives the same problem.
3. Changing the radius of one ball+stick: the ball+stick transition works again but the hazes
   transition again.

**Causes.**
1. `getSequencedAlpha` treated each haze as a group to fade out first / in last even when the
   whole transition was a no-op.
2. Coincident geometry of a different colour (same style and radius) goes through
   `getCoverageOpacity`'s coincident BLEND branch, which hands one alpha pair to every
   representation on a side and returned `null` from `getSequencedAlpha` -- so the haze was in
   the capped transparent pass at the same time as the two blending ball+sticks (both below 1),
   and dropped them (the same dropped-behind-haze mechanism as every earlier entry, at the
   transition's edges where the haze is still at its full alpha).
3. By design (eighth entry): a haze never shares the transparent pass with fading geometry.

**Fixes** (`ngl/transitionControls.js`):
- (1) Identical transition: if EVERY representation on both sides has an identical twin on the
  other (`sameAppearance`: style, radius, colour, atoms, own opacity), the schedule is constant --
  init copies exactly 1, end copies exactly 0 (not both 1: two coincident translucent copies
  would double the haze). Nothing changes on screen.
- (2) Blend + haze: for a side that has anything solid, its haze now goes out first / comes in
  last, alone, and the colour blend runs in between with no haze present (new `initBT`, `blend`,
  `endBT` stages; the blend shape `1-t` / `1-(1-t)^p` is evaluated over the middle window).
  Works with a haze on both clips or on one. A side made only of haze still blends as before.
- (3) NOT changed by default, but there is now a switch: `phaseSplit.keepHaze`
  (`window.__setTransitionKeepHaze(true)`): a haze with an identical twin on the other side is
  held constant (init copy 1 / end copy 0) for the whole transition. Left OFF because with a haze
  on screen while another group is mid-fade the capped `dpoit` pass drops the fading geometry
  behind it (this was the bug). It only makes sense together with a larger `dpoitIterations`
  (`window.__setMolstarTransparency('dpoit', 8)`), and whether that is enough is UNTESTED: a
  10% spacefill over a whole protein can be dozens of layers deep, and dual depth peeling needs
  roughly half that many iterations. Molstar has no dithered/stipple transparency mode (grepped)
  that would avoid the transparent pass.

**Checked with the real functions (harness):** case 1 constant over all frames; cases 2/2b: haze out
in frames 0-2, blend over 2-18, haze in 18-20; case 3 unchanged; keepHaze=true holds the haze
copies at exactly 1/0 in cases 2 and 3; chungui, plain ball+stick -> cartoon (still `null`) and
haze-only red -> blue unchanged.

**Open question for the user (decides whether keepHaze becomes the default):** on a real frame of
case 2 or 3 -- `window.__setTransitionKeepHaze(true)` and `window.__setMolstarTransparency('dpoit',
8)` -- does the fading ball+stick stay visible behind the constant haze, and is playback still
acceptable? If yes: make it the default and raise the iterations only while such a transition is
current (restore afterwards). If no: the dip stays.

**Verified**: `npx eslint` clean; harness as above; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all pass.
**Not yet re-tested by the user.** (The untracked-node sweep from earlier today is also still
uncommitted and untested.)

## 2026-10-09 (third entry): Fade In / Fade Out -- the haze only appeared on the last frame

**Decision first:** the user accepts the haze dip in transitions as the default ("if this is the only
way, I agree"); `keepHaze` stays an optional, off-by-default switch.

**Symptom (user-reported):** a clip with a haze, given a Fade In / Fade Out: the haze just appears on
the last frame of the fade in (the first frame of the clip) -- no gradual fade.

**Cause.** The haze stages of `getSequencedAlpha` (`initBT` / `endBT`) use `phaseSplit.translucent`
(0.12) as their weight, against about 1.0 for the rest of the schedule. That is the right size for
a short bracket around a two-sided crossfade, but on a one-sided fade the haze is a visible part of
what fades, and 0.12/1.12 is ~10% of it: one frame of a 10-frame fade.

**Fix** (`ngl/transitionControls.js`): new `phaseSplit.fadeHaze` (0.67, tunable as the 8th argument of
`window.__setTransitionPhaseSplit`), used instead of `translucent` when only one side has
representations. At 0.67 the haze gets ~40% of the fade, the share bulky geometry had before the
haze-first/haze-last stages existed. Order unchanged (Fade In: thin, [opaque bulky], then haze; Fade
Out: haze first, then bulky, then thin), so the haze is still alone in the transparent pass.
Checked with the real functions: 10-frame Fade In of ball+stick + 10% haze: ball+stick over frames
0-6, haze over 6-10; Fade Out mirrors it; with a 100% spacefill too (20 frames): ball+stick 0-8,
spacefill 8-12, haze 12-20. A fade of ONLY a haze stays plain linear. Two-sided transitions,
identical-clip, blend and chungui schedules re-checked unchanged.

**Verified**: `npx eslint` clean; harness; `npx electron-vite build`, `npm run electron:build:mac`,
`codesign --sign - --force --deep` + `--verify --deep --strict` all pass. **Not yet re-tested by the user.**

## 2026-10-09 (fourth entry): adding a representation to a clip next to a transition/fade -- the live copy was never drawn under Molstar

**Request (user):** with a transition (or a Fade In/Out) already associated to a clip, adding a new
representation to the clip (e.g. a haze) is not picked up by the transition/fade; the
"Associate transition to clip" button is needed. "How difficult would it be to do it automatically?"

**Finding: it was already automatic on the DATA side, and tiny on the live side.** Both add paths --
Controls.vue `createNewRepresentation` (the "+" button) and DynamicRepresentation.vue
`cloneCurrentRepresentation` -- call `structureStorage.checkTransAndInsertToRepr`, which pushes the
copy of the new representation into the transition's `list` (`initial: false` for `trans_in`,
`true` for `trans_out`; a fade is just a transition with one side, so the same code covers it). Then
they drew the live copy with `drawTransitionRepresentations`, imported from
`ngl/drawRepresentation.js`, which talks to NGL's stage -- the infinitely chainable no-op stand-in
under Molstar -- so NOTHING was created in Molstar. Result: the transition's data (and therefore the
schedule, which counts the entry) listed the new representation, but no live node existed for its id,
the per-tick fade skipped it ("no ref"), and it never appeared. "Associate" worked because it rebuilds
every copy through the backend-aware `commonRepresentations.cloneRepresentation`. (Under NGL the old
helper also drew the copy with the default style instead of the new representation's own.)

**Fix:** both call sites now draw each transition copy with `cloneRepresentation(stage,
side.representation, <the representation's style>, { ...props, visible: false })`, in parallel with
the clip's own clone, awaited (both handlers are now `async`). Created hidden: the timeline's
visibility sweep shows it while the playhead is inside the transition, and until then it must not sit
on top of the clip's own. The now-unused `drawRepresentation` import/destructuring is removed from
both files. No other change needed: every later edit/delete in DynamicRepresentation already
propagates to `trans.in` / `trans.out` through the registry by id (visibility, selection, style,
colour, opacity, radius, delete), so the new copies are kept in sync like the associated ones.
Measurements/labels already had their own Molstar version of this (`molstar/mouseObserver.js` draws
`trans.in`/`trans.out` itself), so representations were the only gap.

**Verified**: `npx eslint` clean on both files; `npx electron-vite build`, `npm run electron:build:mac`,
`codesign --sign - --force --deep` + `--verify --deep --strict` all pass. **Not yet tested by the user**:
add a representation (and clone one) to a clip next to a transition, and next to a fade, then scrub
the transition/fade without pressing "Associate transition to clip" -- the new representation should
fade like the others, and edits to it should follow.

## 2026-10-09 (fifth entry): "Align first keyframe with the last one" not working on reopened projects -- stale timeline-model orientation

**Symptom (user-reported, `align.biomovies`):** with several keyframes selected, "Align first keyframe
of the selection with the last one" does nothing useful on a project that was saved and reopened (it
works on a new project); "Align last keyframe with the first one" seems to work everywhere. Hard to
reproduce.

**Checked first:** the saved file is consistent -- every keyframe's orientation is identical in
`timeline.rows[].keyframes[]` and in `storedRepresentations[].keyframes[]` -- so this is not stale data
on disk.

**Cause (found by reading, NOT reproduced -- the app was not driven).** Keyframe orientation lives in
TWO places: `storedRepresentations` (authoritative) and the timeline model
(`timelineModel.rows[].keyframes[]`, the objects the timeline component returns on selection, and what
`generateStructure` saves as `timeline`). `structureStorage.setKeyframeOrientation` -- the single writer
for every rotation edit (NGL mouse observer, Molstar camera actions, the align buttons) -- updated only
the stored one; a TODO inside it said "UPDATE timelineModel.rows". So the timeline copy went stale as
soon as a keyframe was rotated. `reorientFrames` (representations/useRepresentations.js) built its source
from the selection entries (`useTimeline.onSelected` maps `item.orientation` straight off the timeline
model), i.e. from the STALE copy: it copied the pose from BEFORE the user's last rotation of the source
keyframe. Which button looks broken depends on which keyframe was rotated last, which fits "last works,
first doesn't" and why it is hard to reproduce. Same class of bug as the stale `kfPair` snapshot fixed in
`useTransitions.js` on 2026-08-14 ("authoritative source: getKeyframeOrientation"). The reason it
differs between a new project and a reopened one is NOT established.

**Fix.** (1) `reorientFrames` now reads the source with `getKeyframeOrientation(kf_src.id)` (storage, by
id). (2) `setKeyframeOrientation` also writes the timeline model's keyframe (new
`setTimelineKeyframeOrientation`) and the linked transition keyframe's timeline copy, implementing the
TODO, so the two copies can no longer diverge -- this also makes the saved `timeline` consistent and the
initial camera of a reopened project (read from the timeline model in Timeline.vue's `onMounted`) match the
stored pose. Each store gets its own copy (`copyOrientation`: `clone()` for a Matrix4, a JSON copy for a
plain `{elements}`; null/undefined pass through), so source and destination keyframes no longer share one
object.

**Verified**: `npx eslint` clean on both files; `npx electron-vite build`, `npm run electron:build:mac`,
`codesign --sign - --force --deep` + `--verify --deep --strict` all pass. **Not yet tested by the user**:
open `align.biomovies`, rotate the LAST keyframe's view, select two or more keyframes, "Align first
keyframe with the last one" -> the first keyframe must take the rotated pose (go to it to see it); then
the other button; then save, reopen and repeat.

## 2026-10-09 (sixth entry): NGL removal, series start -- tag, audit, step 2 (NGL viewport)

**Plan agreed with the user:** remove NGL on this branch BEFORE merging to master, in small commits, with
the user testing after each step (the app is manual-tested only). Rollback: tag `molstar-with-ngl` =
`6d249a4`, the last commit with both backends (`git checkout molstar-with-ngl`). `master` is 0 commits
ahead of the branch (81 behind it), so the eventual merge has no conflicts.

**Step 0/1 -- tag and read-only audit.** Findings: the `ngl` package is imported directly by only TWO files
(`modules/ngl/useStage.js`, `modules/ngl/mouseControls.js`); `modules/ngl/` has 9 files, many imported by
shared code; 92 `useMolstarBackend` branches in 20 files; 37 unguarded NGL `stage.*` calls outside
`modules/ngl/` that work today only because `getStage()` returns an infinitely chainable no-op proxy under
Molstar -- removing the proxy turns every missed one into a crash, so they are replaced by hand, last.
Not NGL-only, must be kept/moved: `transitionControls.js` (the transition schedule, all Molstar-relevant),
`useComponents.currentComponentName`/`setComponentVisibility`, `useStage.getStage` (a "stage" argument in
15 files). Functions of each ngl module used outside the folder: animationControls `setStageOrientation`;
drawRepresentation `drawNewRepresentation`; mouseControls `enableControls`/`disableControls` (+ click-pick,
Viewport only); mouseObserver `saveOrientation` (+ Viewport-only click handlers); transitionControls
`setRepresentationsOpacity`; useComponents `currentComponent(Name)`/`loadFileToStage`/`setComponentVisibility`;
useEntityRefs `getRef`/`registerRef`/`removeRef`/`clearRefs`; useStage `createStage`/`getStage`/
`distanceBasedSelection`/`waitForRender`; useTrajectories player functions.
Intended order: A) delete what provably never runs under Molstar (NGL viewport, then the NGL halves of the
branches file by file, then the modules that became unreferenced), keeping `transitionControls` (moved) and
the shared state; B) replace the unguarded `stage.*` calls and remove the no-op proxy, the backend flag, then the
`ngl` dependency (package.json) last.

**Step 2 -- the NGL viewport.** `views/Main.vue` always mounts `MolstarViewport` (still an async component);
`components/representation/Viewport.vue` deleted (only Main.vue referenced it); `window.__setMolstarBackend`
removed; `molstar/devBackendFlag.js` is now a constant `true` kept only so the remaining branches compile.
Effect on behaviour: none expected -- the NGL viewport was never mounted. Bundle 9,164 -> 9,154 kB (NGL itself
is still pulled in by the modules not yet removed).

**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign -
--force --deep` + `--verify --deep --strict` all pass. **Not yet tested by the user.**

**Step 2 follow-up (found by the user's test, stage.png):** the Molstar canvas filled only the top part of the stage area.
`MolstarViewport.vue` relied on the unscoped `<style>` block of the deleted `Viewport.vue` for the `#stage` /
`#viewport` sizing rules (its own comment said so). Those rules (`#stage { position: relative; width/height: 100% }`,
`#viewport { width/height: 100% }`, `#viewport div canvas { background: transparent !important }`) now live in
`MolstarViewport.vue`'s own unscoped `<style>`. **Lesson for the next steps:** deleting a component can also delete
global CSS other components depend on -- check each deleted `.vue` file's `<style>` before removing it.

**Step 2 follow-up 2 (found by the user's test: divider2.png, fullscreen.png):** resizing worked horizontally (window,
stage/controls divider) but NOT vertically (stage/timeline divider, fullscreen): the timeline pane could collapse and the
canvas kept its old height. Cause: Molstar resizes its canvas from a `ResizeObserver` on the canvas's PARENT element
(`mol-util/input/input-observer.js` -> `plugin.handleResize`, debounced), which in `MolstarViewport.vue` is the extra wrapper
`<div>` around the canvas. It had no height of its own, so its height came from the canvas content and never changed when the
stage got taller or shorter; its width, a block's, always follows the container -- hence "horizontal works, vertical doesn't".
`Main.vue`'s own `stage.value.handleResize()` calls (split `onDrag`, window `onresize`) go to the NGL no-op stage and do nothing
under Molstar; they are removed in the later `stage.*` step. Fix: the wrapper is `width: 100%; height: 100%`.
NOT established whether vertical resizing already failed before step 2 (the old CSS was identical); the wrapper had no height then either.

## 2026-10-09 (seventh entry): NGL removal, step 3 -- the NGL branches of KFActions, Center and DynamicRepresentation

Step 2 committed as `937298e` (user-tested: stage fills its area, vertical and horizontal resizing, fullscreen, movie mode).
**Step 3** collapses every `useMolstarBackend` branch, and drops the NGL-only calls behind them, in the three components that
still used the NGL `mouseObserver`:
- `KFActions.vue`: rotate/translate go only to `spinCamera`/`translateCamera` (molstar/useCameraActions); the
  `stage.viewerControls.spin/translate` + `saveOrientation` halves, the `useStage`/`mouseObserver`/flag imports and `stage` are gone.
- `tools/Center.vue`: `handleClick` is just `centerView`; `stage.autoView`, the 600 ms `saveOrientation`, `setSaved`/`pushToHistory`
  (`centerView` does its own) and the related imports are gone.
- `controls/DynamicRepresentation.vue`: the Show-interactions block is always rendered (was `v-if="useMolstarBackend"`);
  `centerInRepresentation` is only the Molstar centring; `getDistBasedSel` only returns the Molstar descriptor (no NGL
  `distanceBasedSelection`); `listSelection`/`listStyle`/`listColor` always apply the Molstar-mappable filters; `saveOrientation`,
  `currCompName`, the NGL `useComponents`/`mouseObserver` imports and `useMolstarBackend` are gone. `stage` (from `getStage()`) stays
  for now: it is still passed as an argument into the shared functions, which ignore it under Molstar -- removed in the later `stage.*` step.
After this, `ngl/mouseObserver.js` is imported only by `ngl/mouseControls.js` (which is the next step).
**Left alone, to decide separately:** the Selection help link and tooltip in `DynamicRepresentation.vue` still point to NGL's selection-language docs
(`nglviewer.org/.../selection-language.html`) and say "NGL viewer selection language help", although the custom selection grammar is now our own
(ranges, chains, `not`, comma-separated terms) -- user-facing text that will be wrong once NGL is gone.
**Verified**: `npx eslint` clean on the three files; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` +
`--verify --deep --strict` all pass. **Not yet tested by the user.**

## 2026-10-09 (eighth entry): "Show interactions" -- the faded/clipped look, and the overlay not following its clip

Step 3 committed as `6030ef4` (user-tested). The user then reported, with screenshots (01-04.png), two things about "Show
interactions" and asked to fix them now (the NGL removal's step 4 waits).

**1. Faded/clipped look (02.png vs 01.png).** Not caused by the interactions themselves. `plugin.managers.camera.focusLoci`
(used by "Center in this representation" and Center atom) frames a small selection and, via `Camera.getFocus`, sets
`camera.state.radius` to that tiny size; the focus transition interpolates the radius too (`camera/transition.js`). Molstar derives
BOTH clip planes and fog from that radius (`camera.js updateClip`: `near = distance - radius`, `far = distance + radius` when
`clipFar`, fog relative to the same radius), so after centring on e.g. residue 6 everything outside a thin slab is clipped/washed
out. It stays until something resets the radius -- any camera-snapshot apply, i.e. any timeline tick -- which is why the look
depended on the ORDER (centre first, then toggle interactions => the toggle's refresh re-applied the camera: fine; the reverse:
nothing did: clipped). **Fix:** `useCamera.restoreFullClipping(plugin)` sets `radius = radiusMax` (whole scene), called after the 500 ms
focus animation in `centerOnRepresentation` (useCameraActions.js) and `selectAtom` (molstar/mouseObserver.js), before the orientation
is saved. (Not changed: Molstar's default fog and far clipping stay on; only the stale tiny radius is undone.)

**2. Interactions staying visible after leaving the clip / when adding another clip (03.png, 04.png).** The overlay (surroundings
component + ball+stick target + interaction lines) is a set of state nodes no id in the entity registry points to, so every visibility
write (the timeline sweeps, the eye button) -- all by id -- missed it. **Fix** (`molstar/useRepresentations.js`): module-level
`interactionNodes` (owner ref -> overlay refs) and `interactionsOn` (owners whose toggle is on); `setRepresentationVisibility` now also
calls `syncInteractionsVisibility`, which sets the overlay visible only when the owner is visible AND the toggle is on (O(1), no tree
search -- this runs for every id on every tick). `setInteractionsVisible` registers the overlay and shows it unless the owner is hidden at
that moment; the off branch and `removeInteractionsRepresentation` unregister it. They are module-level on purpose: each
`useRepresentations()` call is its own instance, and the toggle and the sweeps live in different ones.

**Backlog (user, future improvement):** a tool to toggle the clipping/fog look (and possibly more camera depth settings), stored with
the project. Not started.

**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` +
`--verify --deep --strict` all pass. **Not yet tested by the user.**

**Addendum (same day, user's question: can the interactions do transitions?).** Yes: the overlay's two representations are ordinary
Molstar representations, so they take the same `alphaFactor` the transition schedule writes to their owner -- they just never received it
(the overlay sat at full opacity through the whole transition and vanished with the owner on its last frame). `setRepresentationAlphaFactor`
now also applies the (already snapped) factor to the owner's overlay via `applyOverlayAlpha` (O(1), through the module-level
`interactionNodes`), and `setInteractionsVisible` starts a new overlay at its owner's CURRENT factor. The overlay follows its owner's stage
of the schedule (it does not get its own stage). Caveat: the overlay is always transparent-pass geometry (x-ray + dashed lines), so it can
share that pass with whatever else is mid-fade for a few residues' worth of layers -- tiny next to a haze, not tuned. **Not yet tested by the user.**

**Addendum 2 (same day, user's re-test of the overlay fade).** Fade In/Out OK; with→without OK; but four more findings:
(a) clip 1 interactions ON -> clip 2 with the SAME representation but interactions disabled: the first overlay did not fade (and the
mirror case: the second never faded in); (b) after adding/removing clips and representations a RESIDUAL overlay appeared
(residual.png); (c) randomly, overlays started to overlap, e.g. adding a new clip without interactions still showed them (overlap.png).
**(a) cause:** `sameAppearance` (transitionControls.js) did not include the Show interactions switch, so two sides identical except for it were
an "identical transition" -- the constant no-op schedule (init copies 1, end copies 0 for the whole transition) -- so the init overlay stayed at
full alpha to the last frame (included) and the end overlay never appeared. **Fix:** `getTransitionTypes` now carries `interactions`, and
`sameAppearance` compares it; such a pair goes through the normal handover and each overlay fades with its owner (checked with the real
functions: ON->OFF and OFF->ON both fade; both ON / both OFF stay constant).
**(b)/(c) cause:** `removeMolstarEntities` (used by `removeClip` and by re-associating a transition, representations/useRepresentations.js)
removed the representations but NOT their interaction overlays, which are separate sibling nodes under the structure -- only
`deleteRepresentation` removed them. The orphaned overlays were untracked and visible forever, piling up under every other clip.
**Fix:** `removeMolstarEntities` now awaits `removeInteractionsRepresentation` for each id before removing it (per-id try/catch). Second
likely contributor, closed too: `setInteractionsVisible` awaits real state commits and several callers fire it for the same owner at once
(the switch, the selection-change refresh, a clone, a transition copy), so two overlapping runs could both find no overlay and each create one,
leaving an untracked duplicate; runs for one owner are now chained (`interactionsQueue`, module-level), and `removeInteractionsRepresentation`
waits for a toggle in flight. The undo/redo sweep (`removeUntrackedNodes`) still removes any remaining orphan at the start of a redraw.
**Verified**: `npx eslint` clean on the four files; schedule checked with the real functions; `npx electron-vite build`, `npm run
electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all pass. **Not yet tested by the user.**

**STATUS of the "Show interactions" work (user decision 2026-10-09): committed, but NOT FULLY TESTED / not closed.** Confirmed OK by the
user: the camera clipping/fog fix (centre after enabling), the overlay following its owner's visibility (leaving the clip, adding a clip),
Fade In/Out of interactions, a clip with interactions -> one without, two clips with the switch the same (both on / both off), the
add/remove sequence (no residual or overlapping overlays after the removal-path fix), rapid toggling, undo/redo. **STILL ODD:** a clip with
interactions on followed by a clone of it with the switch OFF (and the mirror case): the overlay does not fade, it disappears (appears) on the
first frame of the second clip. NOT root-caused: the schedule is right for the saved `ints.biomovies` transition (the owner's factor fades
1 -> 0 over frames 2-12, checked with the real functions), the shader multiplies alpha, and the code applies the owner's factor to the overlay on
every tick -- so either the transition copy's overlay is not registered under its owner (`interactionNodes`) or something else resets its alpha.
Instrument ready: in DevTools set `window.__debugTransitions = true` and scrub the transition; the table has an `overlay` column
(`on=... target=shown|hidden/<alphaFactor> nci=...`, or `-` when the copy has no registered overlay). Other odd cases remain unspecified by
the user -- collect them during the intensive testing.

## 2026-10-09 (ninth entry): NGL removal, step 4 -- `ngl/mouseControls.js` and `ngl/mouseObserver.js`

Step 3 and the interactions fixes are committed (`6030ef4`, `0f9c3dd`; interactions marked NOT FULLY TESTED, see the previous entry).
**Step 4** deletes `modules/ngl/mouseControls.js` and `modules/ngl/mouseObserver.js` and their call sites. After step 3
`mouseObserver.js` had no importers at all (its only reference, in `mouseControls.js`, was commented out). `mouseControls.js`
(`enableControls`/`disableControls`/`disableClickPick`, the only users of `MouseActions` from the `ngl` package) was used in:
- `timeline/useTimeline.js`: `onTimeChanged` called `disableControls(stage)` and `onSelected` called `enableControls(stage)` right next to the
  Molstar `setMolstarInteractionEnabled(false/true)`; the NGL calls (no-ops under Molstar) and the `useMolstarBackend` checks around the Molstar
  ones are gone, the Molstar calls stay unconditional.
- `representations/useRepresentations.js`: `createNewClip` and `cloneClip` each called ONLY `enableControls(stage)` after selecting the new
  clip's keyframe -- a no-op under Molstar. Removed with NO Molstar replacement (no behaviour change). **Possible pre-existing parity gap, to be
  checked by the user:** under NGL a new clip's stage was mouse-interactive right away; under Molstar the canvas gate
  (`setInteractionEnabled`) is only opened by `onSelected` (a click on a clip keyframe), so after creating or cloning a clip the stage may not
  respond to the mouse until its keyframe is clicked. If so, the fix is one call to `setMolstarInteractionEnabled(true)` there.
- `Timeline.vue`: two commented-out references removed.
Effect: one of the two direct `ngl` package imports is gone (`MouseActions`); the other is `import * as NGL` in `ngl/useStage.js`.
**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep
--strict` all pass. **Not yet tested by the user.**

## 2026-10-09 (tenth entry): NGL removal, step 5 -- `transitionControls.js` leaves the ngl folder

Step 4 committed as `159c4c8` (user-tested: the stage mouse gate). **Step 5:** `modules/ngl/transitionControls.js` is NOT NGL code (it holds the whole
transition/fade schedule: `getCoverageOpacity`, `getSequencedAlpha`, haze handling, the DevTools hooks), it just lived in the folder that is about to be
deleted. Moved with `git mv` to `modules/transitions/transitionControls.js` (history follows), its one importer (`timeline/useTimeline.js`) updated, and its
NGL branch removed: the NGL imports (`ngl/useEntityRefs`, `getRef`, `hex2rgba`/`commonUtils`, `devBackendFlag`), the `useMolstarBackend` checks, and the whole
NGL tail of `setRepresentationsOpacity` (`item.setParameters({opacity})` for representations and measurements, and the `annotation.element.innerHTML` rewrite
that blended a DOM label's colours -- NGL labels were DOM overlays with no alpha of their own). The Molstar path is unchanged (the block is un-wrapped from
the former `if(useMolstarBackend.value)`); `getMolstarModules()` is now warmed unconditionally. The schedule functions are byte-for-byte the same: the Node
harness, pointed at the new path, gives identical numbers (chungui, plain transition `null`, haze-only, the saved `ints.biomovies` transition, the
interactions cases).
**Verified**: `npx eslint` clean; harness identical; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` +
`--verify --deep --strict` all pass. **Not yet tested by the user.**

## 2026-10-09 (eleventh entry): NGL removal, step 6 -- `ngl/animationControls.js` deleted

Step 5 committed as `47a371f` (user-tested). **Step 6:** `modules/ngl/animationControls.js` had one function, `setStageOrientation(stage, orientation)`
(`stage.animationControls.orient(...)`, an NGL camera call), used in two files, in each case right next to its Molstar equivalent:
- `timeline/useTimeline.js`: `setFrameActions` cases `'kf'` and `'fr'` called `setStageOrientation(stage, orientation)` and then
  `if(useMolstarBackend.value) applyOrientationToMolstar(orientation)`. The NGL call is gone (it was already a no-op through the NOOP_STAGE proxy) and
  `applyOrientationToMolstar` is now unconditional. The long Phase 7f-ii comment above it was rewritten to say what the function does.
- `Timeline.vue`: the initial camera pose of a reopened project (`isProject`) did the same pair; now only `applyOrientationToMolstar(init_orientation)`.
The module is deleted. No behaviour change is expected: the removed calls did nothing under Molstar.
**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet tested by the user.**

## 2026-10-09 (twelfth entry): NGL removal, step 7 -- `ngl/useTrajectories.js` and the dead NGL `loadFileToStage` deleted

Step 6 committed as `7b66934`. **Step 7:** `modules/ngl/useTrajectories.js` held the NGL `TrajectoryPlayer` wrapper (`setTrajectoryPlayer`, `playTrajectory`,
`pauseTrajectory`, `setCurrentFrame`, `resetTrajectories`...). Under Molstar its `player.object` is always `null`, so every call would have thrown. Its users:
- `ngl/useComponents.js`: the only place that ever set the player, inside the NGL `loadFileToStage`. That function is DEAD code (`MolstarViewport.vue` calls
  `molstar/useComponents.js`'s own `loadFileToStage`; nothing else called the NGL one), so it was deleted (361 lines: project-representation drawing,
  measurement/label drawing, trajectory player creation). `ngl/useComponents.js` is now only `currentComponent`, `currentComponentName` and
  `setComponentVisibility` (still imported by 6 files; goes in the stage step). This also drops its imports of `drawRepresentation`, `useLabels`,
  `useMeasurements`, `useEntityRefs`, `useTrajectories`.
- `timeline/useTimeline.js`: `playOrPauseTrajectory` (free-running playback, not supported under Molstar) now only warns once; the `useMolstarBackend`
  branch in the fitted-trajectory tick (`setFrame` through Molstar) is unconditional; the dead `currTraj` computed (`stage.compList[0].trajList[0]`) is gone.
- `Timeline.vue`: the "Fit trajectory" switch setter called `pauseTrajectory()` when turned on, which would throw on a null player under Molstar; removed
  (nothing to pause, free-running playback does not exist). **Behaviour change: none expected, except that this latent TypeError is gone.**
- `Home.vue`: `resetTrajectories()` removed (it only nulled the NGL player). The commented import in `TrajectoryControls.vue` removed.
- `ngl/useStage.js`: `createTrajectory`/`createTrajectoryPlayer` (NGL `autoLoad`/`TrajectoryPlayer`), now unreferenced, removed.
**Verified**: `npx eslint` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet tested by the user.**

## 2026-10-09 (thirteenth entry): NGL removal, step 8 -- NGL branches of `commonRepresentations.js` and `representations/useRepresentations.js`; `ngl/drawRepresentation.js` deleted

Step 7 committed as `9c062ca`. **Step 8:**
- `representations/commonRepresentations.js`: every `if(useMolstarBackend.value)` is gone and its Molstar body is now the only body: `cloneRepresentation`,
  `cloneListOfMeasurements`, `cloneAllMeasurements`, `cloneAllLabels`, `cloneAllTransLabels`, `deleteRepresentation`, `deleteAllRepresentations`.
  `deleteAllLabels` is an explicit no-op (labels are in the same shared registry `deleteAllRepresentations` wipes). The imports of `ngl/drawRepresentation`,
  `ngl/useComponents`, `ngl/useEntityRefs`, `useMeasurements`, `useLabels` and the backend flag, and every `stage.getComponentsByName(...)` use, are gone.
  The exported function signatures still take `stage` (callers unchanged; removed with the stage-argument step).
- `representations/useRepresentations.js`: the same collapse for `setRepresentationsVisibility`, `setLabelsVisibility`, `setSelectionRepresentation`,
  `setOpacityRepresentation`, `setRadiusRepresentation`, `setColorRepresentation`, `setMolecularRepresentation`, `setVisibilityRepresentation`,
  `setInteractionsRepresentation`, `removeRegisteredRepresentations/Labels` (now just `removeMolstarEntities`) and `createNewClip` (the ball+stick substitution
  for the first representation is unconditional). Dead code removed: `getRepresentationByName` and `setVisibilityClip` (both read the NGL registry, which
  nothing fills any more, so they always did nothing; `Controls.vue`'s "toggle visibility" still sets each item's `visible`, which is what drives the
  per-representation Molstar update), the never-read `currentRepresentation` ref, and the `newRepr` plumbing. `setCurrentRepresentation(value, name)` is now
  `setCurrentRepresentation(name)` (the `value` was always `null`/`undefined` under Molstar); its 12 call sites (`useRepresentations`, `useTransitions`,
  `useTimeline`, `MolstarViewport.vue`) were updated. `currComp`/`currCompName`/`useStage` stay in this file only because `cloneLabel(currComp, ...)`
  (`structure/useLabels.js`) still takes them; they go with the structure-module step.
- `ngl/drawRepresentation.js` deleted (no importers left; the Molstar one lives in `molstar/drawRepresentation.js`).
**Verified**: `npx eslint --ext .js,.vue src/modules src/components src/views` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force
--deep` + `--verify --deep --strict` all pass. **Not yet tested by the user.**

## 2026-10-09 (fourteenth entry): NGL removal, step 9 -- last `useMolstarBackend` branches, NGL `useEntityRefs`, NGL `useMeasurements`, `devBackendFlag.js` deleted

Step 8 committed as `e639220`. **Step 9** collapses every remaining backend branch outside the stage plumbing; `grep useMolstarBackend src` now finds nothing.
- `components/representation/modals/labels/LabelsList.vue`: five identical `if(flag) applyMolstarLabelPropsWithClones else updateLabelProperty+propagateToClone` blocks and the
  remove branch collapsed; no `useStage`/`useLabels` any more.
- `utils/useMeasurementEditor.js` (shared by DistancesList/AnglesList): same collapse for size, colour and remove; the NGL-only `atomProps`/`propagateToClone` helpers are gone.
- `structure/useLabels.js` now exports only `cloneLabel` (the NGL `createLabel`/`createLabelInTransition`/`updateLabelProperty`/`deleteLabel` were DOM-annotation code); its signature is
  `cloneLabel(oldFullId, newFullId)` (the unused `component`/`newParentId` params dropped) and its 5 callers in `useRepresentations.js`/`useTransitions.js` were updated, which also let both files
  drop `useComponents`/`currCompName` and their three `stage.getComponentsByName(...)` lookups.
- `structure/useMeasurements.js` (NGL `distance`/`angle` representations) deleted: its only users were the editor branches above.
- `structure/useStructureHistory.js`: `loadAndDraw` always resets the Molstar camera (was `stage.autoView()` for NGL), always re-applies ambient occlusion, and the NGL `stage.setParameters({cameraType})` is gone.
- Tool buttons `Camera.vue`, `Tooltips.vue`, `Background.vue`, `AmbientOcclusion.vue` (its button is no longer disabled by the flag), `Controls.vue` (new representation: ball+stick substitution unconditional),
  `Timeline.vue` (HD export always uses `setMolstarAxesVisible`/`waitForMolstarRender`; the NGL `waitForRender` use is gone), `useTimeline.js` (`'bk'` always hides all Molstar representations).
- `Home.vue`: `clearRefs()` of the NGL registry removed (Molstar's registry is cleared by `MolstarViewport.vue`'s `onBeforeUnmount`). `ngl/useEntityRefs.js` deleted.
- `molstar/devBackendFlag.js` (the constant `true` flag) deleted; stale comments about it reworded.
`src/modules/ngl/` now holds only `useStage.js` (NGL import + NOOP stage) and `useComponents.js` (`currentComponentName`, `setComponentVisibility`).
**Verified**: `npx eslint --ext .js,.vue src/modules src/components src/views` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet tested by the user.**

## 2026-10-09 (fifteenth entry): NGL removal, step 10 -- the `stage` argument, the NOOP stage, `src/modules/ngl/` and the `ngl` package are gone

Step 9 committed as `388c681`. **Step 10** (the riskiest: it touches every function signature that carried a `stage`):
- The `stage` argument is removed from every shared function (it was the NGL stage, or the NOOP stand-in, and nothing read it any more; Molstar modules get the plugin from `molstar/useStage`):
  `commonRepresentations` (`cloneRepresentation(repname, style, props)`, `cloneListOfRepresentations(clip)`, `cloneListOfMeasurements(clip, oldNewMap)`, `cloneAllMeasurements(msrs)`,
  `cloneAllLabels(labels)`, `cloneAllTransLabels(labels)`, `deleteRepresentation(repname)`, `deleteAllRepresentations()`), `representations/useRepresentations` (the seven `set*Representation`),
  `transitions/transitionControls` (`setRepresentationsOpacity(trans_id, ...)`), `timeline/useTimeline` (`setFrameActions(moment, timer, currRepr)`, `onTimeChanged`, `onSelected`, `onMouseDown`,
  `onDrag`, `moveFrames(dir, type)`), `structure/useStructureHistory` (`redrawStage()`, `undo()`, `redo()`; the `redrawStageArg` module variable is gone). Call sites in `Controls.vue`,
  `DynamicRepresentation.vue`, `Timeline.vue`, `TrajectoryControls.vue`, `useTransitions.js`, `useRepresentations.js` and `MolstarViewport.vue` updated. The unused `typed`/`type` parameters
  of `cloneListOfMeasurements`/`cloneAllMeasurements` went with it (they only fed the NGL branch).
- `setComponentVisibility(state, stage)` calls (3, in `setFrameActions`) removed: NGL component visibility, a no-op under Molstar. `Main.vue`'s 7 `stage.value.handleResize()` calls removed (Molstar's own
  ResizeObserver on the canvas parent does the resizing).
- Deleted `src/modules/ngl/useStage.js` (the `import * as NGL from 'ngl'`, `createStage`, the `NOOP_STAGE` proxy, `distanceBasedSelection`, `waitForRender`) and `src/modules/ngl/useComponents.js`; the folder no
  longer exists. `npm uninstall ngl` removed the dependency from `package.json` and `package-lock.json` (`three` stays: `matrix`/`vector3`/`useCameraMigration` use it). The renderer bundle shrank from
  9.1 MB to 6.6 MB.
- Left on purpose: the Selection help link/tooltip in `DynamicRepresentation.vue` still points to NGL's selection-language page (user-facing text, to be decided); a few historical code comments still mention NGL;
  the commented-out NGL `saveRawFrame` block in `videos/useRecorder.js`; the `.bk` backup files.
**Verified**: `npx eslint --ext .js,.vue src/modules src/components src/views` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict`
all pass. **Not yet tested by the user.**

## 2026-10-09 (sixteenth entry): NGL removal, step 11 -- clean-up (comments and dead code); NGL removal is functionally complete

Step 10 committed as `9222ce5`. **Step 11** is code hygiene only, no behaviour change (the renderer bundle is byte-identical: same hash `index-CFfjr5CS.js`):
- Deleted the commented-out NGL `saveRawFrame` block (113 lines, `stage.makeImage`) and the commented `useStage` import/declaration from `videos/useRecorder.js`.
- Rewrote the comments that described code that no longer exists ("NGL branch below", "was 100% NGL-only", "mirrors the NGL propagateToClone"...) in `commonRepresentations.js`,
  `useTransitions.js`, `LabelsList.vue`, `useMeasurementEditor.js`, `structure/useLabels.js` and `useStructureHistory.js`. Remaining mentions of NGL in comments are historical rationale
  in the `molstar/*` modules and elsewhere (and the persisted atom-selector format, e.g. `"123:A.CA/0"`, which is inherited from NGL and still what project files store) and were left on purpose.
- Selection help (decided by the user: "for now a short tooltip will do the trick, later on we will create a new page on documentation explaining what can be done exactly"): in `DynamicRepresentation.vue`
  the "?" next to "Selection" no longer links to NGL's selection-language page; it is a plain tooltip for both modes, and the custom one lists the supported grammar (residue `10`, range `10-20`, chain `:A`,
  residues in a chain `10-20:A`, atom `10:A.C2`, comma-separated terms, leading `not`). The unused `.dynres-link` CSS rule was removed. **TODO (user): a documentation page explaining exactly what can be done.**
- NOT done: the untracked/ignored `src/modules/timeline/useTimeline.js.bk` and `useTimeline.OK.js.bk` backup files (the user's own, not deleted).
**Verified**: `npx eslint --ext .js,.vue src/modules src/components src/views` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` + `--verify --deep --strict` all pass.

## START HERE: current status (2026-10-09) -- supersedes the 2026-10-08 "START HERE" for navigation

**Phase:** the NGL removal (Phase 7i cutover) is FUNCTIONALLY COMPLETE and committed. Molstar is the only viewport
backend. What is left before merging is the user's intensive manual testing of the whole phase.

**Branch state:** work is on `molstar-migration` (92 commits ahead of `master`; `master` is 0 commits ahead, so the
merge is a fast-forward-able one). Last commit of the NGL removal: `7844a3a`. **Rollback tag `molstar-with-ngl` = `6d249a4`**
(the last commit that still had NGL, with the DevTools `window.__setMolstarBackend(false)` switch). Merge only when the user says so.

**Working agreement (unchanged, see the 2026-10-08 START HERE for the full text):** user reports symptoms (console, screenshots,
project files); diagnose from real code / Molstar source; fix; run `npx eslint --ext .js,.vue src/modules src/components src/views` ->
`npx electron-vite build` -> `npm run electron:build:mac` -> `codesign --sign - --force --deep dist_electron/mac-arm64/biomovies.app` ->
`codesign --verify --deep --strict ...`; no Playwright / no automated UI tests; append a dated section at the END of this file;
commit ONLY when the user says "commit" (never put apostrophes in a commit-message heredoc: macOS bash 3.2 breaks); use they/them for
people whose pronouns are unknown. The user tests by hand and, for the NGL removal, asked to be told after every step exactly what to test and why.

### What the NGL removal did (commits, oldest first; entries 6th-16th of 2026-10-09 above have the detail)
| Step | Commit | What |
|---|---|---|
| 2 | `937298e` | Main.vue mounts only `MolstarViewport.vue`; NGL `Viewport.vue` deleted (its global CSS moved into `MolstarViewport.vue`) |
| 3 | `6030ef4` | NGL branches of KFActions, Center, DynamicRepresentation dropped |
| (fixes) | `0f9c3dd` | "Show interactions": camera clipping, overlay lifecycle, fade (marked NOT FULLY TESTED, see below) |
| 4 | `159c4c8` | `ngl/mouseControls.js`, `ngl/mouseObserver.js` deleted |
| 5 | `47a371f` | `transitionControls.js` moved to `src/modules/transitions/`, NGL branch dropped |
| 6 | `7b66934` | `ngl/animationControls.js` deleted |
| 7 | `9c062ca` | `ngl/useTrajectories.js` and the dead NGL `loadFileToStage` deleted |
| 8 | `e639220` | NGL branches of `commonRepresentations.js` / `representations/useRepresentations.js` collapsed; `ngl/drawRepresentation.js` deleted; `setCurrentRepresentation(name)` |
| 9 | `388c681` | last `useMolstarBackend` branches (labels, measurements editor, tool buttons, history, timeline); NGL `useEntityRefs`, `structure/useMeasurements`, `molstar/devBackendFlag` deleted |
| 10 | `9222ce5` | the `stage` argument and the NOOP stage removed everywhere; `src/modules/ngl/` and the `ngl` npm dependency deleted (`three` stays) |
| 11 | `7844a3a` | dead code / stale comments cleaned; the NGL selection help link replaced by a tooltip |
Result: `grep -r "ngl" src` finds only historical comments and the persisted atom-selector format (`"123:A.CA/0"`, inherited from NGL and still what
project files store); renderer bundle 9.1 MB -> 6.6 MB; no DevTools backend switch any more.

### What the user's intensive testing should cover (everything here is committed but NOT yet re-tested end to end)
Run it in `npm run electron:serve` AND in the packaged `.app` (some bugs only showed packaged). Use the problem files: `distances.blink`,
`distances.blink2`, `membrane(s)`, `chungui-transition`, `transtions-fades`, `align`, an interactions project (`ints.biomovies`), a trajectory project.
- Open / close / reopen projects repeatedly (random zoom, missing `id_19`, stale registries, nothing left from the previous project).
- Timeline: click clips / keyframes / transitions, drag keyframes, move several frames at once, scrub, play, blank regions (everything hides).
- Representations: add / edit (selection incl. custom and distance-based, style, colour, opacity, radius, visibility) / delete / clone, on clips WITH transitions or fades.
- Clips and transitions: create, clone, associate a transition to a clip, fades in and out, transitions between different representation mixes (haze cases).
- Undo / redo, including holding and mashing Cmd+Z / Cmd+Shift+Z on the problem files (watch the console for "swept N untracked node(s)": a leak is visible there).
- Measurements and labels: create, edit, remove, clone with a clip/transition; label/measurement editing now only has the Molstar path.
- Tools: camera type, legend/tooltips, background, ambient occlusion, centre, align first/last keyframe, Show interactions.
- Layout: dividers (stage/timeline, stage/controls), View menu entries, status bar, fullscreen: the stage must refit (only Molstar's own resize observer does it now).
- Video / GIF / HD export, including a movie that starts with a fade in.
- Trajectory project with "Fit trajectory" on.

### Open items (carry forward; ON HOLD per the standing rule until the intensive testing says what is real)
- **"Show interactions" overlay does not fade** in transitions where the two sides differ ONLY in the switch (e.g. a clip with it on followed by a clone with it off). Committed, marked
  NOT FULLY TESTED. Diagnostic ready: `window.__debugTransitions = true` logs an `overlay` column. User will collect cases during testing.
- Missing `id_19` after reopen (unexplained); "Associate transition to clip" in the broken state; choppy playback over transitions (unverified); `history`/`storedRepresentations` aliasing watch point;
  `keepHaze` (`window.__setTransitionKeepHaze(true)`) needs a larger `dpoitIterations` and is UNTESTED; a high-opacity haze visibly dips during a transition (accepted).
- Free-running trajectory playback (without "Fit clip in timeline") is not supported under Molstar (`playOrPauseTrajectory` only warns once).
- Backlog / future: a tool to toggle the Molstar camera clipping / fog look (user idea); a documentation page explaining exactly what the custom selection box accepts (the tooltip lists the grammar for now:
  residue, range, chain, residues in a chain, atom, comma-separated terms, leading `not`); possible parity gap: after creating or cloning a clip the stage mouse gate may stay closed until its keyframe is clicked (the user's test said it works).
- Untouched on purpose: the user's own `src/modules/timeline/useTimeline.js.bk` and `useTimeline.OK.js.bk` (untracked/ignored backups that reference modules that no longer exist).

### After the testing
1. Fix whatever the testing finds (one fix, one entry, one commit, as before).
2. When the user says so: merge `molstar-migration` into `master` (it is 0 behind, so a fast-forward), keep the `molstar-with-ngl` tag as the way back.
3. Follow-ups after the merge: the documentation page above, and any of the backlog items.

### New pitfalls from the removal (add to the 2026-10-08 list)
- The `stage` argument no longer exists: Molstar modules get the plugin from `molstar/useStage`'s `getStage()`. Do not reintroduce a `stage` parameter on shared functions.
- There is no backend flag and no NOOP stage any more: an unguarded call on a missing object now throws instead of silently doing nothing, so a console error after this phase is a real signal.
- Stage resizing relies ONLY on Molstar's ResizeObserver on the canvas's parent (`#viewport`'s wrapper must be 100% x 100%): do not put sizing back on the canvas.
- When removing code with a script, slice by exact markers and re-read the diff (one slip while removing a commented block took live code with it; caught by the diff stat and restored from git before commit).

## 2026-10-13: keyboard shortcuts -- Close Project regression, Molstar's own shortcuts disabled, Cmd+Shift+Left/Right

Context: `molstar-migration` was fast-forward merged into `master` (`c106f6c`, local only, not pushed) after the NGL removal; this work is on `master`.

**1. Cmd+W (Close Project) shrank the window but kept showing the open project -- REGRESSION from NGL-removal step 2.** The main process (`background.js`, `is-saved-project`)
resizes the window and sends `project-close`; the only renderer handler for it lived in the NGL `Viewport.vue`, which step 2 deleted (the comment in `MolstarViewport.vue`'s
`onBeforeUnmount` even says so), so nothing navigated back to Home. Fix: `MolstarViewport.vue` registers `project-close` again (same behaviour as the old handler): removes every channel
listener registered while a project is open, `setLoading(true)` and `$router.push({ name: 'Home', params: { closing: true } })` (Home then resets settings/storage/history; Molstar's entity refs are
cleared by `onBeforeUnmount`). The old handler's `window.removeEventListener('mouseup'/'resize', ...)` belonged to NGL's viewport and has no Molstar counterpart.

**2. All Molstar keyboard shortcuts disabled** (`molstar/useStage.js`). Read from `node_modules/molstar`: (a) `PluginBehaviors.Camera.CameraControls` = I (spin), O (rock), T (reset view), G (illumination),
Shift+Space (fly mode) and `PluginBehaviors.State.SnapshotControls` = Ctrl+arrows (state snapshots): both removed from the plugin spec (same filter that already removes the native focus behaviors);
(b) the trackball's own keys (W/A/S/D/R/F move, Q/E roll, Shift+arrows pitch/yaw, Shift boost, Ctrl+Space pointer lock) are set to `Binding.Empty` through `plugin.canvas3d.setAttribs({ trackball: { bindings } })`
(bindings are attribs, not props). Why Ctrl+W zoomed and Shift+Left/Right rotated the structure: `Key('KeyW')` has no modifier restriction, so Molstar matches W with ANY modifiers; Shift+arrows is literally its
yaw/pitch binding, so it fired alongside this app's "previous/next frame" menu accelerator. Mouse bindings untouched.

**3. Cmd+Shift+Left/Right ("Move to Left/Right") did nothing.** Not reproduced; what the code shows: the menu item sends `shortcut` `move-left`/`move-right`, handled by `Timeline.vue`'s `pushFrames`, the same function the
toolbar buttons call, so the data path is fine. Suspected cause (UNCONFIRMED): on macOS, Cmd+arrow is a text-editing command that the web contents take before the menu accelerator (the Align items use an extra Alt for
what looks like the same reason, and Shift+arrows, without Cmd, work). Fix: on macOS the two menu items are display-only (`registerAccelerator: !settings.isMac`, `main-process/menu.js`) and `Timeline.vue` handles the keys itself
(document `keydown`: meta+shift+ArrowLeft/Right, ignoring inputs, `preventDefault`, then `pushFrames(-1/1)`), removed on unmount. Windows/Linux (Ctrl) keep the menu accelerator. NOTE `pushFrames` still needs two or more
selected keyframes (a clip selected counts); with fewer it does nothing, by design (same as the buttons, which are disabled then).
**Verified**: `npx eslint --ext .js,.vue src/components src/modules src/views main-process/menu.js` clean; `npx electron-vite build`, `npm run electron:build:mac`, `codesign --sign - --force --deep` +
`--verify --deep --strict` all pass. **Not yet tested by the user.**

## 2026-10-13 (second entry): undo/redo flashes every clip's representations for a fraction of a second

**Symptom (user):** Cmd+Z on a project with several representations shows, for a few milliseconds, what looks like all the representations at once. Purely visual.
**Cause (read from the code, not reproduced):** `loadAndDraw` (`useStructureHistory.js`) deletes everything and recreates every clip's/transition's representations, measurements and labels one by one, each created
VISIBLE (`props.visible` from storage); the only thing that hides the ones outside the current moment is the timeline's visibility sweep, which runs from the `setTime(ct + 1)` / `setTime(ct)` "dirty trick" at the very
end. Molstar renders every frame in between, so the user sees an empty stage that fills up with all clips piled on top of each other until the sweep lands.
**Fix:** `redrawToCurrent` hides the canvas (`#viewport div canvas`, `visibility: hidden`: only the stage background shows) for the whole undo/redo loop and shows it again in `finally`; `loadAndDraw` now awaits the dirty
trick (1 ms between the two `setTime` calls) and then the next frame Molstar actually draws (`waitForNextDraw`, same stale-frame skip and 500 ms give-up as `waitForMolstarRender`), so the canvas only reappears
once the correct visibility has been rendered. Consecutive undo presses stay hidden throughout (the loop is one run). A softer alternative (freezing the last frame with `canvas3d.pause(true)`) was rejected: pausing also stops
the commit/camera-reset tick the camera logic relies on. Project open (`redrawStage` from `MolstarViewport.vue`) is untouched: the loader covers it.
**Trade-off:** during a long undo the stage shows only the background instead of an empty-then-filling scene. **Not yet tested by the user.**

## 2026-10-13 (third entry): "remove" button stays disabled when a clip is selected again after moving a keyframe

**Symptom (user):** select a clip/transition with Ctrl+click -> the trash button is enabled; move one of its keyframes -> it disables (expected); Ctrl+click the clip again -> still disabled, until an empty part
of the timeline is clicked and the clip is selected again.
**What the code shows (not reproduced):** the button is `!remClip.status || !remEnabled` (`Timeline.vue`); `removeClip.status` is only ever set to true inside `onSelected` (`useTimeline.js`), i.e. only when the
timeline library emits its Selected event. Mouse-down on a keyframe makes `onSelected` run with one keyframe and set the status to false (that is the expected disable). On the next Ctrl+click on the clip,
`onMouseDown` calls `timeline.object.select(keyframes)`, which (animation-timeline-js `_selectInternal`) only emits Selected when a node's `selected` flag actually changes, and the app itself clears those flags
(`deselectAllKeyFrames`) on keyframe mouse-down, so the library's idea of what is selected and the app's can disagree. I could not prove which exact flag state makes the event not arrive (or arrive without
effect), so the fix does not depend on it.
**Fix:** in `onMouseDown`, right after the Ctrl+click on a clip/transition group selects its two keyframes, the remove state is set directly with the same rule `onSelected` uses (both keyframes belong to the same
clip/transition and more than one clip exists); the Ctrl+click on a caption group does the same for captions. `onSelected` is unchanged.
**Not yet tested by the user.** If it still stays disabled, the next step is a console log of `onSelected` calls and the `removeClip` property around the second Ctrl+click.

## 2026-10-13 (fourth entry): new feature -- remove several whole clips / transitions / captions at once

**Request (user):** with more than two keyframes selected (rectangle selection in the timeline), if the selection is made of WHOLE clips/transitions (both keyframes of each), "remove" removes all of them (e.g. two clips
and the transition between them). If any item has only one of its keyframes selected, the button stays disabled. "Select all keyframes" must leave it disabled (the timeline always keeps at least one clip).
**Implementation:**
- `useTimeline.js` `updateRemoveFromSelection(ids)`: groups the selected keyframe ids by owner (`getKeyframeInfo`); enabled only if every owner has both keyframes selected AND the number of selected clips is lower than
  `getNumberOfOnlyClips()` (transitions and captions do not count). It sets `removeClip` to `{ status, name, kind, items: [{ name, kind }, ...] }` (name/kind = the first item, so single-item consumers keep working).
  Called from `onSelected` when more than 2 keyframes are selected (inside the existing `clicking` gate, after the 2-keyframe logic, so it overrides the status those branches set), and from `selectAllKfs`
  (Timeline.vue) after `selectAllKeyframes()` -- that call emits the library's Selected event, but with `clicking` false, so `onSelected` ignores it and a previously-true status would have stayed.
  Selections of 1 or 2 keyframes are untouched.
- `Timeline.vue` `deleteClip`: with `items.length > 1` it removes transitions first (so removing their clips afterwards does not leave orphan transitions and warn about them), then clips, then captions, calling the existing
  `removeTransition`/`removeClip`/`removeCaption` unchanged except for a new optional `{ skipHistory }` parameter, and pushes ONE history entry (`item_type: 'selection'`, `action: 'remove'`) so a single Cmd+Z restores everything.
  It also clears `multipleKFs` / `multipleKFsPush` / `multipleKFsPushC` (they would otherwise point at removed keyframes) and redraws the timeline.
- Single-item removal is untouched (same code path, history entry as before).
**Not yet tested by the user.** Cases to try: 2 clips + the transition between (enabled, removes all three, one undo restores them); 2 clips with one keyframe of one of them unselected (disabled); all keyframes via
rectangle and via "Select all keyframes" (disabled); a clip + a caption selected together; only transitions; remove then Cmd+Z / Cmd+Shift+Z.

## 2026-10-13 (fifth entry): new feature -- multiple selection with Shift+click and dragging a multiple selection with the mouse

**Request (user):** be able to select more than one keyframe / clip / transition, and, with several selected, drag them on the timeline with the mouse like a single one (the "move selected keyframes left/right"
buttons exist only because that was not possible).
**What the library already does (read from `animation-timeline-js`):** the rectangle selection selects many; `_moveElements` moves every dragged element by ONE offset, clamped by each keyframe's own `min`/`max`
(so a joint drag is natively supported); `select(nodes, 'normal'|'append'|'revert')`; `Selected` is emitted only when a keyframe's `selected` flag changes; `DragFinished` fires on mouse-up after a real drag; there is no mouse-up event.
**Why it was impossible in the app:** (1) `onMouseDown` on a keyframe called `deselectAllKeyFrames()` first, so pressing on one selected keyframe cleared the rest; a press on a clip bar only drags that clip (the library builds a group
drag from the pressed group's own keyframes); (2) the bounds the app keeps (`recalculateMaxMinKF`: each keyframe's `min`/`max` are its neighbours' positions) would block a joint move anyway (a clip's end could never pass the OLD
start of the next clip when both move); (3) `onDrag` only handled `obj.elements[0]` / one clip's two keyframes.
**Implementation (`useTimeline.js`, `Timeline.vue`):**
- **Shift+click** on a keyframe or on a clip/transition/caption bar adds it to the selection, or removes it if it is already fully selected (`select(kfs, 'append'|'revert')`, then `preventDefault()` so the library does neither its
  own selection nor a drag). Ctrl+click (select just this clip) and the rectangle selection are unchanged.
- **Press (no modifier) on an item that belongs to a multiple selection** and drag: `handleMultiSelectionMouseDown` starts a "multiple drag" when more than the pressed item is selected (a clip selected on its own, whose own
  keyframe is pressed, keeps the old behaviour: resizing it by moving one keyframe). For a press on a bar, the group's `keyframes` handed to the library is replaced by the whole selection.
  `liftBoundsOfSelection` rewrites `min`/`max` of the selected keyframes so a bound that faces another SELECTED keyframe is lifted (0 / `MAX_SAFE_INTEGER`) and the ones facing keyframes that stay are recomputed with the same
  distances `recalculateMaxMinKF` uses (2 steps inside an item, 1 step between items).
- **`onDrag` multiple path:** every moved keyframe is written to storage (`setKeyframeValue` / `setKeyframeValueC`, captions by `getKeyframeInfo(...).parentKind`), ordered from the far end towards the direction of the move so one never
  lands on the old position of another (`editMapKeyframes` overwrites on collision); frame actions and the (debounced) history entry as in the single drag.
- **End of the drag:** `finishMultiDrag` (from `onDragFinished`, or a window `mouseup` + `setTimeout(0)` when the press was only a click and no drag happened; also at the start of every mouse-down) restores every keyframe's own bounds with
  `recalculateAllMaxMin()` and refreshes the position snapshots in `multipleKFs*`. Idempotent.
- The "move selected keyframes left/right" buttons/shortcuts are untouched.
**Not yet tested by the user.** Cases: Shift+click two clips (and a transition) then drag one of them (all move; stop when the first/last hits a clip that stays or time 0); Shift+click toggles off; rectangle-select then drag;
drag a selection that includes only some keyframes of a clip (that clip is resized); single clip drag / single keyframe drag / Ctrl+click select-and-remove unchanged; captions; Cmd+Z after a multiple drag; remove after a multiple selection.

## 2026-10-13 (sixth entry): moving a non-contiguous selection with the buttons corrupted the timeline; multiple drag broke afterwards

**Report (user, `weird.png`, `weird2.png`, console error):** two clips selected with the transition between them LEFT OUT; "move selected keyframes to the right" made clip 1's end overlap the transition (and, moving
further, clip 2 drifted away leaving a gap); at the first frame "left" correctly did nothing but after moving everything right, "left" failed too (`weird2.png`). Afterwards dragging was limited to where the buttons had left things,
the keyframes jumped back on mouse-up, and `finishMultiDrag` threw `Cannot set properties of undefined (setting 'max')` in `recalculateMaxMinKF` (also seen after a few Cmd+Z).
**Root cause (read from the code):** this was a PRE-EXISTING bug of `moveFrames` (the buttons/shortcuts), not of the new drag: it only checked the FIRST selected keyframe's `min` and the LAST one's `max`, never an interior one
sitting next to an unselected keyframe. Clip 1's end therefore moved onto the transition's start; `editMapKeyframes` has a collision hack (a keyframe landing on an occupied time pushes the occupant to `t + diff` in
`mappedKeyframes` only, without touching its stored value), so the mapping went out of step with storage and the timeline model; every later recalculation of the limits then looked neighbours up in a map that no longer matched
(`mappedKeyframes[prev_time]` undefined -> the TypeError), and the stale limits made drags stop short and snap back. The multiple drag only exposed it.
**Fix:**
- `moveFrames` now checks EVERY selected keyframe against its neighbour in the direction of the move unless that neighbour moves too (same minimum distances `recalculateMaxMinKF` uses: 2 steps inside an item, 1 between
  items; and time 0), refuses the whole move if any cannot, moves them from the far end towards the direction of the move (so the collision hack is never triggered), then recalculates the limits around all of them.
  Moving clips away from an unselected transition (opening a gap) is still allowed, as before.
- `recalculateMaxMinKF` / `recalculateMaxMinKFC` (`structureStorage.js`, now one generic implementation): the keyframe is located by id in the map instead of by `time`, neighbours that do not exist are skipped, and a
  missing model keyframe is ignored, so a momentarily inconsistent mapping can no longer throw.
- `finishMultiDrag` catches and logs a failure of `recalculateAllMaxMin` (so the drag state always resets); `liftBoundsOfSelection` also lifts the `max` of the last keyframe of the timeline (no neighbour can stop it).
**A project that was already corrupted by the old buttons is not repaired by this** (the timeline model, storage and the mapping disagree in the saved/undo state): reopen the file from before, or undo back past the bad moves.
**Not yet tested by the user.** Repeat: select two clips without the transition between them and push right/left with the buttons and shortcuts (they must stop before touching the transition; the far side can drift away),
then drag the same selection with the mouse.

## 2026-10-13 (seventh entry): preview (low-res) recording -- wrong first and last frames on a project with fade in / fade out

**Report (user, `chungui-transition.biomovies` + `video.mp4`):** in a recorded preview of a project with a fade in at the start and a fade out at the end, the first and last frames are wrong.
**Looking at the video (the session cannot view video, but ffmpeg from the `biomovies` conda env's `imageio-ffmpeg` extracts frames to PNG, which it can):** 99 frames, 3.96 s, 1920x1080. Timeline of the project: fade in 0-400, clip 440-1440, transition
1480-2240, clip 2280-3360, fade out 3400-3800 (ms). Frame 0 shows the FULL scene of the last clip (a leftover of whatever was on screen before the playback began), and frame 1 already starts the fade in from an empty stage; the last frames
are a half-faded ghost (the thin representations still ~30% opaque) that never reaches the blank the fade out should end on.
**Cause (read from the code):** `background.js` `start-record-low` sent `start-record-low` (the viewport awaits `getUserMedia` for the desktop capture and then `MediaRecorder.start()`) and, immediately after, `start-play-timeline`
(reset to time 0 and tick), with nothing ordering them: when the capture began the stage was not yet at the first frame (so the first captured frame was the old state), and the capture/encoding pipeline is not deterministic in how it
delivers the last frames. Schedule-wise the final keyframe of a fade out is fully transparent (checked: `setFrameActions` 'kf' case -> `{ init: 0, end: 1 }`), and the existing safeguards (clamp to the last keyframe, hold the final frame 200 ms before
stopping) were evidently not enough here.
**Fix:** the start is now a handshake, each step waiting for the renderer (with timeouts so a failing step cannot hang the recording): (1) `prepare-play-timeline` -> `Timeline.vue` goes to time 0, waits for Molstar to draw it and 300 ms to
settle, then sends `timeline-ready`; (2) `start-record-low` -> the viewport starts the `MediaRecorder` and sends `recorder-started`; (3) only then `start-play-timeline`. So the first captured frame is the first frame of the movie (blank for a fade in).
Also the hold of the final frame before stopping the recorder goes from `max(5 steps, 200 ms)` to `max(10 steps, 500 ms)`. The same path is used by the GIF export (same `start-record-low`).
**Not yet tested by the user.** If the last frames still show a ghost after this, the extra hold is not the issue and the next step is to compare the timeline's last tick with the captured frames (e.g. `window.__debugTransitions = true`).
Note for the next time: frames of a video can be extracted with `.../miniconda3/envs/biomovies/lib/python3.11/site-packages/imageio_ffmpeg/binaries/ffmpeg-macos-x86_64-v7.1 -i video.mp4 -vf "select='lt(n,12)',scale=400:-1,tile=4x3" -frames:v 1 first.png`.

## 2026-10-13 (eighth entry): preview recording quality dropped after the first/last-frame fix (v4.mp4 vs video.mp4)

**Report (user):** with the previous fix the first/last frames are right but the video is "significantly worse". Compared `video.mp4` (old flow) with `v4.mp4` (new flow), both 1920x1080/25 fps h264 (extracted with the conda `biomovies` env's
`imageio-ffmpeg`, then measured with numpy/PIL).
**What the frames show:** same size, but `v4` is soft everywhere: Laplacian variance 1500-1800 (video) vs 30-80 (v4); a downscale/upscale test says v4 carries almost no detail above ~50% of the frame size (PSNR of a 0.5x round trip 48 dB vs 37 dB).
Decisive detail: the static DevTools text region on the right of the capture has a per-frame sharpness of 14400 in every frame of `video.mp4` and 286 in EVERY frame of `v4.mp4` (pixel-identical frame to frame): the blur is already in the FIRST frame and
never improves, because a static region costs nothing in the following P-frames. The container output is the same either way (the app only copies the MediaRecorder stream and re-encodes it with libx264, `crf` default), so the quality is set by the
capture/encode of the first (key) frame.
**Cause (inference, consistent with all of it, not proven):** the old flow started recording on a detailed frame (the full scene left on screen) by accident; the new flow starts on the blank first frame of a fade in, and the encoder's first key frame
of a near-empty picture is coarse and then frozen for everything static in the capture. Projects that do NOT open on a fade in start on a detailed frame in both flows and are unaffected.
**Fix (only for movies that open on a fade in; `startsWithFadeIn`, moved from `MolstarViewport.vue` to `useTimeline.js` and shared):** `prepare-play-timeline` goes to the end keyframe of the fade in (first fully visible moment, detailed) instead of 0 and
settles; the recorder starts there; after 500 ms (so the encoder takes the detailed key frame) `rewind-play-timeline` goes back to time 0, waits for Molstar to draw it and stamps `recordingMarks.jumped`, then holds 450 ms before playing; `recordingMarks.start` is stamped
when `MediaRecorder.start()` is called. `handleStop` (`videos/useRecorder.js`) cuts `(jumped - start) + 0.2 s` off the START of the output with `-ss` (low-res and GIF, all four ffmpeg commands), so the lead-in does not appear and ~0.25 s of the blank first frame
remain before the fade in begins. Other projects keep the previous flow (prepare at 0, record, play). The 500 ms final hold is kept.
**Not yet tested by the user -- and the cut is a timing estimate:** check (a) the quality of a fade-in project is back to `video.mp4`'s, (b) the first frame is blank (if a detailed frame survives, the 0.2 s margin is too small for the capture latency; if the fade in starts
late, it is too large), (c) other projects/GIF unchanged. If the quality is still soft, the blur is not about the first frame and the next suspect is the capture itself (resolution of the captured window), to be checked with the same per-frame measurements.

## 2026-10-13 (ninth entry): preview recording quality -- the still lead-in is needed for EVERY recording, not only fade-in movies

**Data (user, same project unless noted; measured with the conda `biomovies` env's `imageio-ffmpeg` + numpy: sharpness (Laplacian variance) of the static DevTools text region and of the stage):**
`video.mp4` (old flow) text 14400 / stage 358; `v4.mp4` (flow of the 7th entry, fade-in movie, no still lead-in) 286 / 38; `v5.mp4` (8th entry: pre-roll on the end of the fade in, 500 ms still, rewind, trim) 4385 / 348 -- sharp, first 8 frames blank,
last frames blank; `v20.mp4`/`v21.mp4` (same project WITHOUT the fades, so no pre-roll) 284-295 / 41 -- blurry again; `v22.mp4` (same as v20/v21 with DevTools closed, so far less on screen) stage 391 -- sharp.
**What this says:** it is not about the first frame being blank (v20/v21 start on a detailed frame and are blurry). The pattern is: when the playback starts right after the recorder, the static parts of the capture (all text, and the structure while it does not move) keep
the very coarse sharpness of the encoder's first frame for the whole video (v4/v20/v21: the text region is pixel-identical and equally blurred from frame 0 to the end); when the picture stays still for a while after the recorder starts (v5: ~0.6 s still, then trimmed)
the static detail gets refined and the video is sharp (the old flow was also sharp, probably because the recorder started while the screen was still changing/settling); with much less on screen (v22) the encoder copes without the still lead-in. A mechanism
(rate control refining a still picture over its first frames) is the best explanation I have; it is consistent with all six videos but not proven.
**Fix:** the still lead-in of the 8th entry is now applied to every recording, not only to movies that open on a fade in: `prepare-play-timeline` (Timeline.vue) always goes to the first detailed frame (time 0, or the end of the fade in when the movie opens on one),
the recorder starts there, 500 ms later `rewind-play-timeline` goes to the real first frame (time 0; a no-op visually when it was already there) and holds 450 ms, then the playback starts; the lead-in is always cut off the output (`-ss (jumped - start) + 0.2 s`, low-res and GIF).
Costs: opening the recorder takes ~1.3 s longer before playback begins; the output keeps ~0.25 s of the still first frame before the motion.
**Not yet tested by the user.** Check the quality of a project WITHOUT fades with DevTools open (v20/v21 conditions) and one with fades (v5 conditions: must stay as good, first/last frames blank), plus a GIF.

## 2026-10-13 (tenth entry): templates -- the camera of a template opened with another structure (or even the original one) was wrong

**Report (user, `project.png`, `2ci2.png`, `1aki.png`, `1kx5.png`):** the template made from `chungui-transition.biomovies`, opened at the same frame with other structures, and with the original 2ci2, does not reproduce the project's camera (the structure is small and off to a
corner, or half out of the stage); everything else in the template looks right.
**Cause 1 (the original structure not mapping to itself):** the template's keyframes are matrices (translation = camera target = minus the centre, scale = camera distance). Measured on the file: `settings.initOrientation` (the framing a new project of this structure started from) has scale 68.15, the first
keyframe (a close-up) 7.99 and the others 68.15 / 38.43, all with the same translation. A first attempt measured the "default framing" of the new structure after drawing ALL the template's representations; spacefills/surfaces enlarge the bounding sphere, so the default distance was different even for 2ci2.
**Cause 2 (the NGL algorithm does not suit a close-up):** it replaced every translation and ADDED (new default scale - old default scale) to every keyframe's scale; a close-up of scale 8 with a default of 68 goes negative as soon as the new default is smaller than ~60 (and loses the close-up when it is bigger).
**Fix (`MolstarViewport.vue`, `fitTemplateOrientations`, now run BEFORE `redrawStage`):** the new structure's default framing is measured the way `settings.initOrientation` was created: a temporary whole-structure ball+stick (same as `createBootstrapRepresentation`) is drawn, the camera reset and read (`snapshotToMatrix(getCameraSnapshot)`), and the temporary
representation removed. Then every keyframe keeps its rotation; its scale is multiplied by ratio = new default distance / template default distance (`initOrientation`'s scale), and its translation becomes the new target plus the keyframe's own offset from the old target (a pan) scaled by the same ratio. With the original
structure the ratio is 1 and the offset 0: the template looks exactly like the project. `settings.initOrientation` is replaced by the new framing. If the framing cannot be measured it warns and keeps the template's orientations.
**Limit:** the ratio is only exact when the template's `initOrientation` was measured by the same procedure, i.e. a template made by this (Molstar) version. A template exported from a project created under NGL carries NGL's default distance, so the zoom of such a template comes out off by the constant between the two programs' framings (relative zooms between keyframes are kept).
**Not yet tested by the user.** Open `template.tbiomovies` with 2ci2 (must match `project.png` at the same frame), with 1aki and 1kx5 (centred, same relative zoom/rotations), then re-export a template from one of them and reopen it.

## 2026-10-15: lint -- the three no-useless-escape errors in `main-process/fs-module.js`

**Cause:** `createArrayOfImages` built its filter with `new RegExp('new\-image\-[0-9]+\.png', 'g')`. Inside a string literal `\-` and `\.` are just `-` and `.`, so the regex really was `new-image-[0-9]+.png`, with the dot matching any character (harmless in practice: the folder only holds the frames written by `useRecorder.js` as `new-image-${frame}.png`).
**Fix:** a regex literal, anchored and with the dot escaped: `/^new-image-[0-9]+\.png$/`, applied with `regex.test(item)` (no `g` flag, which would make `test` stateful through `lastIndex`). `npx eslint src main-process` is now clean (exit 0).
**Version:** PATCH (no project-file change).

## 2026-10-15 (second entry): timeline -- "Associate transition to clip" turned a transition into a fade; "Align last/first keyframe" ignored fades

**Report 1 (user, `~/Downloads/timeline.png`):** selecting a clip keyframe and the transition keyframe next to it and pressing "Associate transition to clip" left the transition keyframes drawn as fade ramps instead of transition tips.
**Cause:** not only visual. `reassociateClipTrans` (structureStorage.js) linked the transition to the clip (`transition[init|end] = clip`, `clip.trans_out|in = transition`) and THEN, when the transition already had a clip on that side, unlinked that one with `cleanClipStorage`, which also empties `transition.init/end` when it holds that clip.
Re-associating the clip that was already there (the usual way to rebuild the transition's copies after editing the clip) therefore ended with `init/end = null` (a fade for the glyphs and for the rest of the app) and the clip's `trans_out/in = null`.
**Fix:** the old clip is unlinked first, then the new one linked. Also in the same path:
- `associateClipTrans` (useRepresentations.js) now refuses (toast) pairs that do not face each other (transition start + clip start, or transition end + clip end): they linked the clip on one side of the transition and the transition on the other side of the clip, and copied the orientation to the wrong keyframe.
- It refuses a clip that already has ANOTHER transition/fade on that side (that one kept pointing to the clip while the clip pointed to the new one), and the same clip on both sides of a transition.
- The orientation copied onto the transition keyframe is also written to the timeline model (`setTimelineKeyframeOrientation`), not only to storage.
- Associating a clip to the outer end of a fade turns its keyframe (small circle, 8 px) into a transition keyframe (30 px rect, as `storeNewTransition` makes them), so it is as easy to click as the other one.
Projects saved with the bug carry a transition that is now really a fade on that side; re-associating the clip repairs it.

**Report 2 (user):** "Align last/first keyframe of the selection..." should work with fades when the selection includes the fade's keyframes and the clip keyframe next to them (e.g. align the first frame of a fade in with the first frame of its clip). Not when only the fade is selected.
**Cause:** `onSelected` (useTimeline.js) kept only clip keyframes in `multipleKFs`, so the buttons were disabled. Letting transition keyframes in as they were would not work either: the inner end of a fade (and both ends of a transition) sits at the same time as its clip keyframe and mirrors it (`setKeyframeOrientation` on a clip keyframe also writes it), so the ties made the source/destination arbitrary and an aligned transition keyframe fell out of sync with its clip.
**Fix:** new `getAlignableKeyframes(kfs)` (structureStorage.js), used by `onSelected` and by "Select all keyframes": a transition keyframe next to a clip stands for that clip's keyframe, the outer end of a fade stands for itself, duplicates are dropped; it returns `[]` (buttons disabled) when no clip keyframe is selected. Selecting the fade in (both keyframes) plus the clip's first keyframe now gives [fade start, clip start]: "Align first keyframe with the last one" copies the clip's orientation to the fade's start; "Align last with the first" copies the fade's start to the clip's first keyframe (and the fade's inner keyframe follows).
**Version:** PATCH (no project-file change; the keyframe style written for an associated fade end is the one transitions already have).
**Not yet tested by the user.** Check: re-associate a clip to its own transition (tips stay, the transition still plays between both clips, save/reopen); turn a fade into a transition by associating the clip before/after it; the three refusals; Align with fade in + clip start, fade out + clip end, both directions, and with Select all.

## 2026-10-15 (third entry): "fit clip to trajectory" grew a clip over the fade out attached to it

**Report (user, `timeline1.png` / `timeline2.png`, `mdposit.biomovies` only):** selecting the last keyframe of clip 2 (whose trajectory, 200 frames with "fit", needs ~4.46 s while the clip lasts 3.56 s) extended the clip to ~9.3 s, over the fade out right after it
(8.44-8.84 s), instead of warning "Not enough space".
**Cause:** `fitToTimeline` (useTimeline.js, called by TrajectoryControls.vue whenever the fit applies) limited the new end with `getNextTimelineGapSingle(kf2, kf2 - new_duration)`, whose `next_val` is 0 both for "last keyframe of the timeline" and
for "no gap after this keyframe" (`hasGap` false). It read 0 as "last keyframe, no limit": a clip followed by a fade out with no gap (40 ms) grew over it. Other projects: their clips either fit or had a gap after them.
**Fix:** the limit is now one step before the next keyframe of the timeline (whatever it belongs to), none when there is no next keyframe: `new_kf2_val = min(ideal, next - step)`. The existing "Not enough space" warning fires when it is
shorter than the trajectory needs.
**Version:** PATCH. **Not yet tested by the user.**

## 2026-10-16: a keyframe dragged alone kept its old time in mappedKeyframes (empty stage, representation panel errors)

**Report (user, `sars-cov.biomovies`, a movie made from scratch):** the first keyframe of a clip showed nothing on the stage (the other moments of the clip did); console `undefined` at useTimeline.js:832 (`getKeyframe()`); changing a representation's style there threw `Cannot read properties of undefined (reading 'parentId')` in `checkIfTimerInClip`. After save/reopen: the same, plus wrong representations listed in the panel.
**Cause:** in the file, `kf_id_13_1` is at 14680 in the timeline model and storedRepresentations but at 14120 in `mappedKeyframes` (also `kf_id_9_2`: 13560 vs 13600), so at 14680 `checkTimer` found no keyframe. The single keyframe drag in `onDrag` (useTimeline.js) saved the move with `setKeyframeValue(currKF.value, ...)`: when `currKF` was still another keyframe, the dragged one moved in the timeline and, in a project built in the same session, also in storage (the timeline rows hold the stored keyframe objects themselves, `pushKeyframesToRow(getRowKeyframes(...))`), but its `mappedKeyframes` entry stayed at the old time.
**Fix:** `onDrag` uses the dragged keyframe's id. `setStructureStorage` (load, undo/redo) calls the new `repairKeyframeMaps` (structureStorage.js): stored keyframe times follow the timeline model and `mappedKeyframes` / `mappedFrames` are rebuilt when they do not match (console warning), which repairs files saved with the bug. `editMapKeyframes` removes every entry of the keyframe; `checkIfTimerInClip` returns false for an unknown keyframe.
**Version:** PATCH (no project-file change).

## 2026-10-16 (second entry): one wrong trajectory frame when entering a clip (playback and HD videos)

**Report (user, `sars-cov.biomovies`, `sars-cov.mp4` / `sars-cov2.mp4`, `01-03.png`):** between a static clip (`id_3`, trajectory off, ends at 5440) and a trajectory clip (`id_6`, fit 1-199, starts at 5480), playback sometimes showed the last trajectory frame for one frame before the first one; both HD renders did it every time, also after reopening the file.
**Cause:** every clip has its own model (round 7, "own frame per clip"). At the clip's first keyframe its representations are shown at once while the seek to its first frame (frameFit -> setOwnerFrame -> useTrajectories.js setFrame) is asynchronous, so the first rendered frame showed whatever the model still held: its last frame after the clip had played, or the frame under the cursor when its chain was created on opening (ownerFrame used the cursor time inside the clip, the start otherwise).
**Fix:** `syncIdleClipFrames` (useTimeline.js, from `setFrameActions`): whenever the cursor moves to another item, every other clip's own model is moved to the frame it will show when entered; `ownerFrame` for a clip outside the cursor now gives its nearest end (first frame before it, last frame after it). Seeks to the frame a model already shows are no-ops.
**Version:** PATCH (no project-file change). **Not yet tested by the user.**

## 2026-10-19: new session -- enhancements roadmap item 10 (export pipeline), phase 0 spike

**Context:** 0.6.1 released (`bf508b3`), roadmap updated (`70a6336`). This session starts item 10 of `docs/plans/enhancements-roadmap.md` (Preview, GIF and HD on one pipeline, no screen recording, no PNG files), on branch
`feature/export-pipeline` from `master`. Item 10's own Log section in the roadmap has the decisions and measurements; this entry is the session marker and the test list.
**Done:** phase 0 spike, `src/modules/videos/exportSpike.js` (DevTools: `__exportCodecs()`, `__exportSpike(opts)`, `__exportSpikeCancel()`); `seeksIdle()` exported by `molstar/useTrajectories.js`; `export-save-downloads`
(background.js, writes to Downloads); dependencies `mediabunny@1.61.3` (replaces the deprecated mp4-muxer/webm-muxer of the plan) and `gifenc@1.0.3`. Nothing of the current Preview/GIF/HD path was changed.
**Checks:** eslint clean, electron-vite build, electron:build:mac, codesign + verify OK. The encoder side was measured with a standalone Electron 43 script (H.264 hardware up to 4K; 1080p ~57 fps, 4K ~34 fps encode-only).
**To test (user), in `npm run electron:serve` or the packaged app (Debugging > Toggle Developer Tools, Console):**
1. `await __exportCodecs()` -- paste the table.
2. On a normal project: `await __exportSpike()` (1080p, 25 fps) -- open the MP4 from Downloads, compare with an HD video of the same project made the old way: framing, captions, logo, first frame of a fade in, transitions, sharpness; paste the console result (ms per step).
3. Same project at 4K: `await __exportSpike({ width: 3840, height: 2160 })`, and with ambient occlusion on; then `aa: 0` and `aa: 3` to see the cost/benefit of antialiasing.
4. A trajectory project (`mdposit.biomovies` / `sars-cov.biomovies`): `await __exportSpike({ fps: 25 })` -- every frame must be right (no wrong frame on entering a clip: settle waits for the seeks).
5. GIF: `await __exportSpike({ format: 'gif', width: 800, height: 450, fps: 12.5 })`.
6. Readback comparison: `await __exportSpike({ readback: 'molstar', save: false })` vs the default (Mol*'s own getImageData vs reading into one reused buffer).
After the spike the stage should be back on the time it was on and react normally (the render loop is restarted).
**Version:** nothing shipped yet; item 10 = 0.7.0.

### 2026-10-19 (round 2): spike results; black/white videos after opening another project fixed
**User's results:** codec table as measured here (H.264 High 5.1 hardware up to 4K). blink-structure: 1080p 12 s for 94 frames, 4K 52.5 s (aa 2), 15.8 s (aa 0), 101 s (aa 3), no visible difference between aa levels; GIF 800x450 at 12.5 fps in 2.4 s, very good;
sars-cov 4K aa 0, 588 frames in 97 s, very good after a fresh start. Full table in the roadmap's item-10 log.
**Bug:** sars-cov after blink-structure (and blink-structure after sars-cov) gave black/white videos with only the captions and the logo. Cause: the spike cached Mol*'s image pass in a module variable, but every project gets a new plugin and
WebGL context; the pass of the previous (disposed) one rendered nothing usable. Fix (`exportSpike.js`): one pass per canvas (`WeakMap` on `plugin.canvas3d`). Also: default `aa: 0` (the stage's SMAA post-processing already antialiases), and
the result line prints the ms per step directly.
**Not a bug:** the stage does not follow the cursor during the export (render loop stopped on purpose; frames are drawn offscreen). The OpenH264 warnings come from `__exportCodecs()`'s software probes.
**Checks:** eslint, build, package, codesign OK. **To test:** blink-structure then sars-cov then blink-structure again in the same session (`await __exportSpike()` and the 4K one), and paste one result line (settle/render/composite/encode ms).

### 2026-10-19 (round 3): per-step times; framing independent of the stage's shape
**User's results (aa 0, 1080p):** blink-structure ~24 frames/s (settle 6-10 ms, render 33 ms per frame); sars-cov (trajectory) 5.8 frames/s, settle 147 ms (Molstar recomputing representations per trajectory frame), render 25.5 ms. Blink -> sars-cov -> blink
in one session: all right.
**Question (user):** the video's top and bottom were cut when the stage was narrower than 16:9 (DevTools open at 1/3 of the window). The spike used cover-fit (the old HD/letterboxing rule). Added `framing: 'height'` (new default): render
directly at the output size; Mol*'s camera keeps the vertical field of view, so the video shows the stage's height whatever the window, only the sides vary. Details in the roadmap's item-10 log. `framing: 'cover'` = previous behaviour.
**Checks:** eslint, build, package, codesign OK. **To test:** the same project with DevTools at 1/3 and at 1/5 of the window -> the two videos must be identical in framing (`await __exportSpike()`), and `framing: 'cover'` at 1/3 reproduces the cut.
**User (round 3 test):** "both videos with different stage aspect ratio look the same" -- `framing: 'height'` confirmed. Phase 0 committed; next: phase 1 (useExport), phase 2 (in-stage export window), and the letterboxing tool replaced by side mattes shown only when the stage is wider than the video.

### 2026-10-19 (round 4): phases 1-2 of item 10 -- export window in the editor, side mattes
Phase 0 committed (`2c7e6f9`). Built: `src/modules/videos/useExport.js` (the spike as a module), `ModalExport.vue` (settings -> rendering with live preview and Cancel -> result with player and Save…), Create Video menu entries opening it
(old recorder moved to Create Video > Old Recorder (until 0.7.0)), menus disabled while rendering (`export-busy`), save dialog (`export-save`), side mattes instead of top/bottom letterboxing (captions follow them via
`--video-side-matte`). Details in the roadmap's item-10 log. **Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
1. Create Video > New Movie / New Preview / New GIF: presets, tabs, sizes offered (4K should be there on this Mac), frame count/duration line.
2. Create a movie (blink-structure, sars-cov): live preview, progress, time left; the menus are greyed out while it renders (try ⌘Z, ⌘W, space/arrows); Cancel stops and leaves the stage on the time it was on and usable.
3. Result: plays in the window; Save… (default name = project's), Show in folder; Close / New export without saving asks first; Escape closes (not while rendering).
4. A GIF at 12.5 and 5 fps.
5. Tools > video frame button with a stage wider than 16:9 (drag the representations divider / timeline divider): dark sides "Not in the video", captions at left/right positions move inside; export and compare: what is between the mattes = the video.
   With a stage narrower than 16:9: toast, no mattes.
6. Close the project with the export window open (settings or result state), open another project, open the export window again: it opens once and works.
7. Old Recorder entries still work (for comparison).
**User (round 4 test): everything works.** Request: ask before quitting during the rendering. Done in `background.js` (`confirmCloseDuringExport`, main window `close` handler; Keep making it / Stop and quit) + `export-cancel` in
`useExport.js`; details in the roadmap's item-10 log. **Checks:** eslint, build, package, codesign OK. **To test:** during a render, Cmd+Q -> Keep making it (render goes on, app stays; a later window close must not quit the
app) / Stop and quit (render stops, then the usual save question, then the app quits); same with the window's close button (Stop and close); Cmd+Q twice -> one question.

### 2026-10-19 (round 5): phase 3 of item 10 -- old recorder and ffmpeg removed
Phases 1-2 and the quit confirmation committed on the user's "commit" (`e4d5c80`). Removed the screen-capture/PNG+ffmpeg recorder end to end (renderer, main process, ffmpeg.wasm, SharedArrayBuffer switch, COOP/COEP dev
headers); PNG frames kept as a pipeline output reachable from DevTools (`__exportPngFrames`). Full list in the roadmap's item-10 log. App 530 -> 474 MB. **Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:** Create Video has only New Preview / New Movie / New GIF and they work as before; open/close projects, play, scrub, undo, the Tools strip, legend and rotations (their `full-screen` handlers are gone) behave as before;
`await __exportPngFrames({ size: '1080p' })` in DevTools -> choose a folder -> frame-00001.png... with captions and logo; a trajectory project still exports right.
**User (round 5 test): "it's fine"** (trajectory project export checked). Phase 3 committed; next: the Linux/Windows codec checks of item 10.

### 2026-10-19 (round 6): item 10 Linux check in Docker
Phase 3 committed (`3d2d059`). Linux arm64 container (no GPU), Electron 43: MP4 export works at all four sizes with software H.264 (OpenH264; 1080p 76 frames/s, 4K 21 frames/s encode-only), GIF fine; WebGL2 only through SwiftShader
with `--enable-unsafe-swiftshader` (a Mol* matter on GPU-less Linux, not added). User noticed the first run showed no logs: `xvfb-run` was hung waiting for Xvfb; fixed by starting Xvfb directly. Details in the roadmap's item-10 log.
Next: x86_64 Linux and Windows via GitHub Actions -- waiting for the user's decision (it needs a push).

### 2026-10-19 (round 7): item 10 encoder check on GitHub Actions (Linux x86_64, Windows); workflows moved off the self-hosted runner
`scripts/export-codecs/` + `.github/workflows/export-codecs.yaml` (ubuntu-latest, windows-latest; runs on push to this branch); the four existing workflows now run on GitHub's runners with current action versions (triggers unchanged:
manual). Branch pushed to GitHub to run it. Details in the roadmap's item-10 log. **Results: to be read by the user on GitHub (private repo).**
**CI results (user downloaded the artifacts):** Linux x64 and Windows x64 runners both: H.264 software at all four sizes (export picks avc everywhere), HEVC none, VP9/AV1 software; encode 1080p 33-42 frames/s, 4K 8-10 frames/s; GIF 45-50
frames/s; WebGL2 only via SwiftShader (no GPU). Table in the roadmap's item-10 log. **Item 10 merged into `master`** (fast-forward) on the user's request; real Windows/Linux machines to be checked afterwards; 0.7.0 release after that.

## 2026-10-19 (second entry): timeline polish before 0.7.0 -- theme keeps the zoom, smooth wheel zoom, clips before the selected one, align all, status bar hints (branch `fix/timeline-polish`)

Item 10 merged into `master` and pushed by the user; before the 0.7.0 release the user reported:
**1. Toggling the theme reset the timeline zoom.** `changeTheme` (useStatusBar.js) does `timeline.setOptions(getOptions())` with the new colours, and animation-timeline-js `_setOptions` re-applies the `zoom` OPTION, i.e. the initial
zoom (the current one lives in `_currentZoom`). Now the current zoom is put into the options before `setOptions`, and the scroll position is restored after.
**2. Ctrl + wheel zoom too abrupt, and clips vanishing when zooming with the mouse on the right.** The library's `_handleWheelEvent` zooms by a fixed 10 % per wheel event (`sign(deltaY)` * zoomSpeed), so a trackpad pinch
(many small events) or a fast wheel jumped; its `_zoom` anchors at the mouse position plus 20 % of its distance to the centre and ignores the left margin, so the time under the mouse drifts (to the right, out of view).
New `src/modules/timeline/timelineZoom.js` (installed in Timeline.vue after `initialize`, removed on unmount): a capture-phase `wheel` listener on `#tml` handles Ctrl/Cmd + wheel (and pinch) before the library's handler, and
the time under the mouse stays under the mouse (`scrollLeft = valToPx(val) + leftMargin - x`, the scroll content widened first with `_rescaleInternal`, as the library does). Mouse wheel: `exp(deltaY * 0.002)` per event (Chromium
reports 40 px per notch on macOS, 100 on Windows: ~8 % per macOS notch), at most x1.3 per event, eased towards the target over a few animation frames instead of one jump. Trackpad pinch (Chromium sends it as wheel events
with `ctrlKey` set while the Ctrl key is not down -- tracked with keydown/keyup; deltaY = -100 * ln(scale)): `exp(deltaY * 0.01)`, i.e. follows the fingers, no easing (bounded per event). The library's `_zoom` (Zoom tool clicks, zoomIn/zoomOut) is replaced by the same anchored zoom. Also: a horizontal swipe (trackpad, or Shift + wheel on
some mice) now scrolls the timeline sideways -- the library's wheel handler only scrolled vertically and cancelled it. Vertical wheel unchanged. Uses library internals (`_zoom`, `_setZoom`, `_rescaleInternal`, `_leftMargin`,
`_canvas`, `_controlKeyPressed`), checked against 2.3.
**3. New clip / cloned clip BEFORE the selected one (enhancement).** "+ New" now lists Clip After, Clip Before, Cloned Clip After, Cloned Clip Before (then a separator and the rest); Timeline > New Item gets "Create New Clip
Before" and "Create New Cloned Clip Before" (no shortcut). `createNewClip(position)` / `cloneClip(position)` (representations/useRepresentations.js): 'before' asks `getPreviousTimelineGap` (structureStorage.js) first, so
nothing is created when there is no room: the room is between the item before (one step after its last keyframe, or time 0) and one step before the clip; it must be at least `t_gap` (400 ms, the same threshold as
filling a gap after a clip); the new clip gets the selected clip's length if it fits, else the whole room, and ends where the selected clip starts (orientation of its FIRST keyframe). Transitions and fades are items of
their own one step away from their clips, so a clip with a fade in / transition before it has no room ("No room before this clip" toast). Bounds: `recalculateMaxMinKF` on the item-before's last keyframe, the two new ones
and the selected clip's first one. 'after' unchanged.
**4. Align all the selected keyframes (enhancement).** New timeline toolbar button (`fa-clone`, after the two align buttons; tooltip "Align all keyframes of the selection with the first one") and Timeline > Keyframes Actions >
"Align All to First" (Alt+Cmd+Shift+Up; Linux Ctrl+Up): `reorientFrames(3)` copies the first selected keyframe's orientation (by time) to every other one of the selection (`getAlignableKeyframes`, so fades/transitions
count as in the two existing buttons); one history entry. `EditorBackdrop.vue` toolbar copy updated (KEEP IN SYNC).
**5. Status bar hints for the timeline.** Rewritten (useStatusBar.js `tmlHint`): a context hint (right panel: clip representations / description properties; or New button + click a keyframe) followed by Shift + click: select
several, Ctrl + click: whole clip, Drag a selection to move it, Ctrl / ⌘ + wheel: zoom. `#sb-tips` is one line now (`nowrap`, ellipsis) so a long hint no longer wraps out of the 20 px bar; checked rendered at 1440 px (fits) and
1000 px (ellipsis).
**Version:** features with no project-file change; they ship in 0.7.0. **Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:** zoom in, toggle the theme (status bar button / menu): zoom and position stay; Ctrl/Cmd + mouse wheel (slow and fast spins) and trackpad pinch: smooth, the time under the pointer stays (try at the far right), speed OK?; Zoom tool clicks; Reset Timeline;
two-finger sideways swipe scrolls; New > Clip Before / Cloned Clip Before with room (between two clips with a gap, first clip not at 0), without room (contiguous clips, clip at 0, clip with a fade in) -> toast, nothing created;
then drag the new clip's keyframes (bounds), undo/redo; Align All with 3+ keyframes (incl. a fade), undo; the hints when hovering the timeline with and without a selection.
**Round 2 (user: "almost perfect"):**
- *"+ New" icons:* Clip After / Cloned Clip After get a small caret after the film icon, the Before ones a caret before it (CSS `::after` with Font Awesome caret-right / caret-left; `row-reverse` for Before); every icon of that menu sits in a
  fixed-width box (`new-menu-icon`, ButtonNew.vue) so the labels line up. Checked rendered.
- *Align all to last:* second button (stack of layers pointing right; "all to first" is now the same icon pointing left, since rotated clone icons looked like the two existing copy icons) and Timeline > Keyframes Actions >
  Align All to Last (Alt+Cmd+Shift+Down; Linux Ctrl+Down): `reorientFrames(4)` copies the last selected keyframe's orientation to every other one. `EditorBackdrop.vue` updated.
- *Align to the "current" keyframe (question):* a multiple selection has no current keyframe today (with several selected the stage does not respond). Proposal, not implemented: the keyframe under the timeline cursor
  -- a plain click on a keyframe puts the cursor there and shows it on the stage, while Shift+click and the rectangle selection do not move the cursor. Waiting for the user's answer.
- *Old bug -- stage hint with a whole clip / several keyframes selected:* the stage and tools hints used "there is a current keyframe" (`getKeyframe() !== null`), still true then, so the stage hint described the mouse controls while the
  stage did not respond. Now `isSingleClipKeyFrame` (useStatusBar.js): a clip keyframe (`isReprKeyframe`), no whole clip selected (`currentClip` null, as the tool buttons check) and fewer than two alignable keyframes selected
  (`multipleKFs`, updated on every selection change); otherwise "Click on a single clip keyframe…".
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Round 3 -- align all to the keyframe under the cursor (user: "add this new one"):** fifth align button (`fa-arrows-to-circle`, after the two "all" buttons; tooltip "Align all keyframes of the selection with the one under the
timeline cursor (click it first, then Shift + click the others)") and Timeline > Keyframes Actions > Align All to Cursor Keyframe (Alt+Cmd+Shift+C, free on every platform): `reorientFrames(5)` takes as source the selected
(alignable) keyframe whose time is the cursor's (`timeline.object.getTime()`) and copies its orientation to the rest of the selection; when the cursor is not on a selected keyframe, a toast explains the gesture (click the
reference keyframe -- the cursor goes there and the stage shows it --, then Shift + click or rectangle-select the others, which do not move the cursor). Works after "Select all keyframes" (the cursor stays). One history
entry. `EditorBackdrop.vue` updated. **Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Committed on the user's "commit" (rounds 1-3 of this entry).**
**Release 0.7.0** (2026-10-19): `fix/timeline-polish` fast-forwarded into `master`, version bumped with `npm version 0.7.0 --no-git-tag-version` (package.json + the two root entries of package-lock.json), CHANGELOG entry, commit
"Release 0.7.0", annotated tag `v0.7.0` ("biomovies 0.7.0", as v0.6.x); not pushed (the user pushes).

## 2026-10-20: after 0.7.0 -- faster undo/redo, new project from a structure code, split clip, old align buttons removed, notice styles (branch `feature/undo-codes-split`)

The user reported five things (0.7.0 tagged locally, not pushed):
**1. Undo/redo slow with surfaces (mdposit.biomovies: over 2 s per undo), and errors after several.** Cause: every undo/redo tore down every representation, measurement and label of the project, and every clip / transition-side
chain, and built them all again. mdposit.biomovies has one clip with a whole-system surface, a spacefill and ball+stick (4010 atoms), plus a fade out and a transition that each have copies of the three: three surfaces
rebuilt per undo, whatever the undo changed. Now only what differs is redrawn. New `src/modules/structure/stageDiff.js` (pure): `indexStage(representations)` indexes what a storage draws by id. `planStageUpdate(prev, next, live)`
compares the storage being left with the one being restored.
- A representation is recreated when its style, selection or owner (clip / transition side) changed.
- Colour, opacity, radius, hidden and interactions are changed in place, as the controls do (hidden: only hiding; the timeline's sweep shows).
- A measurement or label is recreated when anything of it changed. A transition's copy of a label is also recreated when its source changed.
- Anything else stays. An id is kept only with a live node and the same key on both sides.

`commonRepresentations.js syncStage` applies the plan. A new sweep (`removeOrphanNodes`, molstar/useRepresentations.js) deletes leaked nodes and the chains of owners no longer there, keeping the tracked nodes, their parents and their "Show interactions"
components. `resyncOwnerFrames` (useComponents.js) puts kept chains on the frame they should show (a trajectory range may have changed).
In `useStructureHistory.js`:
- `loadAndDraw` indexes the storage before swapping it.
- Pending debounced selection updates are dropped first (`cancelPendingSelectionUpdates`).
- The canvas is hidden only when something new is drawn, and only then does it wait for a frame (otherwise an undo with nothing to draw sat through the 500 ms timeout).
- The camera reset happens only when something was added or removed.
- A redraw that fails makes the next one rebuild everything (`stageInSync`).

Project load uses the same path with an empty "before". Checked in node on the project's data: undoing a surface colour change is 3 in-place colour updates, a timeline-only undo changes nothing on the stage, a style change recreates 1, a removed
transition removes its 6 entities, a project load creates all 18.
The two console errors: `cloneAllTransLabels` read `.props` of the source label without checking it exists. It now skips with a warning, and the plan flags such labels. The "null .style" one could not be traced from the
stack given (it is the `console.error` call site, not the error's). The catch blocks now log the error itself, so a recurrence shows where.
**2. "New project from structure code" (was "from PDB code").** New `main-process/structure-code.js` (replaces `pdbe.js`), IPC `new-project-code`, menu "New Project from Structure Code…" (same shortcut). One text box accepts:
- **PDB ID** (`2ci2`; extended `pdb_00002ci2`). File from the PDBe. On a 404 the PDBe status API explains it: obsolete (replaced by…) or not released yet. Otherwise the RCSB is asked: it has the integrative entries the PDBe lacks (8zzz), or says the entry doesn't exist.
- **AlphaFold DB ID** (`AF-P69905-F1`, any case, `-model_vN` dropped since only the latest version exists).
- **UniProt accession** (`P69905`, isoform `P04637-2`). The AlphaFold DB API gives the model's `cifUrl`; for an accession, the entry of that accession, F1 preferred.

  With no model, the UniProt search API says why: no such entry, merged (its primary's model is taken), split (the new accessions are listed), deleted, or an active entry without a model (name, organism, length, plus up to three PDB IDs from the PDBe's best structures).
- **Checks:** files must start with `data_` and contain `_atom_site.`.
- **Temporary folders:** `biomovies-code-` (the sweep also removes old `biomovies-pdbe-` ones).

Endpoints researched and checked with real requests (an agent, then the module itself run in the repo’s Electron against about two dozen codes):
- the PDBe file path is case-sensitive;
- AlphaFold's file server refuses curl's User-Agent, while Electron's works;
- UniProt's per-entry URL redirects merged accessions (303) and drops `fields`, so the search endpoint is used.

Start screen: `Home.vue` form renamed (`codeForm`), placeholder "e.g. 2ci2, AF-P69905-F1, P69905", note "A PDB ID (from the PDBe), an AlphaFold DB ID or a UniProt accession (its AlphaFold model), in mmCIF".
**3. Old align buttons removed.** "Align to first" / "Align to last" (last←first, first←last) are gone from the toolbar, Timeline > Keyframes Actions (with their Alt+Cmd+Shift+Left/Right shortcuts) and `EditorBackdrop.vue`. With two keyframes they did what "all to first / last" do. `reorientFrames` keeps types 3-5.
**4. Split clip (new).** Timeline toolbar button (scissors, after the trash button; `EditorBackdrop.vue` updated) and Timeline > Split Clip at Cursor (Cmd/Ctrl+Shift+X). `splitClip` (representations/useRepresentations.js):
- The cursor must be inside a clip, with each part at least `globals.representations.split_min` (200 ms). Otherwise a toast explains.
- The clip ends at the cursor, and an exact copy (`cloneRepresentationFromClip`: representations, measurements, labels) runs from one step later to the old end. Items on the timeline are one step apart, so the two new keyframes sit at the cursor and the next step.
- What plays doesn't change:
  - The camera interpolated at the cursor (`getFrameOrientation`) becomes the first part's end and the second part's start; the second part ends with the clip's old end orientation.
  - A trajectory playing in fit mode goes on from the frame reached (`splitTrajectorySettings`: first part `[r0, frame at cut]`, second `[frame one step later, r1]`, swapped with bounce). The formula moved to `src/modules/timeline/trajectoryFrames.js` (`fitFrameAt`), shared with the timeline.
  - A transition or fade out after the clip now follows the second part (`moveTransOutToClip`: its copies now point at the copy's entities; their stage nodes stay, same owner and same frame).
- Keyframe maps, the timeline model and drag limits are updated, the copy is drawn, the cursor goes to the second part's first keyframe (selected), with an info toast and one history entry.
**5. Warnings and notices (proposal only).** Mockups of the current toast (PrimeVue saga-blue warn: orange on beige) and three options in the app's own themes, published as an artifact:
- A: themed toast;
- B: a notice bar docked under the timeline toolbar;
- C: a status bar notice.

Recommended: B for the timeline's notices, A for the rest. (The mockup said 35 and 4; the real count is below, in round 2.)
**Version:** 1 and 3 are PATCH; 2 and 4 are features with no project-file change, so MINOR. Next release: 0.8.0.
**Checks:** eslint, build, package, codesign OK. Note: the package step overwrote `dist_electron/biomovies-0.7.0-arm64.dmg/.zip` (package.json still says 0.7.0) with this branch's build; the v0.7.0 files must be rebuilt from the tag if needed. **Not yet tested by the user.**
**To test:**
- *Undo/redo on mdposit.biomovies:*
  - speed of undoing a colour or opacity change on the surface, a keyframe move, adding/removing a representation, adding/removing a transition, a label edit;
  - the console (no errors);
  - holding Cmd+Z;
  - a trajectory project (frames after undoing a trajectory range change);
  - "Show interactions" on / off through undo.
- *Structure code:* 2ci2, an AlphaFold ID, a UniProt accession, Q8WZ42 (message), a typo.
- *Split clip:*
  - in a plain clip, near the ends (toast), in a transition (toast);
  - a clip with a transition after it: the transition keeps working, edits of the second part reach it;
  - a trajectory clip in fit mode: the movie is the same before and after;
  - undo/redo of the split.
**Round 2 (user feedback):**
- *Split clip needs a selected clip*, as Remove does: the button is disabled unless a whole clip is selected (`splitEnabled` in Timeline.vue: `currentClip` is a clip, not a transition, and no `kfPair` of two different items). Unlike Remove, it doesn't need more than one clip. `splitClip` cuts the selected clip at the cursor. Ctrl + click on a clip already selects it and moves the cursor to the clicked time (the library's group `val` is the time under the mouse), so one Ctrl + click picks the clip and the cut point. Toasts: no clip selected, clip too short (under 2 x 0.2 s + one step), cursor too close to an end, cursor not on the selected clip. Tooltip: "Split the selected clip in two at the timeline cursor (Ctrl + click the clip where it must be cut)".
- *Start screen dialog* 640 -> 660 px wide (EditorBackdrop.vue `.ss-dialog`), so the structure-code line fits.
- *Representations panel* (DynamicRepresentation.vue): the name input is gone. The name stays in the project file, not editable; `modelName` was removed. The buttons are on the left, the expand/collapse chevron on the right, and its tooltip on the left (it wrapped below).
- *Notices, B with A for the rest:*
  - Theme tokens `--notice-*` in globals.js (panel, border, text, sub; accent / bar background / line for warn, info, error; dark and light).
  - **B:** new `TimelineNotice.vue` + `TimelineNoticeMessage.vue` (src/components/custom, extending PrimeVue's Toast / ToastMessage like CustomToast), mounted in Timeline.vue under the toolbar (`top: 36px`, from the outline column's right edge). It shows one notice at a time: a new one replaces it, and `remove` filters by identity, because Toast's own splices index -1 when the notice already went. Icon, summary and detail on one line (a full stop is added to the summary), a close button, and a line showing the time left; the timer pauses while the pointer is on it. The 38 notices of timeline actions (useRepresentations 20, useTransitions 16, useTimeline 1, useCaptions 1) moved from group `bc` to `timeline`.
  - **A:** the two notices that stay toasts (the video frame tool, a measurement or label not created on the stage) are restyled in main.css: theme panel, a thin coloured edge, Font Awesome icons (`noticeIcons.js`, shared). The saga-blue colours and its 0.9 opacity are overridden. The old CustomToastMessage passed no icon props, so PrimeVue's icon classes came out as "null": toasts had no icon.
  - Rendered with the real stylesheets in both themes (a static page captured offscreen by Electron): matches the mockup.
- *Version question* (0.8.0 or 0.7.1?): answered in the reply.

**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- *Split:* the button is disabled without a selection, and with a transition or a single keyframe selected; Ctrl + click a clip at the cut point, then split; also with the cursor moved off the clip (toast).
- *Notices:* trigger a timeline warning (New > Clip Before with no room) and an info one (Align); hover pauses; close button; theme switch while one is shown; a stage toast (video frame tool on a narrow stage).
- *Representations:* panel header, collapse tooltip.
- *Start screen:* the structure-code row fits.

**Round 3 (user: "I love the new notices"):**
- *Join clips (new):* timeline toolbar button (`fa-object-group`, after the scissors; `EditorBackdrop.vue` updated, where the scissors now show disabled too) and Timeline > Join Clips (Cmd/Ctrl+Shift+J). It is enabled only when the selection is the last keyframe of a clip and the first keyframe of the next item, and that item is a clip with no transition or fade between them (`getJoinableClips`, structureStorage.js; read from `multipleKFsPush`, the raw selection the move-left/right buttons also use; any gap allowed). `joinClips` (useRepresentations.js), the opposite of split:
  - The first clip takes both places: it ends at the second's end, with the second's last orientation.
  - Its representations, measurements and labels stay. When the second clip shows something else (`sameClipContent`: entities in order, ids aside), the user is asked first ("Continue anyway / Cancel"), since the second's are lost.
  - A transition or fade out after the second clip moves to the joined one. With the same content its copies are just re-pointed (`moveTransOutToClip`, pairs by position), with nothing redrawn. Otherwise it is re-linked with new copies: `relinkTransition`, extracted from `associateClipTrans`, which now uses it too.
  - A trajectory playing in fit mode in both clips, the same way, gets both ranges together (`joinTrajectorySettings`), so the two parts of a split clip get their range back.
  - The second clip's storage, keyframes, frames, stage nodes and timeline keyframes go, and the bounds are recalculated.
  - The stale selection is cleared, the cursor goes to the joined clip's first keyframe (selected), with an info notice and one history entry.
- *Notice bar moved to the bottom of the stage* (MolstarViewport.vue `#stage`, just above the stage/timeline divider), since under the timeline toolbar it covered the ruler where the cursor is dragged. Edge and shadow are now on top, it slides in from below, and it covers the stage's bottom captions and legend while shown. Rendered in both themes.

**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- *Join:*
  - the button is disabled unless two consecutive clip keyframes are selected (a transition between, or two keyframes of one clip: disabled);
  - split then join: no question asked, everything back, including the trajectory range and a transition after it;
  - join two different clips: the question appears, Cancel leaves everything, Continue keeps the first's representations;
  - a transition after the second clip keeps working;
  - undo/redo.
- *Notices:* the bar at the bottom of the stage, with the timeline visible and hidden.
**Round 4 -- Fade In / Fade Out crash after splitting and joining** (user, not reproduced afterwards): "Cannot read properties of undefined (reading 'position')" at `createFadeIn` / `createFadeOut` (useTransitions.js), on the clip at the start of the timeline. Cause (from the code; the user could not reproduce it):
- The fades read `settings.selectedKeyframe`, a snapshot `useTimeline.js` takes when the library reports a selection change, then call `getKeyframeInfo(cKF.id).position` unguarded.
- `splitClip` / `joinClips` (and `createNewClip` / `cloneClip` before them) select a keyframe themselves with `setKeyframe` only, so the snapshot kept an older keyframe.
- After a join, the joined clip's first keyframe (the start of the timeline) is already selected on screen, so clicking it sends no selection event. The fades then read a keyframe of the deleted second clip, unknown to storage, and crashed.
- After a split, the snapshot could also hold the first part's moved end keyframe with its old time (wrong gap checks and bounds).

Fixes:
- New `getStoredKeyframe(id)` (structureStorage.js) returns the keyframe as it is now, or null.
- The fades use it, and a deleted keyframe gives the "No keyframe selected" notice.
- New `selectKeyframe` (useRepresentations.js) sets both the current keyframe and the snapshot; new, cloned, split and joined clips use it.

**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:** split, then join with the second clip's first keyframe clicked first; then Fade In on the first keyframe at once, and Fade Out on the last one; also remove a clip whose keyframe was selected, then Fade In (notice, no crash).
**Round 5 -- clip dragged out of the timeline after split + join** (user, out.png: the joined clip's start beyond time 0):
- **Cause:** a stale drag limit, not the selection order. The split's `recalculateMaxMinKF` on the second part's first keyframe set the first part's end keyframe's `max` to the cut time. The join moved that keyframe to the second part's old end, and `recalculateMaxMinKFGeneric` only ever set an end keyframe's `min` (its `max` comes from the next item's recalculation). As the last keyframe of the timeline it kept `max` = cut time, below its own position.
- **Library behaviour:** animation-timeline-js clamps a drag offset to every dragged keyframe's min/max (`_moveElements`), so dragging the clip "returned" the end keyframe to that max and threw the whole clip far left, past 0.
- **Fix:** `recalculateMaxMinKFGeneric` sets both limits of the keyframe:
  - a start keyframe: `min` = item before + one step, or 0;
  - an end keyframe: `max` = item after - one step, or unlimited.

  It also still sets the neighbours' limits towards it.
- **Rebuilding saved limits:** they are saved with the timeline (history snapshots, project files), so they are rebuilt from the positions after every undo/redo (`recalculateAllKFBounds`, structureStorage.js, in loadAndDraw) and when a project opens (Timeline.vue). A file saved with a wrong limit is repaired on opening. `recalculateAllMaxMin` (useTimeline.js) now uses it, with one redraw.
- **Checked by hand:** a lone joined clip [0, 1400] gets start min 0 / max 1320, end min 80 / max unlimited. A split at 600 of [0, 1000]: first part end max 600, second part start min 640.

**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- split, join, then drag the clip both ways: it stops at 0 and at the items around it;
- the same with a transition or fade next to the clip, and with clips on both sides;
- dragging single keyframes;
- a multiple drag;
- undo/redo, then drag;
- reopen a project saved before this fix.
**Committed on the user's "commit" (rounds 1-5 of this entry) as `dfb6bc7` on `feature/undo-codes-split`; not merged, not pushed.**

## 2026-10-20 (second entry): timeline look -- proposal only (before merging `feature/undo-codes-split`)

The user liked the clips in the notices mockup (keyframes in the clip's hue, no border) and asked for options before applying them. Their points:
- *Colour mismatch (timeline.png).* After a split, a transition's keyframes keep the colour of the clip they were created next to. Their `fillColor` is copied from `timelineGroups[clip].color` when the transition or fade is made (structureStorage storeNewTransition / storeNewFade), and the split / re-association gives the clip a new random colour. Not fixed yet, as asked: every proposal reads transition and fade colours from the neighbouring clips when drawing.
- *Mark clips with an enabled trajectory*, and transitions between two of them.
- *Colours that scale to several structures* (roadmap): the clip colour is also the left border of its representation layers (DynamicRepresentation.vue / TrajectoryControls.vue `getClipGroupStyle`).
- *Better transitions and fades* in general.

What the library allows (animation-timeline-js 2.3): keyframes take `fillColor` / `strokeColor` / `strokeThickness` (default a thin black border), so borderless rhombs are just options. Group bars are a plain `fillRect` in `_renderGroupBounds`, a per-instance property like `_renderKeyframes`, so a wrapper like keyframeGlyphs.js could draw rounded bars, gradients, outlines and trajectory marks.

Proposal page (artifact, SVG mockups from one model in the app's dark and light timeline tokens, with a configurator):
- Colours, recommended: (A) a hue family per structure, five tones in creation order. Alternatives: (B) an 8-colour muted palette in order, (C) two alternating tones per structure.
- Keyframes, recommended: flat (solid rounded bars, rhombs in the same hue darker, no border; white when selected; a white outline on a whole selected clip).
- Transitions, recommended: (A) a slimmer bar with a crossfade gradient between the two clips' colours. Alternatives: (B) a thin neutral bridge with a crossfade sign, (C) a diagonal split.
- Fades, recommended: (A) a gradient from nothing to the clip's colour. Alternative: (B) a ramp (wedge).
- Trajectory, recommended: (A) film perforations on clips with an enabled trajectory and on transitions between two of them. Alternatives: (B) a frame ruler, (C) a play badge, (D) stripes.
- Descriptions: neutral grey.

Open question for the user: recolour existing projects on opening, or keep their saved colours. PATCH level (no project-file change). **Waiting for the user's choice.**
**Chosen and implemented** (user: colours A, flat keyframes, crossfade transitions, gradient fades, stripes instead of perforations, white outline on a whole selected clip; recolour existing projects):
- **`src/modules/timeline/clipColors.js`** (new, pure): `BASE_HUES` (one per structure row; index 0 = green 148), five tones (hue shift, saturation, lightness), lightness -6 on the light theme. Also `clipColor(structureIndex, position, theme)`, `keyframeColor` (x0.8), `withAlpha`, `neutralColor` (descriptions, and transitions with no clip left), and `JOINT_INSET` (3 px, shared with the glyphs).
- **`getClipColors()`** (structureStorage.js): every clip's colour from its place along the row (clips sorted by start time), worked out each time, never stored. `getClipGroupStyle` now returns that colour, so the panels' left borders (DynamicRepresentation.vue, TrajectoryControls.vue) match; they also refresh on a theme switch.
  - Deviation from the page's wording ("in the order they were made"): place along the row instead of creation order. Creation order cannot keep neighbours apart: after splits and inserted clips, two clips five places apart in creation can sit side by side. The place along the row guarantees adjacent clips differ. The cost: an inserted or removed clip shifts the tones of the clips after it.
- **`src/modules/timeline/timelineLook.js`** (new), installed in Timeline.vue before the glyphs:
  - It wraps `_redrawInternal` to set every keyframe's `style.fillColor` before each redraw: the clip's colour darker; a transition's keyframe takes the clip on its side, a fade's outer end its clip, descriptions neutral.
  - It replaces `_renderGroupBounds` (the library's plain rectangle in the group colour):
    - clips: solid, radius 3, with diagonal stripes when the trajectory is enabled (`isTraj` and the clip's `trajectory.status`), and a white outline when every keyframe of the clip is selected;
    - transitions: 3 px slimmer at top and bottom, a gradient from the init clip's colour to the end clip's, striped when both clips play;
    - fades: slimmer, a gradient from transparent to the clip's colour;
    - descriptions: neutral.
- **Keyframes:** `strokeThickness: 0` in the timeline options (globals.js; the library treats 0 as set), so there are no borders.
- **keyframeGlyphs.js:** no border, height = the slimmer bar, and the outer end of a fade is now a small rhomb (`fade-outer`) instead of the ramp, since the gradient shows the direction.
- **Trajectory switch:** redraws the timeline (TrajectoryControls.vue).

The timeline.png mismatch is gone with this: no colour is copied onto transitions anymore. Projects saved with random colours are recoloured when drawn; the saved fields stay for older versions.
**Checked:** the real timelineLook.js and keyframeGlyphs.js, bundled with esbuild against animation-timeline-js 2.3 (storage stubbed with the mockup's example), captured offscreen in Electron in both themes: as in the mockup. eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- an older project (recoloured);
- new clip, clone, split, join, insert before: the tones follow the order;
- transitions and fades after a split (colours match);
- trajectory switch on/off (stripes appear at once);
- Ctrl + click a clip (outline), Shift + click keyframes;
- the theme switch (bars and panel borders);
- zoomed far out (radius limited to tiny bars).
**Committed on the user's "commit" as `71a9fc5` on `feature/undo-codes-split`; not merged, not pushed.**
**Round 2 (descriptions):**
- *Description After / Before* in "+ New" (after / before carets as for clips) and Timeline > New Item > "Create New Description Before" (no shortcut; "Create New Description" keeps Shift+Cmd+D).
  - `createNewCaption(position)` (useCaptions.js): 'before' needs a selected description and room, from the new `getPreviousTimelineGapC` (structureStorage.js, `getPreviousTimelineGap` on the descriptions row). The room is between the description before (plus one step), or time 0, and one step before the selected one; it must be at least t_gap. The new description is kf_gap long when it fits, otherwise the whole room, and a "No room before this description" notice explains when there is none.
  - Limits: `recalculateMaxMinKFC` on the previous description's last keyframe, the two new ones and the selected one's first.
  - The first description of a project still goes at time 0. The "No description selected" notice says after or before.
- *White outline on a selected description* (user's question): it was not deliberate. The decision named clips and I applied it to clips only. Now any whole selected clip or description is outlined (`outlineIfSelected`, timelineLook.js). Transitions and fades are not outlined (their selected keyframe tips turn white): question to the user.

**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- Description Before with room, without room (notice), and before the first description at 0;
- then drag the new description (limits), and undo;
- Ctrl + click a description (outline).
**Round 3:**
- *Outline on selected transitions and fades too* (user: yes). It goes around their slimmer bar (`outlineIfSelected(jy, jh, JOINT_RADIUS)`, timelineLook.js).
- *"+ New" with no description yet:* a single "Description" entry (label as before, matching the menu's nouns), and "Description After / Before" once there is at least one. It is a computed list on `getAllCaptions().length` (reactive) in ButtonNew.vue. The Timeline main menu is unchanged, as asked.

**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Committed on the user's "commit" (rounds 2-3) as `88a99c2` on `feature/undo-codes-split`; not merged, not pushed.**

## 2026-10-20 (third entry): undo/redo while playing (branch `feature/undo-codes-split`)
**Bug** (user): undo/redo during playback kept the timeline playing. The playback is an interval in Timeline.vue, which stops when `playerStatus.playing` (useTimeline.js, module level) goes false, but only checked that on its next tick, and undo/redo never touched it.
**Fix:**
- New module-level `stopTimelinePlayback()` (useTimeline.js), called by `undo` / `redo` (useStructureHistory.js) once there really is something to undo or redo (at the ends of the history, nothing changes).
- Timeline.vue watches `playerStatus.playing` synchronously and clears the interval at once, so no extra step lands during the redraw. It also covers the existing stop at the last keyframe.

No import cycle: nothing that useTimeline imports imports useStructureHistory.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:** play, then Cmd+Z: it stops, the play button shows Play, and pressing it plays from the cursor; the same with Shift+Cmd+Z; Cmd+Z at the start of the history while playing keeps playing; playback still stops by itself at the end of the timeline.
**Committed on the user's "commit" as `c67c767` on `feature/undo-codes-split`; not merged, not pushed.**

## 2026-10-20 (fourth entry): roadmap items 13-15 added (user request; not committed yet)
- **13. Project file v1, an own container, as light as possible.** Goes with 8's 1.0.0, since 0.x cannot read it.
  - Measured on mdposit / sars-cov: XTC is already compressed, and deflate, brotli and zstd -19 gain nothing on it (~98 % of the file). Only the structure compresses (0.73 → 0.50 MB with zstd -19 on 4 MB of PDB).
  - Real savings need choices: only the atoms the selections use, only the frames the clips use, or a lower XTC precision (0.01 nm; estimated 25-35 %, to measure). None of the first two applies to the two samples (protein only, `*`, every frame used).
  - "Closed": an own header plus a zstd archive (Node 24 in Electron 43 has zstd). No encryption: the key would ship in an open-source app, and a damaged file could not be recovered.
- **14. Descriptions with several structures.** Recommended: description tracks (N rows belonging to the movie; two to start; overlap allowed across tracks), with an optional structure tag. Alternatives in the roadmap: one row per structure, or automatic lanes.
- **15. Animated descriptions.** Fades first, then keyframed position / opacity / size between the two keyframes, then presets. The export already draws captions from the DOM per frame, so it follows.

All three are also in the roadmap's order table and planned bumps.
**Merged** `feature/undo-codes-split` into `master` (fast-forward) on the user's "commit and merge"; master 8 commits ahead of origin, not pushed.

## 2026-10-20 (fifth entry): roadmap -- item 8 brainstorm, items 16 and 17 (not committed yet)
- **Item 8, brainstorm** (several structures: where?). Mol\* has one camera per canvas.
  - Two models: a matrix of panels (stages with their own cameras, each today's single-structure project), or one mixed scene (one camera). The mixed scene needs the camera taken out of the clip keyframes, since clips of two structures can overlap.
  - Proposed: Movie → Panels → Structures, in three phases:
    1. panels with a fixed layout (and optional linked cameras);
    2. several structures inside a panel (camera row, placement, a "move structure" mode, structure positions per keyframe);
    3. layout changes over time.
  - Open questions are recorded in the roadmap.
- **16. Exploration mode** (user): a Tools button detaches the stage from the timeline (greyed, paused). The camera is free and not saved. Labels, distances and representation edits go to the clip under the cursor. Leaving restores the cursor's view. Optional "Use this view". Proposed: undo leaves the mode first. Independent of 8.
- **17. Editing with the cursor over a clip** (user): the right panel shows the clip under the cursor without a keyframe selected, and nothing on transitions / fades / blank. While playing or dragging the cursor the panel does not follow; it updates when the cursor rests (~150 ms). Camera changes still need a keyframe. Ordered before 16, which reuses the clip under the cursor.
- **18. Trajectory settings in a floating window** (user). The switch stays at the bottom of the controls panel and opens the window; a button reopens it.
  - Proposed on top: a window that is not modal, follows the clip and shows the range's frames on the stage while dragging; the lengths and speed at a glance; a frame-range tooltip on striped clips.
  - The fit-switch bug: it stays on when the clip cannot grow enough, and keeps re-fitting. Minimal fix: off at once, the clip left as it was, and a notice of what is needed. Recommended: a one-shot "Fit the clip to the trajectory" button instead of the switch.
- **19. Trajectories through transitions** (user).
  - A, recommended: both sides show the same frame, moving from the first clip's last frame to the second's first, computed from the ranges, so it adapts by itself and does not ghost.
  - B, recommended: a warning plus a one-click range adjustment to keep the speed constant (the user picks which clip changes).
  - C: the user's preview window, inside 18's window, for fine tuning.
  - Performance to measure first: both sides change frame every tick; they could share one model.

(The user asked for these as "16 and 17"; those numbers were taken by the exploration mode and cursor editing, so they are 18 and 19.)
- **19 refined with the user:**
  - A and B make the item; C (the preview window) is optional and later.
  - Speed = step ÷ timeout. Ranges are never changed by the app.
  - A: both sides on one frame from fA to fB, with a smooth speed ramp (s1 → s2) when the ranges allow it (T × (s1 + s2) / 2 frames), otherwise frames spread evenly.
  - B: warns only on a clear mismatch (stop, ~2× slower or faster, backwards), offering to start clip 2 at the matching frame, end clip 1 earlier, or keep.
  - Worked examples in the roadmap: 89 / 93 at speed 1 gives slow motion and proposes 114 or 68; speeds 1 → 0.5 propose 108.

## 2026-10-20 (sixth entry): "Fit clip in timeline" fixed (branch `feature/0.8.0-editing-trajectories`)
The user decided that items 17, 16, 18 and 19 all go in 0.8.0; the roadmap's planned bumps were updated (not committed yet).
**Bug** (user): when the clip could not fit its trajectory (the next item too close), "Fit clip in timeline" grew the clip as far as it could, warned, and stayed on, re-fitting at every range / step / timeout change.
**Fix (minimal, as proposed in item 18):**
- `fitToTimeline` (useTimeline.js) is all or nothing. It returns `{ fitted: true }`, or `{ fitted: false, needed, room }` (ms) with the clip untouched, and no longer warns by itself (the 10 s toast throttle is gone).
- TrajectoryControls.vue `fitFramesTimeline` switches `fit` off at once when it does not fit, with a notice: "the trajectory needs X s, there is room for Y s from the start of the clip to the next item; make room, shorten the range, raise the step or lower the timeout". The same happens when switching on (nothing changes, no history entry) and when a later range / step / timeout change no longer fits.
- Dragging a fitted clip's keyframe by hand (useTimeline onDrag, single keyframe) switches `fit` off, since the clip no longer matches its trajectory. Moving the whole clip keeps it on.

The one-shot button proposed for 18 is still to come with the window.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- a trajectory clip with a clip right after it: switch on → off at once with the notice, the clip unchanged;
- with room: on, the clip fits; then raise the range end past the room → off with the notice;
- drag the fitted clip's end keyframe → off;
- drag the whole clip → stays on;
- undo after each.
**Committed on the user's "commit" as `a6a8470` on `feature/0.8.0-editing-trajectories` (with the roadmap entries of the fifth entry); not merged, not pushed.**

## 2026-10-21: release plan up to 1.0.0 (roadmap only)
The user wants a version with every improvement but 8 out and in use as soon as possible, since 8 will take long. Decided:
- **0.8.0:** 17, 16, 18, 19 (in that order), plus what is on `master` since 0.7.0. 0.8.x: fixes only.
- **0.9.0:** 11 stereoscopic export, moved after 19 (it was right after 10), and 15 animated descriptions (it was placed with 14, after 8).
- **0.10.0:** 9 the assistant, moved before 8 (it was last). Not a big problem:
  - its commands call the same editor functions as the UI, which 8 refactors anyway, so they are updated with them;
  - each command that acts on a structure takes an optional `structure` argument from the start, so 1.x only adds to the tool definitions;
  - phase 0's scripts become regression tests for 8.
- 7 updates: in 0.10.0 (user, same day), which should be the last 0.x release.
- **1.0.0:** 8 + 13. Then minors of 1.x: 14, 12, the assistant on several structures.

`0.10.0` checked: versions are compared as numbers everywhere (`compareVersions`, main-process/common.js: release check and `checkVersion`).
Roadmap updated: a release plan under the planned bumps, a Release column in the order table (rows reordered), and the version lines of items 7, 9, 11 and 15. Not committed.

## 2026-10-21 (second entry): item 17, editing a clip with the cursor over it (branch `feature/0.8.0-editing-trajectories`)
Roadmap: item 7 moves to 0.10.0 with 9 (user); 0.10.0 should be the last 0.x release.
**Item 17** (user): the right panel edits the clip under the timeline cursor, with no keyframe selected.
- **New `src/modules/timeline/cursorClip.js`:**
  - what is under the cursor once it rests: 150 ms without a time change, and not playing;
  - `cursorItem`: `{ id, kind: 'clip' | 'transition' }` or null; `cursorClip`: the clip id or null;
  - worked out again on every timeline redraw (`_redrawInternal` wrapped, as timelineLook.js does), so a clip moved, split, joined, removed or brought back by an undo under a still cursor is followed. The storage's keyframe maps cannot be watched: an undo replaces them with plain objects.
- **useTimeline.js:** `onTimeChanged` starts the wait again; the end of a playback does too (module-level watch on `playerStatus.playing`); `isTimelinePlaying()` exported.
- **Timeline.vue:** installs the refresh; resets on unmount.
- **Controls.vue:**
  - with nothing selected (no clip or description keyframe), the current clip (`currentRepresentationName`) follows `cursorClip`. Anything that sets it while nothing is selected is put back to the cursor's clip;
  - a selected keyframe still decides, as before;
  - while the timeline plays the panel shows a message instead ("The timeline is playing: stop it and place the cursor on a clip..."). First version: the panel stayed dimmed on the clip where the playback started; the user found it odd to see another clip's panel, even dimmed;
  - the message has its own text on a transition or a fade, and the keyframe picture is replaced by a small themed drawing of the cursor on a clip.
- **Status bar:** "Click a keyframe to edit it" becomes "Place the cursor on a clip to edit it"; the panel hints count the cursor's clip as editing (not while playing).
- **Cleanup:** `checkIfTimerInClip` removed (structureStorage.js, DynamicRepresentation.vue). It looked for keyframe ids of the old `kf_<clip>_1` form and read the selected keyframe; its result was ignored (`setMolecularRepresentation` changes the style in place).
- **Unchanged:** the stage and the stage tools (camera, centre, labels, distances) still need a selected clip keyframe; picking with the cursor is left to item 16. A plain click on a clip bar moves the cursor there (animation-timeline-js `_performClick`), so clicking a clip edits it.

**Implied bump:** minor (0.8.0); no project-file change.
**Checks:** eslint, build, package, codesign OK; the panel's new drawing checked in headless Chrome (static copy, both themes). **Not yet tested by the user.**
**To test:**
- open a project: the first clip's representations appear without clicking;
- click in the middle of another clip (or drag the cursor there and let go): the panel switches to it after a moment; change a colour, a style, a selection, add a representation; the stage shows it at once;
- cursor on a transition, a fade or an empty part: the message (its own text on a transition or a fade);
- play: the panel shows the "timeline is playing" message; pause or reach the end: it shows the clip under the cursor;
- step with the arrow buttons inside a clip: no flicker;
- select a keyframe: same as before (camera editable); select a description keyframe: the description panel;
- split, join or remove the clip under the cursor, and undo / redo, with nothing selected: the panel follows;
- a trajectory clip: the trajectory controls follow the cursor's clip too.
**Tested by the user (2026-10-21): all OK, the playing message included. Committed on the user's "commit" as `c973da1` on `feature/0.8.0-editing-trajectories` (with the release plan); not merged, not pushed.**

## 2026-10-21 (third entry): item 16, exploration mode (branch `feature/0.8.0-editing-trajectories`)
**Item 16** (user): look around the stage without changing the keyframes' camera, then go back to the timeline.
- **New `src/modules/timeline/exploration.js`:** the state (`exploration.on`) and:
  - `enterExploration`: clears the selection as a cursor move does, so the panel edits the clip under the cursor (item 17); the stage takes the mouse;
  - `leaveExploration`: the stage stops taking the mouse; the camera goes back to the cursor's view in 400 ms (the keyframe's orientation, or the one interpolated inside the clip);
  - `useExploredView`: with the cursor on a keyframe of the clip, the explored camera is copied into it (one history entry), then the mode is left.
- **On:**
  - the new **Explore** tool (binoculars, first in the tools strip, coloured while on), or **View > Explore Stage** (Alt + Shift + E);
  - only with the cursor resting on a clip and the timeline stopped (`canExplore`, useTimeline.js);
  - the tooltip says why when it is disabled (on a wrapper: a disabled button gets no mouse events).
- **While on:**
  - a grey veil over the whole timeline (Timeline.vue) with "Exploring the stage..." and two buttons: **Back to timeline** (also Esc, unless a dialog is open or a field is being typed in) and **Use this view** (only on a keyframe);
  - the timeline shortcuts (Timeline.vue and ButtonNew.vue) and Cmd + Shift + arrows do nothing;
  - camera moves are not saved (`saveOrientation` and the Center / Center in atom / "center in this representation" history entries skipped);
  - the timeline does not put its camera back (`applyOrientationToMolstar` skipped), for instance when a trajectory setting redraws the moment;
  - the stage keeps the mouse after any time change;
  - Center and Center in atom are enabled; the keyframe editor (Rotations) is not;
  - labels, distances, angles and representation changes go to the clip under the cursor, in the history.
- **Leaving first:**
  - undo and redo (the redraw puts the cursor's camera back);
  - loading or removing a trajectory;
  - the export window;
  - closing the project resets the mode.
  (The undo behaviour is the one proposed in the roadmap.)
- **Status bar:** the timeline, stage and tools hints change while exploring; the stage hint mentions the Explore tool otherwise.
- **EditorBackdrop.vue:** the binoculars added at the top of the still tools strip.

**Implied bump:** minor (0.8.0); no project-file change.
**Checks:** eslint, build, package, codesign OK; the veil checked in headless Chrome (static copy, both themes). **Not yet tested by the user.**
**To test:**
- cursor inside a clip (not on a keyframe): Explore; rotate, zoom and move; Center, Center in atom; hover names (legend on); then Back to timeline: the camera goes back to the cursor's view; the clip's keyframes are unchanged (play it);
- while exploring: the timeline does not respond (mouse, shortcuts, Play); add a label and a distance, change a colour: they stay after leaving, and undo removes them;
- Esc leaves; with the labels window open, Esc closes it first;
- cursor on a clip keyframe: Explore, move the camera, Use this view: the keyframe has the new camera (undo brings the old one back);
- undo while exploring: the mode is left, then the undo happens;
- Explore disabled on a transition, a fade, an empty part, or while playing (its tooltip says why);
- View > Explore Stage (Alt + Shift + E) switches it on and off;
- a trajectory clip: the stage stays on the cursor's frame while exploring.

**Item 16, first round of the user's feedback (2026-10-21):**
- **Menu bug:** View > Explore Stage showed "Light Theme (⌥⇧E)", and the theme switch renamed it "Dark Theme". background.js updated the theme, Tools and Status Bar items by their position in the View menu (`template_in[3].submenu[6]`, `[3]`, `[4]`), which the new item moved. They are now found by id (`templateItem`).
- **Too subtle:**
  - the timeline card is now in the exploring colour (the notices' info accent, solid, with the panel colour for the text), its buttons in the panel colour;
  - the stage gets a 3 px frame in the same colour and a label at the top centre, "Exploring: the camera is not saved" (the mouse goes through both; MolstarViewport.vue);
  - with the status bar hidden, the frame, the label and the card still show the mode (the status bar only shows hints for the area under the mouse).
- **Tooltips:** the Explore tool's tooltips no longer name shortcuts (no other tool's does).
- **Use this view:** it was shown only with the cursor on a keyframe of the clip, so the user could not find it. It is now always on the card, disabled inside the clip, and its tooltip says how to use it (go back, put the cursor on a keyframe, explore again).
**Checks:** eslint, build, package, codesign OK; the new look checked in headless Chrome (static copy, both themes).

**Item 16, second round (2026-10-21): no card on the timeline** (user screenshot: the timeline greyed, no card, no buttons).
- **Cause:** `#timeline` is `position: absolute; height: 100%` and `#split-tml` is not positioned, so the timeline box is as tall as the window and only its top part shows. The veil filled that box and the card was centred in it, below the window. The static check in headless Chrome used a timeline of a fixed height, so it did not show this.
- **Fix:** the card sits at the top of the veil, over the paused toolbar and ruler. The timeline's own layout is unchanged, since it also places its scrollbars.
- **Use this view's tooltip** (user): none while the button is disabled (PrimeVue's `{ value, disabled }` form); the wrapper that showed it on the disabled button is gone.
**Tested by the user (2026-10-21). Committed on the user's "commit" as `7ce12b8` on `feature/0.8.0-editing-trajectories`; not merged, not pushed.**

## 2026-10-21 (fourth entry): item 18, trajectory settings in a floating window (branch `feature/0.8.0-editing-trajectories`)
**Item 18** (user): the trajectory settings in a floating window; the switch stays in the panel.
- **TrajectoryControls.vue** (bottom of the right panel) keeps only:
  - the "Play trajectory for this clip" switch: on opens the window, off closes it;
  - a button (sliders icon) in place of the old collapse one, which opens the window again while the switch is on.
- **New `components/controls/TrajectoryWindow.vue`** (mounted in Main.vue; open state in `timeline/trajectoryWindow.js`):
  - **Not modal:** the timeline and the stage stay usable. It follows the clip the right panel edits (item 17); its title says "Trajectory · Clip N", with the clip's colour.
  - **Messages instead of the settings:** while the timeline plays; with no clip (a transition, a fade, an empty part, a description selected); for a clip that does not play its trajectory.
  - **Moving:** moved by its title and kept inside the window; the position is remembered (`localStorage`, try / catch: a private window gets the default, at the right of the stage). Esc or the cross closes it. Its Esc runs before exploration mode's, so the first Esc closes the window.
  - **Range:** inputs and a slider. While a slider handle is dragged, the stage (and the toolbar's frame counter) shows that handle's frame (`previewClipFrame`, useTimeline.js: the clip's own model and the shared one, as frameFit does). On release, the cursor's frame comes back.
  - **Other settings:** step, timeout, play in reverse. They make the same history entries as before; the Ctrl / Cmd + Alt + 1..4 range shortcuts moved here.
  - **The numbers:** the clip's length (from the keyframes as drawn; `timelineRevision`, cursorClip.js, follows the timeline's redraws, since the stored times are not reactive after an undo), the length the settings need, the speed (trajectory frames per second of video: 25 × step / timeout). A line says what happens: the whole range plays; or the last frame is reached after X s and stays for the last Y s; or the clip ends at frame N and needs Z s more.
  - **"Fit the clip to the trajectory"** (a button, disabled when the clip already fits) replaces the "Fit clip in timeline" switch. It acts once, all or nothing (`fitToTimeline`), with the same notice when the next item is too close. A clip is never made shorter than two steps. The stored `fit` flag is no longer read or written (the drag that switched it off is gone too).
- **New `timeline/trajectoryTooltip.js`:** on a clip that plays its trajectory (striped), a tooltip after 0.4 s: "Trajectory: frames 1–89, step 1" (", in reverse"). Uses the library's own hit test (`elementFromPoint`); hidden while dragging, on a click, a scroll or when the mouse leaves.

**Implied bump:** minor (0.8.0); no project-file change (the `fit` flag stays in old files and is ignored).
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- switch "Play trajectory" on: the window opens; off: it closes; the sliders button opens it again;
- move the cursor to another trajectory clip: the window follows it (title, colour); to a clip without a trajectory, a transition or an empty part: its message; play: the playing message;
- drag a range handle: the stage shows that frame, and goes back to the cursor's frame on release; type a range; step, timeout, reverse;
- the numbers and the line under them, for a clip shorter and one longer than the trajectory; "Fit the clip to the trajectory" (also with a clip right after it: the notice), then undo;
- move the window, close it, reopen it: same place (also after restarting the app); Esc closes it; while exploring, the first Esc closes the window, the second leaves exploring;
- hover a striped clip on the timeline: the frame range tooltip;
- a project saved with "Fit clip in timeline" on: opens normally; nothing re-fits by itself.

**Item 18, first round of the user's feedback (2026-10-21):**
- **The switch row at the bottom of the panel, always:**
  - Controls.vue's representations column is at least as tall as the panel (flex);
  - a spacer (10 px at least) pushes "Play trajectory for this clip" to the bottom;
  - the row is sticky with a z-index, so it stays over the representations when they scroll under it.
- **Bottom border:** the same 3 px border in the clip's colour as the top one.
- **The window's controls as in the old panel (screenshot):**
  - the range slider uses the representations' `opacity-slider` style (colours and size);
  - the range numbers stay editable but have no frame ("1 - 99", bold, as `slider-traj-input` was);
  - step and timeout are 1.5 rem high, with 1.6 rem buttons;
  - "Play in reverse" has its switch under the label.
- **Glimpse of a clip's settings at the end of a playback** (user: the last fade-out of mdposit.biomovies and of another project; a fade-out in the middle is fine):
  - **cause:** while the timeline plays, what is under the cursor (cursorClip.js, item 17) stays where the playback started. When the playback stopped at the last keyframe, the playing state went off, and for the 150 ms before the cursor rested, the window and the panel showed that clip's settings (Clip 2). Then the fade-out took over;
  - **fix:** the end of a playback makes the cursor rest at once (`restCursorAt`, from a `flush: 'sync'` watch on the playing state, useTimeline.js), before anything is drawn with the playing state off. Pausing in the middle of another clip no longer shows the previous one for a moment either.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Committed on the user's "commit" as `e33fd04` on `feature/0.8.0-editing-trajectories`; not merged, not pushed.**

## 2026-10-21 (fifth entry): item 19, trajectories through transitions, A and B (branch `feature/0.8.0-editing-trajectories`)
**Item 19** (user, refined 2026-10-20): the trajectory goes on during a transition between two clips that both play their trajectories.
- **New `src/modules/timeline/transitionFrames.js`** (pure, checked in node with esbuild on the roadmap's examples):
  - `clipSpeed`: step / timeout, negative in reverse;
  - `planTransition({ fA, fB, sA, sB, aEnd, bStart })`:
    - `span`: the timeline steps from the first clip's last keyframe to the second's first;
    - `expected` = span × (sA + sB) / 2;
    - `kind`: 'ramp' (the ramp's shape, scaled to the frames there), 'even' (clips in opposite directions), 'still' (fA = fB) or 'backwards';
    - `mismatch`: 'stop', 'slow' (< 0.5) or 'fast' (> 2), never under 2 expected frames;
    - `frameAt(time)`;
  - `transitionFixes`: start the second clip at fA + expected, or end the first at fB − expected. The second fix is offered only when the first clip reaches the end of its range; both as valid ranges or null;
  - **results:** 89 → 93 at speed 1 over a 1 s transition (span 27): slow at 0.15, fixes 116 / 66. 1 → 0.5: expected 20, start at 109. 89 → 116: an exact ramp, frame by frame.
- **structureStorage.js `getTransitionTrajectory(trans)`:** both clips' settings, times, fA (`fitFrameAt` at the first clip's end, so a clip cut short counts as cut), fB, the speeds and the plan. null for fades, a clip not playing its trajectory, or no trajectory / fit playback: those keep a fixed frame per side, as before.
- **useTimeline.js:**
  - `ownerFrame` gives both sides of such a transition the planned frame (clamped: fA before it, fB after it), so the chains are created on it and `resyncOwnerFrames` after an undo uses it;
  - `setFrameActions` also moves the shared model (measurements, labels) and the toolbar's frame counter;
  - `syncIdleClipFrames` now also places the other transitions' sides, so entering a transition does not show one stale frame.
  - The export already waits for every seek (`seeksIdle`).
- **B, the warning:**
  - a round "!" badge in the warning colour on the transition (timelineLook.js);
  - the hover tooltip: "Trajectory: frames 89 → 93 (slow motion)";
  - when the cursor stops on such a transition, a notice in the timeline bar says what happens, with buttons "Start Clip N at frame X", "End Clip M at frame Y" and "Keep it". It comes once per situation in a session, and not while a video is made. The notice bar can now hold buttons (`message.actions`, TimelineNoticeMessage.vue);
  - the trajectory window, with the cursor on the transition, shows "Clip 1 → Clip 2", the frames, the time, the speed, the same text and the same fixes;
  - a fix is one history entry ('trajectories', range).
- **Change from the plan, 'backwards'** (the second clip starts behind where the first ends, e.g. two full ranges, 99 then 1): playing those frames back through the transition would rewind the trajectory, so each side keeps its own frame and they cross-fade as before. It is not flagged (no fix fits in the trajectory: 126, −26); the window and the tooltip describe it.
- **Not done:** C, the preview window (optional, later). Performance not measured: both sides and the shared model now seek on every tick of such a transition (3 seeks instead of 0); to check on sars-cov.biomovies (surfaces, 52 k atoms).

**Implied bump:** minor (0.8.0); no project-file change.
**Checks:** eslint, build, package, codesign OK; transitionFrames.js in node. **Not yet tested by the user.**
**To test:**
- two trajectory clips with a transition, where clip 2 starts at the frame clip 1 would reach at the same speed (89, then 89 + the transition's steps): smooth through the transition, no badge;
- clip 2 starting at 93: slow motion, badge, the notice when the cursor stops there; each fix, then undo; "Keep it": the notice does not come back for the same situation;
- clip 2 starting at 89: the trajectory stops ("stop");
- two full ranges (99 then 1): cross-fade as before, no badge;
- one clip not playing its trajectory, or a fade: as before;
- playback smoothness in a heavy project (sars-cov.biomovies), and a video export across such a transition.

**Item 19, first round of the user's feedback (2026-10-21):**
- **Vue warning "Property transition was accessed during render but is not defined"**, and the window showing "Place the timeline cursor on a clip" on a transition: `transition` was missing from TrajectoryWindow.vue's returned values.
- **Double image while dragging or stepping over a moving transition** (mdposit.biomovies, screenshots 01-05; the exported video was right):
  - **cause:** each side has its own model, moved by its own seek. While one side showed the new frame the other still showed the old one, and the cross-fade showed both. Molstar also draws between the representations it rebuilds. The export waits for every seek before rendering a frame, so it never showed this;
  - **fix:** `setFramesTogether` (useTrajectories.js) moves both sides and the shared model in ONE state update. With `hold`, the plugin's render loop is stopped (no drawing) while it runs and started again right after, with one frame drawn before the next update holds it. It is coalesced like the seeks, and leaves the loop alone while the export runs it (`setLoopControlledElsewhere`, useExport.js);
  - `setFrame` now reads the frame a node shows from the state tree (its modelIndex) instead of remembering it, since a node can also be moved by a group update;
  - checked in node against a mock plugin: coalescing (1, then the last one asked for), nothing when already there, a node removed meanwhile (no endless loop), the export's loop untouched, `setFrame` after a group update.
- **The notice could not be seen again after the first time:** a click on a transition (pressed and released at the same place) now shows its notice again (`transitionNotice.js`, the click found by trajectoryTooltip.js's hit test), also after "Keep it". Stopping the cursor on it still shows it once per situation.
- **trastras.biomovies explained:**
  - its clips are 1.2 s long while a 1-99 range at step 1, timeout 1 needs 3.92 s, so every clip is cut short (it ends at frame 31);
  - with 1-99 / 1-99, clip 2 ends at 31 and clip 3 starts at 1: "backwards", so the old cross-fade (31 and 1) plays, looking stopped, with no badge;
  - with 1-47 / 47-99, clip 2 still ends at 31 (cut before 47), so the transition plays 31 → 47 to join clip 3;
  - the transition's text now says when the first clip is cut short ("Clip N ends at frame 31, before the end of its range (47)...").
- **C:** marked as not planned in the roadmap (the user doubts its use).
- **Asked the user:** what a "backwards" transition should do (keep the cross-fade without a badge, the cross-fade with a badge and an explanation, or play the frames back with a badge), with a 99-frame example.
**Checks:** eslint, build, package, codesign OK; node checks of `setFramesTogether`. **Not yet tested by the user.**

**Item 19, second round (2026-10-21):**
- **The "!" after a range change** (user: it only appeared once the cursor moved): the badges are worked out when the timeline is drawn, and a change in the trajectory window (range, step, timeout, reverse, a fix) only redrew the stage. The window now redraws the timeline at once, so the "!" appears, and disappears once the range is fixed. A notice still shown about a transition whose change of speed has been fixed now closes as well. The notice bar can close notices by tag (`timelineNoticeBus.js`, TimelineNotice.vue), since PrimeVue 3's toast service only clears a whole group.
- **Decision on 'backwards' (user: option B):**
  - the old cross-fade is kept (each side on its own frame);
  - the transition gets the "!", the tooltip "frames 99 and 1 cross-fade (it starts again)", and the notice "The trajectory starts again in this transition";
  - the fixes are offered when they fit in the trajectory (50 then 30: start clip 2 at 77, or end clip 1 at 3, checked in node). Otherwise the text says how to keep it moving (99 then 1: no fix fits).
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Committed on the user's "commit" as `e13007c` on `feature/0.8.0-editing-trajectories` (items 17, 16, 18 and 19 of 0.8.0 are all on this branch now); not merged, not pushed.**

## 2026-10-21 (sixth entry): before 0.8.0, a log message and moving one keyframe (branch `feature/0.8.0-editing-trajectories`)
**"task_policy_set TASK_CATEGORY_POLICY / TASK_SUPPRESSION_POLICY: (os/kern) invalid argument (4)"** (user: in the main process console, now and then):
- **Source:** Chromium's own logging (base/process/process_mac.cc), not biomovies. When Chromium moves a child process between the foreground and background roles (`Process::SetPriority`: the category policy, then the App Nap suppression policy, hence the pair of lines), macOS refuses the change with KERN_INVALID_ARGUMENT. Most likely, the process has just exited, or is one whose role cannot be changed.
- **Effect:** the process keeps its role; nothing in the app depends on it.
- **Already set:** the main window has `backgroundThrottling: false` (the export fix), so the editor's renderer is not slowed down in the background anyway.
- **No change made:** silencing Chromium's error log (`--log-level=3`) would also hide the GPU / WebGL errors that matter for Mol*.

**Moving one keyframe** (user: "move selected keyframes" to the left / right with only one keyframe selected):
- the selection snapshot of the move buttons (`multipleKFsPush` / `multipleKFsPushC`, useTimeline.js onSelected) is now taken from one keyframe up, and Timeline.vue's `pushFrames` moves from one up. `moveFrames` already checked every moved keyframe against its neighbour (2 steps inside an item, 1 between items, not before 0) and updated the stored times;
- a keyframe moved alone with the cursor on it takes the cursor along and stays selected (as if clicked at its new place), so the stage shows that keyframe and a camera change still goes into it. `onTimeChanged` skips its deselection once (`keepSelectionOnNextTimeChange`), and `settings.selectedKeyframe` gets the new time;
- buttons, menu items and Cmd / Ctrl + Shift + arrows alike. Join still needs exactly two keyframes.

**Implied bump:** part of 0.8.0 (minor); no project-file change.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**

**Moving one keyframe, second round** (user: both buttons stayed disabled with one keyframe selected, screenshot no-move.png):
- **cause:** clicking a keyframe puts the cursor on it (`setTime` in onSelected). The cursor move clears the timeline's selection (onTimeChanged → `deselectAll`), which calls onSelected again, nested, with nothing selected, and that emptied the move snapshots (`multipleKFsPush` / `multipleKFsPushC`). The keyframe still looked selected because `setKeyframe` marks it in the model afterwards;
- **fix:** both single-keyframe paths of onSelected (clip and description) put the snapshots back right after the cursor move (`restoreMoveSnapshots`).
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Tested by the user (2026-10-21: "Perfect"). Committed on the user's "commit" as `51ce3ec`, before the merge and the 0.8.0 release.**

**Release 0.8.0** (2026-10-21):
- `feature/0.8.0-editing-trajectories` fast-forwarded into `master`;
- version bumped with `npm version 0.8.0 --no-git-tag-version` (package.json and the two root entries of package-lock.json);
- CHANGELOG entry: roadmap 16 to 19, plus everything since 0.7.0 (undo / redo speed, structure codes, split and join, timeline look, notices, descriptions before, single keyframe moves, fixes);
- commit "Release 0.8.0", annotated tag `v0.8.0` ("biomovies 0.8.0", as v0.7.0); not pushed (the user pushes).
Next (release plan): 0.9.0 with 11 (stereoscopic export) and 15 (animated descriptions).

## 2026-10-21 (seventh entry): release notes unified
- The published GitHub releases (v0.6.0, v0.6.1, v0.7.0) had drifted apart: an H2 heading or a bold first line, different section names and bullets, small changes listed, missing standard notes. They are rewritten in one style, and the 0.8.0 text is written in it: `docs/releases/vX.Y.Z.md`, with the style guide in `docs/releases/README.md`.
- The user pastes them into GitHub: no `gh` CLI here, and the GitHub connector failed to connect.
- From now on every release comes with its `docs/releases/vX.Y.Z.md` (user, 2026-10-21; saved as a standing preference).

## 2026-10-21 (eighth entry): item 11, stereoscopic videos (branch `feature/0.9.0-stereoscopic`, for 0.9.0)
**Item 11** (roadmap): 3D videos.
- **Mol*'s stereo camera not used** (mol-canvas3d/camera/stereo.js, read in full):
  - its default eye separation (0.062) is far too small for structures tens of Å across (no visible depth);
  - it moves the eyes along the world's x axis (`view × T`), not the camera's;
  - its side by side image gives each eye a narrower view instead of the whole frame squeezed, which is what 3D TVs and headsets expect.
- **New `src/modules/videos/stereo.js`** (pure, Mol*'s linear algebra only):
  - layouts: side by side half width, side by side full width, top and bottom half height, anaglyph;
  - `stereoGeometry`: the output size, the eye's render size and place, and the "anamorphic" factor: the half layouts render each eye directly at its squeezed size with the projection of the full frame, so they cost one normal frame;
  - `applyEye` turns the image pass's camera, just updated, into one eye's. The screen plane (no parallax) is at the camera's target, moved by `screenPlane` × 0.8 × the scene radius. Perspective: eyes `depth` × 1/20 × the screen distance apart along the camera's right axis, off-axis frustum (P[8]), `isAsymmetricProjection` on (needed by Mol*'s sphere impostors). Orthographic: the view turns ± half of `depth` / 20 rad about the vertical axis through the screen plane's centre;
  - `resetEye`: clears the flag and Camera.update's cached matrices, so the next update rebuilds them all;
  - `anaglyph`: Dubois' red / cyan matrices, clamped.
- **Checked in node on a real Mol\* Camera** (esbuild):
  - the target has no parallax in both modes;
  - 20 Å in front: 16 px of crossed parallax at Full HD width (13 px orthographic); 20 Å behind: 11 px the other way;
  - a reset camera is identical to a fresh one;
  - the half side by side squeeze keeps the full horizontal field;
  - grey stays grey in the anaglyph.
  First run: the clamp of the screen plane (near × 1.5) put it behind the target, since Mol*'s near plane is at the front of the scene sphere; now near × 1.05.
- **useExport.js:**
  - `renderEye`: the image pass's camera `update` is followed by the eye's changes, for one render only;
  - `renderStereoFrame`: both eyes, then the layout, or the anaglyph mix. The captions and the logo are drawn in each eye at the same place (on the screen plane), squeezed with the eye in the half layouts;
  - the output size and the encoder check follow the layout;
  - `getEncodableSizes(layout)`;
  - `renderStereoPreview`: the current moment in 3D at 640 px, between two frames of the stage, as Mol*'s screenshots are made;
  - the result says its layout.
- **ModalExport.vue** (videos only):
  - "3D" select, and when on, *Depth* (0.25 to 2.5, default 1) and *Screen plane* (nearer / centre / farther) sliders;
  - a 3D still of the current moment, redrawn when a setting changes (instead of a preview on the stage, since Mol*'s live stereo is not usable);
  - a note per layout (how to watch it, how long it takes);
  - the sizes available for the layout; the live preview while rendering is fitted (side by side full width is 32:9); the result line says "3D …";
  - settings kept per session like the others.
- **Saving:** the file name gets the layout (`_3D-SBS-half`, `_3D-SBS-full`, `_3D-TB-half`, `_3D-anaglyph`; background.js `export-save`). No 3D metadata is written in the MP4.

**Implied bump:** minor (0.9.0); no project-file change.
**Checks:** eslint, build, package, codesign OK; stereo.js in node. **Not yet tested by the user.**
**To test:**
- each layout at Full HD: the 3D still in the window (depth and screen plane change it), then a video;
- side by side half width and top and bottom on a 3D TV or a headset, the anaglyph with red / cyan glasses, side by side full width (3840 × 1080) in a player;
- captions readable (on the screen plane), the logo;
- a perspective and an orthographic camera;
- a trajectory project;
- 4K full width is offered only if the computer can encode 7680 × 2160;
- GIF: no 3D option.

**Item 11, first round of the user's feedback (2026-10-21):**
- **"Unhandled Promise Rejection: ERR_ABORTED (-3) loading http://localhost:5173/#/"** (first `npm run electron:serve`, gone on the second): Vite pre-bundled the new import (Mol*'s camera module) and reloaded the page while it was still loading, aborting the first load. `loadRoute` (main-process/routing.js) now catches ERR_ABORTED only (the reload shows the app) and still opens the DevTools.
- **Screen plane slider:** its label changed length and the slider's width with it. Now "nearer" / "centered" / "farther" (user's words) in a fixed width.
- **Blank 3D still** (the cursor at the start of a fade in, or on an empty part):
  - the still now shows the cursor's moment when it is on a clip, else the middle of the nearest clip (`stereoPreviewTime`, useExport.js);
  - the cursor is moved there (and the stage settled) while the window is open, and put back where it was when the window closes;
  - stills asked for while one is being drawn are merged.
- **SBS full width at 4K: a "corrupted" file** (blink-structure_3D-SBS-full-4K.mp4):
  - **cause:** read from its boxes, it was VP9 (`vp09`) at 7680 × 2160. H.264 is not available here at that size, and the export took the next codec, which QuickTime and most players cannot play in an MP4;
  - **fix:** the codec is H.264 wherever this computer has it (`videoCodecFor`, also for the sizes offered); VP9 / AV1 only on a computer with no H.264 at all. 4K side by side full width is now "not available here".
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**Committed on the user's "commit" as `1681120` on `feature/0.9.0-stereoscopic`; not merged, not pushed.**

**Item 11, second round of the user's feedback (2026-10-22):** anaglyph OK; a VR headset still to try; no 3D TV at hand. "The 3D still" in the test list is the small 3D picture in the export window, under the 3D settings.
- **Black 3D still, "Error: empty textures are not allowed" at useExport.js:307** (membrillo.biomovies, once; gone after a restart; the video itself was fine):
  - **cause:** line 307 is `pass.setSize(1, 1)`, which shrinks the image pass after the still. Mol*'s ambient occlusion pass (mol-canvas3d/passes/ssao.js `setSize`) makes its textures floor(size × min(1, 1 / devicePixelRatio)) wide, so 0 × 0 at 1 px with a pixel ratio above 1. This Mac has the external 1920 × 1080 as main screen (ratio 1) and the built-in Retina (ratio 2); with the window on the built-in screen (or the app zoomed in) it threw after the still was rendered and before it was drawn, so it stayed black;
  - **reproduced** on Mol* 5.6.1 in headless Chrome: an image pass going from 1920 × 1080 to 1 × 1 throws at ratio 2 and not at ratio 1; to 64 × 64 it works at both;
  - **also in 0.7.0 and 0.8.0:** every video export ends with the same shrink, in the same try as the restart of the stage's render loop and the cursor's return. On a Retina screen the shrink threw first, so after an export the stage was never drawn again (until the project was reopened) and the cursor stayed at the end. Not seen here, since the main screen has ratio 1;
  - **fix:** `releaseImagePass` shrinks to 64 × 64 (above 0 up to a pixel ratio of 64) in its own try; after the still is drawn, and after the stage's loop is started again.
- **Still black for about a second in some trajectory projects:** the still's canvas is made again (black) whenever 3D is switched on or the window opens, and the first still may move the cursor to a fuller moment (cursor at the start of a fade in, on a transition): the stage then loads that trajectory frame (seek and representations rebuilt, longer for big systems and surfaces) before the still is rendered. It has nothing to do with the atom count otherwise. Now "Drawing the 3D still…" shows over it until the first still ("The 3D still could not be drawn" on an error).
- **Descriptions out of the screen: tried, then dropped** (user: captions readable but flat; the logo is fine):
  - tried: a "Descriptions" slider in the 3D settings (their own crossed parallax, 0 to 2 % of the frame width, default 1 %). Each eye's copy was shifted by half of it; in the anaglyph the descriptions were drawn into each eye before the red / cyan mix. Checked in headless Chrome on the real functions (parallax, frame edges, 2D captions unchanged);
  - **user, after testing: "texts look weird, worse than before. Leave them flat again."** High-contrast text with parallax gets red / cyan fringes and ghosting through the glasses, which is worse than text on the screen plane;
  - reverted: stereo.js, the caption drawing in useExport.js and the window are back to the committed code. The descriptions stay on the screen plane, in their own colours, and so does the logo. Not to be tried again unless the user asks.
- The still's message was checked on a static copy of the window (centred on the still).

**Implied bump:** part of 0.9.0 (item 11, minor); no project-file change. The shrink fix also concerns 0.8.0 on Retina screens, but there is no 0.8.1: it ships with 0.9.0 (user, 2026-10-22).
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- the window on the MacBook's own screen: the 3D still is drawn; make a short Preview video, then rotate the stage and move the cursor: the stage responds and the cursor is back where it was (before the fix it froze);
- the trajectory project where the still was black for about a second: Create Video, pick a 3D layout: "Drawing the 3D still…" with a spinner instead of the black, until the still appears;
- descriptions in 3D: flat and readable again, as in the first round.
**Tested by the user (2026-10-22): all OK.**
**Committed on the user's "commit" as `3a15879` on `feature/0.9.0-stereoscopic`; not merged, not pushed. Item 11 is done (a VR headset still to try).**

## 2026-10-22: item 15, animated descriptions -- first part, fades (branch `feature/0.9.0-animated-descriptions`, for 0.9.0)
**Item 15** (roadmap), in its recommended order: fades first (this entry), then position / opacity / size at the first and last keyframe, then presets only if the user wants them. The branch starts from `feature/0.9.0-stereoscopic` (`858ef2c`), so 0.9.0 stays one line of commits.
- **New `src/modules/captions/captionFades.js`** (pure; checked in node, 12 cases):
  - `fadeIn` / `fadeOut`, in ms, in the description's props; 0 or missing means none, as in every older project;
  - `fadeDurations`: fades longer than the description together (it was made shorter afterwards) are shortened in proportion, so that they meet;
  - `fadeOpacityAt`: linear, 0 at the first keyframe, 1 once the fade in is over, 0 at the last keyframe.
- **Editor:**
  - `setFrameActionsC` passes the time; `setCaptionsVisibility` sets the description's opacity for it;
  - while the right panel edits a description, the stage shows it whole (main.css `.caption-editing`, set by Caption.vue): at its first keyframe the fade in would hide it;
  - a position change only swaps the position class (it used to remove every class).
- **Panel (Caption.vue):** "Fade in (s)" and "Fade out (s)", with tooltips:
  - 0.1 s steps; each at most what the other leaves of the description's length (which follows the timeline's redraws, `timelineRevision`);
  - one history entry per change, debounced like the other fields; the timeline is redrawn at once.
- **Timeline (timelineLook.js):** a description's bar ramps its opacity over each fade, like the gradients of the clip fades; down to 0.15 at the outer end, so the bar keeps showing where the description is.
- **Export (useExport.js):** each description is drawn at the opacity of its fades for the frame's time, worked out from the project's data (so the editing look never gets into a video); also on the 3D still.
- **Checked in headless Chrome (static copies):** the bars on both timeline themes; the two inputs at panel widths of 180 px (the narrowest before the panel hides its contents: labels wrap as "Background color" does, a fade of 10 s or more is cut) and 290 px.
- **File:** new optional props `fadeIn` / `fadeOut` on descriptions; new descriptions get 0. An older app ignores them (its descriptions just do not fade).

**Implied bump:** minor (0.9.0), additive props with a default.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- click a description keyframe: Fade in / Fade out in the panel; set 1.0 and 0.5: the bar shows the ramps at once, and the stage keeps showing the description while the panel is open;
- click elsewhere, or play: the description fades in after its first keyframe and out before its last one; scrub through it;
- undo / redo a fade change; save, close, reopen;
- drag a keyframe to make the description shorter than its two fades: they shorten together (the ramps meet);
- a Preview video, a GIF and a 3D video with fades;
- an older project: its descriptions as before, with both fades at 0.
**Tested by the user (2026-10-22): "all perfect".**
**Committed on the user's "commit" as `534d22a` on `feature/0.9.0-animated-descriptions`; not merged, not pushed.**

## 2026-10-22 (second entry): item 15, animated descriptions -- second part, position / size / opacity at the first and last keyframe (branch `feature/0.9.0-animated-descriptions`)
**Item 15**, second part (roadmap: "keyframed properties, like clips ... slide in, grow, drift").
- **Model (new `src/modules/captions/captionAnimation.js`, pure; checked in node, 16 cases):**
  - in the description's props: `position` (one of the nine places, as before), `x`, `y` (dragged from there, in heights of the frame: a video keeps the stage's height, so a description dragged next to a part of the structure stays next to it), `size`, `opacity`: its values at the first keyframe, and all along when `animate` is off;
  - `animate` (off by default): its values at the last keyframe are in `end` ({ position, x, y, size, opacity }) and it changes from one to the other along the description, eased by `easing` (linear, ease in, ease out, ease in and out; default in and out). Turning it on copies the first keyframe's values to the last, so nothing moves until one is changed; off drops `end`;
  - the place is interpolated as fractions of the frame (0, .5, 1) for both the point of the frame and the point of the description on it, so a description moving from one place to another stays inside the frame all the way;
  - the fades (first part) multiply the opacity.
- **Stage:**
  - main.css's `.caption` places every description from variables (`--fx`, `--fy`, `--dx`, `--dy`) instead of the nine fixed rules: the point of the description at those fractions on the same point of the stage, 10 px in from its edges and from the side mattes, moved by the offset in stage heights (`--stage-h`, set by MolstarViewport.vue from a ResizeObserver on `#stage`). A size container (container units) was not used: it would have made `#stage` a stacking context;
  - new `captionDom.js`: the element made from the props (useCaptions.js and commonRepresentations.js made it each on their own) and set for a state (variables, font size, opacity);
  - useCaptions.js `refreshCaption`: a description set for a time (the cursor's by default), from each moment of the timeline and after each change of the panel.
- **Panel (Caption.vue):**
  - "Animate" switch, with a tooltip;
  - when animated, "First keyframe" / "Last keyframe" buttons: lit for the keyframe the cursor is on, which is the one the panel sets (and how the stage shows it); a click puts the cursor on that keyframe and selects it, as a click in the timeline does. Between them, a hint, and Position / Font size / Opacity are disabled;
  - Position (as before, now per keyframe; choosing a place clears the drag), "· moved" and a button to undo the drag; Font size moved down here (per keyframe); Opacity (new, 0 to 100 %); Easing when animated;
  - narrow panel: the keyframe buttons and the Position label shorten with an ellipsis (they had widened the grid by 44 px at 200 px; the committed panel does not overflow there either); the undo-drag button in the panel's text colour.
- **Drag on the stage:** the description the panel edits is outlined (dashed, the exploring colour) and can be dragged (move cursor) where it can be set; the drag sets the offset of that keyframe and keeps 24 px of it on the stage (a slide in can start almost out of the frame). While edited it shows at least 35 % opaque and without its fades (it was fully opaque in the first part), so a description set to 0 % at a keyframe can still be seen and dragged there.
- **Timeline:** a description's bar is as opaque as the description along it (0.15 to 1): the fades as before, and its own opacity when it changes between the keyframes (stops along the eased curve).
- **Export:** each description drawn from its state at the frame's time (place, offset, size, opacity, fades) with the same placement as the CSS.
- **Status bar:** the stage hint says the description can be dragged while a description keyframe is selected.
- **Checked in headless Chrome:**
  - the nine places with the new CSS exactly where the old rules put them, with and without side mattes;
  - the CSS and the export's formula agree, offsets and in-between moments included (within 0.2 px);
  - the export of descriptions that do not change pixel-identical to the previous one (with a fade, without a background);
  - the panel at 200 and 290 px, both themes (static copies).
- **File:** new optional props `x`, `y`, `opacity`, `animate`, `end`, `easing`; old projects unchanged (defaults). An older app shows a description with its first keyframe's place and size, without the drag, the opacity or the change.

**Implied bump:** minor (0.9.0), additive props with defaults.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- an older project: every description where it was, as in a video made before;
- click a description keyframe: the description is outlined; drag it on the stage; Position "· moved", the undo button; choose another place; Font size, Opacity; undo / redo each;
- Animate on: First / Last keyframe buttons; set the last keyframe somewhere else, bigger, more or less opaque; play and scrub; try each easing; the bar follows the opacity;
- a slide in: first keyframe almost out of the frame (24 px left on the stage), last one in place, with a fade in;
- a description at 0 % opacity at a keyframe: still seen (35 %) and draggable while edited, invisible when playing;
- the side mattes on (Tools): the descriptions keep their place relative to the video frame;
- resize the stage (dividers, window): dragged descriptions stay next to the same part of the structure;
- Preview, GIF and 3D videos of an animated description: as on the stage;
- save, close, reopen; a template.

**Item 15, second part, first round of the user's feedback (2026-10-22):** both the fades and the opacity change at once "a bit confusing, but it adds more options": kept.
- **Undo-drag button:** when the description is animated its tooltip says it changes the keyframe the cursor is on only, naming it, and that the other keyframe keeps its own position (a tooltip, not a confirmation: the action is undone with Cmd + Z like the others).
- **Help icons:** a space between each label and its (?) (`&nbsp;`, as the representations' panel does: "Selection ?").
- **Fade fields:** as high as the panel's other inputs (24 px instead of 36): the two arrow buttons share the height (12 px each, smaller arrows).
- **Animate row:** the same gap above it as the other rows (`mt-1`, was `mt-2`).
- **Question, "the bar follows its opacity":** the bar is as see-through as the description at each moment; the Opacity slider shows on it only below 100 % (an animated 20 % to 100 % goes from faint to solid; a constant 50 % is a paler bar), so with 100 % only the fades' gradients show.
- Checked on a static copy of the panel (both themes): heights measured (text field 24, dropdown 23.4, fade fields 24).
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**

## 2026-10-22 (third entry): item 15, animated descriptions -- third part, appear / disappear effects (the presets) (branch `feature/0.9.0-animated-descriptions`)
**Presets** (roadmap: "slide in from a side, typewriter, highlight"). Asked the user (two options): presets that only fill the second part's settings (a slide lasting the whole description, no typewriter or highlight), or appear / disappear effects generalising the fades. **User: appear / disappear effects.** The second part is not committed yet; this goes on top of it.
- **New `src/modules/captions/captionEffects.js`** (was captionFades.js, renamed; pure; checked in node, 18 cases):
  - `fadeIn` / `fadeOut` stay the durations (their names come from the first part), and `appear` / `disappear` say which effect (missing: 'fade', so every saved fade works as before);
  - Appear: Fade, Slide from the left / right / top / bottom (from just outside the frame, decelerating), Grow (scaled up from 0 about the description's point on its place), Typewriter (letters at a steady pace, the box at its full size from the start), Highlight (the background sweeps in from the left behind the text; without a background it fades, and the menu disables it);
  - Disappear: Fade, Slide to a side (accelerating away), Shrink;
  - `effectsAt` gives fade, presence (a linear 0 to 1 at the ends, whatever the effect: the timeline's ramps), slide, scale, reveal, sweep; `slideOffset` the px to just outside the frame; `effectDurations` (was fadeDurations): the two shortened together when longer than the description.
- **Stage (captionDom.js, main.css):** the slide as `--sx` / `--sy` px (measured on the box after its size and text are set; the frame is the stage less the side mattes), the scale as `--scale` about the description's point (`transform-origin` at its fractions), the typewriter as a hidden span keeping the letters' room, the highlight as a background gradient; all left aside while the panel edits the description, as the fades were.
- **Export:** the same, from the data: the box placed and slid by the same formula, scaled about the same point, the letters typed so far where the whole text goes, the background swept; the text from the props (no longer the element's text, which the typewriter cuts).
- **Timeline:** the ramps at the ends of a description's bar show every effect's duration (they showed the fades').
- **Panel (Caption.vue):** "Fade in (s)" / "Fade out (s)" became **Appear** and **Disappear**, each an effect menu and its duration on one row ("None" for instant = a duration of 0; choosing an effect with none gives it half a second, or what the other end leaves).
- **Checked in headless Chrome:** descriptions without the new effects exported pixel-identical to the committed ones (plain, mid fade in, mid fade out, no background); a slide from each side and a grow, mid effect, placed on the stage where the export's formula puts them (within 0.2 px; the grow keeps its corner); typewriter (half typed, the box as wide as the whole text), highlight (sweeping gradient, then the plain background); the export of each effect mid way. The panel's rows (static copy): fit at 290 and 200 px (the effect name shortens at 200), fields 24 px high.
- **File:** new optional props `appear`, `disappear`; an older app shows them as fades of the same durations.

**Implied bump:** minor (0.9.0), additive props with defaults.
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- a description with each Appear effect (0.5 to 1 s) and each Disappear effect; play, scrub, and look at the timeline ramps;
- Typewriter and Highlight on a description with a background; Highlight disabled (and "needs a background") without one;
- None and a duration: choosing an effect with None gives 0.5 s; typing 0 shows None;
- effects together with Animate (a slide in, then a drift to another place) and with the side mattes on;
- a project saved with fades: they play as before, shown as Fade;
- Preview, GIF and 3D videos with each effect.
**Tested by the user (2026-10-22): "ok" (the second part and its first round of fixes, and the effects).**
**Committed on the user's "commit" as `cf02671` on `feature/0.9.0-animated-descriptions` (the second part and the effects together); not merged, not pushed.**

## 2026-10-22 (fourth entry): descriptions -- cloned after / before, split and join (user request; branch `feature/0.9.0-animated-descriptions`)
**User:** "add cloned description after/before" and "cut/join description", as clips have them.
- **Cloned description** (useCaptions.js `cloneCaption`; New menu "Cloned Description After / Before", app menu Timeline > New "Create New Cloned Description (Before)", no shortcut key: Alt + Cmd + D is the Dock's):
  - a copy of the selected description (its text, look, animation and effects), as long as it, after or before it where createNewCaption puts a new one: createNewCaption and cloneCaption share `placeCaption`;
  - getNextTimelineGapC / getPreviousTimelineGapC take the length (they always used kf_gap, 1 s).
- **Split** (`splitCaption`; the toolbar's scissors and Cmd + Shift + X, now "Split Clip or Description at Cursor"):
  - Ctrl + click a description where it must be cut (a whole description selected: `selectedWholeCaption`, both its keyframes and no clip keyframe), then split: it ends at the cursor and a copy starts one step later, ending where it ended; each part at least split_min (0.2 s);
  - the cut must be outside its appear and disappear effects (a toast says so);
  - what plays does not change (captionAnimation.js `splitCaptionProps`): the first part keeps the appear effect, the second the disappear one; an animated description goes on from where it was, exactly: a keyframe can now hold its place as fractions of the frame (`fx`, `fy`, when cut between two of the nine places; `position` is then the nearest, for the panel, which shows "· moved"), and a part covers its stretch of the easing curve (`easeFrom`, `easeTo`), so an eased motion does not stop at the cut.
- **Join** (`joinCaptions`; the toolbar's join button and Cmd + Shift + J, now "Join Clips or Descriptions"):
  - select the last keyframe of a description and Shift + click the first keyframe of the next one (structureStorage `getJoinableCaptions`); with clip keyframes in the selection, clips are joined as before;
  - the first takes the place of both (`joinCaptionProps`): its text and look (asked first when the second's differ), appearing as it did and disappearing as the second did, going from its own values to the second's (animated when they differ or either part was);
  - the two parts of a split give the description back exactly (their stretches of the same curve together).
- **Panel:** choosing a place or the undo-drag button also clears the fractions; a new easing clears the stretch of curve; turning Animate off and on as well.
- **Status bar:** "Ctrl + click: whole clip or description".
- **Checked in node:**
  - split, 24 cases: every part plays as the original at every moment (largest difference 1e-14), with effects, for each easing, moving between two places, split twice; join gives the original back exactly (also three parts); unrelated descriptions joined as described;
  - the reworked captionAnimation.js against the committed one, 7 kinds of description that exist today, 707 moments: identical (difference 0).
- **File:** new optional values `fx` / `fy` in a description's keyframes and `easeFrom` / `easeTo` (only after a split); an older app shows such a description at the nearest place and on the whole curve.

**Implied bump:** minor (0.9.0).
**Checks:** eslint, build, package, codesign OK. **Not yet tested by the user.**
**To test:**
- click a description keyframe, New > Cloned Description After and Before (also with no room before it: the toast); the copy is as long, looks and moves the same;
- Ctrl + click a description in its middle, split (scissors or Cmd + Shift + X): two descriptions, nothing changes when playing; with an animated one (moving, growing, fading) too; then select the first part's last keyframe and Shift + click the second's first keyframe, join: the original back; undo / redo each;
- split near an end or inside an appear / disappear effect: the toasts;
- join two different descriptions: the question, then the first's text with the second's disappear;
- the split and join of clips: as before.
**Committed on the user's "commit" as `72cb974` on `feature/0.9.0-animated-descriptions`; not merged, not pushed.**

## 2026-10-22 (fifth entry): proposal only -- fades inside the clips (user question, nothing implemented)
**User:** do with the clips what was done with the descriptions' fades: the fade inside the clip, drawn as a gradient on its bar, set in a new section at the bottom of the right panel (like the trajectory one). "Propose something before doing it."
**Today:** a Fade In / Fade Out is an item of its own (a transition with one side: `trans_in` / `trans_out` on the clip, its own keyframes one step from the clip's, its own copies of the clip's representations, measurements and labels, faded by transitionControls.js getSequencedAlpha). It adds time before / after the clip; during it the camera holds the clip's first / last view (both its keyframes take that orientation, storeNewFade) and a trajectory holds a frame (item 19).
**Proposed:**
- `fadeIn` / `fadeOut` (ms) on the clip's entry (additive, minor); the clip's own representations (and measurements, labels) faded during its first / last seconds by the same one-sided schedule (getSequencedAlpha), back to exactly their own opacity outside; the camera and a trajectory keep playing as the clip does;
- the clip's bar with ramps as the descriptions' (timelineLook.js); a bottom section of the panel, "Fade in (s)" / "Fade out (s)", above the trajectory switch when there is one; whole on the stage while a clip keyframe is selected (camera editing);
- together at most the clip's length; a fade out disabled when a transition follows the clip (and a fade in when one precedes it): the transition cross-fades from the clip at full opacity;
- split / join / clone of clips carry them as for descriptions; the export needs nothing (frames go through the timeline).
**To decide (asked):** what becomes of the Fade In / Fade Out items: (A) replaced -- no new ones, old projects keep theirs working, with a "make it part of the clip" conversion on a selected fade item; (B) both kept (the item as a "still" fade that adds time; the in-clip one as the default).

## 2026-10-22 (sixth entry): release 0.9.0
**User:** "note this as an enhancement to decide in a future. merge, push and 0.9.0".
- The clip fades proposal is roadmap item 20, to decide later (commit `4d6f705`, with 0.9.0 marked released in the release plan).
- `feature/0.9.0-animated-descriptions` (on top of `feature/0.9.0-stereoscopic`) fast-forwarded into `master`.
- Version bumped with `npm version 0.9.0 --no-git-tag-version` (package.json and the two root entries of package-lock.json).
- CHANGELOG entry: 3D videos (item 11), appear / disappear effects and animated, dragged descriptions with an opacity (item 15), cloned, split and joined descriptions; the panel changes; the stage that stopped redrawing after a video on Retina screens (since 0.7.0). Compatibility: optional description settings; older versions open 0.9.0 projects after their "Newer file" warning (main-process/common.js checkVersion), without these settings.
- GitHub release text: `docs/releases/v0.9.0.md` (style of docs/releases/README.md).
- Checked on `master` before tagging: eslint, build, package (biomovies-0.9.0-arm64.dmg and -mac.zip, bundle version 0.9.0), codesign OK.
- Commit "Release 0.9.0", annotated tag `v0.9.0` ("biomovies 0.9.0"); `master` and the tag pushed to origin (this time on the user's request).
- No CI runs on a push: the workflows only start by hand (workflow_dispatch).
Next (release plan): 0.10.0 with 9 (the assistant) and 7 (updates); item 20 to decide.

## 2026-10-22 (seventh entry): session handoff -- CLAUDE.md and docs/plans/NEXT.md
**User:** a fresh session (after `/clear`) took long re-reading the whole plan; how to start with only the roadmap's remaining items?
- **`docs/plans/NEXT.md`** (new, short): where things are (`master` = v0.9.0), the roadmap items left in order (9, 7, 8, 13, 14, 12; 20 to decide) with one line each and the roadmap heading to read, the open checks, pointers to the 0.9.0 code.
- **`CLAUDE.md`** (new, repo root; Claude Code loads it at the start of every session): start from NEXT.md and read only the roadmap section of the item at hand, never the log or the roadmap whole; the working agreement (checks, log, commits, releases, versioning, EditorBackdrop.vue, Mol* empty selections).
- A memory note says the same, as a backup.
- From now on NEXT.md is updated with every finished item, change of plan or release.
**Committed on the user's "commit and push" as `3dca2e0` on `master`; pushed.**

## 2026-10-23: item 9 started -- phase 0 proposal and decisions (branch `feature/0.10.0-assistant`)
**User:** "start item 9". Branch `feature/0.10.0-assistant` from `master` (`9319e83`).
- **Explored** the editor paths the commands would call (project creation, timeline and undo, representations and selections, camera and image capture, descriptions and trajectories). What shapes the design:
  - many UI functions read the timeline selection (`currentClip`, `kfPair`, `selectedKeyframe`) instead of taking arguments, report errors only as toasts and return nothing (a new clip's id is only in its history entry);
  - useRepresentations, useTransitions, useCaptions, useTimeline and mouseObserver call PrimeVue's `useToast()` and so only work in a component's setup(); its `add()` only emits on `primevue/toasteventbus`, which works anywhere (`src/modules/common/notify.js`, next entry);
  - the history cannot be paused: every `pushToHistory` snapshots the whole project and cuts the redo tail;
  - a keyframe's camera is an NGL-style matrix (T = -target, R, S = distance), lerped / slerped between a clip's two keyframes: a clip turns less than 180 degrees; orbit and zoom can be computed on the stored matrices;
  - no placement of a description at a given time, no helper listing chains / residues / ligands, no "project ready" signal; a structure that fails to load leaves the loader on.
- **Proposal** (commands): `createProject`, `describeStructure`, `describeTimeline`, `addClip`, `addTransition`, `addFade`, `setDuration`, `removeItem`, `addRepresentation` / `updateRepresentation` / `removeRepresentation`, `frameSelection`, `orbit`, `zoom`, `addDescription` / `updateDescription`, `setTrajectory`, `setScene`, `screenshot`. Conventions: seconds on the 0.04 s grid; clips, representations and descriptions by id or by number; an optional `structure` on every command that acts on one; errors naming what was asked; the camera computed on the stored matrices (the same script gives the same project, for item 8's regression tests); a script (later an assistant request) is one undo step; scripts `{ "biomoviesScript": 1, "commands": [ { "name", "input" } ] }` (the API's tool-call shape). Labels and distances later.
- **Decisions (user, 2026-10-23):**
  - editor path: each UI function that reads the selection becomes a core with explicit arguments that returns a result or an error, plus a thin UI wrapper (one implementation for both; the editor paths touched are re-tested by hand);
  - timing: ripple (lengthening or inserting pushes everything after it later, descriptions included; shortening or removing pulls it earlier);
  - scripts: Debugging > Run Script... on the start screen and in the editor, plus a console handle;
  - bugs found while exploring: 2, 3, 4 and 6 first (next entry); 1, 5, 7 and 10 after phase 0 on this branch; 8 and 9 come with the command work.
- **Bugs found while exploring** (checked in the code):
  1. Rotations tool: each +/- click stores the camera from before the click (useCameraActions.js `spinCamera` / `translateCamera` read the camera before the requested reset is applied): the keyframe is always one click behind;
  2. distance-based selections dropped on every redraw from the storage (reopening, undo / redo, cloned clips and representations, transitions);
  3. a selection that matches no atoms only warned in the console; storage and stage then disagreed, and the representation was lost at the next redraw;
  4. the uniform-colour watcher of the representation panel set the colour again on clip switches and undo: extra history entries, the redo history lost after an undo;
  5. Hide all / Show all changes only the storage;
  6. the transition copies of a representation added to a clip had no `copy_of_parent` and shared the clip's properties;
  7. label copies share `DEFAULT_LABEL_PROPS` (mouseObserver.js); removing a label pushes no history and sets nothing unsaved;
  8. New Clip after a Ctrl+click on a transition bar throws (`adjustTrajectorySettings`);
  9. a structure that fails to load leaves the loader on screen;
  10. Close Project > Save: the project is reset before the renderer's save request arrives.
**Implied bump:** none (proposal); item 9 is 0.10.0 (minor, no project-file change).

## 2026-10-23 (second entry): selection fixes before the command layer -- bugs 2, 3, 4 and 6 (branch `feature/0.10.0-assistant`)
- **One resolver for a representation's selection (bug 2), `useSelections.js` `resolveRepresentationSelection`:**
  - a keyword id, custom text, or the descriptor of a distance-based selection `{ distBased, base, distance, wholeRes }`;
  - used by the live change (`setSelectionRepresentation`) and by the redraw from storage (`commonRepresentations.js cloneRepresentation`), which used to give the descriptor to the text parser (".trim is not a function"): the pocket disappeared on reopening, undo / redo, cloned clips and representations, transitions;
  - `stageDiff.js reprSelection(properties)` is the one place the drawn selection is worked out (the panel's clone and style change and the clip clone had copies of it); `selectionOfProperties` makes the selection that changed properties ask for.
- **Selections checked before they are stored (bug 3):**
  - `useSelections.js checkSelection(plugin, structureRef, selection)` counts the atoms on the shared structure and throws a `SelectionError` that names what was asked: `No atoms match "Nucleic" in this structure.`; `No atoms match "10-20:Z" in this structure. Its chains: I.`; `"10-" is not a valid selection.` with the syntax; `No atoms are within 0 Å of "30-35" in this structure.` (the parser's old messages pointed at the migration plan);
  - `useRepresentations.js changeSelectionRepresentation(clip, repr, changes)`: the one selection change (the panel now, the `updateRepresentation` command next): it checks, then stores (with the distance descriptor), updates the transition copies and draws; `{ ok, atoms }` or `{ ok: false, error }` with nothing changed. It reads the stored properties after its only await, so two changes in a row (a blur, then a click) each start from what the other stored;
  - the panel (DynamicRepresentation.vue): a keyword with no atoms leaves the list as it was, with a toast "Selection not changed"; the custom text is checked a moment (0.3 s) after typing stops and stored only when valid, the field red while it is not and the reason in a toast when the field is left (blur, Enter; not when going to the field's own buttons); picking Custom only opens the field (nothing stored until a valid text: the representation keeps its keyword, instead of an empty custom selection that a redraw showed as All); back to the list re-applies the keyword (now with a history entry); the distance slider (now from 1 Å: 0 never matches) applies a moment after it stops and goes back on an empty pocket; whole residues and the distance-based switch are checked too;
  - representations that still cannot be drawn from a project saved before (redraw path) are reported in one toast ("A representation could not be drawn" and the reason) instead of only a console warning. `src/modules/common/notify.js`: toasts from code outside a component's setup().
- **Colour watcher removed (bug 4):** `watch(color)` set the colour again whenever the shown colour changed (another clip, undo): Mol* rewritten, the project marked unsaved and a history entry pushed, which after an undo cut the redo history. The ColorPicker's v-model and the scheme list already apply the colour.
- **Transition copies (bug 6), `structureStorage.js checkTransAndInsertToRepr`:** the copies of a representation added to a clip with a transition or a fade (the panel's + and clone buttons) get `copy_of_parent` (removing the clip or relinking the transition found them by a substring test of the ids, `id_12` containing `id_1`, until the project was saved and reopened) and their own copy of the properties, as `insertTransitionToRepresentations` makes them.
**Implied bump:** fixes, shipping in 0.10.0; no project-file change (the distance descriptor and `copy_of_parent` were already in the format).
**Checks:** eslint, build, package, codesign OK. In node (esbuild, alias `@` -> `src`) on `tests/files/2ci2.pdb` (chain I, 585 atoms in model 1): 25 cases of `checkSelection`, `resolveRepresentationSelection`, `reprSelection`, `selectionOfProperties` and `reprDrawProps` (keywords with and without atoms, ranges, a missing chain, "not", empty text, unfinished and unsupported terms, distance-based with and without whole residues, around nothing, at 0 Å, the redraw resolving the descriptor): all pass. **Not yet tested by the user.**
**To test:**
- distance-based: a custom selection (e.g. `30-35`, or a ligand as `<residue>:<chain>`), distance-based on, 5 Å; save, close, reopen: the pocket is there (before: gone); undo / redo a distance change; the clone button; Cloned Clip After; a transition next to that clip: the pocket in all of them;
- a keyword with no atoms (Nucleic on a protein): a toast "Selection not changed", the list and the stage as before;
- custom text: type `10-` and pause: red field, the stage keeps the last valid selection; finish `10-20`: the stage follows; `10-20:Z` (no chain Z) then click elsewhere or Enter: a toast naming it and listing the chains; another clip and back: the field shows the stored text;
- pick Custom, type nothing, go back to the list: the representation keeps its keyword; save and reopen: still that keyword;
- the distance slider starts at 1 Å; the pocket follows a moment after the slider stops; whole residues;
- uniform colour: colours on two clips, switch between them, undo, switch again, redo: redo still works, and switching clips adds no undo steps;
- a clip with a transition: add a representation (+) and clone one, change their opacity (the transition copy follows), then remove the clip: the transition keeps only the other clip's copies;
- "Show interactions" on a custom selection: change the selection, the overlay follows.
**Committed on the user's "commit" as `488afd7` on `feature/0.10.0-assistant`, with the first entry of the day and the roadmap / NEXT.md updates; not merged, not pushed.**

## 2026-10-23 (third entry): labels and measurements with the cursor over a clip; labels follow the cursor (user request; branch `feature/0.10.0-assistant`)
**User:** "as we do now with representations, allow create labels and measurements when the cursor is on the clip (currently a kf must be selected). Check that the labels shown are always the ones belonging to the clip where the cursor is positioned in the timeline."
- **Why a keyframe was needed:** the stage took the mouse only with a single clip keyframe selected (the canvas's pointer-events, switched in useTimeline.js `onSelected` and on every time change) or in exploration mode. The Alt + clicks (mouseObserver.js) already went to the current clip (`currentRepresentationName`, which follows the clip under the cursor since item 17). Item 17 had left this out ("picking with the cursor is left to item 16").
- **New `src/modules/timeline/stageInteraction.js`:** how the stage takes the mouse, worked out from the editor's state:
  - 'camera': a single clip keyframe selected (whose camera the mouse edits), or exploration mode;
  - 'pick': nothing selected, the timeline stopped and its cursor resting on a clip (the clip the right panel edits);
  - 'none': anything else (playing, the cursor moving, a transition, a fade or an empty part, a description keyframe, a whole clip or several keyframes selected).
  MolstarViewport.vue applies it (a watch); useTimeline.js and exploration.js no longer switch it themselves. `cursorClip.js` gains `cursorResting` (false while the cursor moves or plays).
- **`useStage.js setInteractionMode`:** 'pick' empties the trackball's mouse bindings (rotate, roll, pan, zoom, focus, clip): clicks and hover still reach Mol* (its interaction events come from the input observer, not the trackball), but no drag or wheel moves a camera that nothing would keep (only a selected keyframe saves it). 'camera' puts them back (the keys stay off).
- **Center in atom:** its waiting click is cancelled once the camera is no longer edited (a click would have moved the camera with no keyframe to keep it).
- **Pending picks:** an atom picked for a distance (or two for an angle) is dropped when the clip changes; they used to be joined to atoms picked on another clip.
- **Labels follow the cursor (checked):** the label sweep (`setLabelsVisibility`) ran only at keyframes, while representations and measurements are swept on every frame: a cursor moved into the middle of another clip (a click on the ruler, a drag) kept the labels of the clip it came from and did not show its own. They are now swept on frames too. After a label, distance or angle is added, the current clip's visibility is swept again: their copies in the clip's transitions were drawn visible (on top of it) until the next time change.
- **Status bar:** while the stage takes clicks, its hint gives the chords (Alt / ⌥ + click two atoms: distance; Alt / ⌥ + right click three: angle; Alt / ⌥ + Shift + click one: label; a single clip keyframe to move the camera). The stage and timeline hints read their two conditions from stageInteraction.js.
**Implied bump:** feature, part of 0.10.0; no project-file change.
**Checks:** eslint, build, package, codesign OK; no import cycle through the new module (static import graph; the build reports none). **Not yet tested by the user.**
**To test:**
- cursor inside a clip, nothing selected: hovering highlights atoms; Alt + click two atoms (distance), Alt + right click three (angle), Alt + Shift + click one (label); dragging and the wheel do not move the camera; they are in the clip's measurement and label windows; undo removes them;
- click a clip keyframe: the camera moves with the mouse as before, and the Alt + clicks still work; click on the ruler elsewhere in the clip: the camera no longer moves;
- cursor on a transition, a fade or an empty part, a description keyframe selected, or the timeline playing: the stage does not respond;
- two clips with different labels: click on the ruler in the middle of one, then of the other: each shows only its own labels; play across them; a transition between them shows its copies;
- a clip with a transition: add a label with the cursor on the clip: one label shows; the transition's copy appears in the transition;
- pick one atom for a distance on clip 1, move the cursor to clip 2, pick two atoms: the distance joins those two, in clip 2;
- Center in atom on with a keyframe selected, then move the cursor: it is cancelled (no spinning icon);
- exploration mode as before (camera free; labels and distances added to the clip).
**Committed on the user's "commit" as `c90aa17` on `feature/0.10.0-assistant`; not merged, not pushed.**

## 2026-10-23 (fourth entry): item 9, phase 0, first part -- definitions, validation, history batch, script runner, the two describe commands (branch `feature/0.10.0-assistant`)
- **`src/modules/commands/definitions.js`** (no imports: the main process and node load it): the 19 commands with their descriptions and JSON-schema inputs, the contract of phase 0 (`createProject`, `describeStructure`, `describeTimeline`, `addClip`, `addTransition`, `addFade`, `setDuration`, `removeItem`, `addRepresentation`, `updateRepresentation`, `removeRepresentation`, `frameSelection`, `orbit`, `zoom`, `addDescription`, `updateDescription`, `setTrajectory`, `setScene`, `screenshot`). The descriptions are the tool descriptions phase 1 sends. Every object is closed (`additionalProperties: false`), as the API's strict tool use needs; bounds and the colour pattern are checked by the validator. The lists of values (selection keywords, styles, colour schemes, fonts, positions, effects) are those of the panel.
- **`validate.js`:** the part of JSON schema the definitions use. One message per input, naming the property, what it has to be and what was given: `addRepresentation: "style" must be one of "cartoon", "ball+stick", ... (got "licorice")`, `Unknown property "colour" (it can have: ...)`, `"within.distance" is required`.
- **History batch (`structureHistory.js`):** `beginHistoryBatch` / `endHistoryBatch(action, properties)`. While a batch is open, `pushToHistory` only notes a change; closing it pushes one entry if anything changed. Batches nest; a project reset drops an open one.
- **`runner.js` and `scriptFormat.js`:**
  - `runCommand(name, input)`: checked, run, `{ ok, result }` or `{ ok: false, error }`; one undo step;
  - `runScript`: `{ "biomoviesScript": 1, "title"?, "description"?, "commands": [ { "name", "input" } ] }`, stops at the first error ("Command 3 of 12 failed. ..."), one undo step;
  - a command defined but not built yet answers "not available yet";
  - undo and redo wait while commands run (MolstarViewport.vue);
  - DevTools console: `biomovies.run(name, input)`, `biomovies.script(script)`, `biomovies.commands`.
- **Debugging > Run Script...** (both menus, `main-process/scripts.js`; disabled during an export like the other items): picks a `.json` script, which the renderer runs (App.vue listens, so it works on the start screen too). The results go next to it as `<script>.results.json` (written by the main process, only into the script's folder). A toast in the editor when it went well; a dialog when it stopped, or on the start screen (no toasts there).
- **`describeTimeline`** (`describeTimeline.js`, pure, on the project's saved state):
  - the length;
  - the clips in time order: number, id, times, representations as the commands take them (selection, within, style, colour scheme, colour, opacity, radius, visible, interactions), the camera's move (degrees turned, zoom ratio, how far the point looked at moves; from the keyframe matrices), the trajectory settings, measurement and label counts;
  - transitions (from and to clip numbers), fades (clip, side), descriptions (text, time, look, effects), scene (background, camera, ambient occlusion).
- **`describeStructure`** (`molstar/structureSummary.js`, on a Mol* Structure):
  - title (mmCIF; for a PDB file, Mol* keeps only the HEADER's keywords), atoms, residues, radius and extent;
  - the chains: protein / DNA / RNA, the entity's name, residue numbers and where they jump, helices and strands as selections ("10-15:A"; the file's secondary structure, else DSSP, as the cartoons);
  - the ligands: residues joined by bonds make one ligand, e.g. the N3 inhibitor of tests/files/test.pdb is `02J-ALA-VAL-LEU-PJE-010`, `1-6:C`;
  - ions grouped by name, water, the atoms each selection keyword matches, the trajectory's frames;
  - lists capped (100 ligands, 20 selections per ion).
  It is imported statically by commands.js: imported lazily it became a chunk of its own, and Rollup warned that Mol*'s own re-exports (`mol-model/structure`) were split between two chunks.
- **`tests/scripts/`:** `describe.json` and a README (the format; structures from `tests/files`; meant to become item 8's regression tests).
**Implied bump:** part of 0.10.0 (minor); no project-file change.
**Checks:** eslint, build (one renderer chunk, no new warnings), package, codesign OK. In node (esbuild): the definitions (unique names fitting the API, closed objects, required properties listed, the value lists equal to the editor's: globals.js, captionEffects.js, every keyword resolved by useSelections.js, the radius ranges in the description equal to globals.style); the validator, 19 cases; the script format, 6 cases; describeTimeline on a built project state (clip order and times, a distance-based uniform representation, a hidden surface, camera 90 degrees / twice as close / 5 Å, transition, fade in and out, descriptions in time order, scene) and on a 0.5.1 file (no error); describeStructure on tests/files/test.pdb (chain A: 306 residues, 9 helices, 13 strands; the inhibitor as one ligand; 84 waters of model 1; keyword counts) and 2ci2.pdb. All pass. **Not yet tested by the user.**
**To test:**
- a project open: Debugging > Run Script..., `tests/scripts/describe.json`: a toast "Script describe.json: 2 commands run. Results in describe.results.json"; open that file: the structure and the timeline as they are (chains, ligands, helices; clips, representations, camera moves, transitions, fades, descriptions, scene);
- the same on the start screen: a dialog saying it stopped at command 1, no project open (the results file says it too);
- a mistake in the script (a wrong name, `"input": { "x": 1 }`, broken JSON): a dialog with the message;
- DevTools console: `await biomovies.run('describeTimeline')`; `await biomovies.run('addClip', {})` (not available yet); `biomovies.commands`;
- Edit > Undo after running it: nothing to undo from the script (it changed nothing).
**Tested by the user (2026-10-23):** the script in a project (the toast) and on the start screen (the dialog: "Command 1 of 2 failed. describeStructure: No project is open...", the results file written); `biomovies.run('describeTimeline')` in the console on both; describeTimeline on a trajectory project (5 clips, a transition, a fade in and a fade out, 5 descriptions with effects, clips holding or playing frames, a clip with `:C` and `not :C`): as expected.
**Committed on the user's "commit" as `370b643` on `feature/0.10.0-assistant` (with `tests/scripts/*.results.json` in .gitignore: the outputs of a run); not merged, not pushed.**

## 2026-10-23 (fifth entry): item 9, phase 0, second part -- the timeline commands, with ripple (branch `feature/0.10.0-assistant`)
- **Ripple (`src/modules/timeline/ripple.js`, pure):** a warp of time around a point.
  - Opening `delta` ms: everything from the point on moves later.
  - Taking out the span before the point: everything from the point on moves earlier, and a time inside the span goes to its start.
  - Descriptions go through the warp. One left shorter than two steps (0.08 s) is removed. Two that the cut makes meet keep a step between them: the one that lost its start to the cut gives way, else the one that lost its end.
- **Storage (`structureStorage.js`):**
  - `shiftTimeline(point, delta, descriptionTimes)`: every clip, transition and fade keyframe goes through the warp, and the descriptions to their planned times;
  - `setKeyframeTimes`: moves the stored keyframes and the timeline's copies together, then rebuilds all four keyframe maps from the stored times (`rebuildKeyframeMaps`; one by one, setKeyframeValue only works far end first) and every drag limit;
  - `storeNewFade` takes a length; `getStoredCaptionsList` (the exported array goes stale when a description is removed).
- **Cores split from the UI functions (one implementation for both, as decided):**
  - **`useRepresentations.js insertClip(anchor, times, { copy, before })`** does what New Clip and Cloned Clip did once they had found the room: the content (a copy, or the default ball+stick representation), the keyframes with the anchor's camera, the drag limits, the trajectory settings, the cursor and the selection, and the history.
    - The drag limits are now worked out from the neighbours (recalculateMaxMinKF on the new keyframes), not set by hand.
    - `createNewClip` and `cloneClip` keep their checks and their placement next to the selected clip (`addClipNextToSelected`).
    - The New Clip button now leaves the new clip's first keyframe selected, as Cloned Clip did: it used to select before moving the cursor, which cleared the selection.
    - A transition or fade selected as a whole (Ctrl + click on its bar) is refused with a notice instead of throwing (bug 8 of the day's first entry).
  - **`useTransitions.js insertTransition(from, to)` and `insertFade(clip, side, { length })`** do what the Transition, Fade In and Fade Out buttons did after their checks: the copies, the keyframes with the clips' cameras, drag limits from the neighbours, the cursor, the history. The buttons keep their checks and call them, the fades with 400 ms.
  - **Toasts:** the toasts of useRepresentations, useTransitions, useCaptions and useTimeline go through PrimeVue's toast bus (`notify.js appToast`), not `useToast()`, which only works in a component's setup. The commands can call these modules from anywhere; the toasts are the same.
- **The commands (`commands/timelineCommands.js`; the shared references and checks in `commands/context.js`):**
  - **`addClip { after | before, duration, copy }`**:
    - goes after the anchor (by default the last clip), beyond its fade out, or before it, before its fade in;
    - is refused where a transition joins two clips (it would split it);
    - room by ripple: the duration plus one step.
  - **`addTransition { from, duration = 1 }`**:
    - goes to the next clip;
    - is refused when either clip has a fade on that side, or there already is a transition;
    - the second clip and what follows move, later or earlier, so that the transition has its length.
  - **`addFade { clip, side, duration = 0.4 }`**: refused on a side with a transition or a fade; it ripples only when there is not enough room.
  - **`setDuration { item, duration }`**:
    - a clip, transition or fade: its end moves, and everything after it with it;
    - a description: only its own end moves, at most to a step before the next description.
  - **`removeItem { item }`**:
    - a clip goes with its transitions and fades (never the last clip), as does a transition or a fade on its own;
    - what follows then moves to a step after what comes before;
    - a description just goes.
  - **References:**
    - numbers in time order (as describeTimeline gives them), ids, "clip 2", "transition 1", "fade 1", "description 3";
    - an unknown reference lists what there is.
  - **Results:** the new item's id, number and times, how much moved and from where, and the descriptions removed.
  - **Around each change:** before it, playback stops and exploration mode is left. After it, the timeline's stale selection (pairs, several keyframes, the remove button's target) is cleared and the stage redrawn at the cursor.
  - The definitions' descriptions now say these rules.
- **`tests/scripts/timeline.json`** (on a new project): a 3 s clip 1, a copy, a third clip, a transition, two fades, a clip before the third, a longer transition, then the fourth clip removed. The expected times are in its description.
**Implied bump:** part of 0.10.0; no project-file change.
**Checks:** eslint, build (one chunk, no warnings), package, codesign OK. In node: the ripple (the warp, 10 cases, monotonic; seconds to steps; descriptions when opening, removing, across the cut, both cut, at the point, squeezed, kept apart): all pass. No static import cycle in src. **Not yet tested by the user.**
**To test:**
- a new project (New Project, `tests/files/2ci2.pdb`), then Run Script... `tests/scripts/timeline.json`:
  - the toast, and the timeline as the script's description says (fade in 0-0.4, clip 1 0.44-3.44, transition 3.48-4.98, clip 2 5.02-7.02, clip 3 7.06-9.56, fade out 9.6-10.4);
  - clip 2 is a copy of clip 1, clip 3 a new clip;
  - play it; drag keyframes: the limits hold;
- Edit > Undo once: back to the new project (one step); Redo;
- the buttons as before:
  - New Clip and Cloned Clip, after and before the selected clip, with and without room;
  - Transition (two keyframes selected), Fade In, Fade Out;
  - New Clip with a transition selected by Ctrl + click: a notice, no error;
- on a project with descriptions, in the console, `await biomovies.run('setDuration', { item: 1, duration: 5 })`:
  - everything after clip 1 moves, descriptions included, and one over clips 1 and 2 stretches;
  - then undo;
- errors in the console:
  - `await biomovies.run('addClip', { after: 1 })` when clip 1 has a transition after it;
  - `await biomovies.run('addTransition', { from: 99 })`: it lists the clips;
  - `await biomovies.run('removeItem', { item: 1 })` on a project with one clip.
**User's test (2026-10-23):**
- **timeline.json gave** fade in 0-0.4, clip 1 0.44-3.44, transition 3.48-5.00, clip 2 5.04-7.04, clip 3 7.08-9.6, fade out 9.64-10.44, not the times expected above. The commands were right; the expected times were not. 2.5 s and 1.5 s are not on the 0.04 s step (62.5 and 37.5 steps): `toSteps` rounds them to 2.52 s and 1.52 s, and the sequence worked out again with those gives exactly the user's times. Now:
  - the commands that take a duration say when it was rounded (`"rounded": "1.5 s is 1.52 s on the timeline's step of 0.04 s"`);
  - the script's description gives the right times and says why.
- **`setDuration { item: 1, duration: 5 }`** on a project of the user's: clip 1 went from 0.48-1.48 to 0.48-5.48, "moved later by 4 s: everything from 1.48 s on". Right.
- **`addTransition { from: 99 }`:** "There is no clip 99. The clips: clip 1 (id_1, 0.48-5.48 s)." Right.
- **No rounded note shown:** it is in the results file, `timeline.results.json` (commands 3 and 8), not in the toast, which only gives the count and the file. That file also showed a wrong `moved` on the clips appended at the end ("later by 2.56 s: everything from 5.08 s on", with nothing there to move). Now `shiftTimeline` returns how many keyframes moved, and `moved` is only said when something did.
**Tested by the user (2026-10-23): "is ok" (the `moved` fix not re-tested). Committed on the user's "commit" as `8e5419d` on `feature/0.10.0-assistant`; not merged, not pushed. Paused here until the next session.**

## 2026-10-26: item 9, phase 0, third part -- the representation commands (branch `feature/0.10.0-assistant`)
**User:** "NEXT" (the next group of phase 0: the representation commands).
- **Cores split from the representation panel** (`representations/useRepresentations.js`; one implementation for the panel and the commands, as decided). Each changes the storage, the copies in the transition or fade on each side of the clip, and the stage. The storage changes at once (a history entry pushed right after the call has it); the promise resolves once Mol* has drawn everything.
  - `addRepresentationToClip(clip, properties, { visible })`: what the + button (Controls.vue) and the clone button (DynamicRepresentation.vue) did.
    - It stores the representation (`structureStorage.js addRepresentationToList`, which replaces `addNewRepresentation` and `cloneRepresentationFromList`), adds its copies, draws them all (the copies hidden) and resolves to its id.
    - The properties come from `representations/representationProperties.js` (pure): `newRepresentationProperties` (all atoms in ball+stick, by secondary structure) and `copyRepresentationProperties` (the clone's, with its own copy of every value).
  - `changeRepresentation(clip, repr, changes)`: style (the radius goes back to the style's default), radius, colour scheme, colour, opacity, visible, interactions.
    - The Mol* updates run one after the other: a radius built before a style change had committed would undo it.
    - The panel's eye, style, colour scheme, colour picker, opacity, radius and interactions controls call it.
  - `removeRepresentationFromClip(clip, repr)`: the trash button.
  - `checkRepresentationSelection(selection)`: the atoms, or the SelectionError naming what was asked.
  - `changeSelectionRepresentation` gains `{ now }` (no debounce) and returns `drawn`, a promise. `setSelectionRepresentation`'s promise now resolves to false when a newer update or a redraw drops it: it never resolved, and a command waiting on it would have hung. The interactions refresh still follows only an update that was applied.
  - The Mol* setters return their promises, as does `commonRepresentations.js deleteRepresentation`.
  - **Fix:** showing a hidden representation (the eye) also showed its transition copies at once, over the clip's. They lie on the same atoms, a second layer that shows with transparency or a trajectory. Now only the timeline's sweep shows them, in their transition.
- **The commands** (`commands/representationCommands.js`; their inputs worked out in `commands/representationInput.js`, pure):
  - `addRepresentation { clip, style, selection = all, within, colorScheme = sstruc, color, opacity, radius, visible, interactions }`;
  - `updateRepresentation { clip, representation, ... }`:
    - only what is given and differs changes ("Nothing to change" when nothing is given; `unchanged` in the result when it already was so);
    - a new style starts at its default radius;
    - `color` makes the scheme uniform (with another `colorScheme`: an error);
    - selection and within change separately: a new selection keeps the within, `within: null` removes it;
  - `removeRepresentation { clip, representation }`: a clip keeps at least one; the result lists those left, renumbered.
  - Selection: a keyword in any case ("Ligand"; "all" for "*") or custom text. A keyword with a `within` is stored as custom text: the panel has the distance only there, and the custom text takes the keywords.
  - Checked before anything changes: the selection on the structure (no atoms: the error naming it), the radius in the style's range (line and surface have none), the colour against the scheme.
  - A representation is named by its number in the clip, its id or "representation 2"; an unknown one gets the clip's representations listed.
  - Results: the representation as describeTimeline gives it, and how many atoms it shows.
  - **The cursor goes to the clip first**, unless it is already in it (`context.js showClip`). The command then acts on the clip on the stage, as the panel does (a new representation is drawn visible), and the user sees each change.
  - The definitions' descriptions say these rules. `CommandError` moved to `commands/errors.js` (the pure modules throw it; context.js re-exports it).
- **`tests/scripts/representations.json`** on test.pdb: the protein, the inhibitor and its pocket in two clips joined by a transition; water added to clip 1, hidden and removed. What to expect is in its description.
**Implied bump:** part of 0.10.0; no project-file change (the properties the panel stores).
**Checks:** eslint, build (the same warnings as before), package, codesign OK; no static import cycle in src.
- In node, 97 checks of representationInput, representationProperties, validate, describeRepresentation and stageDiff: defaults, copies, keywords, selection properties and what they draw, add and update planning, radius ranges, colour conflicts, references and names. All pass.
- The script's selections on test.pdb through `checkSelection`: protein 2367 atoms, 1-6:C 49, within 5 Å 124 (214 as whole residues), water 84, "Ligand" within 5 Å 124. nucleic, 10-20:Z, "10-" and all within 5 Å give their errors. The script's 13 commands validate.
**Not yet tested by the user.**
**To test:**
- a new project from `tests/files/test.pdb`, then Run Script... `tests/scripts/representations.json`:
  - the toast; clip 1: the protein in cartoon, the inhibitor in ball+stick by element, the pocket in lines;
  - clip 2: the protein transparent light blue, the inhibitor with its interactions, the pocket in thin ball+stick;
  - play through the transition: one fades into the other; no water anywhere;
  - Edit > Undo once: back to the new project; Redo;
- in the console:
  - `await biomovies.run('addRepresentation', { clip: 1, style: 'cartoon', selection: 'nucleic' })`: "No atoms match "Nucleic" in this structure.";
  - `await biomovies.run('updateRepresentation', { clip: 1, representation: 9, opacity: 0.5 })`: it lists the clip's representations;
  - `await biomovies.run('updateRepresentation', { clip: 1, representation: 1, style: 'surface', radius: 2 })`: surface has no radius;
  - `await biomovies.run('removeRepresentation', { clip: 1, representation: 1 })` on a clip with one representation;
  - `await biomovies.run('updateRepresentation', { clip: 2, representation: 1, style: 'spacefill' })` with the cursor on clip 1: the cursor goes to clip 2, and the panel shows it;
- the panel, now through the same functions, on a clip with a transition and a fade:
  - +, clone and trash: the copies follow (play through the transition and the fade);
  - the eye: hiding hides the copies too; showing does not show them over the clip, only in the transition;
  - style (the radius back to its default), colour scheme, the uniform colour picker, opacity, radius, interactions: the copies follow;
  - undo and redo of each.
**Decisions confirmed by the user (2026-10-26):** the cursor goes to the clip a command changes; a keyword with a distance shows as Custom text in the panel.
**Tested by the user (2026-10-26):** the script (all as described, undo / redo one step); the three errors in the console (no atoms match "Nucleic"; no representation 9, with the clip's list; surface has no radius); the cursor going to clip 2 with the panel following; the panel's +, clone, trash, eye, style, colour scheme, colour, opacity, radius, interactions with a transition next to the clip, and undo / redo: all ok.
**Committed on the user's "commit" as `67144b8` on `feature/0.10.0-assistant`; not merged, not pushed.**

## 2026-10-26 (second entry): two editor decisions, and item 9, phase 0, fourth part -- the camera commands (branch `feature/0.10.0-assistant`)
**Decisions (user, 2026-10-26), for after phase 0 (NEXT.md):**
- "Center in this representation" (panel): enabled only with a clip keyframe selected (the move is saved in it) or in explore mode (free look), greyed out otherwise, as the tools strip's Center. Today, with only the cursor on a clip, it moves a camera that nothing keeps (the next time change puts it back) and pushes an empty undo step.
- Undo / redo and the cursor: each change remembers where the cursor was. When the cursor is elsewhere, the first undo only takes it there; the second undoes, in view. Cursor moves are not undo steps. (Chosen over one undo doing both.)
**The camera commands** (`commands/cameraCommands.js`), as decided for phase 0: computed on the stored keyframe cameras, no live camera read (the same script gives the same cameras), stored with `structureStorage.js setKeyframeOrientation` (as the editor's own camera moves: a transition or fade joined to the keyframe follows). The cursor then goes to the keyframe changed (the last one for "end"), so the stage shows it (`context.js showKeyframe`).
- **`commands/cameraMath.js`** (pure, three.js), on the NGL-style matrices (translation = minus the point looked at, rotation world to view, scale = distance):
  - `orbit { clip, degrees, axis = vertical, keyframe = end }`: the same formula as the Rotations tool (useCameraMigration.js spinSnapshot: turn * rotation, in the view). Positive degrees: the camera goes right (vertical) or down (horizontal), the picture turns clockwise (view). Refused when the clip would turn 180 degrees or more between its keyframes (it plays the shortest way): `turnAfter` takes what the clip plays now as the shortest way and adds the turn;
  - `zoom { clip, factor, keyframe = end }`: the distance divided by the factor;
  - `frameSelection { clip, selection = all, keyframe = both, margin = 4 }`: the target at the centre of the atoms' sphere, the distance at which the sphere plus the margin fills the frame's height, with the stage's field of view (40 degrees, now `useCameraMigration.js NGL_DEFAULT_FOV_DEG`, exported), as Mol*'s focus works it out (camera.js targetDistance: r / sin(fov/2), orthographic r / tan(fov/2); at least 1 Å of radius); the direction kept.
- **`molstar/selectionSphere.js`**: the sphere around the selected atoms with Mol*'s boundary helper (as its focus). On a trajectory, the atoms where they are in the frame each keyframe shows (`useComponents.js getCurrentTrajectory`, the frame's coordinates; `timeline/trajectoryFrames.js clipFrame`, now also used by useTimeline.js clipFrameAt), not the frame the stage happens to show.
- The Mol* loader of the commands (`getMolstar`) moved from commands.js to context.js; `representationInput.js askedSelection` (a keyword's id in any case, or the custom text).
- The definitions say the signs, the 180-degree rule and the results (how the clip's camera now moves, as describeTimeline).
- **`tests/scripts/camera.json`** on test.pdb: three clips (the protein framed and turning 120 degrees; the camera flying to the inhibitor; turning 90 degrees around it while backing out). Its description gives the expected camera moves.
**Implied bump:** part of 0.10.0; no project-file change (the cameras are the matrices the editor stores).
**Checks:** eslint, build (the same warnings as before), package, codesign OK; no static import cycle.
- In node, 31 checks of cameraMath: orbit directions on screen (the camera right / down, a point on the right going down for "view", 30 degrees each, target, distance and up kept), equal to spinSnapshot, zoom, framing (the sphere fits the 40-degree height exactly, perspective and orthographic, minimum radius), the 180-degree rule (100 + 70 = 170; 100 + 100 = 200 refused; the start turned the other way; both), stored cameras read from a file (plain objects).
- `selectionSphere` on test.pdb (all, protein, 1-6:C, "Ligand"; nucleic refused) and on top.pdb + traj.netcdf (99 frames): frames 0 and 98 read from the trajectory equal the live structure at those frames, and differ from each other.
- The script's 11 commands validate; its expected numbers worked out from those spheres (protein radius 39.55, inhibitor 10.94, centres 19.8 Å apart).
- The representation checks (97) still pass.
**Not yet tested by the user.**
**To test:**
- a new project from test.pdb, Run Script... `tests/scripts/camera.json`; play: clip 1 the protein turning, clip 2 flying to the inhibitor, clip 3 turning around it and backing out; the results file: clip 1 turn 120, clip 2 zoom about 2.6 and move about 19.8, clip 3 turn 90 and zoom 0.5; Edit > Undo once, then Redo;
- in the console, after the script: `await biomovies.run('orbit', { clip: 1, degrees: 100 })` refused (120 + 100); `await biomovies.run('orbit', { clip: 1, degrees: -100 })` accepted (20); `await biomovies.run('frameSelection', { clip: 1, selection: 'nucleic' })` refused; `await biomovies.run('zoom', { clip: 2, factor: 2, keyframe: 'start' })`: the cursor goes to clip 2's start; the previous clip's end does not change;
- on a trajectory project (a clip playing its frames): `await biomovies.run('frameSelection', { clip: 1, selection: 'protein' })`: each keyframe framed on the protein as it is in its own frame;
- a clip with a transition after it: orbit its end; play through the transition: it starts from the new view.
**User's test (2026-10-26):** the script (the three clips as described, undo / redo one step); in the console: orbit 100 refused ("would turn 220 degrees"), orbit -100 accepted (turn 20), frameSelection nucleic refused, zoom 2 on clip 2's start (zoom 2.57 -> 1.29); a transition after an orbited clip starts from the new view; frameSelection on a trajectory project (32504 atoms, radius 73.5 Å; turn 0, zoom 1, move 0: the protein is centred in every frame of that trajectory): all ok.
- **Found:** after the script the cursor was at 10.08 s, the end of clip 3, just past the right edge of the timeline's view, which had not moved: the cursor was not visible. Play and the step buttons scroll the view with the cursor (useTimeline.js moveTimelineIntoTheBounds); the commands' cursor moves and the New Clip / Cloned Clip / Transition / fade buttons did not (a clip added at the end appeared off the screen too).
- **Fix:** `timeline/timelineZoom.js revealCursor`: when the cursor is off the screen, the view scrolls to put it in the middle (not before 0; the scrollable content extended first, as the zoom does). Called after the commands move the cursor (context.js showClip, showKeyframe, refreshMoment) and after the buttons' cores put it on what they made (useRepresentations.js insertClip, useTransitions.js showNewItem). The playback keeps paging.
- (Chosen over putting the cursor back at 0 after a script: during a script the cursor would still leave the view at each step, and the last change would not be shown.)
**Checks:** eslint, build (the same warnings), package, codesign OK; no import cycle; revealCursor on a stand-in timeline in node (10.08 s off a 0-9.75 s view: the view scrolls to put it at the middle; a visible cursor: no change; never before 0).
**To test:** run `tests/scripts/camera.json` on a new test.pdb project: at the end the cursor is in view, at the end of clip 3; New Clip on the last clip with the timeline zoomed in: the view follows the new clip; Transition / Fade Out on clips at the right edge: the same.
**Committed on the user's "commit" as `e9ebb11` on `feature/0.10.0-assistant`; not merged, not pushed.**
**Tested by the user (2026-10-26):** the scroll fix: after camera.json the cursor in view at the end of clip 3; New Clip and Fade Out at the right edge of a zoomed timeline: the view follows; a zoom on a visible clip: no scroll. All ok.

## 2026-10-26 (third entry): item 9, phase 0, fifth part -- the description commands (branch `feature/0.10.0-assistant`)
**User:** "next" (after testing the scroll fix: all ok).
- **Shared with the editor (`captions/useCaptions.js`):**
  - `insertCaption(times, props)`: what New description / Cloned description did once they had found the room (placeCaption keeps its checks and its placement next to the selected description). The drag limits are worked out from the neighbours (`recalculateMaxMinKFC` on the new keyframes), not set by hand; its props are stored before the cursor goes to it, so the timeline sets it for that time at once;
  - `selectCaption(caption, which)`: the cursor on a keyframe of it, selected, the panel on it, the view scrolled to it (the panel's "go to keyframe" buttons use it); on that keyframe already, the cursor steps in and back, so that the stage shows it as it is now;
  - `changeCaption(caption, changes, { values, which })`: its props, and its position / size / opacity at a keyframe, in the storage, on the stage (`refreshCaption`: text, background, place, effects; font and colour) and on the timeline (its bar). The panel's text, font, colours, background, effects and position / size / opacity controls (Caption.vue) call it; the old `updateCaption` (one DOM change per property; a new background colour needed a second call to keep the background's visibility) is gone;
  - `newCaptionProps` exported (the New description button and the command).
- **The commands (`commands/descriptionCommands.js`; their look and effects in `commands/descriptionInput.js`, pure):**
  - `addDescription { clip | start + duration = 1, text, ... }`: over a clip (its times) or from a start (seconds on the 0.04 s step, the rounding said in the result). A time that would overlap another description, or come closer than one step to it, is an error naming it;
  - `updateDescription { description, ... }`: by its number in time order, its id or "description 2"; nothing given is an error;
  - an appear / disappear effect given without its duration, on a description with none, takes 0.5 s (as the panel's menus), or what the other end leaves; fadeIn and fadeOut together must fit in its length; "highlight" needs a visible background; a new position drops the drag (as the panel);
  - on a description that changes between its keyframes (made in the panel), position, size and opacity are its first keyframe's; describeTimeline now gives its last keyframe's as `atLastKeyframe`;
  - both leave the description selected, as a click does (the panel shows it; the stage shows it outlined and opaque, its effects left aside, as the panel does);
  - results: the description as describeTimeline gives it.
  - `onSteps` moved from timelineCommands.js to context.js, with `resolveDescription`.
- **`tests/scripts/descriptions.json`** on test.pdb: two clips, a title over the first (fades in, then yellow without background), a typed text over the second (slides out; then shortened to 2 s).
**Implied bump:** part of 0.10.0; no project-file change (the props the panel stores).
**Checks:** eslint, build (the same warnings), package, codesign OK; no import cycle. In node, 26 checks of descriptionInput (look, place with the drag dropped, the effects' default durations, too long, highlight, empty text, nothing to change, seconds to ms), describeDescription (round trip; atLastKeyframe; a change at the first keyframe of an animated one leaves the last) and the validator; the representation (97) and camera (31) checks still pass; the script validates. **Not yet tested by the user.**
**To test:**
- a new project from test.pdb, Run Script... `tests/scripts/descriptions.json`: play; Undo once, Redo;
- in the console: an overlap (`addDescription { start: 1, text: "x" }`), a too long effect, highlight without background, `updateDescription { description: 9, text: "x" }`;
- the panel, now through the same functions: text, font, colours, background on / off then a new background colour (the background stays off), position, size, opacity, the effects and their durations, an animated description's two keyframes; New / Cloned description after and before the selected one; undo / redo.
**Tested by the user (2026-10-26):** the script (as described; undo / redo one step); the four errors in the console (overlap with description 1; fadeIn + fadeOut 5 s longer than 4 s; highlight without background; no description 9, with the list); the panel (text, font, colours, background off then a new colour, place, opacity, effects, an animated description's two keyframes, New / Cloned description, undo / redo): all ok.
**Decided by the user (2026-10-26):** the description commands also make a text move or grow between its keyframes (as the panel's animation): to do next session. Proposal: `atLastKeyframe: { position, size, opacity }` on addDescription / updateDescription (the name describeTimeline already gives it back), `null` to stop it changing, optional `easing`; through useCaptions.js changeCaption with captionAnimation.js setAnimated / setKeyframeValues, as the panel does.
**Committed on the user's "commit" as `e882480` on `feature/0.10.0-assistant`; not merged, not pushed. Paused here until the next session.**

## 2026-10-26 (fourth entry): roadmap -- item 9's phases written out
**User:** could not find how many phases item 9 has and what they are (they were one line of the roadmap). The roadmap's `## 9.` now lists them with their status (0 the commands, in progress; 1 the assistant panel; 2 self-checks with screenshots; 3 the MCP adapter, optional), and NEXT.md names them. Nothing decided changed; whether phase 3 goes in 0.10.0 is said to be open. Not committed.

## 2026-10-27: item 9, phase 0 -- descriptions that move or grow, from the commands (branch `feature/0.10.0-assistant`)
**User:** "next" (decided 2026-10-26: the description commands also make a text change between its keyframes, as the panel's animation).
- **`captions/captionAnimation.js changeCaptionProps(props, { changes, values, which, animate, endValues })`** (pure): the one way a description's props change, in this order: its props (a value given as undefined removes it), its values at a keyframe, the change between its keyframes turned on or off (setAnimated: turned on, the last keyframe starts with the first one's values, new ones included), its values at the last keyframe. `useCaptions.js changeCaption` calls it; the panel's Animate switch and easing menu now go through changeCaption too (Caption.vue).
- **Inputs** (definitions.js, both commands): `atLastKeyframe { position, size, opacity }`: what the description goes to by its last keyframe; what is not given stays as it is (as at the first keyframe, for a description that did not change); a place there drops the drag of that keyframe. `null` (updateDescription): it stays as at its first keyframe again. `easing` (linear, ease-in, ease-out, ease-in-out; the panel's `EASINGS`): only with a description that changes, else an error; it follows its whole curve (a split part's stretch dropped, as the panel). position / size / opacity are its first keyframe's.
- **describeTimeline** gives `atLastKeyframe` and `easing` for a description that changes.
- `tests/scripts/descriptions.json`: the title now starts in the middle, large, and moves to the top while it shrinks.
**Implied bump:** part of 0.10.0; no project-file change (the props the panel's animation stores).
**Checks:** eslint, build (the same warnings), package, codesign OK; no import cycle. In node, 23 checks: the easings equal the panel's; a new description that moves and shrinks (props, described, halfway between the places and sizes with linear easing); start values copied to the last keyframe when it starts changing; an update keeps what is not given; the first keyframe's values alone; the last keyframe's drag dropped by a place; stopped with null; easing refused without a change; the inputs' validation. The 26 description checks still pass; the script validates. **Not yet tested by the user.**
**To test:**
- a new project from test.pdb, Run Script... `tests/scripts/descriptions.json`: the title appears in the middle, large, and moves to the top while it shrinks; then click its first keyframe: the panel's Animate switch is on, and its last keyframe shows the top centre, 40;
- in the console: `await biomovies.run('updateDescription', { description: 2, atLastKeyframe: { opacity: 0.2 } })`: description 2 fades to 0.2 along its time; `... { description: 2, easing: 'linear' }`; `... { description: 2, atLastKeyframe: null }`: it stays still again; `... { description: 1, easing: 'linear', atLastKeyframe: null }`: refused;
- the panel: the Animate switch and the easing menu as before; undo / redo.
**Tested by the user (2026-10-27):** the script (the title in the middle, large, moving to the top while it shrinks; Animate on, last keyframe top centre, 40); in the console: description 2 fading to 0.2 (atLastKeyframe bc, 50, 0.2, ease-in-out), easing linear, `atLastKeyframe: null` (still again, no atLastKeyframe in the result), easing with null refused; the panel's easing menu and undo / redo: all ok.
- **Found:** the panel's Animate switch turned off, then on again, on description 1: its last keyframe was lost (top centre, 40 back to middle centre, 70, as the first). Not from this change: since 0.9.0 (item 15) setAnimated deleted the last keyframe's values when it was turned off.

## 2026-10-27 (second entry): descriptions -- the Animate switch keeps the last keyframe (branch `feature/0.10.0-assistant`)
**User:** test 3 of the entry before: Animate off then on again loses the move to the top and the change of size.
- **`captions/captionAnimation.js setAnimated(props, on, { restore = true })`:** turned off, the description stays as at its first keyframe all along (as before), but its last keyframe's values stay in `end`, unused (with easeFrom / easeTo, the stretch of the curve of a split part); turned on again, they come back. A description never animated (no `end`), or `restore` false, starts its last keyframe with the first one's values, as before.
- **`changeCaptionProps`:** turned on without `endValues` (the panel's switch) gives the last keyframe back; with them (the commands' `atLastKeyframe`), it starts from the first keyframe's values and what is given, so a command after `atLastKeyframe: null` does what describeTimeline shows (a description that does not change), not a hidden last keyframe.
- **`splitCaptionProps`:** a description that does not change, split: its parts do not keep its hidden last keyframe (it was the whole's). joinCaptionProps already left it out; the stage, the timeline's bar, the export and describeTimeline ignore `end` while `animate` is off (keyframeValues, progressAt).
**Implied bump:** part of 0.10.0. The project file may now hold `end` on a description with `animate` false; 0.9.0 reads such a file as before (it ignores `end` while `animate` is off) and, if Animate is turned on there, starts the last keyframe from the first, as it always did.
**Checks:** eslint, build (the same warnings), package, codesign OK; no import cycle. In node, 9 new checks (32 in all): off, it is still all along and describeTimeline gives no atLastKeyframe; a command after null starts from the first keyframe; the switch off then on gives back top centre, 40 and the easing, with a size changed at the first keyframe in between; a never animated one starts as its first; a split part keeps its stretch of the curve through off and on; a still description split: the parts without `end`; a join ignores a hidden `end`. The 26 description checks still pass. **Not yet tested by the user.**
**To test:**
- after `tests/scripts/descriptions.json`: description 1, Animate off: it stays in the middle, large, all along; Animate on: it moves to the top and shrinks again; undo / redo each step;
- Animate off, change its size, Animate on: the first keyframe has the new size, the last keyframe still top centre, 40;
- a description never animated: Animate on: both keyframes the same, nothing moves;
- Animate off, save, close and reopen the project, Animate on: the last keyframe comes back;
- in the console after Animate off: `await biomovies.run('updateDescription', { description: 1, atLastKeyframe: { opacity: 0.5 } })`: it fades from the middle, large, to 0.5, staying in the middle and large (it does not take back the top centre).
**Tested by the user (2026-10-27):** Animate off then on (back to the top, 40), undo / redo each step; off, a new size, on (the first keyframe with it, the last kept); a description never animated (nothing moves); off, saved, reopened, on (the last keyframe back); the command after off (fades in place, does not take back the top): all ok.
**Committed on the user's "commit" as `9c6d463` on `feature/0.10.0-assistant` (with the entry before and the roadmap's phases of item 9); not merged, not pushed.**

## 2026-10-27 (third entry): item 9, phase 0, sixth part -- the trajectory and scene commands (branch `feature/0.10.0-assistant`)
**User:** "next".
- **Shared with the editor:**
  - `timeline/clipTrajectory.js changeClipTrajectory(clip, { status, range, step, timeout, bounce }, { moment })`: a clip's trajectory stored, then on the timeline (stripes, the transitions' "!") and on the stage (the frame at the cursor). The panel's Play trajectory switch (TrajectoryControls.vue) and the trajectory window (its range, step, timeout, reverse and the transition fixes; TrajectoryWindow.vue) use it;
  - `timeline/trajectoryFrames.js trajectoryNeedMs`, `trajectoryPlayback(settingsFit, clipStart, clipEnd)`: how a clip plays its range (first and last frames, speed, the time it needs, the length that fits it; fits / holds the last frame / is cut short at a frame), the window's numbers and sentences, now worked out there;
  - `structure/scene.js`: `changeScene({ background, camera, ambientOcclusion })` and `applyBackground`, `applyCameraType`, `applyAmbientOcclusion` (what is stored, on the stage). The three tools (Background.vue, Camera.vue, AmbientOcclusion.vue) use them; the background picker now shows the stored colour (it kept its own copy, stale after undo).
- **Found and fixed:** undo / redo of a background change set the colour of the stage's element only; Mol*'s canvas, which paints its own background, kept the colour undone (and a video made then too). Undo / redo now applies the background to the canvas as well (useStructureHistory.js, through scene.js).
- **The commands:**
  - `setTrajectory { clip, play, range, step, timeout, reverse, fit }` (`commands/trajectoryCommands.js`, input in `commands/trajectoryInput.js`, pure): only what is given changes; a range past the last frame, a range backwards (the error says: give it the other way and reverse), `fit` on a clip that does not play, nothing given, a project without a trajectory: errors naming them. `fit` gives the clip the length that plays its range exactly by ripple, as setDuration (everything after it moves; the window's own Fit only grows into the room there is). The cursor goes to the clip. The result: the clip's times, its trajectory as describeTimeline gives it, `playback` (a sentence: plays frames a to b in t s at n frames per second / reaches the last frame early and stays / ends at frame f, needs t s more; with the length fit would give), the ripple when fit moved things, and `transitions`: the transitions next to the clip where the trajectory changes speed (as the window's notice), with the ranges that keep the speed;
  - `setScene { background, camera, ambientOcclusion }` (`commands/sceneCommands.js`): only what is given changes; nothing given is an error; the result is the scene as describeTimeline gives it.
  - `ripple`, `rippleNote` exported from timelineCommands.js; definitions of both commands reworded (what fit does, the defaults on a new clip / project).
- **Scripts:** `tests/scripts/trajectory.json` (top.pdb + traj.netcdf: four clips: fitted to frames 1-40; 41-99 with the transition's slow-down named and its fix applied; the whole trajectory backwards at 3 frames a step; one that does not play, on frame 50); `tests/scripts/scene.json` (any project).
**Implied bump:** part of 0.10.0; no project-file change.
**Checks:** eslint, build (the same warnings), package, codesign OK; no import cycle. In node, 30 checks: trajectoryPlayback equals the window's former formulas on 3000 random cases (time needed, speed, fits, the three sentences' numbers); the script's numbers (clip 1 fit 1.56 s; clip 2 ends at frame 91, 0.32 s short; the transition 1 frame in 1.08 s where 27 keep the speed, slow, fixes [67, 99] and [1, 14]; fixed with [67, 99]; clip 2 fit 1.28 s; clip 3 99 to 1 at 75 frames per second in 1.32 s; clip 4 on frame 50); the errors; the inputs' validation. All six scripts validate. **Not yet tested by the user.**
**To test:**
- the trajectory script on top.pdb + traj.netcdf, then play; undo once, redo;
- in the console: errors (range [1, 120], range [80, 20], fit on clip 4, setTrajectory on test.pdb, setScene with nothing);
- the scene script on test.pdb; undo: the background back on the stage; the background picker after undo;
- the panel and window as before: Play trajectory switch, range, step, timeout, reverse, Fit, a transition fix; the three tools.
**Tested by the user (2026-10-27):** the console errors (range [1, 120], range [80, 20], fit on clip 4, setScene with nothing: the four messages as written), the scene script and its undo, the background undo with the tool, the panel, the window and the three tools as before: all ok. The trajectory script: two findings, next entry.

## 2026-10-27 (fourth entry): trajectories -- a clip that does not play its trajectory, and undo with the panel on a clip it removes (branch `feature/0.10.0-assistant`)
**User:** test 1 of the entry before: how can I know clip 4 is on frame 50 if it does not play its trajectory? And undo of the script: Vue errors, `Cannot read properties of undefined (reading 'trajectory')` at structureStorage.js getTrajectoryClip, from TrajectoryControls.vue.
- **Frame counter of a clip that does not play (useTimeline.js setFrameActions):** the timeline toolbar's frame counter (grey on such a clip) and Mol*'s shared model (measurements, labels) kept the frame shown before, e.g. the last one of the clip played before; only the clip's own model (its representations) went to the first frame of its range. Now, with the cursor on a clip that does not play, the counter shows that frame and the shared model goes there too (labels and measurements on the frame the representations show). Not from the commands: since the trajectory moved to Mol* (the counter) and the own models (item 19).
- **Undo with the panel on a clip it removes (structureStorage.js getTrajectoryClip, TrajectoryControls.vue):** while undo puts back a project without the clip, the right panel still shows it for a moment (the clip under the cursor is followed once the cursor rests, timeline/cursorClip.js) and the Play trajectory switch read the trajectory of a clip that is gone. getTrajectoryClip returns undefined for it (`find(...)?.trajectory`) and the switch reads off. Not from the commands either: the getter and the switch were as they are since before them; undo of a New Clip with the cursor on it, on a trajectory project, takes the same path (not tried before the fix).
**Implied bump:** part of 0.10.0; no project-file change.
**Checks:** eslint, build (the same warnings), package, codesign OK; no import cycle. **Not yet tested by the user.**
**To test:**
- after the trajectory script: the cursor on clip 4: the counter reads 50 / 99 (grey); on clip 3, then on clip 4 again: 50 again (not 1, clip 3's last frame); a label or a measurement on clip 4: on the atoms as frame 50 shows them;
- undo of the script with the cursor on clip 4: no error in the console, the panel shows the message (the cursor is after the only clip left); redo;
- on a trajectory project: New Clip, then undo with the cursor on it: no error.
**Tested by the user (2026-10-27):** all of the above ok (the counter on 50 / 99, also after clip 3; a label and a measurement on frame 50; undo of the script and of a New Clip without errors).
**Committed on the user's "commit" as `777457e` on `feature/0.10.0-assistant` (with the third entry). Not merged, not pushed. `tests/scripts/dscs.biomovies` (the user's test project) left out, untracked.**

## 2026-10-28: item 9, phase 0, seventh part -- createProject and screenshot (branch `feature/0.10.0-assistant`)
**User:** "next and commit later". Asked before (screenshot output): option "File + console": in a script, a PNG next to it, named in the results; in the console, shown there and returned as data.
- **createProject** (`commands/projectCommands.js`, input in `commands/projectInput.js`, pure): from the start screen only (a project open, or the start screen opening / closing one: errors saying so). Exactly one of `code`, `mdposit`, `file` (`trajectory` only with a file: errors naming them).
  - The main process starts it as the start screen's buttons do: `background.js startNewProject(structure, name, trajectory)`, now also used by "New project from structure code" and the MDposit form's new project; `ipcMain.handle('command-create-project')` downloads a code (structure-code.js), an MDposit simulation (mdposit.js; progress on 'command-progress'; a selection MDposit answers with the whole system is an error naming it, where the form asks), or checks a file and its trajectory (exists, extension; relative paths in the script's folder, the console needs full ones).
  - MDposit: the simulation looked up first ('mdposit-info'), the replica checked, the frames by default as the form proposes them (all, or about 200 evenly spaced). `common/mdpositFrames.js`: the form's default frames, frame count, size and progress text, now shared by the form and the command.
  - It waits for the editor (stage, timeline, the history's first entry, the loader gone; at most 10 minutes) and fails with the reason when the project cannot be opened (`commands/projectOpening.js`: the viewport sets it instead of its message box). The start screen's loader shows the download (Home.vue). The script's undo step then starts from the new project's first state (`structureHistory.js restartHistoryBatch`): undo goes back to the project as created. Result: the structure's name, its frames, the first clip.
- **Bug 9 of the 2026-10-23 list (a structure that fails to load left the loader on screen), fixed:** MolstarViewport.vue `failOpen`: a structure Mol* cannot read now closes the project and goes back to the start screen with a message (as a trajectory that does not fit already did). With it, the channels the open project listened to are released on that way back too (`releaseChannels`, shared with Close Project): before, after a failed opening the next project would get its 'file-open' twice.
- **screenshot** (`commands/screenshotCommands.js`): `videos/useExport.js renderStill(time, { width })`, one frame as the video draws it (the image pass, the descriptions, the logo), 16:9; the cursor goes to that time and stays. A time past the end is an error. Result: time, size, what is on the timeline then (`shows`, `descriptions`), the picture (PNG, base64). The runner (`commands/runner.js`): in a script run from its file, saved as `<script>.screenshot-<n>.png` next to it (`main-process/scripts.js` 'script-write-file', in the script's folder only) and named in the results instead of the data; in the console (`biomovies.run`, `biomovies.script`), shown there, 480 px wide. `.gitignore`: `tests/scripts/*.screenshot-*.png`.
- definitions of both reworded; `tests/scripts/README.md`; scripts `tests/scripts/project.json` (test.pdb: a 3 s clip, cartoon, framed, a title fading in, two pictures) and `project-trajectory.json` (top.pdb + traj.netcdf: all 99 frames fitted, pictures at the start and the end).
**Implied bump:** part of 0.10.0; no project-file change.
**Checks:** eslint, build, package, codesign OK; no import cycle. The build has one warning more: useExport.js is now also imported lazily (by screenshot, as the commands load the editor's Mol* modules, context.js getMolstar), so it stays in the main chunk; harmless, as the 13 before. In node, 25 checks: the sources and their errors, the MDposit request (defaults, replica, frames, selection), the shared frame helpers as the form had them, the inputs' validation. All nine scripts validate. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day (start screen scripts, undo, errors, a code, MDposit, a file Mol* cannot read, a trajectory that does not fit, the code button and the MDposit form as before).
**Tested by the user (2026-10-28):** project.json from the start screen (the editor, the pictures, the results), undo to the new project and redo, project.json refused in an open project, project-trajectory.json, a code (1CRN), a screenshot in the console, a time past the end refused, MDposit (50 frames; a selection matching nothing refused with its name), the file errors, a trajectory that does not fit (the reason in the command's error), the code button and the MDposit form as before: all ok. Asked why the cursor was at 2 s after project.json: screenshot leaves the cursor at the time of its picture (the last one, 2 s), as the other commands leave it where they acted. **Found:** a text file opened as bad.pdb went back to the start screen, but its message was "Cannot read properties of undefined (reading 'ref')".
- **Fixed (molstar/useComponents.js parseStructureFile):** on a file it cannot parse, Mol* logs its own error and gives back nothing, and the next step failed on that. The structure is now checked right after parsing (a trajectory of at least one model), for a new project and one with a trajectory alike: "No structure could be read from the file: is it a PDB file, as its extension (.pdb) says?" (mmCIF for .cif / .mcif / .mmcif). Checks: eslint, build (the same warnings as this morning), package, codesign OK; no import cycle. **Not yet tested by the user.**
**Tested by the user (2026-10-28):** bad.pdb and bad.cif give the new message, from the menu and from the command; but the console still showed Mol*'s own error each time ("Cannot read properties of undefined (reading 'entry')" for .pdb, "Unexpected token. Expected data_, loop_, or data name." for .cif): the check logged it. **Changed:** no longer logged; a parser's own message (an Error, not a TypeError) is kept at the end of the message, "(Mol*: ...)". Checks: eslint, build (the same warnings), package, codesign OK. **Not yet tested by the user.**
**Tested by the user (2026-10-28):** the console still showed Mol*'s errors: Mol* prints every failing step of its state tree itself (mol-state/state.js updateSubtree, unconditionally). **Changed:** a file that is plainly not a structure is not given to Mol*: a PDB file without ATOM or HETATM lines ("... (it has no ATOM or HETATM lines)"), an mmCIF one that does not start as Mol*'s reader accepts (data_, save_, loop_ or a data name, after comments; "... (it does not start with data_, save_, loop_ or a data name)"). A text check, no second parse. A file that passes it and still fails in Mol* keeps Mol*'s line on the console, with the clear message. Checked in node on test.pdb, top.pdb, 2ci2.pdb (pass), a text file (refused as both), mmCIF starts with comments and a byte-order mark (pass). Checks: eslint, build (the same warnings), package, codesign OK. **Not yet tested by the user.**
**Tested by the user (2026-10-28):** bad.pdb and bad.cif refused with the new messages and nothing on the console; test.pdb, a code (1CRN, mmCIF) and a saved project open as before: all ok.
**Committed on the user's "commit" as `6a0f4a4` on `feature/0.10.0-assistant` (with the correction of the 2026-10-27 fourth entry's test status). Not merged, not pushed.**

## 2026-10-28 (second entry): item 9, phase 0, eighth part -- the example scripts; the test scripts start with createProject (branch `feature/0.10.0-assistant`)
**User:** "commit and proceed". Asked before: the examples in the repo only (`tests/scripts/examples/`), not in the app; the test scripts made self-contained (each starts with createProject).
- **Examples** (`tests/scripts/examples/`), short complete movies made by one script from the start screen, each with pictures that check it (what the assistant should be able to make from a request; with the tests, item 8's regression scripts):
  - `mpro-n3.json` (test.pdb, 6LU7): dark background; clip 1 (0-5 s) the protease (chain A) as a rainbow cartoon with N3 (1-6:C) in orange spheres, turning 90 degrees, under a title that rises from the middle to the top while it shrinks; a transition of 1.5 s flying to N3; clip 2 (6.58-11.58 s) N3 in ball+stick in its pocket (within 5 Å, whole residues), the protease at 0.3, turning 60 degrees, a description typed in; a transition of 1 s; clip 3 (12.66-16.66 s) N3's interactions, turning 45 degrees and coming closer, "N3 is bound to Cys145, which cuts viral proteins" (the file's LINK: SG of Cys145 to PJE 5 of chain C); a fade out of 1 s (17.70 s); pictures at 2.5, 9 and 14.5 s (commands 24-26);
  - `ci2.json` (2ci2.pdb): a fade in of 0.8 s; clip 1 (0.84-4.84 s) the inhibitor as a cartoon, turning 120 degrees, under its name; a transition of 1 s; clip 2 (5.92-9.92 s) the reactive loop (56-62:I, around Met59-Glu60, the bond the protease would cut) in ball+stick over the cartoon at 0.5, framed on 54-64:I, turning 45 degrees, a description sliding in from below; a fade out of 0.8 s (10.76 s); pictures at 3 and 8 s (commands 16-17);
  - `protein-trajectory.json` (top.pdb + traj.netcdf, 56 alpha carbons, 99 frames): clip 1 (0-3.92 s) the 99 frames fitted, a rainbow cartoon, turning 90 degrees; clip 2 (3.96-5.92 s), a copy right after it, the frames backwards two at a time, turning 90 degrees more; a description on each; a fade out of 0.6 s (6.56 s); pictures at 2 and 5 s (commands 12-13).
- **The test scripts** (timeline, representations, camera, descriptions, trajectory, scene) start with createProject on their structure (2ci2.pdb for the timeline, top.pdb with traj.netcdf for the trajectory, test.pdb for the others) and say so; their expected results are unchanged. describe.json still describes the open project.
- `.gitignore`: the results and screenshots of scripts in subfolders too (`tests/scripts/**/`); `tests/scripts/README.md`: the list of the scripts.
**Implied bump:** none (scripts and notes; no app change, so no build).
**Checks:** all twelve scripts validate in node (every input against its definition); the times above worked out with the ripple rules (a transition needs its length plus two steps between the clips; a fade in at 0 pushes everything by its length plus a step; a fitted trajectory takes 0.04 s times the frames it goes through divided by its step). Not run in the app here: whether every representation looks right (e.g. a cartoon on alpha carbons only) is for the user's test. **Tested by the user:** "everything is perfect, commit and proceed" (the three examples, the self-contained tests, undo after them). Phase 0 is done.
**To test:** the numbered list in the reply of this day.
**Committed on the user's "commit and proceed" as `07997d2` on `feature/0.10.0-assistant`. Not merged, not pushed. Phase 0 of item 9 is done; next: the fixes and requests after it (NEXT.md).**

## 2026-10-28 (third entry): after phase 0 -- bugs 1, 5, 7 and 10, and Center in this representation (branch `feature/0.10.0-assistant`)
**User:** "everything is perfect, commit and proceed" (the example scripts committed above). Next on the list (NEXT.md): the bugs found while exploring for item 9 (log 2026-10-23) and the user's request of 2026-10-26 about Center in this representation. Undo / redo option A comes after these are tested.
- **Bug 1, the Rotations tool one click behind** (`molstar/useCameraActions.js`): `spinCamera` / `translateCamera` asked Mol* for the new camera (`requestCameraReset`, applied when Canvas3D next commits a frame) and then stored the live camera, still the one from before the click. They now store the camera they computed. Each click also pushed an undo step (of the old camera), and KFActions.vue another when the clicks stopped: now only that one (a run of clicks is one step). `storeOrientation(plugin, snapshot?)` stores without history; `saveOrientation(plugin, item_type, kind)` stores and pushes one step, or none when nothing was stored.
- **Two undo steps for one Center** (found with bug 1): Center (tools strip), Center in atom (mouseObserver.js `selectAtom`) and Center in this representation called saveOrientation, which pushed a step, then pushed one more, the same: the first undo did nothing. Now one step. Center in this representation with no keyframe selected pushed an empty step: now none.
- **Center in this representation** (DynamicRepresentation.vue, user request 2026-10-26): greyed out unless a single clip keyframe is selected or exploration mode is on, as the tools strip's Center (it moved a camera nothing kept). Greyed out at opacity 0.2 (user, after a first look: the theme's 0.6 looked enabled); the panel's other greyed buttons keep 0.6.
- **Bug 5, Hide all / Show all** (Controls.vue): it set the stored flags only; the stage kept the representations as they were until the cursor moved. Now each representation goes through `changeRepresentation` (as its eye button: the stage, the copies in the clip's transitions), with one undo step and the project marked unsaved.
- **Bug 7, labels:**
  - a new label's copies in the clip's transitions were given the defaults object itself (mouseObserver.js `DEFAULT_LABEL_PROPS`, through structureStorage.js `checkTransAndInsertLbl`); an edit of the label edits its copies too, so it changed the defaults: the next new label came with the edited text, colour or size (until a reopen or an undo). Each copy now gets its own properties;
  - removing a label (LabelsList.vue) pushed no undo step and left the project marked saved: now one step (an edit still waiting for its own goes in it) and unsaved, as a distance's removal.
- **Bug 10, Close Project > Save** (also closing the window or quitting with Save), `background.js` `saveBeforeClosing`, `fs-module.js` `saveProject`: the main process asked the renderer for the project and closed it at once. The save then arrived after the reset: written without the trajectory (`isTraj` already false), or failed for a project opened from a file (its structure in the deleted temporary folder); it also set the closed project's file as the one to save to (`currPath`, `projectCreated` after the reset), so the next new project's Save wrote into it; and cancelling the save dialog closed the project unsaved. Now `saveProject` says whether it asked (null: dialog cancelled), and the close waits for the save to end (the `save-project` handler settles it): it closes only when the file is written; cancelled or failed, the project stays open (and the app, when quitting: `settings.quitting` back to false, as on Cancel). A request the renderer never answers leaves the project open after 15 s. After a Save on closing the window, the temporary folder goes as after Don't Save.
**Implied bump:** none of its own (fixes; no project-file change), in 0.10.0.
**Checks:** lint clean; build, same warnings as before (repr/warn_new9.txt = warn_new8.txt); no static import cycles; packaged and signed. Not run in the app here. **Tested by the user:** "all perfect" (the ten steps, 8 and 10 with a new project, whose Save opens the file dialog).
**To test:** the numbered list in the reply of this day.
**Committed on the user's "commit" as `0526823` on `feature/0.10.0-assistant`. Not merged, not pushed. Next: undo / redo option A.**

## 2026-10-28 (fourth entry): roadmap -- a movie from a paper (item 9, phase 1); undo / redo take the cursor to the change first (branch `feature/0.10.0-assistant`)
**User:** asked whether, once the assistant exists, it could read a scientific paper and make a movie of it ("the mpro-n3.json example ... go along this line"); answered yes, with limits and a two-step proposal; "yes, add it to the roadmap and next".
- **Roadmap `## 9.`, phase 1, "A movie from a paper":** a PDF attached in the panel (the API reads it, figures included); two steps: a storyboard (the structure the paper names, then each clip with what it shows and its text), corrected by the user, then the build from the approved plan (the plan in the conversation instead of the paper: cost; prompt caching). What it cannot do yet, said by the assistant: comparisons of structures (item 8), the paper's numbering against the file's, the texts as claims the user checks, the paper sent to the provider. Labels and distances noted as the next commands (phase 0's list).
- **Undo / redo and the cursor (option A, decided by the user 2026-10-26):**
  - `structureHistory.js` `pushToHistory`: each entry keeps where the cursor was (`cursor`, the timeline's time); none for the scene-wide changes (kind `'settings'`: background, ambient occlusion, projection, setScene's), seen at any time; none for the project's first state;
  - `useStructureHistory.js` `goToChange`: when the cursor is elsewhere, undo (of the entry the index is on) or redo (of the next one) only moves the cursor there (`setTime`, which clears the selection as any cursor move, `onTimeChanged`; the view scrolls to it, `timelineZoom.js revealCursor`) and stops; the next press undoes or redoes, in view. Moving the cursor is not an undo step;
  - a press while an undo / redo still redraws (holding Cmd+Z) does not move the cursor then (the timeline would apply its moment to a stage being rebuilt): the move waits for the redraw to end (`cursorAfterRedraw`, made in the redraw loop's `finally`), and the next press compares with where the cursor will be;
  - a cursor being dragged (the library's `setTime` refuses) does not block: the change is undone where the cursor is.
**Implied bump:** none of its own (an editing behaviour; no project-file change), in 0.10.0.
**Checks:** lint clean; no static import cycles; build, same warnings as before; packaged and signed. Not run in the app here. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-28 (fifth entry): undo / redo put the cursor back where it was before the change (branch `feature/0.10.0-assistant`)
**User (testing the fourth entry):** "In general is ok, a weird behavior: New project; New clip after; Undo leaves the cursor where the first kf of the clip 2 was (now there is nothing). The cursor should come back to the position on clip 1 before adding clip 2."
**Cause:** an entry kept only where the cursor was after the change. A new clip moves the cursor to the clip before its entry is pushed, so its undo found the cursor already there, undid, and left it on the empty place the clip had been.
**Fix:**
- `structureHistory.js`: each entry also keeps `from`, where the cursor was before the change: `pushToHistory(kind, properties, { from })`, given by the changes that move the cursor; the others leave it where it is (`from` = `cursor`). A batch (a script, a single command) takes it from where the cursor was when it began (`beginHistoryBatch`), or, after a createProject in it, where the cursor is in the new project (`restartHistoryBatch`). Still none for the scene-wide changes.
- The changes that give it (the cursor read before they move it): `useRepresentations.js` insertClip (New Clip / Cloned Clip, before or after), splitClip, joinClips, associateClipTrans; `useTransitions.js` insertTransition, insertFade, removeTransition (it sends the cursor to 0); `useCaptions.js` insertCaption, splitCaption, joinCaptions; `Timeline.vue` deleteClip with several items selected. Not the drags (Ctrl + click moves the cursor as a selection, before the drag) nor the removals of a clip or a description (the cursor does not move).
- `useStructureHistory.js`: undo first takes the cursor to where it was after the change (`moveCursor(item.cursor)`, as before), then undoes and puts it where it was before (`cursorOnceDrawn(item.from)`, applied at the end of the redraw, `cursorAfterRedraw`); redo the mirror: first to where it was before (the place exists in the state being left), then redo, and the cursor where it was after. For the changes made in place both are the same: as in the fourth entry.
**Implied bump:** none of its own (an editing behaviour; no project-file change), in 0.10.0.
**Checks:** lint clean; no static import cycles; build, same warnings as before; in node, the entries pushed (a change in place, a new clip with `from`, a background change, nested batches, a batch restarted) keep the right `from` and `cursor`; packaged and signed. Not run in the app here. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-28 (sixth entry): removing a transition leaves the cursor where it is; the remove button follows the selection alone; a script to test the undo of a script (branch `feature/0.10.0-assistant`)
**User (testing the fifth entry):** "5: I don't like it, imagine that we are in a long timeline and removing a transition brings us to 0. I would leave the cursor were it is (showing the stage empty)"; "7: provide the script"; "Doing most undo/redo, the button for removing a clip was always disabled and I was not able to remove anything. A pity that I'm not able to reproduce the behavior".
- **Removing a transition or a fade** (`useTransitions.js` removeTransition): the cursor no longer goes to 0 (an old `setTime(0)`, with a TODO); it stays where it is and the timeline is redrawn, as when a clip is removed. Its history entry no longer gives a `from` (fifth entry), nor `Timeline.vue` deleteClip's for several items: the cursor does not move.
- **The remove button** (`Timeline.vue`) was enabled by the selection (`removeClip.status`) AND a stored flag, `removeClipEnabled`. The flag went off when the last description was removed, and when a removal left one clip (or one clip and no transition), and only an addition turned it on again: then nothing could be removed (with three clips and one description, removing the description greyed out the button for the clips; with one clip left, the descriptions could no longer be removed). It is part of the settings, so undo / redo put back the value of each step, and project files kept it: likely what the user saw. Fix: the button follows the selection alone; the flag is no longer read nor updated (its writers removed from useRepresentations.js, useTransitions.js, useCaptions.js, structureStorage.js), still written in the project file as it was (no format change). With it, the selection's rule (`useTimeline.js` canRemove, onSelected and the Ctrl + click on a clip): a clip can be removed when another clip remains (`getNumberOfOnlyClips`; it counted clips and transitions, so a clip with a fade could be removed when it was the only one), a transition or a fade always; a description always (as before); several items as before (updateRemoveFromSelection).
- **`tests/scripts/undo.json`:** on the project open in the editor (as `describe.json`), two copies of its last clip, 2 s each, added after it; to check that the undo of a script puts the cursor back where it was before it. Listed in `tests/scripts/README.md`.
**Implied bump:** none of its own (editing behaviour; the project file unchanged), in 0.10.0.
**Checks:** lint clean; no static import cycles; the script parses and its commands validate (node); build, same warnings as before; packaged and signed. Not run in the app here. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-28 (seventh entry): the fifth and sixth entries tested; the description of `tests/scripts/undo.json` corrected (branch `feature/0.10.0-assistant`)
**User:** "2.1: first undo returns to initial state (before executing script) with the cursor in the middle of clip 1. I think you're wrong and the behavior is correct. The rest all ok".
- The behaviour is the intended one: the script ends with the cursor on its second clip, which is where its entry's cursor is, so the first Cmd+Z undoes it at once and puts the cursor back where it was before it. Only when the cursor was moved after the script does the first press just take it back there. The test steps of the reply (and the script's own description) said the first press would only move the cursor: wrong. `undo.json`'s description corrected.
- Tested by the user: undo / redo putting the cursor back where it was before the change (fifth entry); removing a transition leaving the cursor where it is, the remove button following the selection alone, the script (sixth entry).
**Implied bump:** none.
**Checks:** the script still parses as JSON (a test file, not in the app: no build needed).

## 2026-10-28 (eighth entry): commit of the undo / redo cursor, the remove button and the roadmap's movie from a paper
**User:** "commit".
- Committed as `b57c2ed` ("Undo and redo take the cursor to the change (roadmap 9): ..."): the fourth to seventh entries of this day (the roadmap's "A movie from a paper" in phase 1; undo / redo taking the cursor to the change and putting it back where it was before or after it; removing a transition leaving the cursor where it is; the remove button following the selection alone; `tests/scripts/undo.json`).
- Next: item 9, phase 1, the assistant panel (roadmap `## 9.`, phase 1).

## 2026-10-28 (ninth entry): item 9 -- the order changed: the Claude Code connection first; its part 1 (branch `feature/0.10.0-assistant`)
**User:** asked for the proposal of phase 1 (the in-app panel: a key, the Messages API, a panel; written in the reply); then "claude enterprise does not have api key? not even for testing purposes?" and "why I can use claude code for vscode and not doing the same for biomovies?". Checked in Anthropic's docs (help centre, Claude Code's legal page, the Agent SDK's overview): the API is a separate product and bill (an Enterprise seat gives no key for it); third-party apps may not use a claude.ai login unless Anthropic approves; Claude Code (Anthropic's app) signed in with the seat may connect to local MCP servers (by default anyone can add one; an admin can restrict it). So the user chose "option 1: Claude Code connection first", with: when biomovies is closed a call says so; "one undo" (a request of Claude's is one undo step); the editor's lock left to me (free; undo / redo wait while a command runs). Also asked: "I have access to a local deepseek, could we use it for the in-app part?" (yes: roadmap).
- **Roadmap `## 9.`:** "Order changed 2026-10-28", "The Claude Code connection as decided", "A local model for the in-app panel" (an OpenAI-compatible server: Ollama, LM Studio, vLLM, llama.cpp, DeepSeek's API; what depends on the model).
- **Part 1, the connection:**
  - `main-process/claudeCode.js`: Assistant > Claude Code Connection... (a dialog: on / off, "Add to Claude Code", "Copy Setup Command"; on is remembered in userData/claude-code.json and restored at start). On: a socket `userData/<name>-claude-code.sock` (mode 600; a stale one is removed, one in use by another biomovies is not; a named pipe on Windows), `<name>` = biomovies, or biomovies-dev from the sources (so both can run). Each call `{ type: 'call', id, name, input }` (a line of JSON) goes to the renderer ('claude-code-call', a window made if none, `shared.ensureMainWindow`) and its answer back ('claude-code-result'); while a video is exported a call is refused (`shared.exporting`). "Add to Claude Code" finds Claude Code's command line (the PATH, ~/.local/bin, ~/.claude/local, Homebrew, /usr/local/bin, or the newest VS Code / Cursor / Windsurf extension's `resources/native-binary/claude`) and runs `claude mcp remove --scope user <name>` then `claude mcp add-json --scope user <name> <config>`; the config: `{ type: stdio, command: the app's binary, args: [the helper, --socket, the socket], env: { ELECTRON_RUN_AS_NODE: 1 } }`. Closed with the app (will-quit).
  - `src/mcp/biomovies-mcp.js`: the stdio MCP server (`@modelcontextprotocol/sdk` 1.31.0, a dev dependency: bundled by `scripts/build-mcp.mjs` with esbuild 0.25.12, pinned, into `dist_electron/bundled/mcp/biomovies-mcp.cjs`; `build:mcp` run by the build and serve scripts; package.json `extraResources` puts it in the app's `Resources/mcp`, out of the asar). Tools: getGuide (answered by the helper), beginRequest, runScript and the commands (definitions.js); its instructions (guide.js INSTRUCTIONS). Calls go to the socket (connected when Claude Code starts the helper, so that the window counts the session; again at a call after a close); with no app: "biomovies is not open, or its Claude Code connection is off..."; a picture in a result (screenshot, also in runScript's results) becomes an MCP image.
  - `src/modules/commands/definitions.js` ASSISTANT_TOOLS (beginRequest, runScript); `guide.js` (INSTRUCTIONS, GUIDE: what a movie is, how to work, what makes a good molecular movie, the rules, the mpro-n3 example from code 6LU7).
  - `src/modules/commands/claudeCode.js` (renderer): the calls one at a time (Claude Code may send several at once), through the runner with the history group 'claude-code'; beginRequest closes the group; a record of what worked for Debugging > Save Claude Code's Commands as Script... (both menus).
  - `structureHistory.js`: `openGroup` -- pushToHistory / endHistoryBatch with `group`: a change of the group whose step is still the last and current one replaces that step's snapshot and cursor (its `from` stays) instead of pushing; any other push, `closeHistoryGroup` (beginRequest, undo, redo) or a reset closes it. `runner.js` runCommand / runScript take `historyGroup`.
  - `App.vue`: the listeners (start screen and editor). `menu.js`: the Assistant menu in both menus (before Help), the Debugging item.
**Implied bump:** minor (a feature), in 0.10.0; no project-file change.
**Checks:** lint clean (the usual folders, and the new files outside them); no static import cycles; in node, the undo grouping (a group's commands join one step; a describe adds nothing; the user's change, beginRequest, an undo start a new one); the helper driven over MCP as Claude Code would (initialize: instructions 963 chars; tools/list: 22 tools; getGuide 9.5 K chars; with no app the "not open" error; with a stand-in app on a socket: results, errors as isError, a picture as an image), run by the dev Electron and by the packaged, signed app's binary; build, same warnings; packaged (the helper in `Resources/mcp`) and signed. Not run with the real app and Claude Code here. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29: item 9 -- the Claude Code connection's window after the user's first test; one name for both apps (branch `feature/0.10.0-assistant`)
**What the user saw** (app run from the sources): (1) the connection was already on (window1.png: "On: waiting for Claude Code"); (2) "Add to Claude Code" closed the window for about a second and opened the same text, with no "Added to Claude Code"; "Copy Setup Command" copied (with `biomovies-dev` and the dev Electron) and reopened the same text; "I'm stuck here". Also asked whether the window, "really ugly", can become friendlier later ("Not necessarily now").
**Why:**
- (2) It worked: `~/.claude.json` had both `biomovies-dev` and `biomovies` (the packaged app's Add too). The window's result was appended at the END of its text, which macOS shows in a scrolling box cut after about ten lines: never seen. The copied command needs a `claude` command in the terminal, which this user does not have (the app finds the VS Code extension's).
- (1) Not a default (no state file means off): `userData/claude-code.json` said on, written 2026-10-28 18:04 (not by these checks: no app was run then); "Turn On" was the window's default button while off, so Return turned it on.
- Two names (`biomovies-dev` from the sources, so both apps could be on) gave every Claude Code session two sets of 22 tools, one of them always answering "not open".
**Changes:**
- `main-process/claudeCode.js`: one name `biomovies` and one socket (`userData/biomovies-claude-code.sock`) for the packaged app and the one from the sources: whichever has the connection on answers; the second gets "another biomovies has it on". The window short, with the state in its title ("Claude Code connection: On / Off") and what just happened first, then the sessions ("1 Claude Code session is connected." / "No Claude Code session is connected: start a new one."), two lines of explanation; Close the default button. Turning on is remembered only when it worked (a failed Turn On in a second app no longer writes off for the first). The Add result names no path.
- `src/mcp/biomovies-mcp.js`: tries the connection every 5 s while biomovies is closed or off (and after a close), so sessions started before the connection was turned on are counted and connect without a call; exits when Claude Code closes its input (its open connection to biomovies kept it running).
- The stale `biomovies-dev` entry removed from the user's Claude Code configuration (`claude mcp remove --scope user biomovies-dev`, with the VS Code extension's command line): it was added by this button in a build that never shipped.
- Roadmap `## 9.`: one name; the window to become an Assistant settings window in the editor's own style with part 4 (connection, API key, local server). NEXT.md.
**Implied bump:** none beyond 0.10.0's minor (unreleased).
**Checks:** lint clean (the usual folders and the two files); the helper with a stand-in app: no app at start, the app on at 2 s -> connected at 5.2 s; off at 9 s, on at 10 s -> connected again at 14 s; its input closed -> it exits (code 0); the earlier MCP checks again (22 tools, instructions, guide, errors, picture, "not open"); build, packaged, signed. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (second entry): item 9 -- the connection's window in the app; the editor locked while Claude works (endRequest); 6LU7's assembly found (branch `feature/0.10.0-assistant`)
**The user's test** of the first entry: "In general all ok". Claude Code built the 6LU7 / N3 movie (15 s, one Cmd+Z) and asked no permission (the session's permission mode; nothing in biomovies). Its answer proposed changes to biomovies' code and to NEXT.md: the session was opened in this repository, so it read CLAUDE.md and acted as the developer (to test as a user: a Claude Code session in another folder). What it found is real: see "6LU7" below. The user asked: (1) "all the logic could be in a modal similar to the one of the exporting videos? Cleanest than the window messages"; (2) "during the process of creating/modifying a movie, put a modal like the one of loading/closing project, with the bg a little opaque, in order to avoid any interaction with the timeline until claude is finished".
**(1) The connection's window** -- `src/components/common/ModalClaudeCode.vue` (mounted in App.vue: start screen and editor; the look of the export window): a switch (on / off), the state kept up to date (green: "1 Claude Code session is connected."; grey: none, or off; red: why it could not be turned on), a short explanation, "Set up once": Add to Claude Code (a spinner, then its result in place, green or red), the setup command in full with Copy ("Copied"), "Then start a new Claude Code session". Esc, the cross, Close or a click outside close it. `main-process/claudeCode.js`: the native dialog removed; Assistant > Claude Code Connection... sends 'show-claude-code' (a window made if none); 'claude-code-status' sent at every change (on, off, a session connected or gone); handlers 'claude-code-status', 'claude-code-turn', 'claude-code-add' ({ ok, message }), 'claude-code-copy'. The state in `commands/claudeCode.js` `claudeCodeConnection` (App.vue listens and asks for it at start).
**(2) The editor locked while Claude works** -- `src/components/common/ClaudeCodeWorking.vue` (App.vue): a dim layer (black 30%) over the start screen or the editor that takes the mouse, the wheel and the keyboard (Tab included; the focus taken back after each step, e.g. after a project was created behind), with a card at the top (out of the stage's middle, so the movie being built stays in sight): spinner, "Claude Code is working", the request's title (beginRequest's), the step ("Building: command 12 of 25 (addRepresentation)", "Taking a picture at 3 s", "Waiting for Claude Code"), and "Use the editor" (unlocks at once; a later call of Claude's locks it again). Under the connection window (z 45000) and the project loader (50000); over everything else (40000). The menu is locked too: `main-process/menuLock.js` (lockMenu / unlockMenu by reason, relockMenu for a menu replaced meanwhile: windows-module.js when a project opens, background.js's two menu rebuilds; the export's own lock moved there), every item but the system ones (roles) and the Assistant menu; 'claude-code-busy' from the renderer, sent again after each call.
- When: `commands/claudeCode.js` `claudeCodeWork`: locked from beginRequest or any call that changes the movie (describeStructure, describeTimeline and screenshot outside a request do not lock); unlocked by the new tool **endRequest** (also closes the undo step), "Use the editor", a minute without a call (Claude forgot endRequest, or stopped), no session left or the connection off (App.vue). The lock was "the editor stays free" (my choice, first entry of 2026-10-28's part 1): the user chose to lock it.
- `definitions.js`: endRequest (ASSISTANT_TOOLS: the helper lists it); beginRequest's description (the user cannot use the editor until endRequest). `guide.js`: INSTRUCTIONS and the guide's steps 1 and 7 (endRequest before answering, also before asking the user something).
**6LU7** (what Claude Code found, checked in node on the PDBe's 6lu7_updated.cif): biomovies shows Mol*'s default structure ('auto': the first assembly), for 6LU7 assembly 1 (PISA, gel filtration: a dimer), operators ASM_1 and ASM_2 on chains A and C (N3 is chain C, a 6-residue polymer, listed with the chains, not the ligands). describeStructure on it: 5000 atoms, chain A 4734 atoms, 306 residues, chain C 98 atoms, 6 residues: both copies merged, with nothing saying there are two; "1-6:C" matches both N3s, so frameSelection frames the two sites (the movie flew between them). The guide's example has the same flaw. The editor shows the same for any user (not only Claude). Proposed to the user, not built: describeStructure to say what is on screen (an assembly of N copies; a selection matches every copy) -- a fix, no file change; and either a selection that names a copy (e.g. "1-6:C copy 1": additive text, minor) or a project option for the asymmetric unit / an assembly (createProject and the start screen, saved in the project file with a default: minor; more work, trajectories included).
**Implied bump:** none beyond 0.10.0's minor (unreleased); no project-file change.
**Checks:** lint clean (the usual folders, App.vue, the main-process files); the lock in node (claudeCode.js bundled with a stand-in runner and history, a fake timer): describeTimeline outside a request leaves it free; beginRequest locks it with its title; runScript's steps "Building: command i of n (name)"; a screenshot inside keeps it; endRequest frees it (busy false); addClip without beginRequest locks it, a minute without a call frees it; "Use the editor" frees it and a later call locks it again; the undo step closed at each beginRequest and endRequest; the two components on static copies in headless Chrome (the window with a session connected and Add's result; the card over a stage); build, packaged, signed; the packaged helper over MCP: 23 tools (endRequest), instructions 1078 chars, guide 9.7 K chars. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (third entry): item 9 -- the connection's window simplified; no "Use the editor"; stopping Claude Code frees the editor (branch `feature/0.10.0-assistant`)
**The user:** "I don't understand anything below setup once. Is it really necessary? The biomovies mcp is always on when biomovies is opened, so no need to open the assistant unless I want specifically close the connection"; "biomovies show as connected in mcp list even with the app closed (is this normal?)" (yes: Claude Code's /mcp shows the helper, which runs without the app and answers each call that biomovies is not open: the decision of 2026-10-28; a helper that refused to start would need /mcp to reconnect once the app is open); "Why the button 'Use editor'? I clicked, it disabled the modal for a second but it turned on again because claude kept doing things. For stopping claude, do it via claude ... I would remove it"; "The switch ... should be grey when off (currently is green in both cases)" (`.cc-box button`'s green won over `.cc-switch`'s grey: more specific).
**Changes:**
- `ModalClaudeCode.vue`: the switch, its state and one sentence; the setup part only when Claude Code does not have the biomovies tools ("Claude Code does not have the biomovies tools yet." + Add to Claude Code) or they run a copy of biomovies that is gone ("... Update Claude Code"); the terminal command only when Add failed (its reason in red). Add also turns the connection on. The switch grey when off (`.cc-box button.cc-switch`), green when on.
- `main-process/claudeCode.js`: `setupState()` reads Claude Code's configuration (`~/.claude.json`, or `$CLAUDE_CONFIG_DIR/.claude.json`) when the window opens: `mcpServers.biomovies` -- 'added' (its command and helper exist), 'gone', 'missing'; sent with 'show-claude-code' and Add's answer. A `{ type: 'cancel', id }` from the helper goes to the renderer ('claude-code-cancel').
- `ClaudeCodeWorking.vue`: no button.
- Stopping Claude Code (Esc) during a call: Claude Code cancels the MCP request (notifications/cancelled, in its binary); the helper (`extra.signal`) tells biomovies; `commands/claudeCode.js` `cancelClaudeCodeCall`: a call not started is not run, a runScript stops before its next command (`runner.js` runScript `isCancelled`: "Stopped by the user before command i of n."; what ran stays, one Cmd+Z), and the editor is freed after it. Stopped between calls: freed a minute after the last call (as before).
**Implied bump:** none beyond 0.10.0's minor (unreleased).
**Checks:** lint clean; the setup state on the user's configuration: 'added' (the entry runs the dev Electron and the dev helper, both there); the helper with a stand-in app: a call cancelled by the client after 0.5 s -> the app gets `{ type: 'cancel', id }`, the client no answer; the renderer in node: beginRequest, a script of 4 and an addClip sent at once, both cancelled after the script's second command -> addClip, orbit ran; answers "Stopped by the user before command 3 of 4." and "Stopped by the user."; the editor freed; a late cancel of an answered call changes nothing; the window on static copies (on with a session; off with the setup part, switch grey; Add failed with the command); build, packaged, signed. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (fourth entry): item 9 -- the wait after Claude Code was stopped: a countdown, Esc in biomovies, a message when the lock ends (branch `feature/0.10.0-assistant`)
**The user:** (5) "After escaping in claude code, it gets stuck for a while (see waiting.png). Eventually the modal disappears. But it takes 55 seconds. This is a lot. At least it should show a toast or a kind of message telling that something happened." waiting.png: "Waiting for Claude Code..." -- the Esc came between two calls (Claude writing its next call), which Claude Code does not tell an MCP server (a cancellation is sent only for a call that runs), so only the minute without a call unlocked it. (6) "if I do all that with a claude session opened, the list of mcps never shows biomovies, only if I close that session and start a new one. is this correct?" (yes: Claude Code reads its MCP servers when a session starts).
**Changes:**
- `commands/claudeCode.js`: `stopWork(reason, detail)` with the reasons end (endRequest), cancelled (Claude Code cancelled a call: "before command i of n" for a script), idle (a minute without a call), user (Esc in biomovies while waiting), gone (no session or the connection off: App.vue); `claudeCodeWork` gets `waitingSince`, `idleAt`, `changed` (a call that changes the movie worked) and `notice`: what happened, shown 6 s ("Claude Code finished. ⌘Z undoes what it did." / "Claude Code was stopped before command 3 of 25. What it did is kept: ⌘Z undoes it." / "Claude Code sent nothing for a minute: the editor is unlocked. ..." / "The editor is unlocked. ... If Claude Code goes on, it locks again." / "Claude Code disconnected: ..."); `unlockWhileWaiting` (only between calls: Esc during a command does nothing). A read-only call inside a request is not "waiting".
- `ClaudeCodeWorking.vue`: the layer and the card apart (the card stays a few seconds after the unlock, with the message, letting the mouse through, fading); while waiting, the seconds waited ("Waiting for Claude Code... 14 s") and after 10 s "If you stopped Claude Code, press Esc to unlock the editor now (it unlocks by itself in 46 s)."; Esc on the layer unlocks while waiting; a click on the card keeps the keyboard on the layer.
**Implied bump:** none beyond 0.10.0's minor (unreleased).
**Checks:** lint clean; in node (a stand-in runner, fake timers): begin + describe -> waiting, endRequest -> "Claude Code finished." (nothing changed: no undo note), gone 6 s later; begin + addClip + endRequest -> "... undoes what it did."; a minute without a call, Esc while waiting, a script stopped after its first command ("before command 2 of 3"), a disconnection: each its message, the editor free; the card's two looks on a static copy in headless Chrome; build, packaged, signed. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (fifth entry): the first to fourth entries tested; the copies of an assembly, developed as a proposal (branch `feature/0.10.0-assistant`)
**Tested by the user:** "all ok" (the fourth entry's list; the earlier ones before). Asked: "can you develop the 6LU7 copies question?" -- a proposal, nothing built.
**Found while developing it** (node, PDBe's 6lu7_updated.cif, biomovies' own selection code): in assembly 1 (the dimer) "1-6:C" matches 98 atoms (49 in the deposited file), "145:A" 12 (6); a label's or distance's saved atom "145:A.SG/0" (`useSelections.js` getLociForAtomSelector) matches 2 atoms, and Mol* places a label or a distance at the centre of its atoms' bounding sphere (`mol-repr/shape/loci/distance.js`, `label.js`): midway between the two copies (-21.4, 17.4, 47.5 instead of -14.0, 17.4, 66.2: about 20 Å off). The saved atoms are used when labels and distances are made again (`commonRepresentations.js` cloneAllMeasurements / labels: a project reopened, undo / redo): an editor bug for any structure shown with several copies, not only Claude's.
**The proposal** (in the reply): the description says the copies anyway (a fix); option 1, a selection names a copy ("1-6:C copy 1"; also the saved atoms of labels and distances, which fixes the bug above); option 2, the project chooses the assembly or the file as deposited (at creation; saved in the project file). Recommended: the description and option 1 in 0.10.0; option 2 later (or with item 8).

## 2026-10-29 (sixth entry): commit of the Claude Code connection (part 1); the copies of an assembly put in the TODOs
**User:** "put it into TODOs, the decision can take a while. commit the last changes and summarize what's next".
- The copies question is roadmap item 21 ("Copies of a biological assembly", to decide: the description fix in any case; option 1, a selection names a copy, recommended; option 2, the project loads the assembly or the deposited file) and a row of NEXT.md's "Left to do"; the label / distance bug it causes is in NEXT.md's known issues.
- Committed as `85183b6` ("Claude Code connection (roadmap 9, part 1): ..."): the ninth entry of 2026-10-28 and the first to fifth of this day (the helper, the tools and the guide, one undo step per request, the connection's window, the editor locked while Claude works, cancellations, the menu lock shared with the export).
- Next: item 9, part 2 (Claude checking its own pictures and correcting); then part 3 (labels and distances commands, the `movie` and `paper` prompts), part 4 (the in-app panel: Anthropic's API or an OpenAI-compatible server); then item 7 (updates, the GitHub token in `.env` revoked). Item 21 when the user decides.

## 2026-10-29 (seventh entry): item 9, part 2 -- Claude checks the movie it built: previewMovie, the focus measured, the guide's check step (branch `feature/0.10.0-assistant`)
**User:** "next to part 2"; proposal (three pieces: a movie overview in one picture, framing numbers with the pictures, a check step in the guide; and me driving the dev app to check them): "yes to all".
**Changes:**
- `commands/screenshotCommands.js`: **previewMovie** (new command; definitions.js): the movie's key moments in one picture, 320 x 180 frames in a grid (up to 4 columns), each under a line "3 · 5 s · clip 1 end"; by default each clip's start, middle and end and each transition's middle, fewer when they are more than 12 (start and end, then middles, then 12 clip middles spread); or `times` (up to 12). With `focus` ([{ clip, selection }]: what each clip is about), each frame of a clip gets how that selection sits in it, and the issues are also listed together (`issues`, or "none found in the focus of the clips"). The cursor goes back where it was (context.js refreshMoment). Every focus selection is checked before any picture (a selection that matches nothing: the usual clear error). **screenshot** takes `focus` too.
- `commands/framing.js` (new, pure): measureFocus -- the selection's atoms projected with the picture's camera: inFrame (the fraction inside the frame and in front of the camera), height and width (fractions of the frame), centre (0-1 from the top left), and issues in words: "cut at the left edge: 60% of it in the frame" (the edges named; "partly too close to the camera" when atoms are in front of the near plane), "small: 6% of the frame's height" (under 10% both ways), "39% of it under description 1 ("Trypsin cuts...")" (10% or more of its atoms in the description's box), "not in the picture: ...". Measured on the atoms' centres.
- `videos/useExport.js`: renderStill resolves to { canvas, project, captions }: `project` with the image pass's own camera (its projectionView kept after the render; window y turned to the picture's rows), `captions` the boxes drawCaptions drew (it returns them now, grown or shrunk as drawn). The picture itself unchanged.
- `molstar/selectionSphere.js`: the atoms' loop shared (eachSelectedPosition); `selectionPositions` (where they are now: after the still is rendered, the frame it shows, on a trajectory).
- `commands/guide.js`: INSTRUCTIONS (check with previewMovie and each clip's focus, at most two rounds, say what was checked and changed); step 6 of the guide rewritten: what to correct for each issue (cut / small: frameSelection margin on that keyframe, a smaller orbit or zoom; under a description: position, size, atLastKeyframe, margin) and what only the picture shows (an empty frame, a wrong or long text, the focus lost among atoms of the same colours, hidden behind others, a clip where nothing changes; a rising title over the overview is fine); step 7 (say what was checked and corrected). **The complete example is now 1HSG** (HIV-1 protease and indinavir, 902:B; its assembly is the file itself), built and checked in the app: chains teal and orange (chainid), indinavir magenta, the pocket within 4 Å as lines, the two Asp25 yellow, ending with previewMovie and the focus of each clip. 6LU7's copies (item 21) made it a misleading example; a rule says what a structure shown as an assembly with copies does, until item 21. claudeCode.js: previewMovie read-only (no lock outside a request), its step "Checking the movie". runner.js: its picture labelled in the console.
- `tests/scripts/preview.json` (and README): 2CI2 with two planted flaws, previewMovie listing them, the corrections, previewMovie with none left.
**Checked by driving the dev app** (a client on the app's socket, as the helper; the app started with ELECTRON_RUN_AS_NODE unset: the VS Code terminal sets it, and Electron then runs as plain node): 3PTB with a title in the middle and a close-up zoomed 4 times -> the protein 39% under the title in clip 1, the ligand 11% under the bottom description in the middle of clip 2 and cut at its end (78%); after moving the title and framing the end again, none, and the picture agrees; a trajectory (top.pdb, 99 frames, a fixed camera): the first residues' size and centre change from frame to frame, as the picture shows (the positions are the frame's); 1HSG: the example movie, run from the start screen as one script: valid, runs, one issue (the rising title, fine) -- and its pictures showed what the numbers cannot (the ligand lost among same-coloured pocket atoms, then orange like chain B), which led to the colours of the example and the guide's line on them; `preview.json` through the socket: 5 issues listed by the first preview (title 36%; the loop cut at 7.08 s, 94%, and at 9.08 s, 32%, partly too close to the camera), none by the second. Lint clean; framing.js in node on synthetic cases; the example's 25 commands valid; build, packaged, signed. **Not yet tested by the user** (with Claude Code).
**Implied bump:** none beyond 0.10.0's minor (a new command; no project-file change).
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (eighth entry): part 2 tested; the check named on the card when it ends a script (branch `feature/0.10.0-assistant`)
**The user tested the seventh entry's list** (packaged app, Claude Code): (1) the 3PTB movie: "no Checking the movie... at all. Maybe it was too fast? The answer after finishing looks good" -- Claude's answer said what it checked and the two rounds of corrections (the close-up cluttered: fainter pocket, looser frame, smaller caption; two orbits added up to 120 degrees, the ring seen edge-on: back to 60); (2) "the title big in the middle": done as asked, and Claude said it covers 44% of the protein, with three ways out; (3) "zoom in 4 times more": Claude gave the ligand's size from the preview (19% to 81% of the height), said it stays in the frame with its bottom edge close, and corrected an earlier claim of its own (the first zoom had been undone by a later frameSelection); (5) the test script: ok. Asked about (4) ("what do you mean after a check?") and (6) (6LU7: what to do): explained in the reply, with clearer steps.
**Why no "Checking the movie":** the user's two Claude Code sessions (their transcripts) show Claude ending each runScript with previewMovie (as the guide's example does) instead of calling it alone: the card said "Building: command 3 of 3 (previewMovie)". Each session made the first preview and at most two rounds more, as the guide asks.
**Change:** `commands/claudeCode.js` runScript's progress: a read-only command in a script (previewMovie, screenshot, describeStructure, describeTimeline) shows its own step ("Checking the movie", "Taking a picture at 7 s"...), the others "Building: command i of n (name)".
**Implied bump:** none beyond 0.10.0's minor (unreleased).
**Checks:** lint clean; build, packaged, signed. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (ninth entry): part 2 tested again; the card says what Claude just did while it waits; two guide fixes (branch `feature/0.10.0-assistant`)
**The user tested the eighth entry's list:** (1) "i don't see any card"; (2) the cursor after a check: ok; (3) 6LU7: "after closing the 3ptb without saving it kept saying that is opened, I had to tell it that was closed and then it started 6lu7"; Claude's answer then said the two copies, framed both N3 (30 Å apart), said one copy cannot be chosen yet, and offered to rebuild from the downloaded 6LU7 file "which holds one protease chain" (untested, it said).
**Found in the user's Claude Code session (its transcript):** (1) for "make the close-up 2 seconds longer" Claude ran setDuration and describeTimeline, no preview ("I didn't run the preview check again, because only the timing changed"); the check that followed ("change nothing") was a previewMovie alone, outside a request: no lock, no card, by design. Where Claude did check inside a request (6LU7), the call took about 0.6 s (4 to 7 pictures at 320 px): "Checking the movie" is on the card for well under a second, then "Waiting for Claude Code" for the 5 to 10 s Claude looks at the picture. (3) Claude never called createProject before saying the 3PTB project was open: it went by the conversation. And the offered file would not help: Mol*'s default structure ('auto', `mol-plugin-state/helpers/root-structure.js`) builds the first assembly whenever the file has assembly records (mmCIF `pdbx_struct_assembly`, PDB REMARK 350: `mol-model-formats/structure/pdb/assembly.js`), and biomovies loads a code and a file the same way (`useComponents.js` createStructure without params).
**Changes:**
- `commands/claudeCode.js`: `claudeCodeWork.last`, what Claude's last call did (`doneOf`): "Checked the movie: 2 issues found" / "...: no issues found" (previewMovie with focus; "Checked the movie" without), "Took a picture at 7 s", "Looked at the structure", "Looked at the movie", "Ran 25 commands", "Ran 3 of 5 commands: orbit failed", "orbit failed"; a script ending with a look or a check is named by it. Cleared when a call starts and when the work stops.
- `ClaudeCodeWorking.vue`: while waiting, the step line is "Checked the movie: 2 issues found · waiting for Claude Code… 4 s".
- `commands/guide.js`: INSTRUCTIONS and the rules: whether a project is open, call createProject (it says so), never go by what was open earlier in the conversation; the copies rule: a file downloaded from the PDB is shown the same way, so it does not help.
**Implied bump:** none beyond 0.10.0's minor (unreleased).
**Checks:** lint clean; the work queue in node (a stand-in runner): the card's line after begin, describe, a script, a script ending with previewMovie (2 issues, 1 issue, none), a screenshot, a rejected script, end -- each as above; build, packaged, signed. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-29 (tenth entry): part 2 tested; commit of Claude checking what it built
**The user tested the ninth entry's list:** (1) the card's line while Claude waits and (2) a project closed by the user: "ok"; (3) 6LU7: Claude said the dimer, that every selection matches both copies and that one cannot be chosen yet, framed both N3 ("they fill less than half the frame"), corrected N3's colour (lost among the pocket lines) and offered a caption matching both sites or a file holding one copy (chains A and C, not the assembly). Accepted by the user ("If output is ok, commit"). Note: a file shows one copy only without the assembly records; item 21 makes this unnecessary.
- Committed as `4d347a3` ("Claude checks the movie it built (roadmap 9, part 2): ..."): the seventh to ninth entries of this day.
- Next: part 3 (labels and distances commands, the `movie` and `paper` prompts), part 4 (the in-app panel: Anthropic's API or an OpenAI-compatible server); then item 7. Item 21 when the user decides.

## 2026-10-30 (first entry): item 21 -- a PDB entry shown as deposited by default; a "Biological assembly" box; describeEntry (branch `feature/0.10.0-assistant`)
**User:** "it seems that the problem is related with the biological assembly. When you download a structure from the PDBe, it downloads the biological assembly by default. Check if its possible to download the Asymmetric Unit. If this is possible, download the Asymmetric Unit by default and add a checkbox (unchecked by default) in the initial page below the input text where the pdb code is added for downloading the biological assembly. As for the MCP, let the user the choice [...] claude (after checking the structure has available both biological assembly and asymmetric unit): Which do you want?" Proposal (the download is already the deposited entry with the recipe of its assemblies, Mol* builds the first; only what is built changes; Claude asks only when the two differ: 6LU7, 1AKE, not 1HSG; files from disk as deposited too; before part 3): "yes, all as recommended".
**Checked first:** the PDBe file (`entry-files/download/<id>.cif`) of 6LU7 holds one protease and N3 (assembly 1: operators 1,2 on A, B, C); 1HSG's assembly 1 is the file itself (operator 1); 1AKE holds chains A and B, its assemblies 1 and 2 one each. Mol*'s `createStructure` without params builds the first assembly when the model has any (`mol-plugin-state/builder/structure.js`, `helpers/root-structure.js` buildAssembly); `{ name: 'model' }` the structure as deposited.
**Changes:**
- `structure/structureSettings.js`: `settings.assembly` (false by default; reset false; a project file without it: true, `?? true` as `ambientOcclusion`, so projects made before reopen as they were made: no migration). Saved with the settings (generateStructure); undo / redo carry it.
- `molstar/useComponents.js`: `structureParams()` (`{ name: 'model', params: {} }`, or Mol*'s default with the assembly) in the five places a structure is built (a new project, a project reopened, with a trajectory both ways, a trajectory attached, removed).
- Start screen (`Home.vue`): under the code field, a "Biological assembly" box, unticked (a tooltip says what it is); 'new-project-code' takes `{ code, assembly }`; `background.js` startNewProject passes `{ assembly }` with 'file-open', whose fourth argument sets it for a new project (false for a file, a trajectory, MDposit).
- `main-process/structure-code.js`: `fetchStructureCode` (the download of downloadStructureCode, the last file kept 10 minutes); `background.js` 'command-entry-file': a PDB entry's text for describeEntry (AlphaFold / UniProt: nothing downloaded).
- `molstar/entryAssemblies.js` (new, node-checked): `describeEntryFile(text)`: each chain (by its name in the file) as deposited and its copies in the first assembly (from the operator groups, without building it), atoms both ways, the assemblies and the first's oligomeric details, `same`, the differences in words (copies with the same names; chains left out; a chain placed elsewhere).
- Commands: **describeEntry** (new, read-only; definitions.js, projectCommands.js; claudeCode.js "Looking at 6LU7"); createProject `assembly` (a code or a file; with MDposit or a trajectory, an error: `projectInput.js`), its result says `shown`; describeStructure says `shown` and `copies` ("2 copies of chains A, C, with the same chain names and residue numbers: every selection takes all copies...", `structureSummary.js` structureCopies: the operators per chain).
- `commands/guide.js`: INSTRUCTIONS and "How to work": a new movie from a PDB code starts with describeEntry (before beginRequest); when the two differ and the request does not say which, ask the user (what each shows; a close-up of one copy only as deposited) and wait; createProject with assembly: true when chosen. The copies rule rewritten (an assembly with copies: describeStructure says so, a selection takes every copy).
- `tests/scripts/assembly.json` (and README): describeEntry on 1HSG, 1AKE, 6LU7; 6LU7 made as its assembly, its copies said and seen.
**Implied bump:** minor (0.10.0, unreleased): a new field in the project file with a default for older files; an older app ignores it (its projects show the assembly, as before).
**Checks:** lint clean; entryAssemblies.js in node on PDBe files: 6LU7 (2 copies of A and C), 1HSG (same), 1AKE (chain B left out, 2 assemblies), 1AON (same, 58,870 atoms, 137 ms), 1STM (a virus: 12 copies of 5 chains, 60-meric), 4HHB (same). The dev app driven through the socket: describeEntry on 1HSG, 1AKE, 6LU7, AF-P69905-F1, 9ZZZ; createProject 6LU7 -> "as deposited", 2,500 atoms, N3 49 atoms, the close-up framing one N3 (picture); after a restart, assembly.json -> 6LU7 as its assembly, 5,000 atoms, copies said, two proteases and two N3 in the picture. (In the dev app, Vite reloads the page the first time it meets the new Mol* imports: that first call was lost; not in the packaged app.) The start screen's form on a static copy (headless Chrome), the box unticked and ticked. Build, packaged (the helper lists describeEntry), signed. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-30 (second entry): item 21 (option 2) tested; commit of the structure as deposited by default
**The user tested the first entry's list:** "The rest is ok"; (5), 6LU7 from Claude Code: "I think it worked fine". Its session (the transcript): getGuide, describeEntry 6LU7, then a question to the user before beginRequest (one protease with one N3 as deposited, for a close-up of a single N3, or the dimer), the answer, createProject 6LU7 without assembly, the movie built and checked (N3 recoloured against the magenta helices, drawn thicker; N3 about three quarters of the frame's height in the close-up). (6), 1HSG: describeEntry, then built at once, no question.
- Committed as `08a6e63` ("A PDB entry is shown as deposited by default (roadmap 21): ...").
- Next: item 9, part 3 (labels and distances commands, the `movie` and `paper` prompts); item 21 option 1 (a copy named in a selection) still to decide.

## 2026-10-30 (third entry): item 9, part 3 -- labels and measurements commands (branch `feature/0.10.0-assistant`)
**User:** "go for labels and distances". Proposal (six commands on cores shared with the Alt-clicks and the windows; an atom or a group: the closest pair of two groups for a distance, the atom nearest a group's centre for a label, saved as single atoms as now, so no file change; a clear error on an assembly with copies; the guide and the 1HSG example; choices: angles too, the closest atoms from groups, the label text required): "yes".
**Found while surveying (an agent's report):** labels, distances and angles were made only by the Alt-clicks (`molstar/mouseObserver.js`, closures that use a toast and a watch: not callable from a command), changed and removed inline in `LabelsList.vue` and `utils/useMeasurementEditor.js`; stored per clip (`representations[].labels`, `.others` with `kind` 'dist' / 'angle'), as single atoms ("145:A.SG/0"), copied into the clip's transitions and fades (`structureStorage.js` checkTransAnd*), redrawn from the atoms on reopen and undo.
**Changes:**
- `molstar/labelsAndMeasurements.js` (new): the defaults, the stored properties, `compactLociLabel`, `toSharedStructure`, `pickOf` (moved out of mouseObserver.js); `addMeasurementToClip(clip, picks, { labelSize, color })` (a distance with two picks, an angle with three; the copies in the transitions; the clip's measurements shown), `addLabelToClip(clip, pick, props)`, `changeLabel`, `changeMeasurement` (the colour: the line and the value's background, as the window), `removeLabelFromClip`, `removeMeasurementEverywhere` (Mol*'s selection node over each goes too, as when a clip is removed; the windows left it until the next redraw); for the commands: `atomsOfSelection`, `closestPair` (heavy atoms first), `centralAtom`, `pickOfAtom`, `atomsNamedBy` (how many atoms a stored atom names).
- `molstar/mouseObserver.js`: the Alt-clicks call addMeasurementToClip / addLabelToClip (same steps, same undo entries). `LabelsList.vue` and `useMeasurementEditor.js` call changeLabel / changeMeasurement / the removals (loaded lazily as before; a removal's undo step is pushed right after the storage changes).
- `commands/annotationCommands.js` (new): **addLabel** (clip, at, text required, size 10-200, color, background, backgroundVisible; at a group: `placed` says the atom), **updateLabel**, **removeLabel**, **addMeasurement** (clip, atoms: 2 a distance, 3 an angle with the vertex second; two groups: their closest atoms, `chosen` says which; an angle needs single atoms; size 0-10, color), **updateMeasurement**, **removeMeasurement**; labels and measurements by their number in the clip or id; an atom whose name is there more than once (an assembly's copies) is refused with a clear error. `definitions.js` (LABEL_PROPERTIES, MEASUREMENT_PROPERTIES), `commands.js`.
- `describeTimeline.js`: each clip's `labels` and `measurements` listed (number, id, atoms as the commands take them, text or value, size, colours) instead of their counts.
- `commands/guide.js`: what labels and measurements are; when to use them (few; a bond the movie talks about; a label for a residue the text cannot point to; a colour that shows on the background; two values on top of each other: keep one); the rules (by number or id; single atoms; not on an assembly's copies); "There are no labels, distances or sound yet" -> "There is no sound yet". The 1HSG example: clip 3's interactions replaced by the distance from indinavir's hydroxyl to Asp25 of chain A (yellow, 2.77 Å); its text "Its hydroxyl binds both catalytic Asp25 (yellow)". Two distances (to both Asp25) were tried: from the clip's camera their values sit on top of each other.
- `tests/scripts/labels.json` (and README).
**Implied bump:** none beyond 0.10.0's minor (new commands; the project file unchanged).
**Checks:** lint clean. The dev app through the socket: the example from the start screen (25 commands, valid; the preview's one issue the rising title), its close-up (picture: "2.77 Å" on a dashed yellow line from O2 to Asp25 A); on it, a label at "25:A" (placed on 25:A.CB), one at "25:B.CG", an angle OD1-CG-OD2 (122.5°), an angle given a residue (error: "matches 8 atoms"), a selection that matches nothing (error naming it), updateLabel / updateMeasurement, describeTimeline lists, removals, unknown label (error listing the labels), the preview; 6LU7 as its assembly: addLabel and addMeasurement refused ("The atom 5:C.O8 is there 2 times..."); labels.json run (18 commands, the 19th fails as meant), the copied clip with its label and distance, the transition fading them (pictures). Build, packaged (the helper lists the six commands), signed. Not checked by me: the Alt-clicks and the two windows after the refactor (no clicks through the socket), undo of a command's labels and measurements. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-30 (fourth entry): part 3's labels and measurements tested; commit
**The user tested the third entry's list** (the Alt-clicks, the two windows, save and reopen, Claude Code making a distance and a label, labels.json): "all pass, commit".
- Committed as `be08b15` ("Labels and measurements commands (roadmap 9, part 3): ...").
- Next: the rest of part 3 (the `movie` and `paper` prompts), part 4 (the in-app panel); then item 7. Item 21 option 1 still to decide.

## 2026-10-30 (fifth entry): item 9, part 3 -- the movie and paper prompts (branch `feature/0.10.0-assistant`)
**User:** "next" (the rest of part 3: the `movie` and `paper` prompts, roadmap `## 9.`, "A movie from a paper": a storyboard first, then the build from it).
**How Claude Code passes a prompt's arguments** (its docs, code.claude.com/docs/en/mcp.md "Use MCP prompts as commands", and its own code in the VS Code extension's binary, 2.1.312): listed in the / menu as `/biomovies:movie (MCP)` (also `/mcp__biomovies__movie`) with the prompt's description; what is typed after it is split on whitespace (`split(/\s+/)`) and zipped with the declared argument names (lodash zipObject): one word each, the rest dropped, no quotes; a missing required argument is an error with the usage. Hence one optional one-word argument per prompt, and what the movie shows agreed in the chat.
**Changes:**
- `commands/guide.js` PROMPTS: **movie** (argument `structure`: a PDB code, an AlphaFold or UniProt id, an MDposit id or a file path): read the guide, describeEntry for a PDB code, propose a plan in a few lines (what the movie tells, its length, each clip with its camera, text, labels or distances) and wait; when the user agrees, build as the guide says (residue numbers checked against the file's), check, say what was made. **paper** (argument `paper`: a PDF's path or a link): read it (Read tool in parts of up to 20 pages; a link fetched), find its structure (a PDB code or MDposit simulation; a file when unpublished; one structure per movie: choose and say what is left out), describeEntry, a storyboard (the structure and how it is shown, the length, each clip with its text from the paper and the figure or section it comes from, labels or distances in the paper's numbering, what cannot be shown) and wait; then build from the storyboard (not the paper again), check, and say the texts are claims to check. Without the argument, Claude asks for it; a path cut at a space: Claude looks for the file starting with it, or asks.
- `src/mcp/biomovies-mcp.js`: the prompts capability; prompts/list and prompts/get (one user message; an unknown prompt: an InvalidParams error).
**Implied bump:** none beyond 0.10.0's minor.
**Checks:** lint clean; the built helper driven by the MCP SDK's client over stdio: capabilities { prompts, tools }, the two prompts listed with their argument, each got with and without its argument (texts as above), an unknown prompt refused, 31 tools; build, packaged, signed. Not checked by me: Claude Code using them (a session on the user's account). **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-30 (sixth entry): the prompts picked from VS Code's menu
**The user:** "When I write /biomo... I can select between biomovies:movie (MCP) and biomovies:paper (MCP), but when selecting one of both, the selected one automatically triggers claude, no way to select it and then add the code or the paper path unless I write all".
**Why** (the Claude Code panel's own code, VS Code extension 2.1.312, webview/index.js): a command picked in the panel's menu with Enter is run at once; with Tab its name and a space are put in the box, to type the rest. The terminal's Claude Code waits after Enter for a prompt with arguments (its code: not submitted when `argNames` is not empty). Nothing for biomovies to change in the menu.
**Change:** `commands/guide.js` PROMPTS' descriptions (shown in the menu) say both ways: run as it is and Claude asks (the answer is free text: several words, a path with spaces), or add the word after it (Tab in the menu).
**Implied bump:** none. **Checks:** lint clean; the helper's prompts/list with the new descriptions (the MCP client); build, packaged, signed. **Not yet tested by the user.**

## 2026-10-30 (seventh entry): the prompts tested; commit
**The user tested the fifth and sixth entries' lists** (the menu, Tab and Enter in VS Code's panel, a movie, a paper, a path with spaces): "all ok, commit".
- Committed as `abe1f6b` ("Claude Code commands movie and paper (roadmap 9, part 3): ..."). Part 3 is done.
- Next: part 4, the in-app panel (Anthropic's API with a key in safeStorage, or an OpenAI-compatible server such as the user's DeepSeek: to ask which model and how it is served); then item 7. Item 21 option 1 still to decide.

## 2026-10-30 (eighth entry): item 9 -- opencode as a second assistant; one connection window for both (branch `feature/0.10.0-assistant`)
**User:** "leave the panel postponed by now. Let's try to diversify the current assistant. Right now it only works for claude code. I have a DeepSeek V4.1 Flash Free available via opencode. The model is local but I access it via remote. Could we use it as we are using claude code?" Proposal (opencode speaks MCP: the same helper; Add to opencode in the window; one window for both; pictures off for opencode, a switch to turn them on; the prompts' texts for both); choices a (biomovies writes opencode's configuration, with a backup), b (no pictures for opencode by default), c (one window, Assistant > Connection): "yes to all three".
**Found** (opencode 1.18.35 on the user's machine, its docs opencode.ai/docs/mcp-servers and /config, and its own code): a local MCP server in the global configuration `~/.config/opencode/opencode.json` (`mcp.<name>`: type local, command array, environment, enabled, timeout; JSON or JSONC; merged with the project's); its tools are named `<server>_<tool>`; a tool call's timeout is the entry's `timeout` (30 s otherwise); it keeps the server's instructions; its MCP client is named "opencode"; MCP prompts become its commands `/biomovies:movie`, fetched once with "$1" as the argument and filled with everything typed after the command (the last placeholder takes the rest); it forwards cancellations (the call's abort signal). The user's opencode reaches models served on the IRB cluster (SGLang: Qwen3.8-27B, GLM-5.3-Flash; DeepSeek through opencode).
**Changes:**
- `main-process/opencode.js` (new): opencode's configuration file, whether opencode is installed, its setup state ('added', 'gone', 'missing', 'absent'), Add to opencode (the entry `mcp.biomovies`: biomovies' binary and helper, ELECTRON_RUN_AS_NODE, timeout 10 min; only into plain JSON, a copy kept as `opencode.json.biomovies-backup`; with comments, or on any error, the lines to paste), the lines.
- `main-process/claudeCode.js`: each helper says which MCP client runs it ({ type: 'hello', client }): the sessions counted by assistant ('Claude Code', 'opencode'; a helper that has not said counts as Claude Code's); each call reaches the renderer with its assistant; each answer says whether that assistant gets pictures (`pictures`: opencode only when the user turned them on, saved in claude-code.json with the connection's state, now merged); the setup states of both; 'opencode-add', 'opencode-copy', 'assistant-pictures'.
- `src/mcp/biomovies-mcp.js`: 'hello' once the client has introduced itself (oninitialized) and on every new connection; without pictures, the results' `image` is a note ("not sent: this assistant gets text only... Rely on the measurements"), the measurements kept.
- `ModalClaudeCode.vue`: "Assistant": the switch, the sessions by assistant ("1 Claude Code session and 1 opencode session are connected."), Claude Code's setup only when needed (as before), opencode's section when it is installed or set up: Add / Update opencode (on failure, the lines to paste and Copy), once added the Pictures switch with what it means. Menu: Assistant > Connection..., Debugging > Save the Assistant's Commands as Script... (`menu.js`).
- `commands/claudeCode.js`, `ClaudeCodeWorking.vue`: the card and its messages name the assistant ("opencode is working", "opencode finished. ⌘Z undoes what it did."); the saved script's title too.
- `commands/guide.js`: the prompts' texts read well with a word, a sentence or nothing ("What I asked for: ..."; "If I named no structure..., ask me"), their descriptions for both assistants; step 6: when the picture is not sent, check with the measurements and describeTimeline and say so.
**Implied bump:** none beyond 0.10.0's minor (no project-file change).
**Checks:** lint clean; opencode.js in node on copies (never the user's file): the user's configuration copied -> the entry added, providers and agents kept (numbers written as JSON writes them: 1.0 -> 1), the backup made; a file with a comment -> refused, untouched; no file -> created; the lines. The dev app with the built helper, driven by the MCP SDK's client named "opencode" (createProject 1HSG, screenshot with focus, a runScript ending with previewMovie: no images, the note, the measurements) and named "claude-code" (screenshot, previewMovie: one image each). The window on static copies in headless Chrome (connected, with the Pictures switch; off, with both setups and the lines to paste). Build, packaged, signed. Not checked by me: opencode itself with a model (a session on the user's account and cluster). **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-30 (ninth entry): opencode tested; commit
**The user tested the eighth entry's list** (Add to opencode, Claude Code still working, opencode with DeepSeek making a movie, the stop, the saved script): "it passed commit". Asked what other assistants are worth supporting (Ollama, ChatGPT...): answered in the reply (a proposal, nothing built).
- Committed as `140a35d` ("opencode as a second assistant (roadmap 9): ...").

## 2026-10-30 (tenth entry): VS Code's Copilot as a third assistant (branch `feature/0.10.0-assistant`)
**The question** (after the ninth entry): which other assistants are worth it (Ollama, ChatGPT...)? The proposal: the standard is MCP; Claude Desktop first, then a generic "other app" with the standard lines, VS Code's Copilot (free for academics with GitHub Education), LM Studio (local models with a window); Gemini CLI and Codex later; not ChatGPT itself (its connectors are remote only: biomovies would have to be reachable from the internet; Codex is OpenAI's local way); nothing for Ollama (a model server, used through opencode or such apps). **User:** "only vscode copilot, leave the rest for a future (I would need to update my macos for claude desktop and LM)".
**Found** (VS Code 1.142 on the user's machine): MCP servers in the user folder's `mcp.json` (`servers.<name>`: type stdio, command, args, env); `code --add-mcp '<json>'` adds one to the user profile and replaces one of the same name (checked twice on a throwaway --user-data-dir: the second entry replaced the first); its MCP client is named after the product ("Visual Studio Code"); MCP prompts show in its chat as /mcp.biomovies.movie, the argument asked in a box.
**Changes:**
- `main-process/vscode.js` (new): VS Code's user folder and `mcp.json`, its command line (inside the app, the installers' places, the PATH), the setup state (the file read leaving out comments and trailing commas: VS Code's are JSONC), Add to VS Code (`code --add-mcp`; without the command line or on an error, the lines to paste, "MCP: Open User Configuration"), the lines.
- `main-process/claudeCode.js`: "Visual Studio Code" is 'Copilot' (sessions, the card); its setup state; 'vscode-add', 'vscode-copy'; the lines in the status. Copilot gets pictures (its models see images).
- `ModalClaudeCode.vue`: a "VS Code (Copilot)" section when VS Code is there and lacks the tools (Add / Update VS Code; on failure the lines and Copy); the note names the three assistants. `commands/claudeCode.js`: the state's fields.
- `commands/guide.js`: the prompts' descriptions and notes for Copilot (a sentence as the argument).
**Implied bump:** none beyond 0.10.0's minor.
**Checks:** lint clean; `code --add-mcp` on a throwaway user folder (added, then replaced); vscode.js in node with a fake home: a configuration with comments and trailing commas and the entry -> 'added'; its helper gone -> 'gone'; no file -> 'missing' (VS Code installed); the lines; the user's real state: 'missing'. Build, packaged, signed. Not checked by me: Copilot itself. **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-30 (eleventh entry): commit of VS Code's Copilot, not yet tested
**User:** "it seems that my vscode copilot does not work anymore in my macos, I must update it. commit and I will test as soon as I can".
- Committed as `5ee1e05` ("VS Code Copilot as a third assistant (roadmap 9): ..."), **not yet tested by the user** (the tenth entry's list stays to do).

## 2026-10-30 (twelfth entry): the user's list for 0.10.0 sized; items 25, 22, 23 built (branch `feature/0.10.0-editor`)
**User:** "before updates: I have several enhancements that could be part of this release, how about merge and give you a list and you tell me how big is any of them?" `master` fast-forwarded to `feature/0.10.0-assistant` (`bbcb906`, not pushed); this branch from it. The list sized (two surveys of the code), then decided: 1 double click (roadmap 22), 2 fit pushing the timeline (23), 3 labels apart from the atom (24: dragged, one colour, travelling with the atom), 4 Project > Load Trajectory from MDposit removed (25), 7 sequences (26: a strip both ways; a design draft for several representations first) in 0.10.0; templates as scripts inside the app (27) and updates (7) in 0.11.0. Roadmap sections 22-27 and the release plan written; NEXT.md's table.
**Changes:**
- **25:** the editor's Project > Load Trajectory from MDposit... (`menu.js`), its window (`ModalMdposit.vue`, removed; `Main.vue`), its IPC ('mdposit-load-trajectory', `background.js`; the channel released at close, `MolstarViewport.vue`), the form's trajectory mode (`MdpositForm.vue`: one mode, Create project). Project > New Project from MDposit... (the start screen's menu) and the start screen's button unchanged.
- **22:** `useTimeline.js`: the whole-clip / whole-description selection in one function each (selectClipGroup, selectCaptionGroup), used by Ctrl + click, now Cmd + click too (`metaKey`; only Ctrl was read), and by a double click on the bar (`onDoubleClick`, the library's doubleClick event, wired in `Timeline.vue`; the selection made after that press's release, on which the library deselects all and moves the cursor). The hints: the status bar ("Double click (or Ctrl / ⌘ + click): whole clip or description"), the Split tooltip and its notices (`useRepresentations.js`, `useCaptions.js`).
- **23:** `TrajectoryWindow.vue` fit: when the next item leaves no room, a question (`background.js` 'confirm-dialog', a native one) "Move everything after 5.20 s later by 3.20 s?", with the descriptions that would become too short named; yes: the ripple of the setTrajectory command (`commands/timelineCommands.js` ripple), the stale selection cleared, one undo step.
**Implied bump:** none beyond 0.10.0's minor (no project-file change).
**Checks:** lint clean; build, packaged, signed. These are mouse and menu changes: not driven by me (no clicks through the socket). **Not yet tested by the user.**
**To test:** the numbered list in the reply of this day.

## 2026-10-30 (thirteenth entry): double click fixed (item 22)

**What.** Double click on a clip or description did nothing. On the second press the library (animation-timeline-js
`_findDraggableElement`) prefers the timeline cursor to a group as `target`, and the first click had moved the cursor
under the mouse. `onDoubleClick` (src/modules/timeline/useTimeline.js) now looks for the group among `obj.elements` (all
the elements under the mouse) instead of taking `obj.target`.

**Fit question (item 23), checked, no change.** The user saw no description named in the question when a description
came after the clip. That is right: moving things later never shortens a description (one after the point moves whole,
one across it gets longer: ripple.js planDescriptionsWarp cuts only when delta < 0). The twelfth entry's To test step 5
("expect it named") was wrong: nothing is removed when pushing later.

**Bump.** None beyond the twelfth entry (UI only).

**Checks.** eslint, electron-vite build, electron:build:mac, codesign sign and verify.

**To test.**
1. Double click a clip bar: whole clip selected (both keyframes, panel on it, Remove enabled).
2. Same on a description bar.
3. Double click on a clip right where the cursor already is: also selected.

**Commit.** The twelfth and thirteenth entries (items 22, 23, 25) committed as d60307e on feature/0.10.0-editor.

## 2026-10-30 (fourteenth entry): a template opened with a downloaded structure (item 28)

**What.** Import template (start screen button, Project > Import Template) chooses the template file and then, instead of
an info box and a file dialog, the start screen's New column becomes the template's: its name, what it needs, and the two
sources that fit it (the user chose "two", 2026-10-30):
- a structure template: Structure file… (a dialog) and Structure code (PDBe, AlphaFold DB; the same form, with the
  Biological assembly box);
- a trajectory template: Structure and trajectory files… (a dialog, the two files checked as before) and MDposit
  simulation (MdpositForm with `template`: its button says Open template), with the note on a different number of frames.
- Back drops the template. While it waits, Open, Recent projects and the menu's New and Open items do nothing (the menu
  says why).

**How.**
- main-process/templateImport.js (new): `importTemplate` (the file chosen, opened, version checked; kept in `pending`),
  'template-source' ({ kind: files | code | mdposit }) fills the template's structure and trajectory and opens it as before
  ('file-open' with template = true), 'template-cancel' removes its own temporary folder (not settings.tmpPath, which may
  be another project's), 'template-pending' for a start screen shown again (macOS window reopened).
- fs-module.js: openTemplate split into chooseTemplate and chooseTemplateFiles. background.js: the old 'import-template'
  handler replaced by registerTemplateHandlers. menu.js: Import Template calls importTemplate; downloadInProgress also
  refuses while a template waits.
- Home.vue: `template` state, `newBusy` (the New column's sources) and `startBusy` (also a template waiting).
- The template's `settings.assembly` is set from the source: a structure code's box, else false (as a new project from a
  file; before, an old template without the setting was read as the assembly).

**Bump.** Minor (0.10.0, already). The file format is unchanged.

**Checks.** eslint; templateImport.js loads in node (electron stubbed); electron-vite build, electron:build:mac, codesign
sign and verify.

**To test.**
1. Import template with a structure template: the New column shows its name, Structure file…, Structure code, Back.
2. Structure file…: choose a PDB file, the editor opens with the template.
3. Again, Structure code: 1HSG, Open, the editor opens with the template on 1HSG; with Biological assembly ticked, on
   the assembly.
4. A trajectory template: Structure and trajectory files…, and MDposit simulation (look up, Open template).
5. Back: the normal New column again. While a template waits, Open project and Recent do nothing; Project > New Project
   says a template is waiting.
6. A wrong code: the error under the form, the template still waiting.

## 2026-10-30 (fifteenth entry): item 28 tested; missing atoms in a notice; the template column marked

**Tested by the user.** Item 28 works (files, code, MDposit, Back). Two requests:

1. **Labels and measurements whose atoms are not in the structure** (a template opened on another structure) printed
   one console error each (cloneAllMeasurements, cloneAllLabels). Now (src/modules/representations/commonRepresentations.js):
   - reportDrawFailure takes a kind (representation, label, measurement) and makes one warning toast for those of the
     same moment: "1 label and 3 measurements could not be drawn", the distinct reasons (up to 3) and "They are kept in
     the project but not shown: check or remove them."
   - Selection errors no longer go to the console (other errors still do). getLociForAtomSelector
     (molstar/useSelections.js) throws a SelectionError for 0 atoms (its callers all catch).
   - The transitions' copies are not counted again: cloneAllMeasurements(..., { copies: true }) reports nothing;
     cloneAllLabels resolves to the labels that failed, and cloneAllTransLabels skips their copies quietly.
2. **The template column was too subtle.** Home.vue: while a template waits, the first column has a green frame and
   tint, a yellow prompt at its top ("Now choose the structure to use with this template: a file on this computer, or a
   structure code to download." / the trajectory version), and the Open section is hidden (it was greyed).

**Bump.** None beyond 0.10.0.

**Checks.** eslint, electron-vite build, electron:build:mac, codesign sign and verify.

**To test.**
1. Import a template with labels and measurements on a structure that lacks their atoms: one yellow toast naming how
   many labels and measurements, no console errors for them.
2. A project that draws fine: no toast.
3. Import template: the column framed in green with the yellow prompt; Back returns to the normal start screen.

**Commit.** The fourteenth and fifteenth entries (item 28, the missing-atoms notice) committed as 64b1698 on feature/0.10.0-editor. Next session: item 24, callout labels.

## 2026-11-02: callout labels (item 24)

**What.** A label can be a callout: its text set apart from its atom, with a line from a small ring on the atom. The text
keeps its offset from the atom on the screen (it travels with the atom when the structure turns, as decided 2026-10-30);
it is dragged on the stage to place it (one undo step). One colour (the label's) for text, line and ring, with a dark
edge; the label's background box when it has one. New labels are callouts, their text placed away from the structure's
middle as the stage shows it (0.12 of the picture's height); labels saved before stay 3D text at the atom. The Labels
window has a Callout switch per label.

**How.**
- src/modules/molstar/calloutLabels.js (new): `calloutsNow` (the callouts shown: each label's Mol* node gives whether it
  shows and its fade, `repr.state.visible`/`alphaFactor`, and its atom, from its selection's bundle on the structure as it
  is now), `pictureProjector` (the stage camera as the image pass uses it: snapshot copied, viewport W x H, updated),
  `drawCallouts` (2D canvas), `calloutOffsetFor` (a new label's offset).
- The Mol* label node stays (visibility, fades, copies, undo all unchanged): translateLabelProps writes `alpha: 0` for a
  callout, 1 otherwise (useMeasurements.js).
- components/representation/CalloutLabels.vue (new), over Mol*'s canvas in MolstarViewport.vue: redrawn on
  `canvas3d.didDraw`; the mouse goes through except over a clip's callout text (dragged; the wheel passed on to Mol*); a
  transition's copies are not dragged. Cleared while a video is made.
- videos/useExport.js: the callouts under the descriptions in videos, GIFs, PNG frames, the 3D still and the assistant's
  screenshots (drawFrameCallouts). In 3D videos they are drawn at the screen plane, as the descriptions.
- Storage: label `properties.callout` (boolean) and `properties.offset` ({ x, y } in heights of the picture, y down);
  getLabels lists them; globals.calloutOffset the default. No migration: a missing `callout` is a 3D label.
- Commands: addLabel / updateLabel take `callout` and `offset`; describeTimeline gives them; the guide says so.

**Bump.** Minor (0.10.0): a new field with a default.

**Checks.** eslint, electron-vite build, electron:build:mac, codesign sign and verify. Driving the dev app over the socket
was cut short (its window was closed); not checked on screen.

**To test.**
1. Alt+Shift+click an atom: a callout, its text away from the structure, a line to a ring on the atom.
2. Turn the structure: the text keeps its place beside the atom.
3. Drag the text: it moves; Cmd+Z puts it back.
4. Labels window: the Callout switch off gives the 3D text at the atom; on again, the callout.
5. A transition after the clip: the callout fades with the clip.
6. A project saved before: its labels unchanged (3D).
7. Export a short video (and a GIF): the callouts as on the stage, under the descriptions.
8. A trajectory project: the ring follows the atom while it plays.

## 2026-11-02 (second entry): callouts, first round of the user's test

The user: it looks good; the wheel over a callout's text did nothing; a border like the line; an error from the
assistant ("An object could not be cloned", screenshotCommands.js -> claudeCode.js).

- **Wheel.** The overlay took the mouse over a text and passed the wheel on (a WheelEvent dispatched to Mol*'s canvas),
  which did not zoom. Now the overlay never takes the mouse (pointer-events: none); its parent catches a plain press on
  a clip's callout text in the capture phase, before Mol*'s canvas (mol-util/input/input-observer.js listens to mousedown
  and wheel on the canvas), so the wheel reaches Mol* untouched. A press with Alt, Shift, Ctrl or Cmd stays Mol*'s (Alt+
  Shift+click adds a label). The move cursor is set on Mol*'s canvas while over a text.
- **Border.** The text's box gets the line's stroke (dark edge, then the label's colour).
- **Error.** describeLabel gave the stored `offset` object itself, a reactive proxy, which IPC cannot copy: the
  assistant's call got no answer. It now gives a plain { x, y }. claudeCode.js sends an answer that cannot be copied as
  plain JSON instead (logged), so the assistant always gets one.
- Asked (not built): labels that keep out of the structure by themselves, or keyframed positions: a proposal in the
  reply.

**Checks.** eslint, electron-vite build, electron:build:mac, codesign sign and verify.

**To test.** The wheel over a callout's text zooms; dragging still works; Alt+Shift+click on a text adds a label; the
border; the assistant's describeTimeline / previewMovie with callouts answer.

## 2026-11-02 (third entry): callouts placed by themselves (item 24, option C)

The user: the wheel over a text is not wanted (dropped: the overlay lets every mouse action through, as the rest of the
stage); Alt+Shift+click on a text is not wanted either; the border looks nice; go with C, the gap on the picture.

**What.** A callout's text is placed by itself (new labels; 'auto') or where it was dragged ('fixed', as before). Placed
by itself: on the line from the structure's middle through its atom, just outside the structure's outline as the
picture shows it, plus a gap (0.03 of the picture's height by default). Dragging it chooses the side (`turn`, up to 90
degrees from that line) and the distance out (`gap`); it goes on placing itself as the structure turns. Near the
middle the direction turns smoothly towards up (over 0.35 of the outline's radius), so an atom passing in front of the
middle swings its text over the top instead of making it jump across. A text placed by itself that would cover one
drawn before it moves further out. The Labels window's Style: "Callout, placed by itself" / "Callout, where I drag it"
(the text stays where it was last drawn) / "3D text at the atom".

**How.** calloutLabels.js: outlineNow (the atoms of the structure representations shown now, from Mol*'s state:
`PluginStateObject.Molecule.Structure.Representation3D` cells visible with alphaFactor > 0, their structure sampled up
to 4000 atoms and kept per structure object; projected; mean and convex hull), exitDistance (ray from the middle),
autoCentre, autoPlacementAt (the inverse, for a drop), drawCalloutsNow (layout and drawing in one, for the stage and the
export), lastCalloutOffsets. Storage: `placement`, `turn`, `gap` (globals.calloutGap); a callout without `placement` is
'auto'. Commands: placement, gap; an offset makes it fixed; describeTimeline gives placement with gap or offset.

**Checks.** eslint, build, package, codesign. In node (the geometry copied out): a drop gives back a turn and gap that
put the text within 0.4 px of it (200 random cases); through the middle the text moves at most 6.7 px per px of the
atom (15.9 with a zone of 0.15).

**To test.**
1. Add a label: its text just outside the structure; turn the structure: it stays outside, on its atom's side.
2. Drag it further out or to a side: it keeps that as the structure turns; Cmd+Z.
3. Style "Callout, where I drag it": it stays where it is; dragging it fixes it there; back to "placed by itself".
4. Two labels close together: their texts do not cover each other.
5. A clip showing only part of the structure: the text keeps out of what is shown.
6. Export: as on the stage.

## 2026-11-02 (fourth entry): callouts crossing the middle; the Style list

The user: the swing over the top is too much (posA -> jump -> posB): the text should pass over the structure until it
lands on the other side; the Labels window's Style list opened behind the window.

- **Crossing.** calloutLabels.js: within NEAR_MIDDLE (now 0.5) of the outline's radius from the middle, the text is on
  the straight line through the middle between the places it would have on either side, in step with the atom (the
  distance out scaled by the atom's distance over that radius); no turn towards up any more. autoPlacementAt inverts it.
  Node check: across the middle the text moves straight (its height changes by a few px), at most 2.7 px per px of the
  atom; a drop gives back a turn and gap within 0.4 px (300 random cases).
- **Style list.** Its panel (appended to the page) had a lower z-index than the Dialog (base 2001): panelClass with
  z-index 3000; the field styled as the window's other inputs (it was white with light text).

**Checks.** eslint, build, package, codesign.

**To test.** Turn the structure so the label's atom crosses the middle: the text slides across over the structure and
lands outside on the other side; the Style list opens above the window and can be chosen.

## 2026-11-02 (fifth entry): the Style list, again

The user: the crossing looks fantastic; the Style list still opened under the window. The Dialog's mask gets
ZIndexUtils 'modal': its baseZIndex 2001 + PrimeVue's 1100 (primevue/dialog/Dialog.vue), above the panel's 3000: the
panel is now at 10000. eslint, build, package, codesign. To test: the Style list opens above the Labels window.
Asked: a label's position changed in a clip, and the same label in a clone of the clip: options proposed in the reply,
not built.

## 2026-11-02 (sixth entry): the Style list, third try

Still under the window: main.css puts every `.p-dialog-mask` at z-index 50000 !important (and the colour picker's panel
at 50001), above the 10000 given. The panel is now at 50001 as the colour picker's. eslint, build, package, codesign.
To test: the Style list opens above the Labels window.
The labels of a cloned clip (a position changed in the original does not reach them): documented in the roadmap's item
24 with the options proposed; not to be built for now (the user).

**Commit.** The callout labels (item 24, the 2026-11-02 entries) committed as 7048be0 on feature/0.10.0-editor.

## 2026-11-03: the sequence strip, step 1 (roadmap item 26)

The design (roadmap `## 26.`, proposal 2 and the user's decisions of 2026-11-02; mockup
https://claude.ai/artifact/BnRDuknLtjoqUsjahFJZs5): every chain's sequence under the stage, one lane with the residues
of the representation selected in the panel, edited from the strip in step 2. Step 1 (this entry): the button, the
strip, selecting a card, the lane, hover both ways, Go to. The user accepted the proposal "selectable only while the
strip is shown, remembered per clip for the session".

- **Sequence button** (tools/Sequence.vue, last in Tools.vue; its icon in EditorBackdrop.vue's copy): shows or hides
  the strip; off at the start, and when a project closes.
- **The strip** (SequenceStrip.vue, lazy in Main.vue, under MolstarViewport in #split-stg, now a flex column with
  #stage taking the rest): a bar (what the lane shows, the hover line, Go to) and the chains, two high at most then a
  scroll; one chain, lower. Each chain: its name and number of residues, a number every 10 (residue numbers), the
  letters, ligands and ions as named blocks after it, the waters one block; the room of the lane always there (no jump
  when a representation is selected). Only the chains in view are drawn (IntersectionObserver).
- **Selecting a representation** (sequenceSelection.js; DynamicRepresentation.vue): while the strip is shown, a press
  anywhere on a card (buttons, lists, text fields: pointerdown in the capture phase, and focusin) selects it, framed in
  --notice-info; one per clip, kept for the session; hiding the strip clears them.
- **The lane**: the residues the selection takes (molstar/sequenceStrip.js drawnResidues, on the clip's own structure:
  useComponents.js findOwnerStructureRef, new), whole or in part (lighter and dashed: backbone, side chains, an atom),
  in the representation's colour (a scheme: --notice-info). Follows the panel: recomputed when the stored selection
  changes. Chains by auth_asym_id, residues by auth_seq_id and insertion code, as custom selections name them; the copies
  of a chain in an assembly are one chain.
- **Transitions and fades** (2.A): the lane of the representation selected in the nearest clip (the half of the
  transition the cursor is in; the other clip if the nearest has none), faint, "read only".
- **Hover**: a letter or block lights its residue on the stage (lociHighlights, on the clip's structure, both sides in a
  transition); an atom under the mouse on the stage lights its letter (behaviors.interaction.hover).
- **Go to**: `40:A`, `40`, `-5:J`, `52A:H`, a ligand by name (`MK1`), `HOH`: scrolls there and flashes it; anything
  else: "No residue ... in this structure. Its chains: A (1 to 99), ...".

**Bump.** Minor (a new feature); the project file does not change (nothing of the strip is saved).

**Checks.** eslint, build, package, codesign. In node (molstar/sequenceStrip.js on tests/files/2ci2.pdb): chain I, 65
residues (19 to 83, NLKTEWPELVGK...), 64 waters in one block; protein all whole, backbone 62 in part and 3 whole
(glycines), water 64 + its block, ligand none; a residue's atoms give back its key.

**To test.**
1. Open a project (e.g. 1HSG). Click the new DNA button at the bottom of the tools strip: the strip appears under the
   stage with chains A and B (letters, numbers every 10, MK1 and the waters as blocks after B) and a yellow hint
   "Select a representation in the panel to see its residues". The stage gets shorter, the picture is not distorted.
2. Click anywhere on a representation's card (an empty spot, its style list, its Custom text): the card gets a green
   frame and the lane under each chain shows its residues; the hint gives way to "1 · Cartoon · Protein". The strip
   does not change height.
3. Click another card, or start typing in its Custom text: that one becomes the selected one at once.
4. Change the selected card's selection in the panel (e.g. Ligand): the lane moves to MK1. A Backbone selection: a
   lighter, dashed lane.
5. Hover letters: the residue lights on the stage, and the bar names it ("ASP 25 · chain A · in it"). Hover atoms on the
   stage: their letter lights in the strip.
6. Type `25:B` in Go to and press Enter: the strip scrolls there and flashes it. Type `300:Z`: a red message names the
   chains.
7. Move the cursor to another clip: nothing selected there (the hint); select one; back to the first clip: its
   selection is still there.
8. Put the cursor in a transition: the lane of the nearest clip's selected representation, faint, "the nearest clip,
   read only".
9. A structure with more than two chains: two in view, the rest by scrolling down. One chain: a lower strip.
10. Click the DNA button again: the strip goes and the green frames go; click again: nothing selected.

## 2026-11-03 (second entry): the dev app reloading on the Sequence button

The user (dev app): clicking the Sequence button, "Could not read file undefined" (MolstarViewport mounted with no
path). The page had reloaded: Vite's dev server pre-bundles dependencies it meets for the first time and then reloads
the page (as noted on 2026-10-28 for describeEntry), and the editor came back without its route's project. The strip is
loaded on demand, so its Mol* imports were met on the click. electron.vite.config.js: `optimizeDeps.entries` = every
source file, so the dev server finds them all when it starts (a scan with it: 81 dependencies, against the 72 the dev
cache had). Dev only; the packaged app has no dev server. No version bump (tooling).

**Checks.** eslint, build, package, codesign; the scan run by itself (vite createServer, its own cache).

**To test.** Restart `npm run electron:serve` (it pre-bundles once more at start), open a project, click the DNA button:
the strip appears, the project stays. Then the step 1 list of the first entry of today.

## 2026-11-03 (third entry): the strip appearing, unselecting, palette colours, the New menu warning

The user tested step 1: the reload fixed, hovering both ways works. Asked:
- **The strip appeared in two times** (its text, then its background). The stage got shorter while Mol*'s canvas kept
  its old size until its throttled ResizeObserver fired, over the strip. Now SequenceStrip.vue calls plugin.handleResize
  when it is mounted, the Sequence button when the strip goes; #stage clips what passes its bottom (overflow hidden);
  the first three chains are drawn with the strip, not when the IntersectionObserver first answers.
- **A press in the panel outside the cards unselects** (Controls.vue pressOutsideCards; sequenceSelection.js
  clearStripRepresentation). A press on a card still selects it (capture phase, before).
- **Colours**: the lanes of representations coloured by a scheme were all the same green, and a uniform one took its own
  colour. Now each representation of a clip has a colour of a fixed palette of ten, by its place in the clip
  (sequenceSelection.js stripColorOf): its lane, the square in the strip's bar and the frame of its card when selected;
  never the representation's own colour. The card's style stays an object (a null style makes Vue remove the style
  attribute, with the border colour the card sets by hand).
- **"Blocked aria-hidden on an element because its descendant retained focus"** choosing New > Clip / Clone...: the
  chosen menu item kept the focus while the menu hid its items. ButtonNew.vue: every item's command blurs it first.
- Answered, not built: selecting the waters (or the ligands) of one chain: the selection text cannot say it today;
  proposed `water:A`, `ligand:B` (a keyword limited to a chain). Icon: a few Font Awesome names proposed for the button.

**Bump.** None beyond the strip's minor.

**Checks.** eslint, build, package, codesign.

**To test.**
1. Click the button: the strip appears in one go, the stage picture not covering it for a moment.
2. Select a card: lane and frame in the same colour; select the next card: another clearly different colour. Set a
   card's colour to Uniform red: its lane keeps its palette colour.
3. Click an empty part of the panel (below the cards, the header): no card framed, the strip shows the hint.
4. New > Clip After, New > Clone After: no aria-hidden warning in the console.

## 2026-11-03 (fourth entry): the button's icon; tested

The user: all of the third entry works. The Sequence button's icon is now fa-bars-staggered (Sequence.vue and
EditorBackdrop.vue's copy). Decided for step 2: a keyword limited to a chain in the selection text (`water:A`,
`ligand:B`; roadmap `## 26.`). No bump. eslint, build, package, codesign. To test: the button shows the staggered bars,
in the editor and on the start screen's picture.

**Commit.** The sequence strip, step 1 (item 26, the 2026-11-03 entries) committed as 47a518b on feature/0.10.0-editor.

## 2026-11-03 (fifth entry): the sequence strip, step 2: editing from the strip (roadmap item 26)

- **Editing** (SequenceStrip.vue): with a representation selected and the cursor in a clip (not in a transition), a click
  on a letter adds the residue to it or removes it (a residue it draws, even only in part, is removed); a drag adds or
  removes a range of one chain, as its first residue (the lane shows it while dragging); Shift+click from the last
  residue clicked. A ligand's block adds or removes it as a residue, the waters block all the chain's waters. Its
  selection becomes the custom list of the residues it then draws, through the panel's own path
  (useRepresentations.js changeSelectionRepresentation: checked, stored, its transition copies, drawn), one undo step
  ('representations', item_type 'selection'); Everything when every residue is in; a distance selection becomes a fixed
  list. Not done: removing the last residue (the line says to use the bin). A keyword or distance selection turned into a
  list says so in yellow ("Protein" is now a custom list of residues; whole residues, their side chains too, from
  Backbone or Side chains; Undo brings it back). The line keeps a notice or an error 4 s before hovering replaces it.
- **The text written** (molstar/sequenceStrip.js selectionTextOf): residues by chain as ranges of residue numbers, a range
  only where no residue left out (ligands and waters included) has a number in it, so it means exactly those residues;
  a chain's waters as `water:A` when they are all in; a residue alone with an insertion code `52A:H`; never `:B` (it takes
  the chain's ligands and waters); or `not ` and the residues left out, when that is shorter (`not 25:A`). Limit: when
  only some of the residues sharing a number are in (insertion codes), the plain one is written by its number, which
  takes them all.
- **The selection text** (useSelections.js; the panel's tooltip, CUSTOM_SYNTAX, the guide and the command definitions
  say it): negative residue numbers (`-5`, `-7--6:I`, atoms `-5:I.P`), one residue with its insertion code (`52A:H`),
  keywords among the terms (`ligand, 25:A`) and limited to a chain (`water:A`, `ligand:B`: intersectBy the chain).

**Bump.** Minor (with the strip); the project file does not change: selections were already text. An older biomovies
cannot read a selection with the new terms (a project saved with `water:A` opened in 0.9: the representation fails with
its selection error).

**Checks.** eslint, build, package, codesign. In node (sequenceStrip.js and useSelections.js bundled, on 2ci2.pdb and
test.pdb, Mpro with N3): `water:A` 84 waters, `ligand` 6, `ligand:A` none (N3 is chain C), `Water:A` as `water:A`,
`20-30:A, water:A` 95, `protein, water:A` 390; 600 random residue sets (scattered, runs, all but a run) written and read
back: the same residues every time (e.g. `36-66:I`, `not 109-132:I`, `not 401-438:A, 6:C`).

**To test.**
1. Show the strip, select a card with Protein, click Asp25 of chain A: the residue goes from the stage and the lane; the
   card turns Custom `1-24:A, 26-99:A, 1-99:B` (with 1HSG); a yellow line says Protein is now a custom list. Undo: back
   to Protein.
2. Click 25:A again: it comes back (the text without the gap).
3. Drag across 40-50 of chain B on a Ball+stick of Ligand: the lane shows the range while dragging; let go: the residues
   appear on the stage; the card reads `40-50:B, 902:B`.
4. Click 52, then Shift+click 60 (both drawn): 52-60 removed.
5. A Backbone card: click any residue: the card turns Custom with whole residues; the line says side chains too.
6. Click the waters block of chain A on a Ball+stick of Ligand: the waters of A appear; the card reads `..., water:A`.
7. A representation of one residue: click it: a red line, nothing changes.
8. Type `water:A, 25:A` and `-5` (a structure numbered from negative values, e.g. a nucleosome's DNA) in a card's Custom
   text: accepted; a wrong one (`water:Z`) says no atoms match.
9. Cursor in a transition: clicking letters does nothing (the faint lane).

## 2026-11-03 (sixth entry): step 2 tested; a term that matches nothing

The user tested step 2: all fine but
- Test 1 gave `not 25:A`, not the list: the card was All (`*`, a new representation's default), and the shortest exact
  text is then `not 25:A` (it keeps the ligand and the waters). With Protein the list is written. As designed.
- Test 5 (Backbone): the dashed lane is "drawn in part" (only the backbone atoms of each residue; glycines solid: all
  their atoms are backbone); after a click the whole selection is a list of whole residues, so every lane turns solid
  and the side chains appear (as designed in proposal 2). Explained; an alternative proposed (keep the keyword on the
  residues, `backbone in 1-57:A, ...`), waiting for the user.
- Test 8: `water:Z, 25:A` drew 25:A and said nothing. useSelections.js checkSelection: with more than one term, each
  term of a custom text (a distance selection's base too) must match atoms, else "No atoms match "water:Z" (in
  "water:Z, 25:A") in this structure. Its chains: ...". Only where a selection is checked (the panel, the strip, the
  commands); drawing a stored representation (a project, a template) is unchanged.

**Checks.** eslint, build, package, codesign. In node on test.pdb: `water:Z` and `water:Z, 25:A` and `not water:Z, 25:A`
refused naming water:Z, a distance base `25:A, 999:A` naming 999:A; `25:A, water:A` (91 atoms), `ligand`, `protein`,
`25:A` accepted.

**To test.** A card's Custom text `water:Z, 25:A`: a warning naming water:Z, the representation unchanged;
`25:A, water:A`: accepted.

## 2026-11-03 (seventh entry): one toast for a custom text error

The user: Backbone edited from the strip stays as it is (a list of whole residues; option A, the alternative not built).
The warning of `water:Z, 25:A` came twice: Enter showed it, then closing the toast took the focus out of the field, and
leaving it showed it again. DynamicRepresentation.vue: the error of a custom text is shown once until the text changes
(showTextError). No bump. eslint, build, package, codesign.

**To test.** Type `water:Z, 25:A` in a Custom text and press Enter: one warning; close it: no second one; click elsewhere:
none; change the text to another wrong one and leave the field: its warning.

**Commit.** The sequence strip, step 2 (item 26, the fifth to seventh entries of 2026-11-03) committed as 94067f3 on feature/0.10.0-editor.

## 2026-11-03 (eighth entry): callouts to the sides (roadmap item 24)

The user (posA -> intermediate -> posB, a nucleosome turning about the vertical axis): halfway, the label went up to the
top of the picture at the end of a long line. The text went from the structure's middle through its atom: the atom,
sliding from right to left above the middle, turned it round over the top, and the outline's way out upwards was past a
histone tail. The slide across the middle (2026-11-02) only took atoms passing close to the middle point. Options A
(sides only), B (soften the outline and the distance), C (fixed placement) proposed; the user chose A.

- calloutLabels.js: a callout placed by itself goes to the side of the structure its atom is on, left or right, at the
  atom's height (the way out starts on the structure's middle line at that height), tilted by `turn` up to straight up
  or down (up stays up on either side), just outside the outline or past the atom, `gap` further. Within NEAR_MIDDLE of
  the outline's half width (new: outline.halfWidth) from the middle line, drawn in towards it in step with the atom: an
  atom crossing in front of or behind the structure takes its text across at its height. autoPlacementAt inverts it.
- Labels saved before keep their placement, turn and gap; a turn means a tilt from the side now (a dragged callout may
  sit a bit elsewhere). No file change; no bump beyond 0.10.0's.

**Checks.** eslint, build, package, codesign. In node (autoCentre, autoPlacementAt, now exported, on a round outline with
a tail up): an atom from x 650 to 250 at y 250 keeps its text at y 250 all the way (it went up before), at most 1.82 px
per px of the atom; 300 random drops given back within 0.47 px; a tilt up gives up on both sides.

**To test.**
1. The nucleosome of posA/posB: play the clip: the label slides from right to left at the height of its atom, over the
   structure, and lands on the left; no trip to the top.
2. A label on an atom at the top or bottom: its text to the side, at that height.
3. Drag a label's text up: it tilts up; turn the structure until its atom crosses: it is still tilted up on the other
   side.
4. Export a video: as on the stage.

## 2026-11-03 (ninth entry): callouts crossing without the pull and push

The user (01 to 06): better, but the label looks pulled and pushed (02 -> 03, 04 -> 05). Two speed jumps: (1) out of
the middle zone the text stays just outside the outline while its atom moves in (still), then at the zone's edge it
set off at full speed (the linear crossing) and stopped dead on the other side; (2) an atom leaving or entering the
outline switched the text between following it and staying still at once (a hard max).

- calloutLabels.js autoCentre: within NEAR_MIDDLE (now 0.75) of the outline's half width, the text goes from its place
  on the left to its place on the right eased by smoothstep on the atom's distance from the middle line (speed 0 at both
  edges of the zone, continuous through the middle); the larger of "past the outline" and "past the atom" taken softly
  (within SOFT_START = 0.04 heights of the picture). autoPlacementAt: the turn and gap found by damped Gauss-Newton on
  autoCentre from the first guess (it works for any placement rule).

**Checks.** eslint, build, package, codesign. In node (the outline of the eighth entry): an atom from x 650 to 250 at
y 250: the largest change of the text's speed between two px of the atom 0.017 (0.74 before: the stops), the text at the
atom's height all the way, at most 1.85 px per px; 300 random drops given back within 0.47 px; a tilt up stays up.

**To test.** Play the clip of 01-06: the label leaves the right side gently, crosses at its atom's height and settles
on the left gently, with no stretch and snap of the line; drag a label in the middle of its crossing: it stays where it
is dropped.

**Commit.** The callouts to the sides (the eighth and ninth entries of 2026-11-03) committed as 1ea5304 on feature/0.10.0-editor.

## 2026-11-03 (tenth entry): the frames a clip shows, in the timeline and the trajectory window

The user: the timeline's counter showed the trajectory's frame over its total and the range ("10/200 [1-200]"): show
the cursor's place among the frames the clip shows over how many it shows ("10/89" when only 89 fit). The trajectory
window: under the range, a line of what the clip shows: yellow the part of a range a short clip shows (1-89 of 1-200),
green a range shown whole (30-119), and for a range shorter than the clip (1-44 in room for 89) green 1-44 and orange
45-89, the clip then staying on frame 44. Asked "what do you think" about green there: agreed (the whole range is
shown; the orange says how long it then stands still).

- trajectoryFrames.js clipFrameCoverage(settingsFit, clipStart, clipEnd), on trajectoryPlayback: `shown` (the whole range,
  or the part a short clip reaches; the end part in reverse), `hold` (the frames it would go on to at its speed while it
  stays on its last one, past the range's end or before its start in reverse, cut at the trajectory's ends, a single
  frame there when none is left), `count` (one every `step`), `positionOf(frame)`.
- Timeline.vue: the counter "position / count" of the clip under the cursor (its keyframes as drawn), the trajectory's
  frame and what the clip shows in its tooltip; the range gone. A clip not playing its trajectory: as before.
- TrajectoryWindow.vue: the line under the slider, on its scale (green #4caf50, yellow #e6b800, orange #f28e2b), its
  meaning in a tooltip.

**Bump.** None beyond 0.10.0's minor (display only).

**Checks.** eslint, build, package, codesign. In node (a clip with room for 89 frames, 200 in the trajectory): 1-200 short,
shown 1-89, 89 frames; 1-44 holds, shown 1-44 and hold 45-89, 44 frames; 1-200 in reverse shown 112-200; 150-180 in
reverse hold 92-149; 190-200 hold a mark at 200; step 2 counts every other frame (89 in 1-177).

**To test.**
1. A clip of a 200-frame trajectory with room for 89 frames, range 1-200: the timeline reads "1 / 89" at the clip's
   start, "89 / 89" at its end; hover it: "Trajectory frame 89 of 200; the clip shows 89 frames (frames 1 to 89)".
   The window: a yellow line under 1-89 of the slider.
2. Range 30-118 (or Fit the clip): the line green under 30-118.
3. Range 1-44: green under 1-44, orange 45-89; the timeline reads at most 44 / 44.
4. Play in reverse with 1-44: green 1-44 and a small orange mark at frame 1 (no frame before it); with 150-180:
   orange to the left of 150.

**Commit.** The frames a clip shows (the tenth entry of 2026-11-03) committed as 09333f8 on feature/0.10.0-editor.

## 2026-11-03 (eleventh entry): labels and distances keep their copy (roadmap item 21, option B)

Item 21 explained to the user (a biological assembly with copies: a selection takes every copy; a label's or distance's
saved atom "145:A.SG/0" matched one atom per copy, and drawn again from the file it went midway between them). Options:
A, a selection names a copy ("copy N") with labels keeping theirs; B, only the labels and distances; C, nothing. The user
chose B.

- labelsAndMeasurements.js compactLociLabel: on a structure where the atom's unit has copies (another unit with its
  invariantId), the stored atom gets the copy's Mol* operator name: `145:A.SG/0@ASM_2`. A structure with one copy (as
  deposited): as before, no suffix.
- useSelections.js: ATOM_SELECTOR_PATTERN takes an optional `@operator`; createAtomSelectorQuery tests operatorName with
  the atom name; getLociForAtomSelector gives one atom, the first when several match (a selector saved before, without
  its copy, on a structure with copies: the first copy, not the middle). Selections in the panel unchanged (every copy).

**Bump.** Minor (with 0.10.0): an older biomovies reads a stored atom with `@...` as not valid (the label or distance
not drawn; a project saved with the assembly shown and a label on it). No migration needed: old atoms read as before,
on their first copy.

**Checks.** eslint, build, package, codesign. In node on 6LU7 (mmCIF from RCSB): as deposited (3 units), Cys145 SG saved
`145:A.SG/0`, found again, 1 atom, 0.00 Å; as assembly 1 (6 units, 5000 atoms), the SG of each copy saved
`145:A.SG/0@ASM_1` / `@ASM_2`, each found again on its own atom (1 atom, 0.00 Å); an old `145:A.SG/0`: 1 atom.

**To test.**
1. A new project from 6LU7 with the Biological assembly box ticked: Alt+Shift+click an atom of one protease to label it,
   and a distance between atoms of the two copies.
2. Save, close and reopen: the label and the distance are on the atoms picked, not midway between the copies. Undo /
   redo something: the same.
3. The same with the box unticked: as before.

**Commit.** Labels and distances keeping their copy (the eleventh entry of 2026-11-03) committed as fcb280c on feature/0.10.0-editor.

## 2026-11-03 (twelfth entry): release 0.10.0
**User:** "all ok, commit, merge and build 0.10.0".
- Labels and distances keeping their copy committed (fcb280c, log 18b3eb6).
- `feature/0.10.0-editor` (on top of the assistant work already in `master`, bbcb906) fast-forwarded into `master`.
- Version bumped with `npm version 0.10.0 --no-git-tag-version` (package.json and the two root entries of package-lock.json).
- CHANGELOG entry: the assistants (item 9: Claude Code, opencode, VS Code Copilot; the movie and paper commands; scripts),
  the sequence strip (26), callout labels (24), templates with a downloaded structure (28), entries as deposited and the
  Biological assembly box (21, option 2; labels keeping their copy, option B), the new selection terms, the trajectory
  window's line and the frame counter, double click and Cmd+click (22), Fit pushing what follows (23), Load Trajectory
  from MDposit removed (25), undo / redo taking the cursor to the change; the fixes that reached 0.9.0 (selections with no
  atoms, distance-based selections, labels between copies, Rotations / Center undo steps, Hide all / Show all, label
  defaults and removal, Save on close). Compatibility: optional settings; projects from 0.6.x to 0.9.x unchanged (an entry
  saved before as its assembly); older versions open 0.10.0 projects after their "Newer file" warning, callouts as 3D
  labels, the new selection terms and atoms with a copy not drawn.
- GitHub release text: `docs/releases/v0.10.0.md` (style of docs/releases/README.md); the Copilot connection said to be the
  least tested (not yet tested by the user).
- Checked on `master` before tagging: eslint, build, package (biomovies-0.10.0-arm64.dmg and -mac.zip, bundle version
  0.10.0), codesign OK.
- Commit "Release 0.10.0", annotated tag `v0.10.0` ("biomovies 0.10.0"). Not pushed (not asked).
Next (release plan): 0.11.0 with 7 (updates) and 27 (ready-made templates, a template applied to the open project); 20
to decide; the user tests Copilot when VS Code is updated.

## 2026-11-03 (thirteenth entry): templates, step 1: the two scripts, "needs" and "maxDuration" (roadmap 27)
**User:** after 0.10.0 was published, item 27 begins with two basic templates (a structure; a structure with its
trajectory), built by Claude Code from a prompt (given in the reply): keywords only, every representation set, cameras
framed with frameSelection, placeholder texts, no labels; built on 1HSG and top.pdb + traj.netcdf, tested on 2CI2 (no
ligand), 1BNA (DNA) and MD-A00008. Claude wrote `tests/scripts/templates/structure.json` and `trajectory.json`; the
user saved the five results as projects and templates in ~/Downloads/templates (A 1HSG 18.2 s, B 2CI2 and C 1BNA 10.1 s
without the ligand block, D top 13 s, E MD-A00008 17 s, its trajectory clip 8 s for 200 frames). All five looked right
to the user. Found: (1) a template with a ligand close-up stops at its first command on a structure without ligands
(a script stops at the first error); Claude dropped those commands by hand for B and C; (2) the trajectory clip lasts
frames / 25 s (40 s for 1000 frames), its step to be set by hand. Proposed and agreed: "needs" and "maxDuration".

**What.**
- A script's command can have `"needs": "<keyword>"` (definitions.js NEEDS: the selection keywords but `*`): the runner
  (runner.js skipReason, commands.js missingNeed, structureSummary.js keywordAtomCount, shared with describeStructure's
  counts) skips it when no atom of the structure matches the keyword; its result `{ ok: true, skipped: "no atoms match
  "ligand" in the structure" }`, the script goes on. Run Script's message says them in one line ("17 commands run (11
  commands skipped: ...)", runner.js skippedNote). scriptFormat.js accepts and checks it; the assistants' runScript takes it
  too (schema), Claude Code's card and saved commands leave skipped ones out.
  Why a mark and not "skip whatever fails": a skipped addClip would make every later "clip 3" another clip.
- setTrajectory `maxDuration` (seconds): the step is the smallest (1 to 500) that plays the range in at most that long
  (trajectoryInput.js stepWithin, on trajectoryFrames.js trajectoryNeedMs), at the timeout given or the clip's; with
  `step` too, an error; a range too long even at 500, an error naming it.
- The templates: structure.json's commands 3, 10 and 15-23 `"needs": "ligand"`; trajectory.json's clip 2 `"maxDuration": 5`
  instead of `"step": 1` (99 frames: step 1, 3.92 s; 200: step 2, 4 s; 1000: step 8). Their descriptions say it.

**Bump.** Minor (0.11.0): new script and command input; an older biomovies rejects a script with "needs" (unknown
property) or "maxDuration". The project file is unchanged.

**Checks.** eslint, build, package, codesign. In node: both templates parse (23 commands, 11 with needs; 18); a wrong
"needs" ("Ligand") and an unknown property give their messages; maxDuration 5 s: 99 frames step 1, 200 step 2, 1000 step
8, 5000 step 40; 1 s on 200 frames step 8; with step, and 0.08 s on 100000 frames, the errors.

**To test.**
1. Open a project from 2CI2, Debugging > Run Script... on `tests/scripts/templates/structure.json`: it runs to the end,
   the toast says 12 commands run and 11 skipped (no atoms match "ligand"); two clips, about 10 s.
2. The same on 1HSG: no command skipped, three clips, the close-up on the ligand, about 18 s.
3. A project from MD-A00008 (MDposit), Run Script on `trajectory.json`: clip 2 lasts about 4 s, the trajectory window
   says step 2. On top.pdb + traj.netcdf: step 1, 3.92 s.
4. Ask Claude Code for a runScript with a "needs" on a structure without that (e.g. "needs": "nucleic" on 1HSG): the
   command is skipped and the result says why.

**Commit.** Templates step 1 (the thirteenth entry of 2026-11-03) committed as 8f14c36 on feature/0.11.0-templates.

## 2026-11-03 (fourteenth entry): templates, step 2a: the templates window, ready-made templates in the app (roadmap 27)
**User:** the proposal (a list in the start screen's column; Apply Template making a new project from the same structure;
both kinds offered) answered: (a) keep a window with a preview, to see beforehand how the movie looks; (b) fine; (c) both
ready-made and file templates, showing the errors when there are, especially for files. Step 2a is the start screen;
2b (Project > Apply Template... in the editor) next.

**What.**
- The two scripts moved into the app: `src/templates/structure.json`, `trajectory.json` (git mv from tests/scripts/templates).
  `src/modules/templates/readyTemplates.js`: their list (name, kind, summary, length, the structure the preview was made
  on, notes, what skipped commands leave out) and previews `src/templates/<id>.mp4` (import.meta.glob: none until the
  file is there; the window says "No preview yet").
- The templates window, `src/components/common/ModalTemplates.vue` (App.vue, `templateWindow.js`), the export window's
  look: the ready-made templates on the left with "From a file..."; on the right a looping preview video, the summary,
  length, what it needs, notes; for a file, "Choose a file...", then what it holds (clips, transitions, fades,
  descriptions, length, what it needs, the version that made it; `templateInfo.js`, pure, on describeTimelineData) and
  warnings: selections that are not keywords only (residues, chains, atoms, "water:A"; up to 4 named), labels and
  measurements on atoms, the trajectory length it was made with, a newer version; a file that cannot be used says why
  (old or newer major: main-process/common.js versionProblem, the checkVersion rules without its dialogs). Use this
  template / Cancel / Esc / Enter.
- The start screen's "Import template" is "New project from template" (and the start menu's item, same shortcut): it
  opens the window (main-process/templateImport.js 'show-templates'), or the column of the template already waiting.
  Use: 'template-use' (a ready-made one: { id, name, trajectory }; a file: the one shown) -> the column asks for the
  structure as in item 28 (a shapes icon for a ready-made one).
- A ready-made template opens as a new project with its id (background.js startNewProject options.template, passed to
  registerTemplateHandlers); Home.vue's 'file-open' calls templateRun.js runTemplate: once the editor is ready
  (projectCommands.js waitForEditor, now exported) its script runs (one undo step back to the bare project), then a
  notice: applied, what was left out ("The structure has no ligands: the close-up of the ligands was left out.", from
  skipNotes by the keyword the skipped commands needed; runner.js results now carry `needs`), "Replace the placeholder
  texts"; or which command failed.
- A template file on a trajectory of another length: MolstarViewport.vue fitTemplateFrames (structureStorage.js
  fitAllTrajectoryRanges): every clip, transition and fade gets the new frame count, ranges past the end are cut there,
  and a notice says it ("It was made with a trajectory of 200 frames, and this one has 99: ..."). Representations,
  labels and measurements that cannot be drawn keep their notice (item 28).

**Bump.** Minor (0.11.0, with step 1). The project file is unchanged.

**Checks.** eslint, build, package, codesign. In node: templateFileInfo on the five templates of ~/Downloads/templates
(A: 3 clips, 2 transitions, 1 fade, 3 descriptions, 18.24 s, no specific selection; D: trajectory, 99 frames; E: 200);
"25-30:B", "water:A", "145:A.SG" named, "not water" and "ligand, ion" not; both scripts parse. The window not seen yet.

**To test.**
1. Start screen: "New project from template" opens the window; Structure is chosen, "No preview yet" (no videos yet).
2. Use this template, then a structure code 2CI2: the editor opens and the template builds; the notice says the
   close-up was left out (no ligands). Undo: the structure alone.
3. The same with 1HSG: three clips, the notice without what was left out.
4. Structure and trajectory, then MDposit MD-A00008 (or top.pdb + traj.netcdf): the trajectory template builds.
5. From a file...: templateA.tbiomovies shows 3 clips, 2 transitions..., no warnings but the camera note; templateE
   shows "Made with a trajectory of 200 frames". Use templateE with top.pdb + traj.netcdf: the notice about 200 and 99
   frames.
6. Cancel and Esc close the window; Back in the column returns to the start screen.

**Commit.** Templates step 2a (the fourteenth entry of 2026-11-03) committed as c6522d7 on feature/0.11.0-templates (tested by the user; with the preview videos the user exported, src/templates/structure.mp4 and trajectory.mp4).

## 2026-11-03 (fifteenth entry): templates, step 2b: Project > Apply Template... (roadmap 27)
**User:** "next" (2b as decided: a new project from the open one's structure, saved first if asked; ready-made templates
and files, of the project's kind).

**What.**
- Editor menu, Project > Apply Template... (above Export Project As Template): the templates window in `apply` mode
  ('show-templates' { apply, trajectory }): title "Apply template", a line saying a new project is made from this
  project's structure (and trajectory) and that this one is not changed (asked to be saved first); only the ready-made
  templates of the project's kind; a template file of the other kind shows why it cannot be applied (Apply greyed).
  Its button: Apply (a spinner while it works; Cancel, Esc and the cross wait).
- 'template-apply' (main-process/templateImport.js): checks the kind again; copies the structure (its file from the
  renderer, templateWindow.js projectFiles, set by Home.vue 'file-open') and the trajectory (shared.trajPath) to a new
  temporary folder (the open project's own, a project's extracted files or a download, is removed when it closes);
  Save / Don't Save / Cancel when not saved (background.js confirmClose, shared with Close Project; a cancelled or
  failed save keeps the project open and the window); hides the window ('templates-hide'), closes the project
  (background.js closeProject, shared with Close Project, whose handler is now these two), waits for the start screen
  ('start-screen-ready'), makes the copies' folder the temporary one, and opens the template on the copies as on the
  start screen (the assembly setting kept; a ready-made one runs its script, a file is opened as a template).
- Choosing a template file no longer makes its folder the temporary one (fs-module.js decompressTemplate did): the open
  project's (or a download's) is kept; the template's folder is removed once it is opened (only its project.json, read).
- Home.vue: the loader timer after a close (1 s) leaves the loader alone when a project opened meanwhile.

**Bump.** Minor (0.11.0, with steps 1 and 2a). The project file is unchanged.

**Checks.** eslint, build, package, codesign. The window and the flow not seen yet.

**To test.**
1. Open 2CI2 (or any structure project), change something, Project > Apply Template...: the window says "Apply
   template", lists only Structure (and From a file...). Apply: asked to save; Cancel: the window and the project stay.
2. Apply again, Don't Save: the editor closes, the start screen shows briefly, a new project from 2CI2 opens with the
   template built (the notice: no ligands). The old project's file is unchanged.
3. On a saved project opened from a .biomovies file (e.g. ~/Downloads/templates/1hsg.biomovies): no question; the new
   project is from 1HSG, with the close-up.
4. On a trajectory project (top.pdb + traj.netcdf): only Structure and trajectory is listed; Apply: the new project has
   the trajectory and the template.
5. From a file... on 2CI2: templateD.tbiomovies (a trajectory template) says it needs a trajectory, Apply greyed;
   templateA applies.
6. A project shown as its biological assembly (6LU7 with the box ticked): the new project shows the assembly too.

## 2026-11-03 (sixteenth entry): step 2b tested; start screen listeners piling up; Cmd+W with the Apply window open
**User:** the rest of 2b is OK. Two findings:
1. After several templates opened and closed: "MaxListenersExceededWarning: ... 11 show-mdposit-form listeners added"
   (Home.vue:217). Home.vue registers its channels at each mount (the start screen comes back after every close), and
   MolstarViewport.vue's releaseChannels, which drops them when a project closes, did not list three of them:
   show-code-form, show-mdposit-form (since 0.9.0) and template-chosen (item 28). Now listed. Apply Template made the
   cycles frequent enough to see it.
2. Cmd+W with Project > Apply Template's window open closed the project but left the window over the start screen.
   ModalTemplates.vue now closes in apply mode when the stage goes (flags.stageLoaded false), not while applying (that
   hides it itself), and drops a template file it showed.

**Bump.** None beyond 0.11.0.

**Checks.** eslint, build, package, codesign.

**To test.**
1. Open and close projects (or apply templates) a dozen times with the DevTools console open: no
   MaxListenersExceededWarning.
2. Project > Apply Template..., then Cmd+W (Don't Save if asked): the start screen, without the window. With Cancel in
   the save question, the project and the window stay.

**Commit.** Templates step 2b and the two fixes (the fifteenth and sixteenth entries of 2026-11-03) committed as c14014b on feature/0.11.0-templates (tested by the user). Item 27 is done.

## 2026-11-03 (seventeenth entry): item 7, updates: the check without a token, the update window, the status bar mark
**User:** after item 27, item 7 proposed (log of the conversation): (a) download in the app, (b) "Later" only (no
"Skip this version"), (c) a small mark in the editor's status bar.

**Found.** The GitHub token in `.env` was never committed (the .env of 2022 held only VUE_APP_NAME / DEV_URL) and is not
in the packaged app; but the check read OWNER, REPO and GH_TOKEN from process.env, and nothing loads `.env` since
electron-vite: the built app asked GitHub for "undefined/undefined" and never announced a release. GitHub's public API
answers without a token for gbayarri/biomovies-app: v0.8.0 to v0.10.0, all pre-releases, one asset each (the arm64 .dmg,
175 MB) with its sha256 digest.

**What.**
- main-process/updates.js rewritten: Electron's net.fetch on the public releases list (no token; Octokit and dotenv
  removed from the dependencies); the newest non-draft release, pre-releases included, by version number; this
  computer's file (macOS: the .dmg of this architecture, or one without architecture; none elsewhere for now). Asked
  once per session as before (retried every 30 minutes after a failure, rate limits said in words); a newer one is sent
  as 'update-available' (the release, not only its tag; 'notify-updates' gone, also from MolstarViewport's
  releaseChannels, which dropped the start screen's listener at each close).
- biomovies > Check for Updates... (both menus, macOS app menu and the others): asks GitHub again and opens the update
  window with the newer release, "You have the latest version", or why it could not ask.
- The update window, `ModalUpdate.vue` (App.vue; state in `modules/common/updates.js`): the version, the release notes
  (GitHub's markdown as HTML: headings, lists, bold, italics, code; escaped first), Later, Download (size): the file to
  the Downloads folder as .part with progress and Cancel, checked against the digest, renamed; a file already there with
  the right checksum is reused. Then Quit and install: biomovies quits as Cmd+Q does (asking to save an open project);
  the disk image is opened (`open`, detached) only when it really quits; a quit called off forgets it. Without a file
  for this computer: Open the release page.
- The start screen's "New version X available. Update" opens the window (it linked to the release page); the editor's
  status bar shows a green pill with the version, after v0.x.y, that opens it.
- `.env` (OWNER, REPO, GH_TOKEN) is no longer read; deleting it was left to the user (blocked here), and the token is to
  be revoked on GitHub by the user.

**Bump.** Minor (0.11.0). The project file is unchanged.

**Checks.** eslint, build, package, codesign; no GH_TOKEN or Octokit left in the main bundle. In node, updates.js with
Electron stubbed and the version set to 0.9.0, against GitHub: Check for Updates found v0.10.0 (the dmg, its size and
sha256); the download (175 MB, 9 s) matched the checksum, the progress reached the total; a second download reused the
file (113 ms); a download cancelled after 1.5 s left nothing in the folder. notesHtml on docs/releases/v0.10.0.md (headings,
lists, bold, italics) and on "<img ...>" (escaped).

**To test.** (The app is 0.10.0 and the newest release is 0.10.0, so it is up to date; to see an update, set "version"
to 0.9.0 in package.json for a dev run, `npm run electron:serve`, and put it back after.)
1. biomovies > Check for Updates... in the packaged app: "You have the latest version of biomovies (0.10.0)."
2. With the version at 0.9.0 (dev run): the start screen shows "New version 0.10.0 available. Update"; Update opens the
   window with the 0.10.0 notes; Download shows the progress; Cancel stops it; Download again, then Quit and install:
   asked to save if a project is open (Cancel keeps biomovies open), else biomovies quits and the disk image opens.
3. Open a project (version 0.9.0): the status bar shows the green "0.10.0" pill after v0.9.0; clicking it opens the window.
4. Offline: Check for Updates... says GitHub could not be reached.

## 2026-11-03 (eighteenth entry): item 7 tested; the update not shown when the app starts
**User:** with the version at 0.9.0, nothing showed at start; after Check for Updates... the start screen's line
appeared. The rest OK.

**Why.** The start screen was told only once ('update-available', about 0.5 s after the start, once GitHub answered):
with the dev server the page was not listening yet, and nothing asked again (the old 'notify-updates' had the same
flaw). **Fix.** App.vue asks for it when it starts ('update-latest'), which now waits for the check under way, or makes
it (updates.js knownRelease, shared with checkReleases; still once per session).

**Bump.** None beyond 0.11.0.

**Checks.** eslint, build, package (labelled 0.9.0: package.json was at 0.9.0 for the user's test), codesign.

**To test.**
1. Version 0.9.0, dev run and the packaged app: the start screen shows "New version 0.10.0 available" within a few
   seconds of opening, without Check for Updates....
2. Put the version back to 0.10.0 before the commit.

**Commit.** Item 7 (the seventeenth and eighteenth entries of 2026-11-03) committed as 4b19503 on feature/0.11.0-templates (tested by the user; the token revoked and .env deleted by the user). 0.11.0 is complete: items 7 and 27.

## 2026-11-03 (nineteenth entry): release 0.11.0
**User:** "merge and build 0.11.0" (after deciding the in-app assistant panel goes to 0.12.0, built on the OpenAI-style
API and tested with DeepSeek; the Anthropic connection tested when the user has credits).
- `feature/0.11.0-templates` fast-forwarded into `master`.
- Version 0.11.0 (`npm version 0.11.0 --no-git-tag-version`).
- CHANGELOG entry: ready-made templates and the templates window, template files' contents and warnings, Apply Template,
  updates (Check for Updates..., the update window, the status bar pill), "needs" and maxDuration in scripts; Import
  template renamed, a template file's frames fitted to another trajectory, the unauthenticated check; fixed: no update
  ever announced, the start screen's listeners piling up. Project file unchanged.
- GitHub release text: `docs/releases/v0.11.0.md` (a note that 0.10.0 cannot announce it: installed by hand once).
- Checked on `master`: eslint, build, package (biomovies-0.11.0-arm64.dmg and -mac.zip, bundle version 0.11.0; the dmg's
  name is the one the update check looks for, `-arm64.dmg`), codesign OK.
- Commit "Release 0.11.0", annotated tag `v0.11.0` ("biomovies 0.11.0"). Not pushed (not asked).
Next (release plan): 0.12.0 with the in-app assistant panel (item 9, part 4): its design proposed first, with a mockup;
1.0.0 = 8 + 13; item 20 to decide; the user tests Copilot when VS Code is updated.
