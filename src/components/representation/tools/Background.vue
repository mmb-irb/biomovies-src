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

export default {
setup() {

    const { getProperty, setProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const ttp = computed(() => cpVisible.value ? "Click to close color picker" : "Change background color")
    const cpVisible = ref(false)
    const color = ref(getProperty('bgColor'))
    // set init color
    document.querySelector("#viewport").style.backgroundColor = '#' + color.value
    //document.querySelector("#stage").style.backgroundColor = '#' + color.value

    let timeOutBG

    const handleClick = () => {
        cpVisible.value = !cpVisible.value;
    }

    watch(color, (color, prevColor) => {
        document.querySelector("#viewport").style.backgroundColor = '#' + color
        //document.querySelector("#stage").style.backgroundColor = '#' + color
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