import { TrajectoryFromModelAndCoordinates } from 'molstar/lib/mol-plugin-state/transforms/model'
import { StateSelection, StateTransform } from 'molstar/lib/mol-state'
import { FrameModelFromTrajectory } from '@/modules/molstar/smoothModel'
import globals from '@/globals'
import drawRepresentation from '@/modules/molstar/drawRepresentation'
import { resolveColorSchemeName } from '@/modules/molstar/useRepresentations'
import useSelections from '@/modules/molstar/useSelections'
import useCamera from '@/modules/molstar/useCamera'
import useCameraMigration from '@/modules/molstar/useCameraMigration'
import useTrajectories from '@/modules/molstar/useTrajectories'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'

// Real Viewport.vue derives `ext` from the file's own extension and hands it straight
// to NGL. Molstar's parseTrajectory wants its own format ids instead, which don't all
// match 1:1 (its 'mmcif' provider handles cif/mmcif/mcif itself) -- confirmed against
// node_modules/molstar/lib/mol-plugin-state/formats/trajectory.js.
const FORMAT_BY_EXTENSION = {
    pdb: 'pdb',
    ent: 'pdb',
    cif: 'mmcif',
    mcif: 'mmcif',
    mmcif: 'mmcif'
}

// real Viewport.vue's own settings.trajectory_equivalences normalizes 'netcdf'/'nc' to
// NGL's 'nc' id -- Molstar's own coordinates registry (coordinates.js) registers the
// same format under 'nctraj' instead.
const COORDINATES_FORMAT_BY_EXTENSION = {
    xtc: 'xtc',
    dcd: 'dcd',
    trr: 'trr',
    netcdf: 'nctraj',
    nc: 'nctraj',
    nctraj: 'nctraj'
}

// Phase 7c-iii-a: the seam in representations/useRepresentations.js needs to know
// which structure ref a representation's own type-switch (setRepresentationType)
// should compute new-type defaults against. There is no persisted per-representation
// attachment map outside MolstarViewport.vue's own debug-harness closure
// (attachedRefByRepRef) -- but the real, seam-reachable UI path only ever has ONE
// representation at all right now (the isProject!=='true' bootstrap rep, always
// attached to the whole structure -- see loadFileToStage below), so a single
// module-level "current structure" singleton, mirroring useStage.js's own `stage`
// singleton, is accurate for everything the seam can actually reach today. Revisit
// once selections (7c-iii-b) or multi-clip creation land on the real Molstar-backed
// UI path -- at that point a representation-by-representation attachment map
// (structureStorage.js-persisted, not a throwaway Map) becomes a real requirement.
let currentStructureRef = null
export const getCurrentStructureRef = () => currentStructureRef

// ---------------------------------------------------------------------------------------------------------------------
// One frame per clip / transition side ("owner"): each owner's representations hang off its OWN model + structure,
// built from the same trajectory node as the shared ("global") structure, with its own frame index:
//
//   trajectory -> model (global) -> structure (global) -> measurements, labels (Molstar's measurement manager)
//              -> model (owner, modelIndex = its frame) -> structure (owner) -> selection components -> representations
//
// Why: with one shared structure every frame change rebuilt every representation of the project, one after the other,
// and the canvas drew in between -- with a heavy representation (a surface) a transition showed its copies of the two
// clips at different frames, and playback paid for every clip and transition copy at once. Now:
// - a clip's chain follows the timeline (the timeline sets its frame), so a frame only rebuilds that clip;
// - each side of a transition has a fixed frame -- the outgoing side the last frame of the clip before it, the incoming
//   side the first frame of the clip after it (the timeline's ownerFrameResolver) -- computed when the chain is
//   created, so nothing is rebuilt during the transition and the cross-fade goes from one clip's end to the next's start;
// - the shared structure stays for measurements and labels (cheap) and keeps following the clip on screen.
// Owner keys: the clip id, or `${transitionId}:init` / `${transitionId}:end` (the copies' `initial` flag).
// Without a trajectory every chain is frame 0 of the structure file: one more model + structure each, nothing else.
const OWNER_TAG = 'biomovies-owner'
const ownerModelTag = (key) => `${OWNER_TAG}-model-${key}`
const ownerStructureTag = (key) => `${OWNER_TAG}-structure-${key}`
// (owner key) => 0-based frame it should show, or null to take the shared model's; set by the timeline (useTimeline.js)
let ownerFrameResolver = null
export const setOwnerFrameResolver = (resolver) => { ownerFrameResolver = resolver }
// chains being created, so that the representations of one owner drawn in parallel share one
const creatingOwners = new Map()

// the structure -> model -> trajectory above the shared structure
const sharedChain = (plugin, structureRef) => {
    const tree = plugin.state.data.tree
    const structure = tree.transforms.get(structureRef)
    const model = structure && tree.transforms.get(structure.parent)
    const trajectory = model && tree.transforms.get(model.parent)
    if(!structure || !model || !trajectory || trajectory.ref === StateTransform.RootRef) return null
    return { structure, model, trajectoryRef: trajectory.ref }
}

