<template>
<div class="grid block-repr mt-1">
    <div class="col-5">
        <div class="p-inputgroup">
            <!--<InputText type="text" v-model="settings.name" placeholder="Representation name" class="text-selection p-inputtext-sm" />
            <Button icon="fa-solid fa-check" class="p-button-sm switch-sel" @click="changeName"/>-->
            <InputText type="text" v-model="modelName" placeholder="Representation name" class="text-selection p-inputtext-sm" />
        </div>
    </div>
    <div class="col-7 repr-menu">
        <div>
            <Button :icon="visible ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash'" class="*p-button-rounded *p-button-outlined repr-button" @click="toggleVisibility" v-tooltip.bottom="visible ? visibility[0] : visibility[1]" />
            <Button icon="fa-solid fa-clone" class="*p-button-rounded *p-button-outlined repr-button" :disabled="!visible" @click="cloneCurrentRepresentation" v-tooltip.bottom="tclone" />
            <Button icon="fa-solid fa-bullseye" class="*p-button-rounded *p-button-outlined repr-button" :disabled="!visible" @click="centerInRepresentation" v-tooltip.bottom="tcenter" />
            <Button icon="fa-solid fa-trash-can" class="*p-button-rounded *p-button-outlined repr-button danger" @click="removeRepresentation" :disabled="!canRemove" v-tooltip.bottom="tremove" />
        </div>
        <div>
            <Button :icon="show ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" class="*p-button-rounded *p-button-outlined collapse-button" @click="show = !show" :disabled="!visible" v-tooltip.bottom="show ? tshow[0] : tshow[1]" />
        </div>
    </div>
    <div class="grid mt-1" v-if="show">
        <div class="col-12">
            <label class="label-repr pb-1">Selection&nbsp;<a class="dynres-link" v-if="customSelection" href="https://nglviewer.org/ngl/api/manual/usage/selection-language.html" target="_blank" v-tooltip.bottom="tselection[1]"><i class="fa-regular fa-circle-question"></i></a><i v-else v-tooltip.bottom="tselection[0]" class="fa-regular fa-circle-question"></i></label>
            <Dropdown 
            v-if="!customSelection"
            v-model="modelSelection" 
            :options="listSelection" 
            optionLabel="name"
            @change="selectSelection"
            inputClass="p-inputtext-sm"
            >
                <template #option="slotProps">
                    <div :class="slotProps.option.id === 'custom' ? 'custom-dropdown' : ''">
                        <i v-if="slotProps.option.id === 'custom'" class="fa-solid fa-pen-to-square"></i>
                        {{slotProps.option.name}}
                    </div>
                </template>
            </Dropdown>
            <div v-else class="cust-sel">
                <div class="p-inputgroup">
                    <Button icon="fa-regular fa-rectangle-list" class="switch-sel *p-button-secondary" @click="switchSelection" v-tooltip.bottom="ssel" />
                    <InputText type="text" v-model="modelCustomSelection" placeholder="Custom selection" class="text-selection p-inputtext-sm" />
                    <Button :icon="distBased ? 'fa-solid fa-circle' : 'fa-regular fa-circle-dot'" :class="`p-button-sm switch-sel ${distBased ? 'sm-bullet' : 'big-bullet'}`" @click="toggleDistSelection" v-tooltip.left="distBased ? dsel[1] : dsel[0]"/>
                </div>
            </div>
        </div>

        <!-- only for distance-based selection -->
        <div class="col-4" v-if="distBased && customSelection"><label class="label-repr">Whole residues&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="modelResidues ? twhole[1]: twhole[0]"></i></label></div>
        <div class="col-4" v-if="distBased && customSelection"><label class="label-repr">Distance&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tdistance"></i></label></div>
        <div class="col-4 slider-value" v-if="distBased && customSelection">{{ distance }}Å</div>
        <div class="col-4" v-if="distBased && customSelection" style="text-align:left">
            <InputSwitch v-model="modelResidues" style="margin-top: -1rem;" />
        </div>
        <div class="col-8" v-if="distBased && customSelection">
            <Slider v-model="distance" class="opacity-slider" :min="0" :max="50" :step="1" />
        </div>
        <!-- only for distance-based selection -->

        <div class="col-6"><label class="label-repr">Opacity&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="topacity"></i></label></div>
        <div class="col-6 slider-value">{{ opacity }}</div>
        <div class="col-12">
            <Slider v-model="opacity" class="opacity-slider" :min="0" :max="100" :step="1" />
        </div>
        <div class="col-6 pt-1">
            <label class="label-repr pb-1">Mol. Representation&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tmolrepr"></i></label>
            <Dropdown
            v-model="modelStyle" 
            :options="listStyle" 
            optionLabel="name"
            inputClass="p-inputtext-sm"
            />
        </div>
        <div class="col-6 pt-1">
            <label class="label-repr pb-1">Color&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tcolor"></i></label>

            <div style="display:flex;">
            <Dropdown 
            v-model="modelColor" 
            :options="listColor" 
            optionLabel="name"
            @change="selectColor"
            inputClass="p-inputtext-sm"
            />
            <div class="p-col-fixed" v-if="colorUniform" style="margin-left:.3rem;">
                <ColorPicker v-model="color"  />
            </div>
            </div>
        </div>
        <div class="col-6 pt-1" v-if="hasRadius"><label class="label-repr pb-1">Radius&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tradius"></i></label></div>
        <div class="col-6 slider-value" v-if="hasRadius">{{ radius }}</div>
        <div class="col-12" v-if="hasRadius">
            <Slider v-model="radius" class="opacity-slider" :min="min_radius" :max="max_radius" :step="1" />
        </div>
        <div class="grid block-trj mt-1" v-if="useMolstarBackend">
            <div class="col-12">
                <label class="label-repr">Show interactions&nbsp;<i class="fa-regular fa-circle-question" v-tooltip.bottom="tinteractions"></i></label>
            </div>
            <div class="col-12" style="text-align:left">
                <InputSwitch v-model="showInteractions" />
            </div>
        </div>
    </div>
