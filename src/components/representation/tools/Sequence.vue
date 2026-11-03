<template>
  <!-- KEEP IN SYNC: its icon is also in EditorBackdrop.vue's copy of the tools strip -->
  <Button icon="fa-solid fa-bars-staggered" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed, nextTick, onBeforeUnmount } from 'vue'
import { sequenceStripShown, showSequenceStrip } from '@/modules/representations/sequenceSelection'
export default {
  setup() {

    const shown = computed(() => sequenceStripShown())
    // the strip under the stage (SequenceStrip.vue, roadmap item 26)
    const ttp = computed(() => shown.value ? 'Hide the sequences' : 'Show the sequences (select a representation in the panel to see its residues)')

    // the strip goes: the stage gets taller, and Mol*'s canvas follows at once, not when its throttled ResizeObserver
    // fires (SequenceStrip.vue does the same when it appears)
    const handleClick = async () => {
      showSequenceStrip(!shown.value)
      if(shown.value) return
      await nextTick()
      const { default: useStage } = await import('@/modules/molstar/useStage')
      const plugin = useStage().getStage()
      if(plugin && typeof plugin.handleResize === 'function') plugin.handleResize()
    }

    // a project closed: the next one starts with the strip hidden and nothing selected
    onBeforeUnmount(() => showSequenceStrip(false))

    return { ttp, shown, handleClick }
  }
}
</script>

<style>

</style>
