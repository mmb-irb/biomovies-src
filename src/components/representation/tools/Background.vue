<template>
  <Button icon="fas fa-image" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
  <div v-if="cpVisible" id="picker-container">
      <ColorPicker v-model="color" :inline="true" />
  </div>
</template>

<script>
import { ref, watch, computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import globals from '@/globals'
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

let molstarModulesPromise = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useStage'),
            import('molstar/lib/mol-util/color')
        ]).then(([stageMod, colorMod]) => ({
            getMolstarStage: stageMod.default().getStage,
            Color: colorMod.Color
        }))
    }
    return molstarModulesPromise
}

export default {
setup() {

    const { getProperty, setProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()
    const { useMolstarBackend } = useDevBackendFlag()

    const ttp = computed(() => cpVisible.value ? "Click to close color picker" : "Change background color")
    const cpVisible = ref(false)
    const color = ref(getProperty('bgColor'))

    // Molstar's own WebGL canvas paints an opaque background of its own on
    // every render (mol-gl/renderer.js's own `renderer.backgroundColor` prop,
    // confirmed by reading its source -- defaults to black), so setting the
    // CSS background behind it (below) is invisible under Molstar -- the
    // canvas itself has to be told. `structureSettings`'s own bgColor is a
    // bare hex string with no leading '#' (matches useRecorder.js's own
    // ffmpeg-filter convention); Color.fromHexStyle expects one, the same
    // convention DynamicRepresentation.vue's own color picker already adds
    // before calling into any other Molstar color API.
    const setMolstarBackground = (hex) => {
        getMolstarModules().then((m) => {
            const plugin = m.getMolstarStage()
            if(!plugin?.canvas3d) return
            plugin.canvas3d.setProps({ renderer: { backgroundColor: m.Color.fromHexStyle('#' + hex) } })
        })
    }

    // set init color
    document.querySelector("#viewport").style.backgroundColor = '#' + color.value
    //document.querySelector("#stage").style.backgroundColor = '#' + color.value
    if(useMolstarBackend.value) setMolstarBackground(color.value)

    let timeOutBG

    const handleClick = () => {
        cpVisible.value = !cpVisible.value;
    }

    watch(color, (color, prevColor) => {
        document.querySelector("#viewport").style.backgroundColor = '#' + color
        //document.querySelector("#stage").style.backgroundColor = '#' + color
        if(useMolstarBackend.value) setMolstarBackground(color)
        setProperty('bgColor', color)

        // set saved to false & update history
        clearTimeout(timeOutBG)
        timeOutBG = setTimeout(() => {
            setSaved(false)
            pushToHistory('settings', { item_type: 'background', action: 'modify' })
        }, globals.timeOutHistory)
    })

    return { ttp, color, cpVisible, handleClick }
}
}
</script>

<style>
    #picker-container { position:absolute; }
    #picker-container .p-colorpicker.p-component { position:absolute;top: -32px; left: 38px;;z-index:20; }
</style>