<template>
  <Button :disabled="!isKeyFrame" :icon="centering ? 'fa-solid fa-arrows-to-dot fa-spin': 'fa-solid fa-arrows-to-dot'" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import { exploration } from '@/modules/timeline/exploration'
import useFlags from '@/modules/common/useFlags'
export default {
  setup() {

    const { isReprKeyframe, getProperty } = structureSettings()
    const { flags, setFlagStatus } = useFlags()

    const centering =  computed(() => flags.selectingAtom)
    const ttp = computed(() => centering.value ? 'Select atom' : 'Center view in atom')
    // a single clip keyframe, or exploration mode (modules/timeline/exploration.js: the camera is moved, not saved)
    const isKeyFrame = computed(() => (isReprKeyframe() && getProperty('currentClip') === null) || exploration.on)   

    const handleClick = () => {
        const f = centering.value
        setFlagStatus('selectingAtom', !f)
    }

    return { isKeyFrame, ttp, centering, handleClick }
  }
}
</script>

<style>

</style>