</div>
</template>

<script>
import { reactive, computed, watch, onUpdated, onMounted, toRefs } from 'vue'
import globals from '@/globals'
import mouseObserver from '@/modules/ngl/mouseObserver'
import useComponents from '@/modules/ngl/useComponents'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useRepresentations from '@/modules/representations/useRepresentations'
import useStage from '@/modules/ngl/useStage'
import commonUtils from '@/modules/utils/common'
import commonRepresentations from '@/modules/representations/commonRepresentations'
import structureHistory from '@/modules/structure/structureHistory'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

// Phase 7c-i-a's own established backend-resolution seam, mirrored from
// Center.vue's own lazy loader: this component is always mounted regardless
// of backend, so it can't statically import the real `molstar` package.
// `useCameraActions` specifically, not `molstar/mouseObserver.js` -- that
// module's own factory transitively calls PrimeVue's useToast(), which
// throws when invoked from a lazy .then() callback instead of a real
// component's synchronous setup() (see useCameraActions.js's own file-level
// comment for the exact crash this avoids).
let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useCameraActions')
        ]).then(([stageMod, entityRefsMod, cameraActionsMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            getMolstarRef: entityRefsMod.default().getRef,
            centerOnRepresentation: cameraActionsMod.default().centerOnRepresentation
        }))
    }
    return molstarModulesPromise
}

