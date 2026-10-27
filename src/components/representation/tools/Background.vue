<template>
  <Button icon="fas fa-image" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
  <div v-if="cpVisible" id="picker-container">
      <ColorPicker v-model="color" :inline="true" />
  </div>
</template>

<script>
import { ref, computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import { changeScene, applyBackground } from '@/modules/structure/scene'
import globals from '@/globals'

export default {
setup() {

    const { getProperty, setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    const ttp = computed(() => cpVisible.value ? "Click to close color picker" : "Change background color")
    const cpVisible = ref(false)

    // the stored colour on the stage when the editor opens (structure/scene.js)
    applyBackground()

    let timeOutBG

    const handleClick = () => {
        cpVisible.value = !cpVisible.value;
    }

    // the picker shows the stored colour (also after undo / redo or the setScene command); a colour picked is stored,
    // then on the stage (structure/scene.js), one history entry once the picking stops
    const color = computed({
        get: () => getProperty('bgColor'),
        set: val => {
            changeScene({ background: val })
            clearTimeout(timeOutBG)
            timeOutBG = setTimeout(() => {
                setSaved(false)
                pushToHistory('settings', { item_type: 'background', action: 'modify' })
            }, globals.timeOutHistory)
        }
    })

    return { ttp, color, cpVisible, handleClick }
}
}
</script>

<style>
    #picker-container { position:absolute; }
    #picker-container .p-colorpicker.p-component { position:absolute;top: -32px; left: 38px;;z-index:20; }
</style>