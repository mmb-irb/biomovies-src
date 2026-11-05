import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import { reprDrawProps, planStageUpdate } from '@/modules/structure/stageDiff'
import { planWindowMove } from '@/modules/structure/stageWindow'
import { noteItemDrawn, noteCreating, isCreating } from '@/modules/structure/stageWindowState'
import { createCaptionElement } from '@/modules/captions/captionDom'
import { notify } from '@/modules/common/notify'

// Representations, labels and measurements whose atoms could not be found when drawn from the storage (reopening, undo
// / redo, a cloned clip or representation, a transition, a template opened on another structure): one notice for those
// of the same moment, by kind, with their reasons, instead of errors in the console. They used to be only warned there,
// the item simply missing from the stage. Selections are checked before they are stored
// (useRepresentations.js changeSelectionRepresentation, the labels' and measurements' atoms picked or checked), so
// this is for projects saved before that and for templates.
const DRAW_KINDS = { representation: ['representation', 'representations'], label: ['label', 'labels'], measurement: ['measurement', 'measurements'] }
const SHOWN_REASONS = 3
let drawFailures = []
let drawFailureTimer = null
const reportDrawFailure = (message, kind = 'representation') => {
    drawFailures.push({ kind, message })
    clearTimeout(drawFailureTimer)
    drawFailureTimer = setTimeout(() => {
        const counts = Object.keys(DRAW_KINDS)
            .map(k => [k, drawFailures.filter(f => f.kind === k).length])
            .filter(([, n]) => n)
            .map(([k, n]) => `${n} ${DRAW_KINDS[k][n === 1 ? 0 : 1]}`)
        const total = drawFailures.length
        const listed = counts.length > 1 ? `${counts.slice(0, -1).join(', ')} and ${counts[counts.length - 1]}` : counts[0]
        const reasons = [...new Set(drawFailures.map(f => f.message))]
        const more = reasons.length - SHOWN_REASONS
        notify({
            severity: 'warn',
            summary: `${listed} could not be drawn`,
            detail: `${reasons.slice(0, SHOWN_REASONS).join('. ')}${more > 0 ? `, and ${more} more` : ''}.${total > 1 ? ' They are kept in the project but not shown: check or remove them.' : ' It is kept in the project but not shown: check or remove it.'}`,
            group: 'bc',
            life: 12000
        })
        drawFailures = []
    }, 300)
}
// Phase 7c-iii-c: backend-resolution seam for clone/remove, the same dev-only flag
// pattern representations/useRepresentations.js already established. Lazily loaded
// (not statically imported) for the same reason that module's own getMolstarModules()
// is lazy -- this file is imported unconditionally by the always-mounted
// DynamicRepresentation.vue, and every molstar/* module transitively pulls in the
// real `molstar` package. Duplicated as its own small loader rather than importing
// representations/useRepresentations.js's own getMolstarModules() -- that module
// already imports THIS one (for cloneListOfRepresentations/cloneRepresentation/
// cloneListOfMeasurements), so importing anything back from it here would be a
// direct two-file cycle.

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useRepresentations'),
            import('@/modules/molstar/drawRepresentation'),
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useComponents'),
            import('@/modules/molstar/useSelections'),
            import('@/modules/molstar/useMeasurements')
        ]).then(([entityRefsMod, reprMod, drawMod, stageMod, componentsMod, selectionsMod, measurementsMod]) => ({
            getMolstarRef: entityRefsMod.default().getRef,
            removeMolstarRef: entityRefsMod.default().removeRef,
            getAllMolstarRefs: entityRefsMod.default().getAllRefs,
            clearMolstarRefs: entityRefsMod.default().clearRefs,
            resolveMolstarType: drawMod.resolveMolstarType,
            drawNewRepresentation: drawMod.default().drawNewRepresentation,
            getMolstarStage: stageMod.default().getStage,
            getCurrentStructureRef: componentsMod.getCurrentStructureRef,
            getComponentParentRef: componentsMod.getComponentParentRef,
            resyncOwnerFrames: componentsMod.resyncOwnerFrames,
            removeOwnerChainsExcept: componentsMod.removeOwnerChainsExcept,
            ...reprMod.default(),
            resolveColorSchemeName: reprMod.resolveColorSchemeName,
            ...selectionsMod.default(),
            // Phase 7i: createDistance/createAngle/createLabel (fresh creation
            // from a Loci, not cloning) + their own prop translators, needed to
            // redraw a measurement/label from scratch via the new
            // getLociForAtomSelector (selectionsMod, already spread above).
            createMolstarDistance: measurementsMod.default().createDistance,
            createMolstarAngle: measurementsMod.default().createAngle,
            createMolstarLabel: measurementsMod.default().createLabel,
            cloneMolstarDistance: measurementsMod.default().cloneDistance,
            cloneMolstarAngle: measurementsMod.default().cloneAngle,
            cloneMolstarLabel: measurementsMod.default().cloneLabel,
            translateMolstarMeasurementProps: measurementsMod.translateMeasurementProps,
            translateMolstarLabelProps: measurementsMod.translateLabelProps
        }))
    }
    return molstarModulesPromise
}