export default {
    props: ["item", "parentName"],
    setup(props) {

        const { saveOrientation } = mouseObserver()
        const { currentComponentName/*, currentComponent*/ } = useComponents()
        const { 
            /*representations, */
            removeRepresentationFromList, 
            updateRepresentationList, 
            cloneRepresentationFromList,
            updateRepresentationListProp,
            getClipRepresentations,
            checkTransAndInsertToRepr,
            checkTransAndDelFromRepr,
            checkTransAndModifyRepr,
            checkTransAndModifyReprProp,
            getClipGroupStyle,
            checkIfTimerInClip
        } = structureStorage()
        const { setSaved, timeline, getProperty } = structureSettings()
        const { 
            currentRepresentationName,
            setSelectionRepresentation,
            setOpacityRepresentation,
            setInteractionsRepresentation,
            setRadiusRepresentation,
            setColorRepresentation,
            //cloneRepresentation,
            setMolecularRepresentation,
            setVisibilityRepresentation,
            //deleteRepresentation
        } = useRepresentations()
        const { getStage, distanceBasedSelection } = useStage()
        const { hex2rgba } = commonUtils()
        const { cloneRepresentation, deleteRepresentation } = commonRepresentations()
        const { pushToHistory } = structureHistory()
        const { useMolstarBackend } = useDevBackendFlag()

        const stage = getStage()

        const tooltips = reactive({
            visibility: ['Hide', 'Show'],
            tshow: ['Collapse', 'Expand'],
            tclone: 'Clone representation',
            tcenter: 'Center in this representation',
            tremove: 'Remove representation',
            tselection: ['Predefined structure selection', 'Custom structure selection. Click to visit NGL viewer selection language help'],
            ssel: 'Go back to standard selection',
            dsel: ['Distance-based selection: gets the atoms that are within a certain distance of the selection', 'Common selection: gets the atoms indicated in the selection'],
            twhole: ['Enable to select the whole residue for all the selected atoms', 'Disable to elect only the selected atoms'],
            tdistance: 'Distance from selection in Ångströms',
            topacity: 'Percentage of opacity for\nthe current representation',
            tmolrepr: 'Appearance of\nthe representation',
            tcolor: 'Color scheme for\nthe representation',
            tradius: 'Radius of the\nmolecular representation',
            tinteractions: 'Show non-covalent interactions (hydrogen bonds, ionic,\nhydrophobic, pi-stacking, halogen bonds, metal coordination)\nfor this selection, always as ball+stick regardless of\nthe representation\'s own style'
        })

        // settings of this representation 
        let settings = computed(() => props.item)
        //let canRemove = computed(() => representations.filter(item => item.id === props.parentName)[0].list.length > 1)
        const canRemove = computed(() => getClipRepresentations(props.parentName).length > 1)
        const currReprName = computed(() => currentRepresentationName.value)
        const currCompName = computed(() => currentComponentName.value)
        let timeOutDR

        // change block style according to current clip color
        onMounted(() => {
            //console.log(props.parentName)
            const clipStyle = getClipGroupStyle(props.parentName)
            //document.querySelectorAll(".block-repr").forEach(item => item.style.background = hex2rgba(clipStyle.color, .2))
            document.querySelectorAll(".block-repr").forEach(item => item.style.borderColor = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = hex2rgba(clipStyle.color, .3)
                item.style.borderColor = hex2rgba(clipStyle.color, .3)
            })*/
        })

        onUpdated(() => {
            const clipStyle = getClipGroupStyle(props.parentName)
            //document.querySelectorAll(".block-repr").forEach(item => item.style.background = hex2rgba(clipStyle.color, .2))
            document.querySelectorAll(".block-repr").forEach(item => item.style.borderColor = hex2rgba(clipStyle.color, 1))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = hex2rgba(clipStyle.color, .3)
                item.style.borderColor = hex2rgba(clipStyle.color, .3)
            })*/
        })

        /* REPRESENTATION MENU */

        // controls if representation is collapsed or not
        const show = computed({
            get: () => settings.value.show,
            set: val => updateRepresentationList(props.parentName, settings.value.id, 'show', val)
        })

        // controls if representation is visible or not
        const visible = computed({
            get: () => settings.value.visible,
            set: val => {
                updateRepresentationList(props.parentName, settings.value.id, 'visible', val)
                setVisibilityRepresentation(stage, settings.value.id, val)
                // check if associated transition
                const trans = checkTransAndModifyRepr(props.parentName, settings.value.id, 'visible', val)
                if(trans.in) setVisibilityRepresentation(stage, trans.in, val)
                if(trans.out) setVisibilityRepresentation(stage, trans.out, val)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('representations', { item_type: 'visibility', action: 'modify' })
            }
        })
        const toggleVisibility = () => {
            visible.value = !visible.value
            if(!visible.value) {
                show.value = false
            }
        }

        const cloneCurrentRepresentation = async () => {
            var o = cloneRepresentationFromList(props.parentName, settings.value.id)
            //console.log(o.props)

            let sele = ''
            if(o.props.selection.id === 'custom') {
                sele = (o.props.distBased) ? o.props.distSelection : o.props.selectionText
            } else {
                sele = o.props.selection.id
            }

            const newProps = {
                //sele: (o.props.selection.id === 'custom') ? o.props.selectionText : o.props.selection.id,
                sele: sele,
                radius: o.props.radius / 10,
                opacity: o.props.opacity,
                visible: true,
                color: (o.props.colorScheme.id === 'uniform') ? o.props.color : o.props.colorScheme.id,
                showInteractions: o.props.showInteractions,
            }
            const draws = [cloneRepresentation(stage, o.name, o.props.style.id, newProps)]

            // check if associated transition: the data side adds the copy to it, and the
            // live copy has to be drawn too, through the same backend-aware
            // cloneRepresentation as the clone itself (the NGL-only
            // drawTransitionRepresentations this used to call drew nothing under Molstar,
            // and under NGL drew it with the default style instead of the cloned one).
            // Created hidden: the timeline's visibility sweep shows it while the playhead
            // is inside the transition.
            const trans = checkTransAndInsertToRepr(currReprName.value, o.name, o.props)
            for(const side of [trans.in, trans.out]) {
                if(side) draws.push(cloneRepresentation(stage, side.representation, o.props.style.id, { ...newProps, visible: false }))
            }
            await Promise.all(draws)

            // set saved to false & update history
            setSaved(false)
            pushToHistory('representations', { item_type: 'clone', action: 'add' })

            //console.log(style, repname, props)
        }

        const centerInRepresentation = () => {
            // Real bug found by the user's own manual testing: this always
            // called straight into `ngl/useStage.js`'s own `getStage()`
            // (this component's own `stage`, resolved at the top of setup()),
            // which under the Molstar backend always resolves to the
            // infinitely-chainable NGL no-op stage -- silently doing nothing
            // instead of centering, no error, no visible sign anything was
            // wrong. See useCameraActions.js's own centerOnRepresentation for
            // the actual Molstar implementation.
            if(useMolstarBackend.value) {
                getMolstarModules().then((m) => {
                    const plugin = m.getMolstarStage()
                    const ref = m.getMolstarRef(settings.value.id)
                    if(!ref) return
                    m.centerOnRepresentation(plugin, ref)
                })
                return
            }

            let sele
            if(modelSelection.value.id !== 'custom') sele = modelSelection.value.id
            else {
                if(modelCustomSelection.value !== '') {
                    if(distBased.value) sele = getDistBasedSel()
                    else sele = modelCustomSelection.value
                } else {
                    sele = '*'
                }
            }

            var comp = stage.getComponentsByName(currCompName.value).list[0]
            comp.autoView(sele, 500)

            setTimeout(() => saveOrientation(stage.viewerControls.getOrientation()), 600)

            // set saved to false & update history
            setSaved(false)
            pushToHistory('representations', { item_type: 'center', action: 'modify' })
        }

        const removeRepresentation = () => {
            console.log(`removing ${settings.value.id}`)
            removeRepresentationFromList(props.parentName, settings.value.id)
            deleteRepresentation(stage, settings.value.id)

            // check if associated transition (DIFFERENT FUNCTION!!!)
            const trans = checkTransAndDelFromRepr(currReprName.value, settings.value.id)
            // remove from NGL component
            if(trans.in) deleteRepresentation(stage, trans.in)
            if(trans.out) deleteRepresentation(stage, trans.out)

            // set saved to false & update history
            setSaved(false)
            pushToHistory('representations', { item_type: 'remove', action: 'remove' })
        }

        /* NAME */ 

        const modelName = computed({
            get: () => settings.value.name,
            set: val => {
                updateRepresentationList(props.parentName, settings.value.id, 'name', val)

                // set saved to false & update history
                clearTimeout(timeOutDR)
                timeOutDR = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'name', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        /*const changeName = () => {
            //console.log(settings.value.name)
            updateRepresentationList(props.parentName, settings.value.id, 'name', settings.value.name)
        }*/
        
        /* SELECTION */

        // wehther or not custom is selected
        const customSelection = computed({
            get: () => settings.value.properties.selection.id === 'custom',
            set: val => {
                /*if(val) {
                    if(distBased.value) 
                }*/
            }
        })
        // value of selection dropdown
        const modelSelection = computed({
            get: () => settings.value.properties.selection,
            set: val => {
                updateRepresentationListProp(props.parentName, settings.value.id, 'selection', val)
                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'selection', val)
                if(trans.in) setSelectionRepresentation(stage, trans.in, val.id)
                if(trans.out) setSelectionRepresentation(stage, trans.out, val.id)

                if(val.id !== 'custom') {
                    // set saved to false & update history
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'selection', action: 'modify' })
                }
            }
        })
        // list of all possible selections
        // Phase 7c-iii-b: the 14 keyword ids with a confirmed Molstar mapping are
        // useSelections.js's own KEYWORD_TO_QUERY keys -- duplicated here rather than
        // imported for the same eager-Molstar-bundle reason UNMAPPED_MOLSTAR_STYLES
        // is duplicated above (keep in sync by hand). 'custom' is deliberately kept,
        // unlike those 16 keywords and the unmapped style/color options -- per the
        // user's own instruction, since NGL's selection grammar is plausibly
        // translatable to MolQL later (an open real-work gap, not a structural
        // absence like the removed style/color options), the entry point should stay
        // visible even though it silently no-ops under the Molstar backend today
        // (setSelectionRepresentation's try/catch already covers that gracefully).
        const MAPPED_MOLSTAR_SELECTIONS = ['*', 'custom', 'backbone', 'sidechain', 'sidechainAttached', 'protein', 'nucleic', 'water', 'ion', 'ligand', 'sugar', 'polymer', 'helix', 'sheet', 'ring']
        const listSelection = computed(() => useMolstarBackend.value
            ? globals.selection.filter(item => MAPPED_MOLSTAR_SELECTIONS.includes(item.id))
            : globals.selection)
        // custom selection string
        /*const selection = computed({
            get: () => {
                console.log(settings.value.properties.selection.id )
                if(settings.value.properties.selection.id === 'custom'){
                    return settings.value.properties.selectionText
                } else return ''
            },
            set: val => {
                console.log(val)
                updateRepresentationListProp(props.parentName, settings.value.id, 'selectionText', val)
                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'selectionText', val)
                if(trans.in) setSelectionRepresentation(stage, trans.in, val)
                if(trans.out) setSelectionRepresentation(stage, trans.out, val)
            }
        })*/
        const selection = computed(() => {
            if(settings.value.properties.selection.id === 'custom'){
                return settings.value.properties.selectionText
            } else return ''
        })
        // not working yet, make it computed!!
        let lastSel = settings.value.properties.selection.id

        const selectSelection = (e) => {
            if(e.value.id === 'custom') {
                console.log(settings.value.properties)
                if(modelCustomSelection.value !== '') {
                    if(distBased.value) {
                        const sele = getDistBasedSel()
                        setSelectionRepresentation(stage, settings.value.id, sele).then(refreshInteractionsIfShown)
                    } else setSelectionRepresentation(stage, settings.value.id, modelCustomSelection.value).then(refreshInteractionsIfShown)
                }
                //customSelection.value = true
            } else {
                lastSel = e.value.id

                // update representation selection
                setSelectionRepresentation(stage, settings.value.id, modelSelection.value.id).then(refreshInteractionsIfShown)

            }
        }

        const switchSelection = () => {
            lastSel = lastSel === 'custom' ? '*' : lastSel
            //customSelection.value = false
            // back to last selection before custom
            modelSelection.value = globals.selection.filter(item => item.id === lastSel)[0]

            //console.log(modelSelection.value, modelSelection.value.id)

            setSelectionRepresentation(stage, settings.value.id, modelSelection.value.id).then(refreshInteractionsIfShown)
            updateRepresentationListProp(props.parentName, settings.value.id, 'selection', modelSelection.value)
            // check if associated transition
            const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'selection', modelSelection.value)
            if(trans.in) setSelectionRepresentation(stage, trans.in, modelSelection.value.id)
            if(trans.out) setSelectionRepresentation(stage, trans.out, modelSelection.value.id)

        }

        // Phase 7d: NGL's own path computes the pocket eagerly (against the live
        // NGL atom set) and returns it as an NGL-syntax selection *string*, which
        // then flows into setSelectionRepresentation like any other selection.
        // Molstar has no equivalent "selection string" to hand back the same way --
        // the pocket has to be computed as a live MolQL query against the Molstar
        // structure, which setSelectionRepresentation's own Molstar branch is what
        // actually has plugin/structure access to do. So this returns a plain
        // descriptor object instead when the Molstar backend is active, and
        // setSelectionRepresentation resolves `base` (the same range+chain custom
        // text either backend already accepts) and builds the real query itself.
        const getDistBasedSel = () => {
            if(useMolstarBackend.value) {
                return { distBased: true, base: modelCustomSelection.value, distance: distance.value, wholeRes: modelResidues.value }
            }
            var comp = stage.getComponentsByName(currCompName.value).list[0]
            const dAtomSet = distanceBasedSelection(comp, modelCustomSelection.value, distance.value, modelResidues.value)
            const dsele = dAtomSet.toSeleString()
            return dsele
        }

        const modelCustomSelection = computed({
            get: () => selection.value,
            set: val => {

                //console.log('typing custom!!', globals.selection.filter(item => item.id === 'custom')[0])
                updateRepresentationListProp(props.parentName, settings.value.id, 'selectionText', val)

                let trans
                if(distBased.value) {
                    const sele = getDistBasedSel()

                    updateRepresentationListProp(props.parentName, settings.value.id, 'distSelection', sele)
                    setSelectionRepresentation(stage, settings.value.id, sele).then(refreshInteractionsIfShown)

                    // check if associated transition
                    trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distSelection', sele)
                    if(trans.in) setSelectionRepresentation(stage, trans.in, sele)
                    if(trans.out) setSelectionRepresentation(stage, trans.out, sele)

                } else {

                    setSelectionRepresentation(stage, settings.value.id, val).then(refreshInteractionsIfShown)

                    // check if associated transition
                    trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'selectionText', val)
                    if(trans.in) setSelectionRepresentation(stage, trans.in, val)
                    if(trans.out) setSelectionRepresentation(stage, trans.out, val)
                }

                // set saved to false & update history
                clearTimeout(timeOutDR)
                timeOutDR = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'selection', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        const distBased = computed(() => settings.value.properties.distBased )
        const toggleDistSelection = () => {

            updateRepresentationListProp(props.parentName, settings.value.id, 'distBased', !distBased.value)

            if(modelCustomSelection.value !== '' && distBased.value) {
                const sele = getDistBasedSel()

                updateRepresentationListProp(props.parentName, settings.value.id, 'distSelection', sele)
                setSelectionRepresentation(stage, settings.value.id, sele).then(refreshInteractionsIfShown)

                // check if associated transition
                checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distBased', distBased.value)
                checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distSelection', sele)
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'selectionText', modelCustomSelection.value)
                if(trans.in) setSelectionRepresentation(stage, trans.in, sele)
                if(trans.out) setSelectionRepresentation(stage, trans.out, sele)
            }

            if(modelCustomSelection.value !== '' && !distBased.value) {
                updateRepresentationListProp(props.parentName, settings.value.id, 'selectionText', modelCustomSelection.value)
                setSelectionRepresentation(stage, settings.value.id, modelCustomSelection.value).then(refreshInteractionsIfShown)

                // check if associated transition
                checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distBased', distBased.value)
                checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distSelection', '')
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'selectionText', modelCustomSelection.value)
                if(trans.in) setSelectionRepresentation(stage, trans.in, modelCustomSelection.value)
                if(trans.out) setSelectionRepresentation(stage, trans.out, modelCustomSelection.value)
            }

            // set saved to false & update history
            setSaved(false)
            pushToHistory('representations', { item_type: 'distBased', action: 'modify' })
            
        }

        const distance = computed({
            get: () => settings.value.properties.distance,
            set: val => {

                updateRepresentationListProp(props.parentName, settings.value.id, 'distance', val)

                if(modelCustomSelection.value !== '') {
                    const sele = getDistBasedSel()
                    
                    updateRepresentationListProp(props.parentName, settings.value.id, 'distSelection', sele)
                    setSelectionRepresentation(stage, settings.value.id, sele).then(refreshInteractionsIfShown)

                    // check if associated transition
                    checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distance', val)
                    const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distSelection', sele)
                    if(trans.in) setSelectionRepresentation(stage, trans.in, sele)
                    if(trans.out) setSelectionRepresentation(stage, trans.out, sele)
                }

                // set saved to false & update history
                clearTimeout(timeOutDR)
                timeOutDR = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'distance', action: 'modify' })
                }, globals.timeOutHistory)

            }
        })

        const modelResidues = computed({
            get: () => settings.value.properties.wholeRes,
            set: val => {

                updateRepresentationListProp(props.parentName, settings.value.id, 'wholeRes', val)

                if(modelCustomSelection.value !== '') {
                    const sele = getDistBasedSel()
                    updateRepresentationListProp(props.parentName, settings.value.id, 'distSelection', sele)
                    setSelectionRepresentation(stage, settings.value.id, sele).then(refreshInteractionsIfShown)

                    // check if associated transition
                    checkTransAndModifyReprProp(props.parentName, settings.value.id, 'wholeRes', val)
                    const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'distSelection', sele)
                    if(trans.in) setSelectionRepresentation(stage, trans.in, sele)
                    if(trans.out) setSelectionRepresentation(stage, trans.out, sele)

                    // set saved to false & update history
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'residues', action: 'modify' })

                }

            }
        })

        /* STYLE */

        const modelStyle = computed({
            get: () => settings.value.properties.style,
            set: val => {
                updateRepresentationListProp(props.parentName, settings.value.id, 'style', val)
                // get defalt radius for the current molecular representation
                var newR = globals.style.filter(item => item.id === val.id)[0].radius ? globals.style.filter(item => item.id === val.id)[0].radius.def : null
                let sele
                if(modelSelection.value.id === 'custom') {
                    sele = (distBased.value) ? getDistBasedSel() : selection.value
                } else {
                    sele = modelSelection.value.id
                }
                const propsCurrRepr = {
                    //sele: (modelSelection.value.id === 'custom') ? selection.value : modelSelection.value.id,
                    sele: sele,
                    radius: newR / 10,
                    opacity: opacity.value / 100,
                    visible: visible.value,
                    color: (modelColor.value.id === 'uniform') ? color.value : modelColor.value.id,
                }

                // check if current clip and timer fit
                const newReprVisibility = checkIfTimerInClip(getProperty('currentKeyframe'), timeline.object.getTime())
                //console.log(newReprVisibility)

                setMolecularRepresentation(stage, settings.value.id, val.id, propsCurrRepr, newReprVisibility)
                // update radius with default for new molecular representation
                updateRepresentationListProp(props.parentName, settings.value.id, 'radius', newR)

                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'style', val)
                if(trans.in) {
                    setMolecularRepresentation(stage, trans.in, val.id, propsCurrRepr, newReprVisibility)
                    updateRepresentationListProp(props.parentName, settings.value.id, 'radius', newR)
                }
                if(trans.out) {
                    setMolecularRepresentation(stage, trans.out, val.id, propsCurrRepr, newReprVisibility)
                    updateRepresentationListProp(props.parentName, settings.value.id, 'radius', newR)
                }

                // set saved to false & update history
                setSaved(false)
                pushToHistory('representations', { item_type: 'style', action: 'modify' })
            }
        })
        // Phase 7c-iii-a: the 6 style ids with a confirmed Molstar mapping are
        // drawRepresentation.js's own MOLSTAR_TYPE_BY_REPR keys -- not imported here
        // and duplicated instead, since that module (like every other molstar/*
        // module) transitively pulls in the real `molstar` package, and this
        // component is always mounted (see representations/useRepresentations.js's
        // own lazy-import comment for why that matters). Keep in sync with
        // MOLSTAR_TYPE_BY_REPR by hand if either list changes. Filters the same way
        // listColor filters 'random' -- confirmed by the user's own manual testing
        // that selecting any of these throws (resolveMolstarType has no mapping for
        // them, see Phase 2's own findings).
        const UNMAPPED_MOLSTAR_STYLES = ['hyperball', 'licorice', 'ribbon', 'rope', 'trace', 'tube', 'base']
        const listStyle = computed(() => useMolstarBackend.value
            ? globals.style.filter(item => !UNMAPPED_MOLSTAR_STYLES.includes(item.id))
            : globals.style)

        // DOING NOTHING
        /*const selectStyle = (e) => {
            //console.log(props.parentName, settings.value.id, 'style', e.value.id)
            //updateRepresentationListProp(props.parentName, settings.value.id, 'style', e.value)
        }*/

        /* COLOR */

        const modelColor = computed({
            get: () => settings.value.properties.colorScheme,
            set: val => {
                updateRepresentationListProp(props.parentName, settings.value.id, 'colorScheme', val)
                setColorRepresentation(stage, settings.value.id, val.id, color.value)
                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'colorScheme', val)
                if(trans.in) setColorRepresentation(stage, trans.in, val.id, color.value)
                if(trans.out) setColorRepresentation(stage, trans.out, val.id, color.value)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('representations', { item_type: 'color', action: 'modify' })
            }
        })
        // Phase 7c-iii-a: 'random' has no confirmed Molstar color-theme equivalent
        // (see molstar/useRepresentations.js's own COLOR_SCHEME_BY_ID) -- filtered out
        // of the selectable options while the Molstar backend is active, rather than
        // letting the user pick something that would just throw when applied. NGL
        // keeps the full list unaffected (this only reacts to the same dev-only flag
        // Main.vue's own viewport swap already reads).
        const listColor = computed(() => useMolstarBackend.value
            ? globals.colorScheme.filter(item => item.id !== 'random')
            : globals.colorScheme)
        const colorUniform = computed(() => settings.value.properties.colorScheme.id === 'uniform')
        const color = computed({
            get: () => settings.value.properties.color,
            set: val => {
                //console.log(settings.value.properties.colorScheme)
                let col = val
                if (!col.startsWith('#') && col.length < 7) col = '#' + val
                updateRepresentationListProp(props.parentName, settings.value.id, 'color', col)
                setColorRepresentation(stage, settings.value.id, 'uniform', col)
                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'color', col)
                if(trans.in) setColorRepresentation(stage, trans.in, 'uniform', col)
                if(trans.out) setColorRepresentation(stage, trans.out, 'uniform', col)

                // set saved to false & update history
                clearTimeout(timeOutDR)
                timeOutDR = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'color', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        // DOING NOTHING
        const selectColor = (e) => {
            console.log(e.value.id)
            //colorUniform.value = e.value.id === 'uniform'
        }

        watch(color, (col, prevColor) => {
            if (color.value !== undefined && colorUniform.value) color.value = col
        })

        /* OPACITY */

        const opacity = computed({
            get: () => Math.round(settings.value.properties.opacity * 100),
            set: val => {
                updateRepresentationListProp(props.parentName, settings.value.id, 'opacity', val / 100)
                setOpacityRepresentation(stage, settings.value.id, val)

                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'opacity', val / 100)
                if(trans.in) setOpacityRepresentation(stage, trans.in, val)
                if(trans.out) setOpacityRepresentation(stage, trans.out, val)

                // set saved to false & update history
                clearTimeout(timeOutDR)
                timeOutDR = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'opacity', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })

        /* INTERACTIONS */

        // New feature (user-requested): Molstar-only, off by default (matches
        // this app's own earlier explicit decision to disable Molstar's native
        // click-to-focus interactions overlay). Template gates the switch
        // itself on `useMolstarBackend` -- see setInteractionsRepresentation's
        // own comment (useRepresentations.js) for why there's no NGL branch.
        const showInteractions = computed({
            get: () => settings.value.properties.showInteractions,
            set: val => {
                updateRepresentationListProp(props.parentName, settings.value.id, 'showInteractions', val)
                setInteractionsRepresentation(stage, settings.value.id, val)

                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'showInteractions', val)
                if(trans.in) setInteractionsRepresentation(stage, trans.in, val)
                if(trans.out) setInteractionsRepresentation(stage, trans.out, val)

                // set saved to false & update history
                setSaved(false)
                pushToHistory('representations', { item_type: 'interactions', action: 'modify' })
            }
        })

        // Real bug found by the user's own re-test: changing the selection
        // (dropdown, custom text, distance-based params) while "Show
        // interactions" was already on kept showing bonds for whatever the
        // selection USED to be -- nothing ever told the overlay a selection
        // change had happened at all, on top of setInteractionsVisible's own
        // now-fixed staleness (molstar/useRepresentations.js). Chained after
        // `setSelectionRepresentation`'s own promise (now resolves once the
        // real, debounced Molstar update actually lands, not immediately)
        // at every place below that changes this representation's own
        // selection, so the refresh always sees the NEW selection, never a
        // stale one from before the update committed.
        const refreshInteractionsIfShown = () => {
            if(showInteractions.value) setInteractionsRepresentation(stage, settings.value.id, true)
        }

        /* RADIUS */

        const hasRadius = computed(() => !(settings.value.properties.style.id == 'hyperball' 
                                            || settings.value.properties.style.id == 'line' 
                                            || settings.value.properties.style.id == 'surface' 
                                            || settings.value.properties.style.id == 'ribbon'
                                            || settings.value.properties.style.id == 'rope'
                                            || settings.value.properties.style.id == 'trace'
                                            || settings.value.properties.style.id == 'tube'
                                            /*|| settings.value.properties.style.id == 'base'*/))

        const radius = computed({
            get: () => hasRadius.value ? settings.value.properties.radius : null,
            set: val => {
                updateRepresentationListProp(props.parentName, settings.value.id, 'radius', val)
                setRadiusRepresentation(stage, settings.value.id, val, settings.value.properties.style.id)

                // check if associated transition
                const trans = checkTransAndModifyReprProp(props.parentName, settings.value.id, 'radius', val)
                if(trans.in) setRadiusRepresentation(stage, trans.in, val, settings.value.properties.style.id)
                if(trans.out) setRadiusRepresentation(stage, trans.out, val, settings.value.properties.style.id)

                // set saved to false & update history
                clearTimeout(timeOutDR)
                timeOutDR = setTimeout(() => {
                    setSaved(false)
                    pushToHistory('representations', { item_type: 'radius', action: 'modify' })
                }, globals.timeOutHistory)
            }
        })
        const min_radius = computed(() => hasRadius.value ? globals.style.filter(item => item.id === settings.value.properties.style.id)[0].radius.min : null)
        const max_radius = computed(() => hasRadius.value ? globals.style.filter(item => item.id === settings.value.properties.style.id)[0].radius.max : null)

        return {
            ...toRefs(tooltips),
            show, settings, canRemove,
            toggleVisibility, visible, removeRepresentation, cloneCurrentRepresentation, centerInRepresentation,
            modelName, //changeName,
            selection, customSelection, modelSelection, listSelection, selectSelection, switchSelection, modelCustomSelection, distBased, toggleDistSelection, distance, modelResidues,
            modelStyle, listStyle, //selectStyle,
            modelColor, listColor, selectColor, colorUniform, color,
            opacity,
            showInteractions, useMolstarBackend,
            hasRadius, radius, min_radius, max_radius
        }

    }
}
</script>

