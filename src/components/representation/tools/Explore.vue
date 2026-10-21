<template>
  <!-- the tooltip on a wrapper: a disabled button gets no mouse events, and the tooltip says why it is disabled -->
  <span class="tool-explore" v-tooltip.right="ttp">
    <Button
    :disabled="!enabled"
    icon="fa-solid fa-binoculars"
    :class="['p-shadow-2', { 'tool-exploring': exploring }]"
    @click="toggleExploration" />
  </span>
</template>

<script>
import { computed } from 'vue'
import { exploration } from '@/modules/timeline/exploration'
import { canExplore, toggleExploration } from '@/modules/timeline/useTimeline'

// Exploration mode (modules/timeline/exploration.js): the stage detached from the timeline. On with the timeline
// cursor resting on a clip and the timeline stopped; the button (or Esc, or the timeline's "Back to timeline") leaves it.
export default {
  setup() {

    const exploring = computed(() => exploration.on)
    const enabled = computed(() => exploring.value || canExplore.value)
    const ttp = computed(() => exploring.value
      ? 'Back to the timeline and its camera'
      : enabled.value
        ? 'Explore the stage: look around freely, the camera is not saved'
        : 'Explore the stage: first stop the timeline with its cursor on a clip')

    return { exploring, enabled, ttp, toggleExploration }
  }
}
</script>

<style>
  .tool-explore { display: inline-block; }
  #tools .p-button.tool-exploring { background: var(--notice-info); border-color: var(--notice-info); color: var(--notice-panel); }
</style>