// A trajectory's model on the stage, as Mol*'s builder makes it (plugin.builders.structure.createModel), with
// biomovies' own transform (molstar/smoothModel.js): the same for a whole frame, and a frame with a fraction places the
// atoms between two frames (smooth trajectories, roadmap item 49). The clips' own models copy its transform (owner
// chains, below).
const createFrameModel = (plugin, trajectory, params = { modelIndex: 0 }) => plugin.state.data.build().to(trajectory)
    .apply(FrameModelFromTrajectory, params).commit({ revertOnError: true })

const getOwnerStructureRef = async (plugin, structureRef, key) => {
    const chain = sharedChain(plugin, structureRef)
    if(!chain) return structureRef
    const tree = plugin.state.data.tree
    const found = StateSelection.findTagInSubtree(tree, chain.trajectoryRef, ownerStructureTag(key))
    if(found) return found
    const pendingKey = `${chain.trajectoryRef}:${key}`
    if(!creatingOwners.has(pendingKey)) {
        let frame = null
        try { frame = ownerFrameResolver ? ownerFrameResolver(key) : null } catch (e) { frame = null }
        const modelParams = { ...chain.model.params }
        if(frame !== null && frame !== undefined && frame >= 0) modelParams.modelIndex = frame
        const build = plugin.build().to(chain.trajectoryRef)
        const model = build.apply(chain.model.transformer, modelParams, { tags: [OWNER_TAG, ownerModelTag(key)] })
        const structure = model.apply(chain.structure.transformer, chain.structure.params, { tags: [OWNER_TAG, ownerStructureTag(key)] })
        creatingOwners.set(pendingKey, build.commit().then(() => structure.ref).finally(() => creatingOwners.delete(pendingKey)))
    }
    return creatingOwners.get(pendingKey)
}

// the structure an owner's representations hang off, when it has been made (null: not yet); the shared structure when
// there is no owner chain (the sequence strip lights a residue on it, SequenceStrip.vue)
export const findOwnerStructureRef = (plugin, structureRef, key) => {
    const chain = sharedChain(plugin, structureRef)
    if(!chain) return structureRef
    return StateSelection.findTagInSubtree(plugin.state.data.tree, chain.trajectoryRef, ownerStructureTag(key)) || null
}

// where the selection component of representation `key` goes: where it already is (a selection change updates the
// component in place, which only works under the same parent), else under its owner's structure, else (owner unknown)
// on the shared structure
export const getComponentParentRef = async (plugin, structureRef, key, owner) => {
    const tree = plugin.state.data.tree
    if(!structureRef || !tree.transforms.has(structureRef)) return structureRef
    const existing = StateSelection.findTagInSubtree(tree, StateTransform.RootRef, `structure-component-${key}`)
    if(existing) return tree.transforms.get(existing).parent
    return owner ? getOwnerStructureRef(plugin, structureRef, owner) : structureRef
}

// the Mol* Trajectory the shared structure comes from (its frames: getFrameAtIndex), or null
export const getCurrentTrajectory = (plugin) => {
    const chain = currentStructureRef && sharedChain(plugin, currentStructureRef)
    return chain ? plugin.state.data.cells.get(chain.trajectoryRef)?.obj?.data || null : null
}

// the model node of an owner (to set its frame), or null when it has no chain (yet)
export const getOwnerModelRef = (plugin, owner) => {
    const chain = currentStructureRef && sharedChain(plugin, currentStructureRef)
    if(!chain) return null
    return StateSelection.findTagInSubtree(plugin.state.data.tree, chain.trajectoryRef, ownerModelTag(owner)) || null
}

// Removes the own chains of every owner whose item is not in `keep` (ids of clips / transitions / fades), with everything
// under them -- their representations, selection components and overlays -- in one state update: the items leaving
// the stage's window (structure/stageWindow.js), and those left by an item removed from the project. Their model,
// structure and bonds go with them, which is what frees the memory. A chain being made is left alone. Resolves to how
// many chains were removed.
export const removeOwnerChainsExcept = async (plugin, keep) => {
    const pending = new Set([...creatingOwners.keys()].map(key => key.slice(key.indexOf(':') + 1)))
    const prefix = `${OWNER_TAG}-model-`
    const refs = []
    plugin.state.data.tree.transforms.forEach((transform, ref) => {
        const tag = (transform.tags || []).find(item => item.startsWith(prefix))
        if(!tag) return
        const owner = tag.slice(prefix.length)
        if(!pending.has(owner) && !keep.has(owner.split(':')[0])) refs.push(ref)
    })
    if(!refs.length) return 0
    const update = plugin.build()
    refs.forEach(ref => update.delete(ref))
    await update.commit()
    return refs.length
}