<style>
    .block-repr { background: var(--dark-background); padding: .3rem 0 .6rem 0; width: calc(100% - 6px); left:3px; position: relative;border-radius: 3px; border-left: 7px solid #7c7c7c; }
    .block-repr .col-6, .block-repr .col-12 { padding-top:0; }
    .block-repr .p-inputtext.p-inputtext-sm { font-size:.75rem; padding:.2rem; background: var(--input-background); border-color: var(--common-grey); color: var(--input-color); }
    .block-repr .p-inputtext:enabled:hover { border-color: #aaa; }
    .block-repr .p-inputtext:enabled:focus { border-color: #aaa; }
    .block-repr .p-inputgroup { height:1.5rem; }
    .block-repr .p-dropdown { background: var(--common-grey); border-color: var(--common-grey); }
    .block-repr .p-dropdown .p-dropdown-trigger { color:#f3f3f3; }
    .block-repr .p-dropdown:not(.p-disabled).p-focus { color:#f3f3f3; border-color: #aaa;  }
    .block-repr .p-dropdown:not(.p-disabled):hover { border-color: #aaa; }
    .block-repr .p-dropdown .p-dropdown-trigger { width:1.6rem; }
    .repr-menu { padding-bottom: 0!important; display: flex; justify-content: space-between; }
    .repr-menu .repr-button {
        color: var(--light-text)!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        /*margin: 0.1rem 0 0 0;*/
        margin: 0 .2rem 0 0;
        background: transparent;
        border-color: transparent;
    }
    .repr-menu .repr-button:hover { background: var(--hover-repr-btns)!important; border-color: transparent!important; }
    .repr-menu .repr-button.danger:hover { background: var(--hover-rem-repr)!important;}
    .repr-menu .collapse-button {
        color: var(--light-grey)!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        /*margin: 0.1rem 0 0 0.6rem;*/
        background: transparent;
        border-color: #505050;
    }
    .repr-menu .collapse-button:hover { color:var(--light-text)!important; background: transparent!important; }
    .label-repr { font-size:.75rem; display: flex; user-select: none; }
    .label-res { position:relative; top:-.55rem; left: .5rem; user-select: none; }
    .text-selection { width: 100%; border:none; }
    .switch-sel { height: auto; font-size:.82rem!important; }
    .sm-bullet span { font-size:.5rem!important; }
    .big-bullet span { font-size:.82rem!important; }
    .cust-sel { display: flex; }
    /*.custom-dropdown { color: var(--light-text);}*/
    /* slider */
    .opacity-slider.p-slider.p-slider-horizontal { width: 90%; margin: 0 5%; background: var(--common-grey); height: 0.186rem; }
    .opacity-slider.p-slider .p-slider-range { background: var(--light-grey); }
    .opacity-slider.p-slider .p-slider-handle { border-color: #a6a7a6; width:1rem; height: 1rem; margin-top: -.5rem!important; margin-left: -.5rem!important; }
    .opacity-slider.p-slider:not(.p-disabled) .p-slider-handle:hover { background: #656565;  border-color: var(--light-text); }
    .slider-value { user-select: none; text-align:right; font-weight: 700; font-size: .75rem;}
    .dynres-link { color: var(--light-text);}
</style>