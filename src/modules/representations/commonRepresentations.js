import { computed } from 'vue'
import globals from '@/globals'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import useMeasurements from '@/modules/structure/useMeasurements'
import useLabels from '@/modules/structure/useLabels'
import commonUtils from '@/modules/utils/common'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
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
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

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

    const { drawNewRepresentation } = drawRepresentation()
    const { currentComponentName } = useComponents()
    const { getMeasurements, getLabelById } = structureStorage()
    const { createDistance, createAngle } = useMeasurements()
    const { createLabel, createLabelInTransition } = useLabels()
    const { hex2rgba } = commonUtils()
    const { getRef, removeRef, clearRefs } = useEntityRefs()
    const { useMolstarBackend } = useDevBackendFlag()

    const currCompName = computed(() => currentComponentName.value)

    // change name to cloneStageRepresentation????
    // Phase 7c-iii-c: `props.sele` is whatever biomovies selection string the source
    // representation had (a keyword id, or 'custom'-derived text) -- reused via
    // getKeywordSelection the same way setSelectionRepresentation already does, so an
    // unmapped/custom selection warns and aborts the clone rather than silently
    // attaching to the whole structure (would be a surprising, silent behavior change
    // from what was actually being cloned). `props.opacity` is already 0-1 (matches
    // Molstar's `alpha` directly, no rescaling needed); `props.radius` is already on
    // NGL's own /10 scale (this function's own `props` shape, shared with NGL's path
    // below) -- re-derives the pre-/10 raw value (`* 10`) to feed the same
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
    const cloneRepresentation = async (stage, repname, style, props) => {
        if(useMolstarBackend.value) {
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
                const query = m.resolveSelectionQuery(props.sele)
                const selectionRef = await m.createComponentFromSelection(plugin, structureRef, query, repname)
                const color = props.color?.startsWith('#') ? props.color : m.resolveColorSchemeName(props.color)
                const ref = await m.drawNewRepresentation(plugin, structureRef, style, { color }, selectionRef, repname)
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
            } catch (e) {
                console.warn(e.message)
            }
            return
        }

        //console.log(currentRepresentationName.value)

        // get current component
        const comp = stage.getComponentsByName(currCompName.value).list[0]
        // create new representation
        drawNewRepresentation(comp, style, repname, props, props.visible)

    }

    // Phase 7g-ii follow-up: now returns the aggregate Promise of every per-item
    // `cloneRepresentation` call (itself always a Promise since 7g-i's own
    // follow-up made it `async`) instead of nothing, so a caller that needs the
    // WHOLE clip's worth of Molstar creation to finish before proceeding (`cloneClip`,
    // `useRepresentations.js`) can await it -- same "returned-but-unawaited behaves
    // like the old fire-and-forget" guarantee, so the 3 existing unawaited callers
    // (`useTransitions.js`) are unaffected.
    const cloneListOfRepresentations = (clip, stage) => {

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
                let sele = ''
                if(o.properties.selection.id === 'custom') {
                    sele = (o.properties.distBased) ? o.properties.distSelection : o.properties.selectionText
                } else {
                    sele = o.properties.selection.id
                }

                var newProps = {
                    //sele: (o.properties.selection.id === 'custom') ? o.properties.selectionText : o.properties.selection.id,
                    sele: sele,
                    radius: o.properties.radius / 10,
                    opacity: o.properties.opacity,
                    visible: o.visible,
                    color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
                    showInteractions: o.properties.showInteractions,
                }
                return cloneRepresentation(stage, o.name, o.properties.style.id, newProps)
            } catch (e) {
                console.error(`cloneListOfRepresentations: failed to clone representation "${o.name}" (skipping, other representations still processed): ${e.message}`)
                return null
            }
        }))

    }

    // Phase 7g-ii: was 100% NGL-only (no Molstar branch at all) -- "Clone Clip"
    // (`useRepresentations.js`'s `cloneClip`) silently dropped every distance/angle
    // under the Molstar backend instead of crashing (unlike the sibling label-clone
    // gap fixed alongside this), since nothing here ever threw. Same shape as
    // `cloneRepresentation`'s own Molstar branch: resolve the SOURCE measurement's
    // live ref via its pre-rename id, then delegate to molstar/useMeasurements.js's
    // own cloneDistance/cloneAngle (7g-ii, same file) for the actual Loci-
    // reconstruction work. `oldNewMap` mirrors `cloneRepresentationFromClip`'s own
    // `others` return value (structureStorage.js, 7g-ii) -- `o.copy_of` is checked
    // first since `useRepresentations.js`'s transition-association path
    // (`associateClipTrans`) already stamps that same field on its own cloned
    // `others` entries, so this one Molstar branch covers both call sites without
    // needing two different old-id lookups.
    //
    // Returns the aggregate Promise (Promise.all over a mix of Promises and plain
    // synchronous NGL-branch return values, which Promise.all resolves immediately)
    // for the exact same reason cloneListOfRepresentations above now does.
    const cloneListOfMeasurements = (clip, stage, typed, oldNewMap = []) => {

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        return Promise.all(clip.others.map(async o => {
            if(useMolstarBackend.value) {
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
                return
            }

            if(o.kind === 'dist') {
                // console.log("It's a distance")
                var ap = getMeasurements('distances', typed).filter(item => item.id === o.id)[0]
                createDistance(ap, currComp)
            } else {
                // console.log("It's an angle")
                var at = getMeasurements('angles', typed).filter(item => item.id === o.id)[0]
                createAngle(at, currComp)
            }
        }))

    }

    // Phase 7i: unlike cloneListOfMeasurements's own Molstar branch (7g-ii),
    // there's no LIVE source ref to clone a Loci from here -- redrawStage calls
    // this to recreate measurements from scratch (project reopen, undo/redo),
    // from nothing but persisted NGL atom-selector strings
    // (msr.properties.atomPair/atomTriple, e.g. "123:A.CA/0"). Resolves each
    // selector to a real Loci via molstar/useSelections.js's own
    // getLociForAtomSelector (new this pass, closing the parser gap every
    // earlier phase deferred), then creates fresh via createDistance/createAngle
    // -- the exact same two-step NGL's own branch below already does in spirit
    // (re-derive fresh geometry from the persisted selector, not cloning
    // anything), just through Molstar's own API. `type` doesn't change which
    // code path runs (confirmed by reading NGL's own branch below -- clip- and
    // transition-owned measurements are both createDistance/createAngle calls
    // off the same atomPair/atomTriple selectors, `type` is only ever a
    // metadata tag on the NGL side too) -- unlike labels (cloneAllTransLabels
    // below), which DO have a real asymmetry.
    const cloneAllMeasurements = (repr_msrs, stage, type) => {

        if(useMolstarBackend.value) {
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
                        console.error(`cloneAllMeasurements: failed to redraw measurement "${msr.id}" (skipping, others still processed): ${e.message}`)
                    }
                }
            })
        }

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        repr_msrs.forEach(msr => {
            if(msr.kind === 'dist') {
                var ap = {
                    id: msr.id,
                    repr: msr.parentId,
                    sele: [ msr.properties.atomPair[0][0], msr.properties.atomPair[0][1] ],
                    dist: msr.dist,
                    color: msr.properties.color,
                    type: type,
                    size: msr.properties.labelSize
                }
                createDistance(ap, currComp)
            } else {
                var at = {
                    id: msr.id,
                    repr: msr.parentId,
                    sele: [ msr.properties.atomTriple[0][0], msr.properties.atomTriple[0][1], msr.properties.atomTriple[0][2] ],
                    angle: msr.angle,
                    color: msr.properties.color,
                    type: type,
                    size: msr.properties.labelSize
                }
                createAngle(at, currComp)
            }
        })
    }

    // Phase 7i: same parser, same reason as cloneAllMeasurements above --
    // lbl.properties.selection is a persisted NGL atom-selector string, now
    // resolved via getLociForAtomSelector instead of warning and skipping.
    const cloneAllLabels = (labels, stage) => {

        if(useMolstarBackend.value) {
            // Phase 7i follow-up: returns the promise -- see cloneAllMeasurements's
            // own comment above for why (same undo/redo race).
            return getMolstarModules().then(async (m) => {
                const plugin = m.getMolstarStage()
                const structureRef = m.getCurrentStructureRef()
                for(const lbl of labels) {
                    try {
                        const loci = m.getLociForAtomSelector(plugin, structureRef, lbl.properties.selection)
                        await m.createMolstarLabel(plugin, loci, { labelParams: m.translateMolstarLabelProps(lbl.properties) }, lbl.name)
                    } catch (e) {
                        console.error(`cloneAllLabels: failed to redraw label "${lbl.name}" (skipping, others still processed): ${e.message}`)
                    }
                }
            })
        }

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        labels.forEach(lbl => {
            var prps = {
                text: lbl.properties.text,
                background: lbl.properties.background,
                size: lbl.properties.size,
                opaque: lbl.properties.opaque,
                color: lbl.properties.color
            }
            createLabel(lbl.properties.selection, currComp, lbl.parentId, lbl.name, prps)
        })
    }

    // Phase 7i: a real asymmetry with cloneAllLabels above, not a copy-paste --
    // createLabelInTransition (structure/useLabels.js, NGL branch below) never
    // touches lbl.properties.selection at all; it reads the ORIGINAL label's
    // own already-resolved 3D position directly (getRef(label.name)?.position)
    // and copies THAT, exactly mirroring NGL's own semantics here: a
    // transition's own label clone is positioned off the source label's
    // already-known point, not re-derived from its selector a second time.
    // Molstar branch mirrors that: resolves the SOURCE label's own live ref
    // (drawn by cloneAllLabels above, which always runs first in redrawStage's
    // own call order) and clones from it via 7g-ii's own cloneLabel -- same
    // "clone from an already-live node" trick used everywhere else in this
    // migration, no atom-selector parsing needed here at all.
    const cloneAllTransLabels = (labels, stage) => {

        if(useMolstarBackend.value) {
            // Phase 7i follow-up: returns the promise -- see cloneAllMeasurements's
            // own comment above for why (same undo/redo race).
            return getMolstarModules().then(async (m) => {
                const plugin = m.getMolstarStage()
                for(const lbl of labels) {
                    try {
                        const sourceRef = m.getMolstarRef(lbl.copy_of)
                        if(!sourceRef) {
                            console.warn(`cloneAllTransLabels: no live Molstar label found for source "${lbl.copy_of}" -- skipping "${lbl.id}"`)
                            continue
                        }
                        await m.cloneMolstarLabel(plugin, sourceRef, getLabelById(lbl.copy_of).props, lbl.id)
                    } catch (e) {
                        console.error(`cloneAllTransLabels: failed to redraw label "${lbl.id}" (skipping, others still processed): ${e.message}`)
                    }
                }
            })
        }

        const currComp = stage.getComponentsByName(currCompName.value).list[0]

        labels.forEach(lbl => {
            var tp = lbl.initial ? 'out' : 'in'
            createLabelInTransition(lbl.id, getLabelById(lbl.copy_of), currComp, tp, lbl.parentId)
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
    const deleteRepresentation = (stage, repname) => {
        if(useMolstarBackend.value) {
            getMolstarModules().then(async (m) => {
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
            return
        }
        const item = getRef(repname)
        if(!item) return
        item.dispose()
        removeRef(repname)
    }

    // bulk teardown for a full stage rebuild (undo/redo, project reload) -- disposes
    // every live representation (molecular reps and distance/angle measurements alike,
    // since NGL treats both as `Component.reprList` entries) via NGL's own
    // `removeAllRepresentations`, then wipes the whole ref map so the redraw that
    // follows starts from empty instead of re-registering over stale entries
    //
    // Phase 7i: Molstar branch wipes EVERYTHING this seam has ever registered
    // (representations, measurements, AND labels alike -- molstar/useEntityRefs.js
    // is one shared registry across every entity kind, unlike NGL's own separate
    // reprList/annotations split) rather than just representations+measurements --
    // deleteAllLabels's own Molstar branch below is a no-op as a direct result, not
    // an oversight. Parent-aware deletion mirrors deleteRepresentation's own
    // established reasoning immediately above (delete the wrapping selection
    // component, not just the leaf node).
    const deleteAllRepresentations = (stage) => {
        if(useMolstarBackend.value) {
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
        const currComp = stage.getComponentsByName(currCompName.value).list[0]
        currComp.removeAllRepresentations()
        clearRefs()
    }

    const deleteAllLabels = (stage) => {
        // Phase 7i: already fully handled by deleteAllRepresentations's own
        // Molstar branch above (one shared registry, wiped there) -- see its
        // own comment.
        if(useMolstarBackend.value) return
        stage.eachComponent( ( component ) => {
            component.eachAnnotation( (annotation) => {
                component.removeAnnotation(annotation)
            })
        })
    }

    const drawAllCaptions = (captions) => {
        captions.forEach(caption => {
            const elm = document.createElement("div")
            elm.setAttribute('id', caption.id)
            elm.classList.add('caption', `caption-${caption.props.position}`);
            elm.innerText = caption.props.text
            elm.style.color = caption.props.color
            var opacity = caption.props.opaque ? 0.6 : 0
            elm.style.backgroundColor = hex2rgba(caption.props.background, opacity)
            elm.style.fontSize = `${caption.props.size}px`
            elm.style.fontFamily = caption.props.font
            elm.style.padding = '15px'

            document.querySelector("#stage").appendChild(elm)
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
        drawAllCaptions,
        removeAllCaptions
    }

}