// Every owner chain to the frame it should show now (the resolver). A redraw that keeps the chains (undo/redo,
// structure/stageDiff.js) may have changed what they show -- a clip's trajectory range, the clips next to a
// transition -- which only a new chain picked up before. A no-op for the chains already there (useTrajectories.js).
export const resyncOwnerFrames = (plugin) => {
    const chain = currentStructureRef && sharedChain(plugin, currentStructureRef)
    if(!chain || !ownerFrameResolver) return
    const { setFrame } = useTrajectories()
    const prefix = `${OWNER_TAG}-model-`
    plugin.state.data.tree.transforms.forEach((transform, ref) => {
        const tag = (transform.tags || []).find(item => item.startsWith(prefix))
        if(!tag) return
        let frame = null
        try { frame = ownerFrameResolver(tag.slice(prefix.length)) } catch (e) { frame = null }
        if(frame !== null && frame !== undefined && frame >= 0) setFrame(plugin, ref, frame).catch(() => {})
    })
}

// Phase 7h-i: the same singleton pattern as currentStructureRef above, for the
// SAME reason -- useTimeline.js's own frameFit (the per-tick trajectory seek)
// needs to reach "the current model" to call molstar/useTrajectories.js's
// setFrame against, and there is still only ever one representation/structure
// reachable through the real seam, so a single module-level ref is accurate.
let currentModelRef = null
export const getCurrentModelRef = () => currentModelRef

// Stage interactions -- mirrors src/modules/ngl/useComponents.js's shape
// A trajectory without a periodic box (all-zero box vectors, e.g. every MDposit XTC: the box is removed after imaging)
// still gets a cell from Molstar's parsers -- Cell.fromBasis returns an EMPTY cell (size 0) instead of none -- and
// TrajectoryFromModelAndCoordinates then builds a symmetry from it for every frame, whose 0-size matrix cannot be
// inverted ("non-invertible matrix" in the console, once per frame). The cell means nothing there: drop it.
const dropEmptyCells = (coordinates) => {
    if(!coordinates || !Array.isArray(coordinates.frames)) return
    for(const frame of coordinates.frames) {
        const size = frame && frame.cell && frame.cell.size
        if(size && !(size[0] > 0 && size[1] > 0 && size[2] > 0)) frame.cell = undefined
    }
    if(coordinates.hasCell && !coordinates.frames.some(frame => frame && frame.cell)) coordinates.hasCell = false
}

// Does a trajectory belong to a structure? Two checks, cheap enough for any size:
// 1. Atom count: every frame must have exactly as many atoms as the structure. Otherwise the coordinates cannot be
//    used at all -> `error`.
// 2. Geometry of the first frame: pairs of CONSECUTIVE atoms of the same residue are almost always within a few
//    Angstrom of each other (bonded, or two bonds apart). If the topology and the trajectory have the same number of
//    atoms but describe different systems (or a different atom order), that fraction collapses in the trajectory
//    while it stays high in the structure -> `warning` (the user decides whether to go on).
const NEAR = 4  // Angstrom
export const checkCoordinatesMatch = (model, coordinates) => {
    const frames = coordinates?.frames || []
    const atomCount = model.atomicHierarchy.atoms._rowCount
    if(!frames.length) return { error: 'The trajectory file has no frames.' }
    const frame = frames[0]
    if(frame.elementCount !== atomCount) {
        return { error: `The trajectory has ${frame.elementCount} atoms per frame, but the structure has ${atomCount}: they do not belong together.` }
    }

    const residueOf = model.atomicHierarchy.residueAtomSegments.index
    const { x: rx, y: ry, z: rz } = model.atomicConformation
    const order = frame.xyzOrdering && !frame.xyzOrdering.isIdentity && frame.xyzOrdering.index
    const at = (i) => order ? order[i] : i
    let pairs = 0, nearInStructure = 0, nearInFrame = 0
    for(let i = 0; i < atomCount - 1; i++) {
        if(residueOf[i] !== residueOf[i + 1]) continue
        pairs++
        if(Math.hypot(rx[i] - rx[i + 1], ry[i] - ry[i + 1], rz[i] - rz[i + 1]) < NEAR) nearInStructure++
        const a = at(i), b = at(i + 1)
        if(Math.hypot(frame.x[a] - frame.x[b], frame.y[a] - frame.y[b], frame.z[a] - frame.z[b]) < NEAR) nearInFrame++
    }
    if(pairs > 10 && nearInStructure > 0 && nearInFrame / nearInStructure < 0.8) {
        const pct = (n) => Math.round(100 * n / pairs)
        return { warning: `The trajectory does not seem to match the structure: neighbouring atoms of the same residue are close together in ${pct(nearInStructure)}% of the cases in the structure, but only in ${pct(nearInFrame)}% in the first frame of the trajectory. The atoms may be in a different order, or the files may belong to different systems.` }
    }
    return {}
}

