<template>
    <p v-if="labelsList.length > 0" class="margin-bottom-30">The list below shows all the labels found in the current clip. You can remove them and modify text, size and 
        background color. 
            To create a new one, <strong>
            you must press {{ alt_cmd }} and &#8679; keys and click on an atom with the <u>mouse left button</u></strong>, the label will be positioned near this atom.
    </p>
    <p v-else class="margin-bottom-30">There are no labels in the current clip. To create a new one, <strong>
            you must press {{ alt_cmd }} and &#8679; keys and click on an atom with the <u>mouse left button</u></strong>, the label will be positioned near this atom.
    </p>

    <div v-if="labelsList.length > 0" class="measurements-list">
        <div class="grid margin-bottom-10 bold">
            <div class="col-2 dialog-table-header"> Atom position </div>
            <div class="col-4 dialog-table-header"> Text </div>
            <div class="col-2 dialog-table-header"> Label size </div>
            <div class="col-1 dialog-table-header"> Color </div>
            <div class="col-2 dialog-table-header"> Background </div>
            <div class="col-1 dialog-table-header">  </div>
        </div>
        <div v-for="(item, index) in labelsList" :key="item.name" :class="'grid ' + ((index % 2 === 0) ? 'even-line' : 'odd-line')">
            <div class="col-2" style="font-size:.875rem; padding-top:.6rem; user-select:none; " v-html="item.selection">
            </div>
            <div class="col-4">
                <div class="p-inputgroup">
                    <InputText type="text" v-model="item.props.text" placeholder="Label text" @input="changeText(item.name, item.props.text)" />
                </div>
            </div>
            <div class="col-2">
                <InputNumber inputId="label-size" v-model="item.props.size" @input="changeSize(item.name, $event)" showButtons :step="1" :min="10" :max="200" inputStyle="width:100%" />
            </div>
            <div class="col-1 *bg-color" style="">
                <ColorPicker v-model="item.props.color" class="custom-panel" @click="clickPicker(item.name)" />
            </div>
            <div class="col-2 bg-color" style="">
                <ColorPicker v-model="item.props.background" class="custom-panel" @click="clickPicker(item.name)" />
                <InputSwitch v-model="item.props.opaque" @change="changeTransparency(item.name, item.props.opaque)" />
            </div>
            <div class="col-1" style="">
                <Button 
                    icon="far fa-trash-alt" 
                    class="button-rounded button-outlined repr-button" 
                    @click="removeLabel(item.name)"/>
            </div>
        </div>
    </div>
</template>

<script>
import { computed, watch, ref, onMounted } from 'vue'
import globals from '@/globals'
import useLabels from '@/modules/structure/useLabels'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import structureHistory from '@/modules/structure/structureHistory'
// Phase 7e-ii: backend-resolution seam for label editing, the same dev-only flag
// pattern 7e-i's useMeasurementEditor.js already established for distances/angles.
// Lazily loaded, not statically imported, for the same reason -- this component is
// always mounted (ModalLabels.vue), and every molstar/* module transitively pulls in
// the real `molstar` package.
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useMeasurements'),
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useStage')
        ]).then(([measurementsMod, entityRefsMod, stageMod]) => ({
            ...measurementsMod.default(),
            translateLabelProps: measurementsMod.translateLabelProps,
            getMolstarRef: entityRefsMod.default().getRef,
            removeMolstarRef: entityRefsMod.default().removeRef,
            getMolstarStage: stageMod.default().getStage
        }))
    }
    return molstarModulesPromise
}

