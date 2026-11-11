import { computed, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import { StructureElement, StructureProperties } from 'molstar/lib/mol-model/structure/structure'
import { Binding } from 'molstar/lib/mol-util/binding'
import { ButtonsType, ModifiersKeys } from 'molstar/lib/mol-util/input/input-observer'
import globals from '@/globals'
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import useRepresentations from '@/modules/representations/useRepresentations'
import useLegend from '@/modules/viewport/useLegend'
import useCameraActions from '@/modules/molstar/useCameraActions'
import { pickOf, addMeasurementToClip, addLabelToClip } from '@/modules/molstar/labelsAndMeasurements'
import { residueLabelText } from '@/modules/molstar/residueLabel'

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

// The labels and measurements made here (the defaults, the stored atom, the copies in the clip's transitions) are
// molstar/labelsAndMeasurements.js's, shared with the Labels and Measurements windows and the editor's commands.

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
    const { currentRepresentationName } = useRepresentations()
    const { setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { updateLegend } = useLegend()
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

    // Each pick is an atom (pickOf: remapped to the shared structure, labelsAndMeasurements.js toSharedStructure);
    // the measurement is made when the last one is picked, in the clip under the cursor or selected
    const addMeasurement = async (what, picks) => {
        const repr = currReprName.value
        let made
        try {
            made = await addMeasurementToClip(repr, picks)
        } catch (e) {
            reportFailure(what, e)
            return
        }
        setSaved(false)
        pushToHistory('stage', made.kind === 'dist' ? { item_type: 'dist', action: 'add', item_name: made.id, clip: repr } : { item_type: 'angle', action: 'add', item_name: made.id })
    }

    const getDistance = async (plugin, loci) => {
        if(!currReprName.value) return
        atomPair.push(pickOf(loci))
        if(atomPair.length < 2) return
        const picks = atomPair
        atomPair = []
        await addMeasurement('distance', picks)
    }

    const getAngle = async (plugin, loci) => {
        if(!currReprName.value) return
        atomTriple.push(pickOf(loci))
        if(atomTriple.length < 3) return
        const picks = atomTriple
        atomTriple = []
        await addMeasurement('angle', picks)
    }

    const addNewLabel = async (plugin, loci) => {
        const repr = currReprName.value
        if(!repr) return
        let id
        try {
            const pick = pickOf(loci)
            const text = residueLabelText(pick.loci)
            id = await addLabelToClip(repr, pick, text ? { text } : {})
        } catch (e) {
            reportFailure('label', e)
            return
        }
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
    // keyframe via saveOrientation (useCameraActions.js), closing the gap this
    // function's own comment used to defer to "Phase 7f".
    const selectAtom = (plugin, loci) => {
        if(!flags.selectingAtom) return
        plugin.managers.camera.focusLoci(loci, { durationMs: 500 })
        setTimeout(() => {
            // see useCamera.js's restoreFullClipping: the focus leaves a tiny camera radius behind
            restoreFullClipping(plugin)
            setFlagStatus('selectingAtom', false)
            // one undo step (it used to push two, the same); none in exploration mode (timeline/exploration.js), where
            // the camera is not saved
            saveOrientation(plugin, 'center')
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
