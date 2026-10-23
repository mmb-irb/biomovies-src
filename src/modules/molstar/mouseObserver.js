import { computed, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { Loci } from 'molstar/lib/mol-model/loci'
import { StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure/structure'
import { Binding } from 'molstar/lib/mol-util/binding'
import { ButtonsType, ModifiersKeys } from 'molstar/lib/mol-util/input/input-observer'
import globals from '@/globals'
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
import vector3Utils from '@/modules/utils/vector3'
import useRepresentations from '@/modules/representations/useRepresentations'
import useMeasurements, { translateMeasurementProps, translateLabelProps } from '@/modules/molstar/useMeasurements'
import useEntityRefs from '@/modules/molstar/useEntityRefs'
import useLegend from '@/modules/viewport/useLegend'
import useCameraActions from '@/modules/molstar/useCameraActions'
import useStage from '@/modules/molstar/useStage'
import { getCurrentStructureRef } from '@/modules/molstar/useComponents'
import { isExploring } from '@/modules/timeline/exploration'

// Phase 7e-iii: real click-modifier creation wiring, the Molstar-side counterpart
// of ngl/mouseObserver.js. Only ever imported by MolstarViewport.vue, which is
// itself only ever loaded behind the dev-only backend flag (defineAsyncComponent in
// Main.vue) -- unlike useMeasurementEditor.js/LabelsList.vue (mounted regardless of
// backend), there is no lazy-loading concern here, so this imports the real
// `molstar` package and representations/useRepresentations.js statically, same as
// MolstarViewport.vue's own existing imports already do.

const B = ButtonsType.Flag
const M = ModifiersKeys.create

// Confirmed (not assumed) by reading Molstar's own DefaultFocusLociBindings
// (mol-plugin/behavior/dynamic/representation.js) and ModifiersKeys.areEqual's exact
// full-equality check (mol-util/input/input-observer.js): clickFocus/clickFocusAdd/
// clickFocusExtend each require alt:false, so an alt-qualified click can never match
// any of them regardless of what other modifier rides along with it -- alt is free
// in every combination, not only alone. Declared via Molstar's own Binding/Trigger/
// Binding.match utilities (the same ones FocusLoci itself uses to match its own
// bindings) rather than ad hoc e.modifiers?.alt checks, so button identity (left vs
// right) is matched the same principled way, and each binding gets a free
// description string. See the molstar-migration plan, Phase 7e's own scoping
// section for the full "why alt, why this exact mapping" reasoning.
//
// Mirrors NGL's own three chords (Viewport.vue): plain-left (distance/center-on-atom
// override) -> alt+left (plain-left is reserved by Molstar's clickFocus); right+ctrl
// (angle) -> alt+right (ctrl is reserved by clickFocusAdd); left+alt (label) ->
// alt+shift+left (plain alt+left is now claimed by distance above).
const DISTANCE_BINDING = Binding([Binding.Trigger(B.Primary, M({ alt: true }))], 'pick-distance-or-center', 'Alt + Left click')
const ANGLE_BINDING = Binding([Binding.Trigger(B.Secondary, M({ alt: true }))], 'pick-angle', 'Alt + Right click')
const LABEL_BINDING = Binding([Binding.Trigger(B.Primary, M({ alt: true, shift: true }))], 'pick-label', 'Alt + Shift + Left click')
// CenterAtom.vue's own spec ("leave this button as the only way to center"):
// now that useStage.js's own createStage excludes Molstar's native
// Camera.FocusLoci/Representation.FocusLoci behaviors from the plugin spec
// entirely, plain left-click is free again -- used here to match NGL's own
// convention for this exact gesture (ngl/mouseObserver.js's own
// 'clickPick+left', also plain, also mutually exclusive with distance-picking
// via the same flags.selectingAtom toggle). Distance-picking itself stays on
// DISTANCE_BINDING (alt+left) unchanged -- this is CenterAtom-mode-only,
// checked before it in bindClickPicking below.
const PLAIN_CLICK_BINDING = Binding([Binding.Trigger(B.Primary, M())], 'center-on-atom', 'Left click')

// Sizes confirmed by the user's own manual testing against a real Molstar-rendered
// measurement/label (Phase 7e-iii follow-up) -- the original 5/5/20 defaults (a
// straight carry-over of NGL's own values, never itself visually verified against
// Molstar's differently-scaled text geometry) rendered distances/angles too large
// and labels too small.
const DEFAULT_DISTANCE_PROPS = { labelSize: 2, color: '#000000', labelBackgroundColor: '#000000', labelBorderColor: '#000000' }
const DEFAULT_ANGLE_PROPS = { labelSize: 2, color: '#5e826b', labelBackgroundColor: '#5e826b', labelBorderColor: '#5e826b' }
// `size` retuned again, 50 -> 100 (LabelsList.vue's own max raised 80 -> 200 to
// match) -- confirmed by the user's own manual testing that the earlier 50
// default looked small once scaleByRadius:false (translateLabelProps,
// useMeasurements.js) stopped amplifying it by the picked atom's own bounding-
// sphere radius; the ratio itself (LABEL_SIZE_SCALE) is unchanged, only this
// NGL-facing input value.
const DEFAULT_LABEL_PROPS = { text: 'LABEL', background: '#7d7d7d', size: 100, opaque: true, color: '#ffffff' }

// Phase 7e-iii: reconstructs the same NGL-shaped `properties` object
// src/modules/structure/useMeasurements.js's own createDistance/createAngle would
// have produced -- structureStorage.js compatibility only, so getMeasurements()'s
// accessor (reused unchanged for the Molstar backend, see 7e-i) keeps working when
// listing a Molstar-created measurement. Nothing on the Molstar rendering side ever
// reads this shape back (Molstar resolves everything through
// molstar/useEntityRefs.js's ref map instead, not by re-parsing stored props).
// `sele`/`atomPair`/`atomTriple` entries are NOT real NGL selection syntax here --
// they're a compact `resnum:chain.atom/model` string built from the picked Loci
// directly (compactLociLabel below), a real, deliberate format divergence in
// persisted data, the same posture Phase 7d's own `distSelection` gap already
// accepted (not fixed because real save/load under the Molstar backend isn't
// wired at all yet).
const buildDistanceProperties = (id, sele, props) => ({
    name: id,
    atomPair: [ [ sele[0], sele[1] ] ],
    labelSize: props.labelSize,
    labelColor: 0xffffff,
    color: props.color,
    labelBorder: true,
    labelBorderColor: props.labelBorderColor,
    labelBorderWidth: .3,
    labelBackground: true,
    labelBackgroundColor: props.labelBackgroundColor,
    labelBackgroundMargin: 2,
    labelBackgroundOpacity: .5,
    labelUnit: 'angstrom',
    labelAttachment: 'middle-right',
    linewidth: 10
})

const buildAngleProperties = (id, sele, props) => ({
    name: id,
    atomTriple: [ [ sele[0], sele[1], sele[2] ] ],
    labelSize: props.labelSize,
    labelColor: 0xffffff,
    color: props.color,
    labelBorder: true,
    labelBorderColor: props.labelBorderColor,
    labelBorderWidth: .3,
    labelBackground: true,
    labelBackgroundColor: props.labelBackgroundColor,
    labelBackgroundMargin: 2,
    labelBackgroundOpacity: .5,
    labelAttachment: 'middle-right',
    arcVisible: true,
    linewidth: 10
})

// Phase 7e-iii follow-up: replaces an earlier draft that used Molstar's own
// lociLabel() (mol-theme/label.js) for the storage `sele` display string --
// confirmed via the user's own manual testing that lociLabel's output is far more
// verbose than intended (built for a general-purpose UI label, not a compact atom
// address: e.g. includes residue/chain English names and needed v-html to render
// its embedded formatting at all). Replaced with the exact same compact
// `resnum:chain.atomname/model` convention NGL's own mouseObserver.js already uses
// for this (ngl/mouseObserver.js's `` `${resnum}:${chain}.${atomname}/${model}` ``)
// -- StructureProperties.residue/chain/atom's `auth_*` accessors read the PDB
// file's own ("author") ids, the same convention NGL's own pickingProxy.atom
// fields already read, confirmed via mol-model/structure/structure/properties.js.
//
// A real off-by-one bug in that first draft, found by the user's own round-trip
// testing (save under Molstar, reopen under NGL -- a label landed in the wrong
// position, and distances didn't reload at all): this string isn't purely
// display for labels -- NGL's own component.getCenterUntransformed(selection)
// (useLabels.js) genuinely re-parses it as a real NGL selection string when a
// project reloads, and NGL's own "distance"/"angle" representations similarly
// re-resolve atomPair/atomTriple entries as selections when reconstructed from
// persisted data. StructureProperties.unit.model_num reads the raw, 1-based
// PDB/mmCIF model number (matching the field's own mmCIF-derived name), but
// NGL's own `/model` selection suffix is 0-based -- confirmed by finding NGL's
// own mmCIF-import code subtracting 1 from that same raw attribute before ever
// building a selection string with it (`sele += '/' + (parseInt(getNamedItem(a,
// 'model')) - 1)`, node_modules/ngl/dist/ngl.esm.js). Molstar's own raw model_num
// was being used unconverted, silently pointing every selection at "model 1" --
// nonexistent for any single-model file, since model 0 is the only one that
// exists -- which is exactly the kind of selection NGL's own atom lookup fails
// to resolve at all (explaining the missing distances) or falls back oddly for
// (the mispositioned label).
const compactLociLabel = (loci) => {
    const loc = StructureElement.Loci.getFirstLocation(loci)
    if(!loc) return ''
    const resno = StructureProperties.residue.auth_seq_id(loc)
    const chain = StructureProperties.chain.auth_asym_id(loc)
    const atomName = StructureProperties.atom.auth_atom_id(loc)
    // always model 0: the structure is one model, and for a trajectory `model_num` is the frame the atom was picked on,
    // which made the selector match nothing on any other frame (useSelections.js createAtomSelectorQuery)
    return `${resno}:${chain}.${atomName}/0`
}

// Tools.vue's own Tooltips button: mirrors NGL's own drawLegend (ngl/
// mouseObserver.js) field-for-field, reading the same properties off a Loci's
// first location instead of an NGL pickingProxy.atom. Simplified NGL's own
// isProtein()/isNucleic() gate down to "found in the aminoacids dict, or
// not" -- that dict IS the whitelist of recognized amino/nucleic residue
// codes, so membership already implies the same thing that gate exists to
// check, without needing a separate Molstar-side polymer-type API.
const legendInfoForLoci = (loci) => {
    const loc = StructureElement.Loci.getFirstLocation(loci)
    if(!loc) return null
    const resname = StructureProperties.residue.auth_comp_id(loc)
    const aminoacid = globals.aminoacids[resname.toLowerCase()]
    const residueName = aminoacid ? `${resname} (<span class="lowercase-legend">${aminoacid.name}</span>)` : resname
    return {
        model: StructureProperties.unit.model_num(loc) - 1,
        chainname: StructureProperties.chain.auth_asym_id(loc) || 'unnamed',
        resname: residueName,
        resno: StructureProperties.residue.auth_seq_id(loc),
        atomname: StructureProperties.atom.auth_atom_id(loc)
    }
}

export default function mouseObserver() {

    const { flags, setFlagStatus } = useFlags()
    const { currentRepresentationName, setRepresentationsVisibility, setLabelsVisibility } = useRepresentations()
    const { setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { updateLegend } = useLegend()
    const { addNewDistance, checkTransAndInsertDist, addStorageLabel, checkTransAndInsertLbl, nextEntityId } = structureStorage()
    const { calculateDistance, calculateAngle } = vector3Utils()
    const { createDistance, createAngle, createLabel, cloneDistance, cloneAngle, cloneLabel } = useMeasurements()
    const { getRef } = useEntityRefs()
    const { saveOrientation, restoreFullClipping } = useCameraActions()

    const currReprName = computed(() => currentRepresentationName.value)

    let atomPair = []
    let atomTriple = []
    // atoms picked for a distance or an angle not finished yet are dropped when the clip they would go to changes (the
    // selected keyframe's, or the one under the resting cursor): they would end up joined to atoms of another clip
    watch(currReprName, () => {
        atomPair = []
        atomTriple = []
    })

    // Loci.getCenter (mol-model/loci.js) gives a single-atom Loci's own position as
    // a Vec3 -- confirmed safe under useStage.js's own `granularity: 'element'`
    // setting (Phase 7c-ii-a), which is what makes a click resolve to exactly one
    // atom rather than a whole residue.
    // Picked atoms belong to the structure of the clip whose representation was clicked (each clip has its own model +
    // structure, molstar/useComponents.js); measurements and labels live on the SHARED structure (Molstar's measurement
    // manager ties them to the structure of their loci, and the redraw paths build them there), so the loci is remapped
    // to it -- same atom, same indices. Done again right before creating the measurement (the *Everywhere functions
    // below): the shared structure is a new object after every frame change, and a distance/angle takes several
    // clicks -- an atom picked before a frame update finished pointed to a structure no longer in the state tree, and
    // Molstar's manager (which looks the structure's node up) returned nothing: "Failed to create distance measurement".
    const toSharedStructure = (loci) => {
        const plugin = useStage().getStage()
        const shared = plugin?.state?.data?.cells?.get(getCurrentStructureRef())?.obj?.data
        if(!shared || loci.structure === shared) return loci
        try {
            const remapped = StructureElement.Loci.remap(loci, shared)
            return StructureElement.Loci.isEmpty(remapped) ? loci : remapped
        } catch (e) {
            return loci
        }
    }
    // a measurement/label that could not be created: say so instead of an uncaught promise (the clicks are reset, the
    // user can pick the atoms again)
    const toast = useToast()
    const reportFailure = (what, e) => {
        console.error(`Could not create the ${what}: ${e.message}`)
        toast.add({
            severity: 'warn',
            summary: `${what.charAt(0).toUpperCase()}${what.slice(1)} not created`,
            detail: `The ${what} could not be created (${e.message}). Please pick the atoms again.`,
            group: 'bc',
            life: 8000
        })
    }

    const pickInfo = (raw) => {
        const loci = toSharedStructure(raw)
        return { loci, label: compactLociLabel(loci), center: Loci.getCenter(loci) }
    }
    const vec3ToXyz = (v) => ({ x: v[0], y: v[1], z: v[2] })

    // Phase 7g-iii follow-up: found by the user's own manual testing -- a
    // measurement/label added to a clip that already has an associated
    // transition never showed up in that transition at all under the Molstar
    // backend, unlike NGL (ngl/mouseObserver.js's own createDistanceEverywhere
    // already draws `trans.in`/`trans.out` too). `checkTransAndInsertDist`'s
    // return value used to be discarded entirely here -- real storage
    // bookkeeping (a clone entry with the right id/copy_of) happened, but
    // nothing ever created a matching live Molstar node for it. Fixed by
    // reusing 7g-ii's own cloneDistance -- this measurement's own just-registered
    // ref IS a real, live source node at this point, exactly what cloneDistance
    // expects.
    const createDistanceEverywhere = async (plugin, repr, a, b, dist) => {
        const id = `id_${nextEntityId()}`
        const props = buildDistanceProperties(id, [a.label, b.label], DEFAULT_DISTANCE_PROPS)
        await createDistance(plugin, toSharedStructure(a.loci), toSharedStructure(b.loci), { labelParams: translateMeasurementProps(DEFAULT_DISTANCE_PROPS, 'dist') }, id)
        addNewDistance(repr, id, props, 'dist', dist)
        const trans = checkTransAndInsertDist(repr, props, 'dist')
        const ref = getRef(id)
        if(ref) {
            for(const target of [trans.in, trans.out].filter(Boolean)) {
                await cloneDistance(plugin, ref, DEFAULT_DISTANCE_PROPS, target.representation)
            }
        }
        return id
    }

    const getDistance = async (plugin, loci) => {
        const repr = currReprName.value
        if(!repr) return
        atomPair.push(pickInfo(loci))
        if(atomPair.length < 2) return
        const [a, b] = atomPair
        atomPair = []
        const dist = calculateDistance(vec3ToXyz(a.center), vec3ToXyz(b.center))
        let id
        try {
            id = await createDistanceEverywhere(plugin, repr, a, b, dist)
        } catch (e) {
            reportFailure('distance', e)
            return
        }
        // the copies in the clip's transitions are drawn visible: only the clip on the stage keeps its measurements shown
        setRepresentationsVisibility(repr, true)
        setSaved(false)
        pushToHistory('stage', { item_type: 'dist', action: 'add', item_name: id, clip: repr })
    }

    // Phase 7g-iii follow-up: same fix, same reason, as createDistanceEverywhere
    // above.
    const createAngleEverywhere = async (plugin, repr, a, b, c, angle) => {
        const id = `id_${nextEntityId()}`
        const props = buildAngleProperties(id, [a.label, b.label, c.label], DEFAULT_ANGLE_PROPS)
        await createAngle(plugin, toSharedStructure(a.loci), toSharedStructure(b.loci), toSharedStructure(c.loci), { labelParams: translateMeasurementProps(DEFAULT_ANGLE_PROPS, 'angle') }, id)
        addNewDistance(repr, id, props, 'angle', angle)
        const trans = checkTransAndInsertDist(repr, props, 'angle')
        const ref = getRef(id)
        if(ref) {
            for(const target of [trans.in, trans.out].filter(Boolean)) {
                await cloneAngle(plugin, ref, DEFAULT_ANGLE_PROPS, target.representation)
            }
        }
        return id
    }

    const getAngle = async (plugin, loci) => {
        const repr = currReprName.value
        if(!repr) return
        atomTriple.push(pickInfo(loci))
        if(atomTriple.length < 3) return
        const [a, b, c] = atomTriple
        atomTriple = []
        const angle = calculateAngle(vec3ToXyz(a.center), vec3ToXyz(b.center), vec3ToXyz(c.center))
        let id
        try {
            id = await createAngleEverywhere(plugin, repr, a, b, c, angle)
        } catch (e) {
            reportFailure('angle', e)
            return
        }
        setRepresentationsVisibility(repr, true)
        setSaved(false)
        pushToHistory('stage', { item_type: 'angle', action: 'add', item_name: id })
    }

    // Phase 7g-iii follow-up: same fix, same reason, as createDistanceEverywhere
    // above.
    const createLabelEverywhere = async (plugin, repr, info) => {
        const id = `id_${nextEntityId()}`
        await createLabel(plugin, toSharedStructure(info.loci), { labelParams: translateLabelProps(DEFAULT_LABEL_PROPS) }, id)
        addStorageLabel({ name: id, repr, selection: info.label, props: { ...DEFAULT_LABEL_PROPS } })
        const trans = checkTransAndInsertLbl(repr, { name: id, props: DEFAULT_LABEL_PROPS })
        const ref = getRef(id)
        if(ref) {
            for(const target of [trans.in, trans.out].filter(Boolean)) {
                await cloneLabel(plugin, ref, DEFAULT_LABEL_PROPS, target.representation)
            }
        }
        return id
    }

    const addNewLabel = async (plugin, loci) => {
        const repr = currReprName.value
        if(!repr) return
        let id
        try {
            id = await createLabelEverywhere(plugin, repr, pickInfo(loci))
        } catch (e) {
            reportFailure('label', e)
            return
        }
        // the copies in the clip's transitions are drawn visible: only the clip on the stage keeps its labels shown
        setLabelsVisibility(repr, true)
        setSaved(false)
        pushToHistory('stage', { item_type: 'label', action: 'add', item_name: id })
    }

    // saveOrientation/centerView/spinCamera/translateCamera now live in
    // useCameraActions.js -- see its own file-level comment for why (a real
    // crash found by the user's own manual testing: Center.vue/KFActions.vue
    // need to reach these via a lazy dynamic import, and this module's own
    // factory transitively calls PrimeVue's useToast(), which throws when
    // re-invoked outside an active component instance).

    // Mirrors NGL's own selectAtom (mouseObserver.js) -- animates the camera onto
    // the picked atom via Molstar's own camera-focus manager (the direct equivalent
    // of NGL's component.autoView), then resets the selectingAtom toggle
    // (CenterAtom.vue). Now also saves the resulting orientation into the current
    // keyframe via saveOrientation above, closing the gap this function's own
    // comment used to defer to "Phase 7f" -- mirrors NGL's own selectAtom, which
    // calls saveOrientation AND separately pushes its own 'center' history entry
    // right after.
    const selectAtom = (plugin, loci) => {
        if(!flags.selectingAtom) return
        plugin.managers.camera.focusLoci(loci, { durationMs: 500 })
        setTimeout(() => {
            // see useCamera.js's restoreFullClipping: the focus leaves a tiny camera radius behind
            restoreFullClipping(plugin)
            setFlagStatus('selectingAtom', false)
            // exploration mode (timeline/exploration.js): the camera is not saved
            if(isExploring()) return
            saveOrientation(plugin)
            setSaved(false)
            pushToHistory('stage', { item_type: 'center', action: 'modify' })
        }, 500)
    }

    // Phase 7f: mirrors ngl/mouseObserver.js's own checkMouseSignals's
    // dragged/scrolled/doubleClicked wiring (each of which calls saveOrientation
    // on every discrete interaction).
    //
    // The first draft subscribed to plugin.canvas3d.didDraw instead (fires on
    // every completed render, camera-move or not), reasoning it would catch
    // every gesture uniformly with no need to enumerate Molstar's own gesture
    // set. That reasoning was wrong, confirmed by two real bugs the user found
    // via manual testing: didDraw fires on ANY render, not just direct camera
    // manipulation -- including 7f-ii's own programmatic setCameraSnapshot calls
    // during timeline scrubbing/playback, AND any unrelated re-render at all
    // (representation/label/color edits, etc). Debounced-saving on that signal
    // meant scrubbing the timeline (or even just resizing a clip, which moves
    // the cursor and re-triggers 7f-ii's own per-tick orientation-apply) could
    // silently overwrite whichever keyframe happened to be selected with
    // whatever transient camera pose the timeline was showing at that instant --
    // and, far worse, ANY edit at all that caused a re-render pushed a spurious
    // 'orientation'-type entry onto structureHistory.js's own full-state-snapshot
    // undo stack moments later, corrupting undo/redo for everything (clips,
    // representations, labels, distances), not just orientation.
    //
    // Fixed by subscribing to plugin.canvas3d.input's own raw drag/wheel streams
    // instead (confirmed real via mol-util/input/input-observer.d.ts --
    // `readonly drag: Observable<DragInput>`, `readonly wheel:
    // Observable<WheelInput>`) -- genuine user-gesture-only signals that never
    // fire for a programmatic setCameraSnapshot call or an unrelated
    // representation/label edit, only for an actual mouse drag or scroll-wheel
    // on the viewport itself. No dedicated double-click-to-recenter event exists
    // to mirror NGL's own doubleClicked signal, but Molstar has no equivalent
    // recenter-via-dblclick gesture of its own either, so there is nothing to
    // wire for that one. Still debounced by the same globals.timeOutHistory
    // constant already used for this codebase's own "wait for the user to
    // stop" debouncing elsewhere, and saveOrientation's own getKeyframe() guard
    // still no-ops when nothing is selected.
    let orientationSaveTimer
    const scheduleOrientationSave = (plugin) => {
        clearTimeout(orientationSaveTimer)
        orientationSaveTimer = setTimeout(() => saveOrientation(plugin), globals.timeOutHistory)
    }

    const bindOrientationSaving = (plugin) => {
        const scheduleSave = () => scheduleOrientationSave(plugin)
        const dragSub = plugin.canvas3d.input.drag.subscribe(scheduleSave)
        const wheelSub = plugin.canvas3d.input.wheel.subscribe(scheduleSave)
        return {
            unsubscribe: () => {
                dragSub.unsubscribe()
                wheelSub.unsubscribe()
            }
        }
    }

    // Real click-modifier dispatch, replacing the Phase 4 debug harness's own
    // alt-only buffering in MolstarViewport.vue. `button` (singular -- confirmed by
    // reading FocusLoci's own subscription, which matches on `button` not `buttons`)
    // identifies which physical button triggered this specific click (confirmed via
    // mol-util/input/input-observer.js's getButton -- DOM event.button 0/2 map to
    // Primary/Secondary respectively, preserved verbatim from the real mouse event
    // through to this stream, not synthesized). Each binding is mutually exclusive
    // by construction (ModifiersKeys.areEqual requires an exact match, so e.g. the
    // label chord's extra `shift:true` can never also satisfy the distance chord),
    // so match order doesn't matter.
    const bindClickPicking = (plugin) => {
        return plugin.behaviors.interaction.click.subscribe(({ current, button, modifiers }) => {
            // Requires a genuine single-atom pick ('element-loci'), not just "not
            // empty" -- a real crash found by the user's own manual testing showed
            // 'empty-loci' was too narrow a check. Representations with no
            // per-atom pickable geometry (confirmed for 'line', which only has
            // clickable bond segments, not atom spheres) resolve an imprecise
            // click to a 'bond-loci' instead -- a different shape (`.bonds`, no
            // `.elements`) that crashed compactLociLabel's own
            // StructureElement.Loci.getFirstLocation downstream. Mirrors NGL's own
            // discipline exactly (getDistance/getAngle/addNewLabel/selectAtom all
            // guard on `pickingProxy.atom`, silently no-op-ing on a bond/nothing
            // pick) rather than trying to make every downstream consumer separately
            // robust against every possible Loci kind.
            if(!current || current.loci?.kind !== 'element-loci') {
                if(current?.loci?.kind && current.loci.kind !== 'empty-loci') {
                    console.warn(`Clicked a ${current.loci.kind}, not a single atom -- click more precisely on an atom to use this gesture`)
                }
                return
            }
            // CenterAtom mode, checked first -- see PLAIN_CLICK_BINDING's own
            // comment for why this is a plain click, not alt-qualified like
            // the three bindings below, and why checking it here (rather than
            // folding it into DISTANCE_BINDING's own branch, as it used to be
            // when plain-left was still reserved) is correct now.
            if(flags.selectingAtom && Binding.match(PLAIN_CLICK_BINDING, button, modifiers)) {
                selectAtom(plugin, current.loci)
                return
            }
            if(Binding.match(DISTANCE_BINDING, button, modifiers)) {
                getDistance(plugin, current.loci)
            } else if(Binding.match(ANGLE_BINDING, button, modifiers)) {
                getAngle(plugin, current.loci)
            } else if(Binding.match(LABEL_BINDING, button, modifiers)) {
                addNewLabel(plugin, current.loci)
            }
        })
    }

    // Tools.vue's own Tooltips button: mirrors NGL's own drawLegend
    // (ngl/mouseObserver.js, wired via checkMouseSignals's own
    // stage.signals.hovered.add) -- populates the same shared Legend overlay
    // (viewport/useLegend.js) this app already uses under NGL, just fed from
    // Molstar's own hover stream instead. Gated on flags.legendEnabled the
    // same way drawLegend gates itself, rather than unsubscribing/
    // resubscribing this binding on every Tooltips.vue toggle.
    const bindHoverLegend = (plugin) => {
        return plugin.behaviors.interaction.hover.subscribe(({ current }) => {
            if(!flags.legendEnabled) return
            if(!current || current.loci?.kind !== 'element-loci') return
            const info = legendInfoForLoci(current.loci)
            if(info) updateLegend(info)
        })
    }

    return {
        bindClickPicking,
        bindOrientationSaving,
        bindHoverLegend,
        getDistance,
        getAngle,
        addNewLabel,
        selectAtom
    }

}