export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { getStage } = useStage()
        const { updateLabelProperty, deleteLabel } = useLabels()
        const { currentRepresentationName } = useRepresentations()
        const { setSaved } = structureSettings()
        const { getLabels, getLabelById, removeStorageLabel, updateStorageLabel, checkTransAndDelLbl, checkTransAndModifyLbl } = structureStorage()
        const { pushToHistory } = structureHistory()
        const { useMolstarBackend } = useDevBackendFlag()

        const stage = getStage()
        const currReprName = computed(() => currentRepresentationName.value)
        const labelsList = computed(() => getLabels().filter(item => item.repr === currReprName.value))
        let timeOutLb

        // mirrors a label property change onto its transition clone(s): checkTransAndModifyLbl
        // already wrote the changed property into the clone's storage entry, so this just
        // re-reads the clone's now-current full properties and re-renders its NGL label.
        const propagateToClone = (trans) => {
            for(const transKey of [trans.in, trans.out].filter(Boolean)) {
                updateLabelProperty(stage, getLabelById(transKey))
            }
        }

        // Phase 7e-ii: mirrors updateLabelProperty's own "re-read the label's full
        // current props from storage and re-render the whole thing" semantics (rather
        // than a per-field partial update) -- getLabelById(id).props is already the
        // post-write value, since every mutator below writes to storage first. Warns
        // and no-ops (not throws) when nothing is registered yet, same discipline as
        // 7e-i's applyMolstarMeasurementProps -- real click-driven creation is 7e-iii's
        // job, so under today's dev flag this can only be exercised via the Phase 4
        // debug harness registering a ref by hand. Does NOT mirror into a transition
        // clone -- no Molstar clip/transition system exists yet (same deferred gap
        // 7e-i's own version of this comment already logged).
        const applyMolstarLabelProps = (id) => {
            getMolstarModules().then(async (m) => {
                const ref = m.getMolstarRef(id)
                if(!ref) {
                    console.warn(`No Molstar representation registered for label "${id}" yet -- skipping live update`)
                    return
                }
                const props = getLabelById(id).props
                await m.updateMeasurement(m.getMolstarStage(), ref, m.translateLabelProps(props))
            })
        }

        // Phase 7g-iii follow-up: found by the user's own manual testing -- every
        // Molstar-branch call site below used to call applyMolstarLabelProps(id)
        // alone, never mirroring the edit onto trans.in/trans.out the way the
        // NGL branch's own propagateToClone(trans) already does. checkTransAndModifyLbl
        // (called before this, same as the NGL branch) already wrote the SAME
        // property change into each clone's own storage entry -- getLabelById(transKey).props
        // is already the post-write value -- so applyMolstarLabelProps itself needs
        // no changes; it just needs to be called again per clone id.
        const applyMolstarLabelPropsWithClones = (id, trans) => {
            for(const target of [id, trans.in, trans.out].filter(Boolean)) applyMolstarLabelProps(target)
        }

        let alt_cmd = ref('')
        onMounted(async () => {
            // check platform
            var platform = await ipcRenderer.invoke('platform')
            var isMac = platform.isMac
            alt_cmd.value = isMac ? '⌥' : 'Alt'
        })

        /* LABEL TEXT */

        const changeText = (id, txt) => {
            updateStorageLabel(currReprName.value, id, 'text', txt)
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'text', txt)

            if(useMolstarBackend.value) {
                applyMolstarLabelPropsWithClones(id, trans)
            } else {
                updateLabelProperty(stage, getLabelById(id))
                propagateToClone(trans)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

        /* LABEL SIZE */

        const changeSize = (id, e) => {
            //check min / max
            let val = e.value
            /*if(val < 10) val = 10
            if(val > 40) val = 40*/
            updateStorageLabel(currReprName.value, id, 'size', val)
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'size', val)

            if(useMolstarBackend.value) {
                applyMolstarLabelPropsWithClones(id, trans)
            } else {
                updateLabelProperty(stage, getLabelById(id))
                propagateToClone(trans)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

        /* COLOR */

        const colors = computed({
            get: () => {
                const c = []
                for(const d of labelsList.value) {
                    c.push({ id: d.name, color: d.props.color})
                }
                return c
            },
            set: val => console.log(val)
        })

        const changeColor = (color) => {
            const id = currentIndex
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            updateStorageLabel(currReprName.value, id, 'color', nc)
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'color', nc)

            if(useMolstarBackend.value) {
                applyMolstarLabelPropsWithClones(id, trans)
            } else {
                updateLabelProperty(stage, getLabelById(id))
                propagateToClone(trans)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

        /* BACKGROUND */

        let currentIndex = null

        const bgcolors = computed({
            get: () => {
                const c = []
                for(const d of labelsList.value) {
                    c.push({ id: d.name, bgcolor: d.props.background})
                }
                return c
            },
            set: val => console.log(val)
        })

        const changeBackground = (color) => {
            const id = currentIndex
            const nc = (!color.startsWith('#') && color.length < 7) ? `#${color}` : color
            updateStorageLabel(currReprName.value, id, 'background', nc)
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'background', nc)

            if(useMolstarBackend.value) {
                applyMolstarLabelPropsWithClones(id, trans)
            } else {
                updateLabelProperty(stage, getLabelById(id))
                propagateToClone(trans)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }

        const clickPicker = (id) => {
            currentIndex = id
        }

        /* REMOVE */

        const removeLabel = (id) => {
            currentIndex = null

            removeStorageLabel(currReprName.value, id)
            const trans = checkTransAndDelLbl(currReprName.value, id)

            if(useMolstarBackend.value) {
                // Phase 7g-iii follow-up: mirrors the NGL branch's own trans.in/
                // trans.out removal below -- the Molstar branch used to only ever
                // remove `id` itself, leaking each clone's own live Molstar node
                // (never removed, never shown again either since nothing still
                // references its now-deleted storage entry).
                getMolstarModules().then(async (m) => {
                    for(const target of [id, trans.in, trans.out].filter(Boolean)) {
                        const ref = m.getMolstarRef(target)
                        if(!ref) {
                            console.warn(`No Molstar representation registered for label "${target}" yet -- skipping live removal`)
                            continue
                        }
                        await m.removeMeasurement(m.getMolstarStage(), ref)
                        m.removeMolstarRef(target)
                    }
                })
            } else {
                deleteLabel(stage, id)
                if(trans.in) deleteLabel(stage, trans.in)
                if(trans.out) deleteLabel(stage, trans.out)
            }
        }

        /* WATCHERS COLORS */

        watch(bgcolors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeBackground(newValues.filter(item => item.id === currentIndex)[0].bgcolor)
        })

        watch(colors, (newValues, prevValues) => {
            if( currentIndex !== null ) changeColor(newValues.filter(item => item.id === currentIndex)[0].color)
        })

        /* TRANSPARENCY */

        const changeTransparency = (id, value) => {
            updateStorageLabel(currReprName.value, id, 'opaque', value)
            const trans = checkTransAndModifyLbl(currReprName.value, id, 'opaque', value)

            if(useMolstarBackend.value) {
                applyMolstarLabelPropsWithClones(id, trans)
            } else {
                updateLabelProperty(stage, getLabelById(id))
                propagateToClone(trans)
            }

            // set saved to false & update history
            clearTimeout(timeOutLb)
            timeOutLb = setTimeout(() => {
                setSaved(false)
                pushToHistory('stage', { item_type: 'label', action: 'modify' })
            }, globals.timeOutHistory)
        }


        return { 
            alt_cmd,
            labelsList, 
            changeText,
            changeSize,
            clickPicker,
            removeLabel,
            changeTransparency
        }
    }

}
</script>

<style>
    /* switch TODO */
    .bg-color { padding: 0.26rem!important; }
    .bg-color .p-inputswitch.p-component { position:relative; top:.35rem; left:1rem; }
    /*.bg-color .p-inputswitch .p-inputswitch-slider:before { background:#ced4da; border: 3px solid #fff;width:1rem; height:1rem; margin-top:-.7rem; }
    .bg-color .p-inputswitch.p-inputswitch-checked .p-inputswitch-slider { background:#ffffff!important;}
    .bg-color .p-inputswitch.p-inputswitch-checked .p-inputswitch-slider:before { background:#6b9080; border-color:#6b9080; }*/

    .dialog-table-header { font-size: .875rem; user-select: none; color:var(--dialog-text); }

    #label-size.p-inputtext.p-component.p-inputnumber-input { pointer-events: none; }
</style>