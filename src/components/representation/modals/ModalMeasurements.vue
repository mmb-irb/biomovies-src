<template>
    <Dialog v-model:visible="dialog.measurements" 
            :closable="true"
            :closeOnEscape="true" 
            :dismissableMask="true" 
            :modal="true" 
            :baseZIndex="2001"
            :style="{ width: '60vw', opacity:'0.98' }"
            id="dialog-measurements">
        <template #header>
            <i class="fas fa-ruler"></i> <h3>{{ header }}</h3>
        </template>

        <TabView>

            <TabPanel>
                <template #header>
                    {{ headerDistances }} <Badge :value="distances.length > 0 ? distances.length : '0'" :severity="distances.length > 0 ? 'success' : ''" class="ml-2"></Badge>
                </template>
                <DistancesList />
            </TabPanel>

            <TabPanel>
                <template #header>
                    {{ headerAngles }} <Badge :value="angles.length > 0 ? angles.length : '0'" :severity="angles.length > 0 ? 'success' : ''" class="ml-2"></Badge>
                </template>
                <AnglesList />
            </TabPanel>
            
        </TabView>

        <!--<template #footer>
            <Button :label="labelClose" icon="pi pi-times" class="p-button-outlined" @click="closeThisModal" />
        </template>-->
    </Dialog>
</template>

<script>
import { reactive, computed, toRefs } from 'vue'
import useModals from '@/modules/common/useModals'
import structureStorage from '@/modules/structure/structureStorage'
import useRepresentations from '@/modules/representations/useRepresentations'
import DistancesList from '@/components/representation/modals/measurements/DistancesList'
import AnglesList from '@/components/representation/modals/measurements/AnglesList'

export default {
    components: { DistancesList, AnglesList },
    setup() {

        const { dialog, closeModal } = useModals()
        const { getMeasurements } = structureStorage()
        const { currentRepresentationName } = useRepresentations()

        const currReprName = computed(() => currentRepresentationName.value)
        const distances = computed(() => getMeasurements('distances', 'clip').filter(item => item.repr === currReprName.value))
        const angles = computed(() => getMeasurements('angles', 'clip').filter(item => item.repr === currReprName.value))

        /* MODAL */

        const page = reactive({
            header:'Measurements',
            labelClose: 'Close',
            headerDistances: 'Distances',
            headerAngles: 'Angles'
        })

        const closeThisModal = () => {
            closeModal('measurements')
        }

        return { 
            ...toRefs(page), dialog, closeThisModal,
            distances, angles
        }
    }
}
</script>

<style>
    .p-dialog .p-tabview .p-tabview-nav { background:var(--dark-background); }
    .p-dialog .p-tabview .p-tabview-nav li.p-highlight .p-tabview-nav-link { background:var(--dark-background); }
    .p-dialog .p-tabview .p-tabview-nav li .p-tabview-nav-link { background:var(--dark-background); }
    .p-dialog .p-tabview .p-tabview-panels { background:var(--dark-background); color:var(--light-text); }
    .p-dialog .p-tabview p { color:var(--dialog-text); }
    .p-dialog .p-tabview .p-badge.p-badge-success { color:var(--dark-background); background: var(--light-text);}
    .p-dialog .p-tabview .p-badge { background: #5d5d5d;}
    .measurements-list .even-line { background: var(--table-even); margin-bottom:.5rem!important; }
    .measurements-list .odd-line { background: var(--table-odd); margin-bottom:.5rem!important; }
    .measurements-list .repr-button {
        color:#546974!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        background:transparent;
        border-color:#546974!important;
    }
    .measurements-list .repr-button:hover { background: #c75959!important; border-color:#c75959!important; color:var(--light-text)!important;}
</style>