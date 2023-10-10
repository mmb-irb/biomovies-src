<template>
  <div id="legend" v-if="legendEnabled">
        <div v-if="messageInit">Mouse over some atom</div>
        <div v-else v-html="legendMessage">
        </div>
  </div>
</template>

<script>
import useFlags from '@/modules/common/useFlags'
import useLegend from '@/modules/viewport/useLegend'
import { computed } from 'vue'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer

        const { flags } = useFlags()
        const { legend } = useLegend()

        const legendEnabled = computed(() => flags.legendEnabled)
        const legendContent = computed(() => legend.value )
        const messageInit = computed(() => Object.keys(legendContent.value).length === 0 )
        const legendMessage = computed(() => `Model <span>${legendContent.value.model + 1 }</span> | ${legendContent.value.chainname === 'unnamed' ? 'Unnamed Chain' : `Chain <span>${legendContent.value.chainname}</span>`} | <span>${legendContent.value.resname}</span> <span>${legendContent.value.resno}</span>  ${ legendContent.value.atomname }`)

        ipcRenderer.on("full-screen", async (state) => {
            if(legendEnabled.value) {
                if(state) document.querySelector("#legend").style.display = 'none';
                else document.querySelector("#legend").style.display = 'block';
            }
        });

        return { legendEnabled, messageInit, legendMessage}
    }
}
</script>

<style>
    #legend {
        position: absolute;
        z-index: 2;
        border-radius: 4px;
        right: 1%;
        bottom: 1.5%;
        background-color: rgba(183, 183, 183, 0.95);
        text-align: right;
        color: var(--light-text);
        padding: 10px 15px;
        border: 1px solid rgba(190, 190, 190, 0.95);
    }
    #legend span { text-transform: uppercase; font-weight: 600; word-break: break-all;}
    #legend span.lowercase-legend { text-transform: lowercase!important;}
</style>