export default function useComponents() {

    const { drawNewRepresentation } = drawRepresentation()
    const { getKeywordSelection, createComponentFromSelection } = useSelections()
    const { getCameraSnapshot } = useCamera()
    const { snapshotToMatrix } = useCameraMigration()
    const { getFrameCount } = useTrajectories()
    const { storeNewRepresentation, updateRepresentationListProp, setTrajectorySettingsPropFit } = structureStorage()
    const { setProperty, getProperty, setControlFrames } = structureSettings()
    // the structure built from a model: as deposited, or its biological assembly (the project's `assembly`: Mol*'s
    // default then, the file's first assembly when it has one, else the model)
    const structureParams = () => getProperty('assembly') ? undefined : { name: 'model', params: {} }

    // Phase 7h-i: extracted out of loadFileToStage's own non-project branch
    // (unchanged otherwise -- see the comments below, all original) so
    // loadTrajectoryToStage can build the exact same real, editable, ref-
    // tracked bootstrap representation, instead of falling back to Molstar's
    // own untracked "default" preset the way it used to. Takes any
    // Trajectory-shaped cell -- a plain parseTrajectory() result (the
    // loadFileToStage case) or a TrajectoryFromModelAndCoordinates result
    // (the loadTrajectoryToStage case) both createModel() identically, since
    // neither builder cares how its input trajectory was constructed.
    // A structure file as Mol* reads it (its models), or an error saying it could not be read (MolstarViewport.vue shows
    // it, or the createProject command's error, and closes the project); before, the next step failed on what Mol* gave
    // back ("Cannot read properties of undefined (reading 'ref')"), and that was the only message. A file that is plainly
    // not one (a PDB file without ATOM or HETATM lines, an mmCIF one that does not start as Mol*'s reader expects) is not given
    // to Mol* at all: a step of its state tree that fails is printed on the console whatever is done with the error
    // (mol-state/state.js updateSubtree). Mol*'s own error when it fails all the same is either its parser's (e.g.
    // "Unexpected token. Expected data_, loop_, or data name."), kept at the end of the message, or a failure inside it
    // ("Cannot read properties of undefined (reading 'entry')"), which says nothing of the file.
    const parseStructureFile = async (plugin, content, ext) => {
        const format = FORMAT_BY_EXTENSION[ext] || 'pdb'
        const fail = (reason) => new Error(`No structure could be read from the file: is it ${format === 'mmcif' ? 'an mmCIF' : 'a PDB'} file, as its extension (.${ext}) says?${reason ? ` (${reason})` : ''}`)
        if(typeof content === 'string') {
            if(format === 'pdb' && !/^(ATOM|HETATM)/m.test(content)) throw fail('it has no ATOM or HETATM lines')
            if(format === 'mmcif' && !/^(data_|save_|loop_|_)/i.test(content.replace(/^(\s*#[^\n]*\n)*\s*/, ''))) throw fail('it does not start with data_, save_, loop_ or a data name')
        }
        let trajectory = null
        let reason = null
        try {
            const rawData = await plugin.builders.data.rawData({ data: content, label: ext })
            trajectory = await plugin.builders.structure.parseTrajectory(rawData, format)
        } catch (e) {
            reason = e instanceof TypeError ? null : `Mol*: ${e.message}`
        }
        if(!trajectory?.data?.frameCount) throw fail(reason)
        return trajectory
    }

    const createBootstrapRepresentation = async (plugin, trajectory) => {
        const model = await createFrameModel(plugin, trajectory)
        const structure = await plugin.builders.structure.createStructure(model.ref, structureParams())
        const structureRef = structure.ref
        const initSettings = globals.representations.initSettings
        // initSettings.colorScheme.id ('sstruc') is biomovies' own scheme id, not
        // a Molstar theme name -- needs the Phase 7c-ii-d mapping first, same as
        // any other named scheme (the 'uniform' case bypasses it entirely, same
        // as everywhere else this pattern appears).
        const color = initSettings.colorScheme.id === 'uniform'
            ? initSettings.color
            : resolveColorSchemeName(initSettings.colorScheme.id)
        // globals.representations.initRepresentation.style is 'licorice' -- then
        // one of the 7 representation types with no confirmed Molstar mapping
        // (licorice has one since 0.11.3: drawRepresentation.js STYLE_PARAMS; the
        // first representation stays ball+stick, the default of new ones)
        // (drawRepresentation.js's MOLSTAR_TYPE_BY_REPR, Phase 2 -- re-confirmed
        // in 7c-iii-a's own follow-up research: none of hyperball/licorice/
        // ribbon/rope/trace/tube/base has a distinct built-in Molstar structure
        // representation at all, confirmed by reading the registry's own
        // BuiltIn list in full, not just guessing from name similarity).
        // Substituting 'ball+stick' (the closest confirmed type) is a
        // deliberate, documented stopgap so the bootstrap representation exists
        // and is editable at all.
        //
        // Phase 7c-iii-b: attaches to a selection component (keyed by the
        // representation's own persisted id, wrapping the persisted initial
        // selection -- 'All'/'*') instead of `structureRef` directly, even though
        // "All" needs no real restricting. Found while wiring real selection
        // changes through the seam that this has to happen at creation time:
        // 7c-ii-b's "same key updates in place" mechanism only works because the
        // REPRESENTATION's parent in the state tree is already the selection
        // component -- a representation created attached directly to the raw
        // structure has no selection-component parent to update later, and
        // Molstar's state tree has no "reparent an existing node" operation
        // (confirmed by reading mol-state/state/builder.js -- .update() only
        // mutates a node's own params, never its parent edge). So every
        // representation reachable through the real seam is now wrapped in its
        // own selection component from the start, keyed by its own id -- no
        // separate persisted key-tracking map needed (unlike the debug harness's
        // own throwaway selectionKeyByRepRef from Phase 3), since the
        // representation's own id already is a stable, unique, persisted key.
        const initSelection = globals.representations.initSettings.selection
        // in the first clip's own model + structure (see getComponentParentRef)
        const parentRef = await getComponentParentRef(plugin, structureRef, globals.representations.first_repr_id, globals.representations.first_name)
        const selectionRef = await createComponentFromSelection(
            plugin,
            parentRef,
            getKeywordSelection(initSelection.id),
            globals.representations.first_repr_id
        )
        await drawNewRepresentation(
            plugin,
            structureRef,
            'ball+stick',
            { color },
            selectionRef,
            globals.representations.first_repr_id
        )

        // Phase 7c-iii-a: the stopgap above only substitutes the LIVE geometry --
        // the persisted representation entry structureStorage.js's own module
        // state bootstraps with (representations.value's hardcoded default, fed
        // by this same globals.representations.initSettings.style) still said
        // 'Licorice' underneath, confirmed by the user's own manual testing: the
        // Representation dropdown showed "Licorice" selected for a
        // representation that was actually rendering as ball-and-stick, and
        // re-selecting it (or any of the other 6 unmapped ids) threw. Patches
        // just this one bootstrap entry's persisted `style`/`radius` to match
        // what's actually drawn -- via the same updateRepresentationListProp
        // DynamicRepresentation.vue's own setters call, not a change to
        // globals.js's shared initSettings/initRepresentation constants (those
        // stay licorice-default for real NGL projects, unaffected -- licorice
        // works fine there; this is a Molstar-bootstrap-only correction).
        const ballStickStyle = globals.style.find(item => item.id === 'ball+stick')
        updateRepresentationListProp(globals.representations.first_name, globals.representations.first_repr_id, 'style', ballStickStyle)
        updateRepresentationListProp(globals.representations.first_name, globals.representations.first_repr_id, 'radius', ballStickStyle.radius.def)

        // Real Viewport.vue's own new-project branch also seeds
        // structureStorage.js's *separate* keyframe-tracking array
        // (storedRepresentations, keyed by clip id) via storeNewRepresentation --
        // structureStorage.js's own bootstrap module state only covers
        // representations.value, not this array, so skipping this call is why
        // Controls.vue's own getRowKeyframes(first_name) threw "Cannot read
        // properties of undefined (reading 'keyframes')" during this
        // checkpoint's own manual testing: nothing had populated a matching
        // entry for the bootstrap clip.
        //
        // Phase 7f: the orientation value stored here used to be a placeholder
        // identity Matrix4 (this comment's own prior text explicitly flagged it
        // as such, "until Phase 7f/7h's real camera-format cutover") -- a real
        // bug found by the user's own manual testing once 7f-ii started actually
        // applying stored keyframe orientations to Molstar's own live camera: an
        // identity matrix decodes to `distance: scale.z === 1`
        // (matrixToSnapshot), an absurdly close camera a few Angstroms from the
        // origin regardless of the structure's real size, not the structure's
        // real auto-framed pose -- "totally out of camera" on first load.
        // Fixed by capturing Molstar's own real auto-framed camera pose instead,
        // mirroring real Viewport.vue's own equivalent
        // (`stage.viewerControls.getOrientation()`) as closely as the two
        // backends allow. `plugin.managers.camera.reset()` only *requests* a
        // reset -- confirmed by reading canvas3d.js's own requestCameraReset,
        // which just sets flags for the render loop to pick up on its next
        // tick, not applied synchronously -- so this resets, waits for a
        // subsequent didDraw (the first render that can possibly reflect it),
        // then reads the real resulting snapshot back and converts it via
        // snapshotToMatrix (Phase 7f) into the same NGL-matrix shape every other
        // keyframe orientation already uses everywhere else (interpolation,
        // playback) -- not a new, Molstar-only shape.
        //
        // didDraw is a BehaviorSubject (confirmed in canvas3d.d.ts) -- it fires
        // its CURRENT, stale value synchronously the instant .subscribe() is
        // called, before that call even returns. A real crash found by the
        // user's own manual testing: referencing `sub` inside that first,
        // synchronous callback threw "Cannot access 'sub' before
        // initialization" (the const assignment hadn't finished yet). Fixed by
        // skipping exactly that first, synchronous, pre-reset emission and only
        // acting on the next (genuinely new, post-reset) one -- which also
        // fixes a second, latent bug the crash was masking: without the skip,
        // the promise would have resolved immediately with whatever stale
        // camera state existed *before* reset() was even called, not the real
        // post-reset pose this function exists to capture.
        plugin.managers.camera.reset()
        const initialOrientation = await new Promise((resolve) => {
            let skippedStale = false
            const sub = plugin.canvas3d.didDraw.subscribe(() => {
                if(!skippedStale) { skippedStale = true; return }
                sub.unsubscribe()
                resolve(snapshotToMatrix(getCameraSnapshot(plugin)))
            })
        })

        const kfsTime = [globals.representations.kf_min, globals.representations.kf_gap]
        storeNewRepresentation(globals.representations.first_name, initialOrientation, kfsTime)
        setProperty('initOrientation', initialOrientation)

        return { structureRef, modelRef: model.ref }
    }

    // `isProject` (Phase 7c-i-a) mirrors ngl/useComponents.js's own branch. A *new*
    // file (isProject !== 'true') draws exactly the one representation real
    // Viewport.vue's own new-project branch draws, with biomovies' own init defaults,
    // registered under the same bootstrap id structureStorage.js's module-level
    // state already reserves for it (globals.representations.first_repr_id, Phase
    // 7b-ii-c-5) -- so it's immediately a real, editable, ref-tracked representation
    // instead of an untracked preset no persisted id points to.
    //
    // Phase 7i: `isProject === 'true'` used to fall back to Molstar's own untracked
    // "default" preset (no persisted representation replayed at all -- real
    // project loading wasn't implemented). Now creates the model/structure only
    // (no bootstrap representation -- a project has its own real, arbitrary
    // persisted clip/representation ids, not the single hardcoded bootstrap one),
    // registers it as currentStructureRef, and deliberately stops there: the
    // caller (MolstarViewport.vue) is responsible for calling
    // useStructureHistory.js's own redrawStage() next, once this returns, to
    // replay every clip's own representations onto it -- that function already
    // has real Molstar support for representation-cloning (via
    // cloneListOfRepresentations -> cloneRepresentation, Phases 7c-iii-c/7g) and
    // is the SAME mechanism undo/redo already shares, rather than a third,
    // separately-duplicated "replay everything" implementation. Calling
    // useStructureHistory.js directly from here instead would create a real
    // circular import: it imports commonRepresentations.js, whose own
    // getMolstarModules() dynamically imports this very file.
    const loadFileToStage = async (plugin, content, ext, isProject) => {
        const trajectory = await parseStructureFile(plugin, content, ext)

        let structureRef
        if(isProject === 'true') {
            const model = await createFrameModel(plugin, trajectory)
            const structure = await plugin.builders.structure.createStructure(model.ref, structureParams())
            structureRef = structure.ref
        } else {
            const bootstrap = await createBootstrapRepresentation(plugin, trajectory)
            structureRef = bootstrap.structureRef
            currentModelRef = bootstrap.modelRef
        }
        plugin.managers.camera.reset()

        currentStructureRef = structureRef
        return structureRef
    }

    // Originally separate from loadFileToStage since it needed createModel
    // (exposing model.ref) instead of applyPreset -- see molstar-migration plan,
    // Phase 6, and Molstar's own reference Viewer.loadTrajectory()
    // (node_modules/molstar/lib/apps/viewer/app.js:398-430), which the
    // model+coordinates combination below still mirrors almost verbatim.
    //
    // Phase 7h-i: the Phase 6 spike's own applyPreset(trajectory, 'default') call
    // (Molstar's reference implementation feeds a TrajectoryFromModelAndCoordinates
    // result into applyPreset exactly the same way it would a plain
    // parseTrajectory() result -- confirmed by reading Viewer.loadTrajectory()
    // in full) is replaced with the same createBootstrapRepresentation()
    // loadFileToStage's own non-project branch uses -- a trajectory-backed
    // structure now gets a real, editable, ref-tracked bootstrap representation
    // (and the storage bookkeeping below) instead of an untracked default
    // preset, closing the exact gap that made this spike unreachable through
    // the real app: nothing pointed a persisted id at what got drawn, so
    // Controls.vue's own getRowKeyframes would have thrown the same
    // "Cannot read properties of undefined (reading 'keyframes')" the
    // non-project bootstrap fix above already found and fixed once.
    // createBootstrapRepresentation itself doesn't care whether its `trajectory`
    // input came from a plain parseTrajectory() or (as here) from
    // TrajectoryFromModelAndCoordinates -- createModel/createStructure treat
    // both the same way, confirmed by reading both builders in full (neither
    // reads back which transformer produced its input).
    //
    // Phase 7i follow-up: `isProject` (new param, mirrors loadFileToStage's own)
    // -- found by the user's own manual testing that a project WITH a trajectory
    // was never handled at all: this function always called
    // createBootstrapRepresentation regardless, so a reopened trajectory project
    // always got a brand-new, untracked ball+stick/secondary-structure bootstrap
    // representation (registered under the fixed globals.representations.
    // first_repr_id, which never matches any real persisted clip id) instead of
    // ever replaying the project's own real representations -- the real ones
    // were never drawn at all (storage itself was fine, which is why the
    // Representation box always showed the correct saved values), and the
    // untracked bootstrap rep's visibility was never swept consistently by
    // anything (its id belongs to no clip), matching every symptom reported:
    // wrong style/color in the viewport, showing when it shouldn't, disappearing
    // in the middle of playback. Mirrors loadFileToStage's own isProject branch
    // exactly -- createModel/createStructure only, no representation -- leaving
    // real replay to the caller's own redrawStage call (MolstarViewport.vue).
    // `confirmWarning(message)`: see checkCoordinatesMatch; when it resolves false the load stops with an error whose
    // `cancelled` is true. A trajectory that cannot belong to the structure (atom count) throws.
    const loadTrajectoryToStage = async (plugin, structureContent, structureExt, coordinatesContent, coordinatesExt, isProject, { confirmWarning } = {}) => {
        const structureTrajectory = await parseStructureFile(plugin, structureContent, structureExt)
        const model = await createFrameModel(plugin, structureTrajectory)

        const coordinatesFormat = COORDINATES_FORMAT_BY_EXTENSION[coordinatesExt]
        if(!coordinatesFormat) throw new Error(`"${coordinatesExt}" has no confirmed Molstar coordinates format yet (see molstar-migration plan, Phase 6)`)
        const coordinatesData = await plugin.builders.data.rawData({ data: coordinatesContent, label: coordinatesExt })
        const coordinatesProvider = plugin.dataFormats.get(coordinatesFormat)
        const coords = await coordinatesProvider.parse(plugin, coordinatesData)
        dropEmptyCells(plugin.state.data.cells.get(coords.ref)?.obj?.data)
        const check = checkCoordinatesMatch(plugin.state.data.cells.get(model.ref)?.obj?.data, plugin.state.data.cells.get(coords.ref)?.obj?.data)
        if(check.error) throw new Error(check.error)
        if(check.warning && confirmWarning && !(await confirmWarning(check.warning))) {
            const cancelled = new Error('Loading cancelled')
            cancelled.cancelled = true
            throw cancelled
        }

        // .commit() called directly on .apply()'s return (not the root builder)
        // yields "a selector to this node" per builder.js's own comment -- matches
        // Molstar's reference Viewer.loadTrajectory() call shape exactly.
        const trajectory = await plugin.build().toRoot().apply(TrajectoryFromModelAndCoordinates, {
            modelRef: model.ref,
            coordinatesRef: coords.ref
        }, { dependsOn: [model.ref, coords.ref] }).commit()

        let structureRef, modelRef
        if(isProject === 'true') {
            const projectModel = await createFrameModel(plugin, trajectory)
            const structure = await plugin.builders.structure.createStructure(projectModel.ref, structureParams())
            structureRef = structure.ref
            modelRef = projectModel.ref
        } else {
            const bootstrap = await createBootstrapRepresentation(plugin, trajectory)
            structureRef = bootstrap.structureRef
            modelRef = bootstrap.modelRef
        }
        plugin.managers.camera.reset()

        currentStructureRef = structureRef
        currentModelRef = modelRef

        // Phase 7h-i: mirrors ngl/useComponents.js's own loadFileToStage trajectory
        // branch's storage bookkeeping -- frameCount needs to be real for
        // useTimeline.js's own frameFit (the "fit clip in timeline" per-tick seek,
        // 7h-ii) to compute a correct target frame; without this, `settingsFit`
        // stays at globals.js's own all-zero defaults and frameFit always seeks to
        // frame 0. `getFrameCount` reads it synchronously off the trajectory cell's
        // own already-parsed `frameCount` (molstar/useTrajectories.js) -- no
        // NGL-style `checkTrajectory`/wait-for-ready poll needed here, same as the
        // Phase 6 spike's own getFrameCount already assumed. Read unconditionally
        // (matches ngl/useComponents.js's own trajectory branch, which also always
        // calls setControlFrames regardless of isProject).
        const frameCount = getFrameCount(plugin, trajectory.ref)
        setControlFrames(frameCount, 'frameCount')
        // Phase 7i follow-up: a reopened project's own clip(s) already persisted
        // their own real range/frameCount when the project was last saved --
        // unlike a brand-new trajectory load, there's nothing to derive/backfill
        // here, so this only runs for isProject !== 'true'.
        if(isProject !== 'true') {
            setTrajectorySettingsPropFit(globals.representations.first_name, 'range', [1, frameCount])
            setTrajectorySettingsPropFit(globals.representations.first_name, 'frameCount', frameCount)
        }

        return { trajectoryRef: trajectory.ref, structureRef, modelRef }
    }

    // Loads a trajectory onto the structure of an OPEN project (Project > Load Trajectory): the coordinates are combined
    // with the model already loaded (the same TrajectoryFromModelAndCoordinates step loadTrajectoryToStage uses) and a new
    // structure is built from the result. Everything drawn on the old structure is left to the caller to redraw
    // (MolstarViewport.vue 'attach-trajectory': deleteAllRepresentations before, redrawStage after); this only swaps the
    // structure. Throws, without touching anything, if the coordinates do not match the structure's atoms.
    // `confirmWarning(message)` decides whether to go on when the check only warns (resolve true to continue);
    // `beforeSwap()` runs once the trajectory is accepted, before the old structure is removed.
    const attachTrajectory = async (plugin, coordinatesContent, coordinatesExt, { confirmWarning, beforeSwap } = {}) => {
        const oldStructureRef = currentStructureRef
        const modelRef = oldStructureRef && plugin.state.data.cells.get(oldStructureRef)?.transform?.parent
        const model = modelRef && plugin.state.data.cells.get(modelRef)?.obj?.data
        if(!model) throw new Error('No structure loaded to attach the trajectory to')

        const coordinatesFormat = COORDINATES_FORMAT_BY_EXTENSION[coordinatesExt]
        if(!coordinatesFormat) throw new Error(`"${coordinatesExt}" is not a supported trajectory format`)
        const coordinatesData = await plugin.builders.data.rawData({ data: coordinatesContent, label: coordinatesExt })
        const coords = await plugin.dataFormats.get(coordinatesFormat).parse(plugin, coordinatesData)
        dropEmptyCells(plugin.state.data.cells.get(coords.ref)?.obj?.data)
        const check = checkCoordinatesMatch(model, plugin.state.data.cells.get(coords.ref)?.obj?.data)
        const discard = () => plugin.build().delete(coordinatesData.ref).commit()
        if(check.error) {
            await discard()
            throw new Error(check.error)
        }
        if(check.warning && !(confirmWarning && await confirmWarning(check.warning))) {
            await discard()
            return null
        }
        if(beforeSwap) await beforeSwap()

        // the old structure (and every representation still on it) goes; the model stays, the trajectory depends on it
        await plugin.build().delete(oldStructureRef).commit()
        const trajectory = await plugin.build().toRoot().apply(TrajectoryFromModelAndCoordinates, {
            modelRef,
            coordinatesRef: coords.ref
        }, { dependsOn: [modelRef, coords.ref] }).commit()
        const newModel = await createFrameModel(plugin, trajectory)
        const structure = await plugin.builders.structure.createStructure(newModel.ref, structureParams())

        currentStructureRef = structure.ref
        currentModelRef = newModel.ref

        const frameCount = getFrameCount(plugin, trajectory.ref)
        setControlFrames(frameCount, 'frameCount')
        return { trajectoryRef: trajectory.ref, structureRef: structure.ref, modelRef: newModel.ref, frameCount }
    }

    // The opposite (Project > Remove Trajectory): the structure goes back to the plain model the trajectory was built on
    // (TrajectoryFromModelAndCoordinates' `modelRef`, kept alive as its dependency in both ways of loading a
    // trajectory), and the trajectory, its coordinates and the structure built on them are deleted. `beforeSwap()`
    // runs first (the caller removes its representations there); the caller redraws them afterwards.
    const detachTrajectory = async (plugin, { beforeSwap } = {}) => {
        const cells = plugin.state.data.cells
        const trajectoryModelRef = cells.get(currentStructureRef)?.transform?.parent
        const trajectoryRef = trajectoryModelRef && cells.get(trajectoryModelRef)?.transform?.parent
        const params = trajectoryRef && cells.get(trajectoryRef)?.transform?.params
        if(!params?.modelRef || !params?.coordinatesRef) throw new Error('The structure has no trajectory to remove')
        const coordinatesDataRef = cells.get(params.coordinatesRef)?.transform?.parent

        if(beforeSwap) await beforeSwap()
        const update = plugin.build().delete(trajectoryRef).delete(params.coordinatesRef)
        if(coordinatesDataRef && coordinatesDataRef !== plugin.state.data.root.ref) update.delete(coordinatesDataRef)
        await update.commit()

        const structure = await plugin.builders.structure.createStructure(params.modelRef, structureParams())
        currentStructureRef = structure.ref
        currentModelRef = params.modelRef
        setControlFrames(0, 'frameCount')
        return { structureRef: structure.ref, modelRef: params.modelRef }
    }

    return {
        loadFileToStage,
        loadTrajectoryToStage,
        attachTrajectory,
        detachTrajectory
    }

}
