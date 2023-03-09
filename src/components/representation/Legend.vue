<template>
  <div id="legend" v-if="legendEnabled">
        <div v-if="messageInit">Mouse over some atom</div>
        <div v-else>
            Model <span>{{ legendContent.model + 1 }}</span> | Chain <span>{{ legendContent.chainname }}</span> | <span v-html="legendContent.resname"></span> <span>{{ legendContent.resno }}</span>  {{ legendContent.atomname }}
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
        
        ipcRenderer.on("full-screen", async (state) => {
            if(legendEnabled.value) {
                if(state) document.querySelector("#legend").style.display = 'none';
                else document.querySelector("#legend").style.display = 'block';
            }
        });

        return { legendEnabled, legendContent, messageInit}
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
        background-color: rgba(170,182,177,0.95);
        text-align: right;
        color: #fff;
        padding: 10px 15px;
    }
    #legend span { text-transform: uppercase; font-weight: 600; word-break: break-all;}
    #legend span.lowercase-legend { text-transform: lowercase!important;}
</style>