export default function commonRepresentations() {

    const { getLabelById, getRepresentationOwnerKey } = structureStorage()

    // change name to cloneStageRepresentation????
    // Phase 7c-iii-c: `props.sele` is whatever biomovies selection string the source
    // representation had (a keyword id, or 'custom'-derived text) -- reused via
    // getKeywordSelection the same way setSelectionRepresentation already does, so an
    // unmapped/custom selection warns and aborts the clone rather than silently
    // attaching to the whole structure (would be a surprising, silent behavior change
    // from what was actually being cloned). `props.opacity` is already 0-1 (matches
    // Molstar's `alpha` directly, no rescaling needed); `props.radius` is already on
    // the legacy /10 scale (this function's own `props` shape) -- re-derives the pre-/10 raw value (`* 10`) to feed the same
    // biomovies-default-normalization setRadiusRepresentation established in 7c-iii-a
    // (can't call that function directly -- see the cycle note above -- so its one-line
    // ratio is duplicated here instead).
    // Phase 7g-i follow-up: now returns a Promise from the Molstar branch
    // (`await`s its own chain instead of a bare `.then()` + immediate `return`)
    // -- a real race found by the user's own manual testing of createNewClip
    // (useRepresentations.js): that caller's own subsequent synchronous code
    // (setKeyframe/timeline.object.setTime, which triggers useTimeline.js's own
    // applyOrientationToMolstar to set the camera to the new clip's own
    // orientation) used to run immediately, with no way to wait for this
    // function's own fire-and-forget Molstar creation to actually finish first
    // -- so the camera got set correctly, then whatever Molstar's own internal
    // camera/clipping-plane adjustments happen when a brand-new representation
    // is added moments later could still visibly shift the view ("zoomed"
    // instead of the expected orientation) after the fact. Existing callers
    // that don't await this (DynamicRepresentation.vue, Controls.vue's own
    // createNewRepresentation, cloneListOfRepresentations below) are
    // unaffected -- a returned-but-unawaited promise behaves exactly like the
    // old fire-and-forget call did for them.
    // `hidden`: drawn hidden from the start (the stage's window, structure/stageWindowSync.js: the items near the cursor
    // are prepared while another one is on screen; the timeline's sweep shows them when the cursor enters them)
    const cloneRepresentation = async (repname, style, props, { hidden = false } = {}) => {
        // its clip / transition is on the stage from now on (structure/stageWindow.js), and the window's moves do not
        // draw this representation a second time meanwhile
        const ownerKey = getRepresentationOwnerKey(repname)
        noteItemDrawn(ownerKey ? String(ownerKey).split(':')[0] : null)
        // drawn already by the window's move (or an edit) running now: a second node would be one no id points to
        if(isCreating(repname)) return
        noteCreating(repname, true)
        const m = await getMolstarModules()
        try {
            const molstarType = m.resolveMolstarType(style)
            const plugin = m.getMolstarStage()
            const structureRef = m.getCurrentStructureRef()
            // Real bug found by the user's own manual testing: a custom
            // residue/chain selection ("10-22", ":A", ...) survived a
            // project save but came back invisible (and stayed "dead"
            // afterward) on reopen -- `getKeywordSelection` throws for
            // anything not in its fixed keyword table, unlike
            // `useRepresentations.js`'s own live "change selection" path
            // (setSelectionRepresentation), which already falls back to
            // the free-text range/chain parser for exactly this case.
            // `resolveSelectionQuery` (useSelections.js) is that same
            // fallback logic, lifted so this reopen/clone path uses the
            // identical resolution instead of a second, narrower copy.
            // the stored selection, a distance-based one included (useSelections.js resolveRepresentationSelection)
            const query = m.resolveRepresentationSelection(props.sele)
            // in its clip's (or transition side's) own model + structure, see molstar/useComponents.js
            const parentRef = await m.getComponentParentRef(plugin, structureRef, repname, ownerKey)
            const selectionRef = await m.createComponentFromSelection(plugin, parentRef, query, repname)
            const color = props.color?.startsWith('#') ? props.color : m.resolveColorSchemeName(props.color)
            const ref = await m.drawNewRepresentation(plugin, structureRef, style, { color, hidden }, selectionRef, repname)
            await m.setRepresentationOpacity(plugin, ref, props.opacity)
            const styleDef = globals.style.find(item => item.id === style)?.radius?.def
            if(styleDef) await m.setRepresentationRadius(plugin, ref, (props.radius * 10) / styleDef)
            if(!props.visible) m.setRepresentationVisibility(plugin, ref, false)
            // restores the "Show interactions" toggle (DynamicRepresentation.vue)
            // on project reopen/clip-clone -- see molstar/useRepresentations.js's
            // own setInteractionsVisible for why this is safe to call
            // unconditionally on the same selectionRef the representation
            // itself just attached to.
            if(props.showInteractions) await m.setInteractionsVisible(plugin, ref, true)
            // the overlay follows its owner's visibility (setRepresentationVisibility)
            if(hidden && props.showInteractions) m.setRepresentationVisibility(plugin, ref, false)
        } catch (e) {
            if(e.name === 'SelectionError') reportDrawFailure(e.message, 'representation')
            else console.warn(e.message)
        } finally {
            noteCreating(repname, false)
        }
    }

    // Phase 7g-ii follow-up: now returns the aggregate Promise of every per-item
    // `cloneRepresentation` call (itself always a Promise since 7g-i's own
    // follow-up made it `async`) instead of nothing, so a caller that needs the
    // WHOLE clip's worth of Molstar creation to finish before proceeding (`cloneClip`,
    // `useRepresentations.js`) can await it -- same "returned-but-unawaited behaves
    // like the old fire-and-forget" guarantee, so the 3 existing unawaited callers
    // (`useTransitions.js`) are unaffected.
    const cloneListOfRepresentations = (clip) => {

        // Phase 7i follow-up: each item wrapped in its own try/catch -- found by
        // the user's own manual testing of a reopened project with transitions/
        // fades: a single representation whose newProps-building code throws
        // synchronously (before cloneRepresentation's own internal try/catch,
        // Molstar branch, even gets a chance to run) used to reject the WHOLE
        // Promise.all, which redrawStage's own per-clip loop (useStructureHistory.js,
        // also Phase 7i) doesn't guard either -- aborting every clip/transition
        // still left to process, not just the one representation that actually
        // failed. Logs clearly instead of failing silently, matching this
        // migration's own established discipline elsewhere.
        return Promise.all(clip.list.map(o => {
            try {
                // (structure/stageDiff.js: the redraw from storage compares the same props)
                return cloneRepresentation(o.name, o.properties.style.id, reprDrawProps(o))
            } catch (e) {
                console.error(`cloneListOfRepresentations: failed to clone representation "${o.name}" (skipping, other representations still processed): ${e.message}`)
                return null
            }
        }))

    }

    // "Clone Clip" (`useRepresentations.js`'s `cloneClip`) and transition cloning use
    // this: resolve the SOURCE measurement's live ref via its pre-rename id, then
    // delegate to molstar/useMeasurements.js's own cloneDistance/cloneAngle for the
    // actual Loci-reconstruction work. `oldNewMap` mirrors `cloneRepresentationFromClip`'s
    // own `others` return value (structureStorage.js) -- `o.copy_of` is checked first
    // since `useRepresentations.js`'s transition-association path (`associateClipTrans`)
    // already stamps that same field on its own cloned `others` entries, so this one
    // function covers both call sites without needing two different old-id lookups.
    //
    // Returns the aggregate Promise, for the same reason cloneListOfRepresentations
    // above does.
    const cloneListOfMeasurements = (clip, oldNewMap = []) => {

        return Promise.all(clip.others.map(async o => {
            const oldId = o.copy_of ?? oldNewMap.find(item => item.new === o.id)?.old
            const m = await getMolstarModules()
            const ref = oldId && m.getMolstarRef(oldId)
            if(!ref) {
                console.warn(`No Molstar representation registered for measurement "${oldId}" yet -- skipping clone`)
                return
            }
            const props = {
                labelSize: o.properties.labelSize,
                color: o.properties.color,
                labelBackgroundColor: o.properties.labelBackgroundColor
            }
            try {
                const plugin = m.getMolstarStage()
                if(o.kind === 'dist') await m.cloneMolstarDistance(plugin, ref, props, o.id)
                else await m.cloneMolstarAngle(plugin, ref, props, o.id)
            } catch (e) {
                console.warn(e.message)
            }
        }))

    }

    // Unlike cloneListOfMeasurements, there's no LIVE source ref to clone a Loci from
    // here -- redrawStage calls this to recreate measurements from scratch (project
    // reopen, undo/redo), from nothing but the persisted atom-selector strings
    // (msr.properties.atomPair/atomTriple, e.g. "123:A.CA/0", a format inherited from
    // the NGL days). Resolves each selector to a real Loci via
    // molstar/useSelections.js's getLociForAtomSelector, then creates fresh via
    // createDistance/createAngle. Clip- and transition-owned measurements take the
    // same path (the owner is only a metadata tag) -- unlike labels
    // (cloneAllTransLabels below), which DO have a real asymmetry.
    // `copies`: the transitions' copies, whose failures are those of their clip's measurements, already reported
    const cloneAllMeasurements = (repr_msrs, { copies = false } = {}) => {

        // Phase 7i follow-up: returns the promise (was fire-and-forget) --
        // found by the user's own manual testing of undo/redo cycled in
        // quick succession: redrawStage (useStructureHistory.js) never
        // awaited this, so a SECOND undo/redo's own deleteAllRepresentations
        // could run (wiping the shared entity-ref registry and every live
        // Molstar node) while THIS call's own measurement creation was
        // still in flight -- exactly the kind of overlap that turns "works"
        // into "matched 0 atoms" nondeterministically depending on timing,
        // not a real data/query problem. Same fix shape as every other
        // creation-vs-teardown race already fixed this migration, just not
        // yet applied to this specific function.
        return getMolstarModules().then(async (m) => {
            const plugin = m.getMolstarStage()
            const structureRef = m.getCurrentStructureRef()
            for(const msr of repr_msrs) {
                try {
                    const props = {
                        labelSize: msr.properties.labelSize,
                        color: msr.properties.color,
                        labelBackgroundColor: msr.properties.labelBackgroundColor
                    }
                    if(msr.kind === 'dist') {
                        const [a, b] = msr.properties.atomPair[0]
                        const lociA = m.getLociForAtomSelector(plugin, structureRef, a)
                        const lociB = m.getLociForAtomSelector(plugin, structureRef, b)
                        await m.createMolstarDistance(plugin, lociA, lociB, { labelParams: m.translateMolstarMeasurementProps(props, 'dist') }, msr.id)
                    } else {
                        const [a, b, c] = msr.properties.atomTriple[0]
                        const lociA = m.getLociForAtomSelector(plugin, structureRef, a)
                        const lociB = m.getLociForAtomSelector(plugin, structureRef, b)
                        const lociC = m.getLociForAtomSelector(plugin, structureRef, c)
                        await m.createMolstarAngle(plugin, lociA, lociB, lociC, { labelParams: m.translateMolstarMeasurementProps(props, 'angle') }, msr.id)
                    }
                } catch (e) {
                    if(e.name !== 'SelectionError') console.error(`cloneAllMeasurements: failed to redraw measurement "${msr.id}" (skipping, others still processed): ${e.message}`)
                    else if(!copies) reportDrawFailure(e.message, 'measurement')
                }
            }
        })
    

    }

    // Phase 7i: same parser, same reason as cloneAllMeasurements above --
    // lbl.properties.selection is a persisted NGL atom-selector string, now
    // resolved via getLociForAtomSelector instead of warning and skipping.
    const cloneAllLabels = (labels) => {

        // Phase 7i follow-up: returns the promise -- see cloneAllMeasurements's
        // own comment above for why (same undo/redo race). Resolves to the names of the labels whose atoms were not
        // found (their transitions' copies are then skipped quietly: cloneAllTransLabels).
        return getMolstarModules().then(async (m) => {
            const plugin = m.getMolstarStage()
            const structureRef = m.getCurrentStructureRef()
            const failed = new Set()
            for(const lbl of labels) {
                try {
                    const loci = m.getLociForAtomSelector(plugin, structureRef, lbl.properties.selection)
                    await m.createMolstarLabel(plugin, loci, { labelParams: m.translateMolstarLabelProps(lbl.properties) }, lbl.name)
                } catch (e) {
                    if(e.name === 'SelectionError') {
                        failed.add(lbl.name)
                        reportDrawFailure(e.message, 'label')
                    } else console.error(`cloneAllLabels: failed to redraw label "${lbl.name}" (skipping, others still processed): ${e.message}`)
                }
            }
            return failed
        })
    

    }

    // A real asymmetry with cloneAllLabels above, not a copy-paste: a transition's own
    // label clone never touches lbl.properties.selection. It resolves the SOURCE
    // label's own live ref (drawn by cloneAllLabels above, which always runs first in
    // redrawStage's call order) and clones from it via cloneLabel, so it is positioned
    // off the source label's already-known point instead of being re-derived from its
    // selector a second time.
    // `failed`: the clips' labels that could not be drawn (cloneAllLabels)
    const cloneAllTransLabels = (labels, failed = new Set()) => {

        // Phase 7i follow-up: returns the promise -- see cloneAllMeasurements's
        // own comment above for why (same undo/redo race).
        return getMolstarModules().then(async (m) => {
            const plugin = m.getMolstarStage()
            for(const lbl of labels) {
                if(failed.has(lbl.copy_of)) continue
                try {
                    const sourceRef = m.getMolstarRef(lbl.copy_of)
                    if(!sourceRef) {
                        console.warn(`cloneAllTransLabels: no live Molstar label found for source "${lbl.copy_of}" -- skipping "${lbl.id}"`)
                        continue
                    }
                    const source = getLabelById(lbl.copy_of)
                    if(!source) {
                        console.warn(`cloneAllTransLabels: the source label "${lbl.copy_of}" of "${lbl.id}" is not in the project -- skipping it`)
                        continue
                    }
                    await m.cloneMolstarLabel(plugin, sourceRef, source.props, lbl.id)
                } catch (e) {
                    console.error(`cloneAllTransLabels: failed to redraw label "${lbl.id}" (skipping, others still processed):`, e)
                }
            }
        })
    

    }

    // Phase 7c-iii-c: deletes the representation's own WRAPPING selection component
    // (7c-iii-b -- every representation reachable through the real seam is attached
    // to one, keyed by its own id) rather than just the representation node itself --
    // Molstar's state-tree delete cascades to children (the same mechanism behind the
    // destructive-empty-selection bug fixed in 7c-iii-b), so deleting the parent
    // removes both in one call and leaves no orphaned, empty selection-component node
    // behind. Falls back to deleting the representation ref directly if the parent
    // can't be resolved (shouldn't happen for anything created through this seam).
    // Resolves once it is gone.
    const deleteRepresentation = (repname) => {
        return getMolstarModules().then(async (m) => {
            const plugin = m.getMolstarStage()
            const ref = m.getMolstarRef(repname)
            if(!ref) return
            // must run BEFORE deleting ref's own parent below -- it walks
            // ref's own transform.parent chain, which needs ref to still
            // resolve to a live cell (see setInteractionsVisible's own
            // comment, molstar/useRepresentations.js, for why this
            // "Show interactions" overlay is a separate sibling node that
            // doesn't get cleaned up by the representation's own cascade).
            await m.removeInteractionsRepresentation(plugin, ref)
            const parentRef = plugin.state.data.cells.get(ref)?.transform?.parent
            await m.removeRepresentation(plugin, parentRef || ref)
            m.removeMolstarRef(repname)
        })
    }

    // bulk teardown for a full stage rebuild (undo/redo, project reload): wipes
    // EVERYTHING the entity-ref registry has registered (representations, measurements
    // AND labels alike -- molstar/useEntityRefs.js is one shared registry across every
    // entity kind), so deleteAllLabels below is a no-op as a direct result, not an
    // oversight. Parent-aware deletion mirrors deleteRepresentation's reasoning
    // immediately above (delete the wrapping selection component, not just the leaf
    // node).
    const deleteAllRepresentations = () => {
        // Phase 7i follow-up: returns the promise (was fire-and-forget) now
        // that real undo/redo wiring for Molstar makes this a genuinely
        // exercised path -- redrawStage right after this needs every delete
        // to have actually committed first, the same "zoomed"-race class of
        // bug already fixed repeatedly elsewhere in this migration for
        // creation; here it's the same risk in reverse (creating the redrawn
        // representations before the old ones finished being torn down).
        return getMolstarModules().then(async (m) => {
            const plugin = m.getMolstarStage()
            for(const [id, ref] of m.getAllMolstarRefs()) {
                // one failing delete (a ref whose node is already gone) must not
                // abort the loop: everything after it would be left alive, and
                // the clearMolstarRefs() below then makes those nodes untracked
                // for good -- see useStructureHistory.js's redrawLoop comment.
                try {
                    // see deleteRepresentation's own comment just above for
                    // why this "Show interactions" cleanup has to run before
                    // ref's own parent gets deleted, and why it's needed at
                    // all here (a separate sibling node, not part of the
                    // representation's own selection/repr subtree this loop
                    // already deletes).
                    await m.removeInteractionsRepresentation(plugin, ref)
                    const parentRef = plugin.state.data.cells.get(ref)?.transform?.parent
                    await m.removeRepresentation(plugin, parentRef || ref)
                } catch (e) {
                    console.warn(`deleteAllRepresentations: could not delete "${id}" (${e.message}), continuing`)
                }
            }
            // Everything tracked is gone, so whatever is STILL under the structure or
            // in the Measurements group was leaked (created with no id pointing to it)
            // and would otherwise stay on screen, and slow every frame, until the
            // project is closed. Delete it before the redraw recreates the real ones;
            // warn so a leak is visible instead of silent.
            try {
                const swept = await m.removeUntrackedNodes(plugin, m.getCurrentStructureRef())
                if(swept) console.warn(`deleteAllRepresentations: swept ${swept} untracked node(s) left over from an earlier redraw`)
            } catch (e) {
                console.warn(`deleteAllRepresentations: sweep of untracked nodes failed (${e.message}), continuing`)
            }
            m.clearMolstarRefs()
        })
    
    }

    // no-op: labels live in the same shared Molstar registry that
    // deleteAllRepresentations already wipes. Kept so redraw callers need no change.
    const deleteAllLabels = () => {}

    // Draws the storage indexed as `next` (structure/stageDiff.js) on a stage drawn from `prev`: removes, rebuilds and
    // creates only what differs, and changes colour / opacity / radius / hidden / interactions in place (undo/redo;
    // project load, with `prev` empty). `beforeCreate` runs before anything new is drawn: new representations are
    // drawn hidden, and the timeline's sweep shows those of the clip at the cursor afterwards (undo/redo hides the
    // canvas meanwhile). Resolves to how many entities were removed, created and changed in place.
    // `prev` and `next` hold only the representations of the items in the stage's window (structure/stageWindow.js).
    const syncStage = async (prev, next, { beforeCreate } = {}) => {
        const m = await getMolstarModules()
        const plugin = m.getMolstarStage()
        const cells = plugin.state.data.cells

        // the ids with a live node; a ref whose node is gone (or of the plugin of a project closed before) is forgotten
        const live = new Set()
        for(const [id, ref] of m.getAllMolstarRefs()) {
            if(cells.has(ref)) live.add(id)
            else m.removeMolstarRef(id)
        }
        const plan = planStageUpdate(prev, next, live)

        // in place, as the controls do (useRepresentations.js); a representation that fails is rebuilt instead.
        // Hidden: only hiding is done here -- showing is the timeline's sweep, for the representations of the clip on
        // screen (it skips those hidden in storage, so they must already be hidden).
        for(const { id, changes } of plan.updateReprs) {
            const r = next.reprs.get(id)
            const ref = m.getMolstarRef(id)
            try {
                for(const key of changes) {
                    if(key === 'color') {
                        await m.setRepresentationColor(plugin, ref, r.props.color?.startsWith('#') ? r.props.color : m.resolveColorSchemeName(r.props.color))
                    } else if(key === 'opacity') {
                        await m.setRepresentationOpacity(plugin, ref, r.props.opacity)
                    } else if(key === 'radius') {
                        const styleDef = globals.style.find(item => item.id === r.style)?.radius?.def
                        if(styleDef) await m.setRepresentationRadius(plugin, ref, (r.props.radius * 10) / styleDef)
                    } else if(key === 'visible') {
                        if(!r.props.visible) m.setRepresentationVisibility(plugin, ref, false)
                    } else if(key === 'showInteractions') {
                        await m.setInteractionsVisible(plugin, ref, !!r.props.showInteractions)
                    }
                }
            } catch (e) {
                console.warn(`syncStage: could not change "${id}" in place (${e.message}), drawing it again`)
                plan.remove.push(id)
                plan.createReprs.push(id)
            }
        }

        // the selection component of a representation, the selection node of a measurement / label (the node and
        // everything under it go, see deleteRepresentation) -- never a structure
        const structureRef = m.getCurrentStructureRef()
        const entityRoot = (ref) => {
            const parentRef = cells.get(ref)?.transform?.parent
            if(!parentRef || parentRef === structureRef) return ref
            const parentTags = cells.get(parentRef)?.transform?.tags || []
            return parentTags.some(tag => tag.startsWith('biomovies-owner-')) ? ref : parentRef
        }
        for(const id of plan.remove) {
            const ref = m.getMolstarRef(id)
            if(!ref) continue
            try {
                await m.removeInteractionsRepresentation(plugin, ref)
                await m.removeRepresentation(plugin, entityRoot(ref))
            } catch (e) {
                console.warn(`syncStage: could not delete "${id}" (${e.message}), continuing`)
            }
            m.removeMolstarRef(id)
        }

        // whatever no tracked node needs (a leak), and the own chains of clips / transition sides no longer there
        try {
            const tracked = new Set(m.getAllMolstarRefs().map(([, ref]) => ref))
            const swept = await m.removeOrphanNodes(plugin, structureRef, tracked, next.owners)
            if(swept) console.warn(`syncStage: swept ${swept} untracked node(s)`)
        } catch (e) {
            console.warn(`syncStage: sweep of untracked nodes failed (${e.message}), continuing`)
        }

        const created = plan.createReprs.length + plan.createMsrs.length + plan.createLabels.length + plan.createCopies.length
        if(created && beforeCreate) beforeCreate()

        // representations: clip by clip (transition by transition), those of one in parallel, as
        // cloneListOfRepresentations did (cloneRepresentation catches its own failures)
        const byParent = new Map()
        plan.createReprs.forEach(id => {
            const r = next.reprs.get(id)
            if(!byParent.has(r.parentId)) byParent.set(r.parentId, [])
            byParent.get(r.parentId).push(r)
        })
        for(const list of byParent.values()) {
            await Promise.all(list.map(r => cloneRepresentation(r.item.name, r.style, r.props, { hidden: true })))
        }

        // the clips' measurements, then the transitions'; the clips' labels, then the transitions' copies of them
        // (cloned from the clips' labels just drawn)
        const msrs = plan.createMsrs.map(id => next.msrs.get(id))
        await cloneAllMeasurements(msrs.filter(o => !o.isTrans).map(o => o.item))
        await cloneAllMeasurements(msrs.filter(o => o.isTrans).map(o => o.item), { copies: true })
        const failedLabels = await cloneAllLabels(plan.createLabels.map(id => next.labels.get(id).item))
        await cloneAllTransLabels(plan.createCopies.map(id => next.labels.get(id).item), failedLabels)

        // kept chains of a trajectory project may have to show another frame now
        m.resyncOwnerFrames(plugin)

        return { removed: plan.remove.length, created, updated: plan.updateReprs.length }
    }

    // Moves the stage's window (structure/stageWindow.js) from the items `drawn` to `ids`: the items leaving lose their
    // representations and their own models (one state update), the items entering get theirs, drawn hidden (the
    // timeline's sweep shows those of the item at the cursor). `index`: the storage as structure/stageDiff.js indexStage
    // gives it. Only representations: labels and measurements stay on the stage. `first`: the item at the cursor, drawn
    // before those prepared ahead. Resolves to the counts.
    const moveStageWindow = async (index, drawn, ids, { first = null } = {}) => {
        const m = await getMolstarModules()
        const plugin = m.getMolstarStage()
        const cells = plugin.state.data.cells
        const live = new Set()
        for(const [id, ref] of m.getAllMolstarRefs()) {
            if(cells.has(ref)) live.add(id)
            else m.removeMolstarRef(id)
        }
        for(const name of index.reprs.keys()) if(isCreating(name)) live.add(name)
        const plan = planWindowMove(index, drawn, ids, live)

        const leaving = new Set(plan.leaving)
        for(const [name, r] of index.reprs) {
            if(!leaving.has(r.parentId)) continue
            const ref = m.getMolstarRef(name)
            if(!ref || isCreating(name)) continue
            try {
                await m.removeInteractionsRepresentation(plugin, ref)
            } catch (e) {
                console.warn(`moveStageWindow: could not remove the interactions of "${name}" (${e.message}), continuing`)
            }
            m.removeMolstarRef(name)
        }
        // the own models of every item outside the window (those leaving, and any left by an item removed meanwhile)
        try {
            await m.removeOwnerChainsExcept(plugin, ids)
        } catch (e) {
            console.warn(`moveStageWindow: could not remove the models of ${plan.leaving.join(', ')} (${e.message}), continuing`)
        }

        // item by item, the representations of one in parallel (as syncStage); one drawn meanwhile by an edit is skipped
        const byParent = new Map()
        if(first && plan.entering.includes(first)) byParent.set(first, [])
        plan.entering.forEach(id => { if(!byParent.has(id)) byParent.set(id, []) })
        plan.create.forEach(r => byParent.get(r.parentId).push(r))
        for(const list of byParent.values()) {
            await Promise.all(list
                .filter(r => !isCreating(r.name) && !m.getMolstarRef(r.name))
                .map(r => cloneRepresentation(r.name, r.style, r.props, { hidden: true })))
        }

        return { removed: plan.leaving.length, created: plan.create.length }
    }

    // the descriptions' elements (captions/captionDom.js), at their first keyframe's values until the timeline sets them
    // for its time
    const drawAllCaptions = (captions) => {
        captions.forEach(caption => {
            document.querySelector("#stage").appendChild(createCaptionElement(caption.id, caption.props))
        })
    }

    const removeAllCaptions = () => {
        const nodes = document.querySelectorAll(`.caption`)
        nodes.forEach(node => node.parentNode.removeChild(node))
    }

    return {
        cloneRepresentation,
        cloneListOfRepresentations,
        cloneListOfMeasurements,
        cloneAllMeasurements,
        cloneAllLabels,
        cloneAllTransLabels,
        deleteRepresentation,
        deleteAllRepresentations,
        deleteAllLabels,
        syncStage,
        moveStageWindow,
        drawAllCaptions,
        removeAllCaptions
    }

}