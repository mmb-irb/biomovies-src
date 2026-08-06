<template>
  <div ref="containerEl" style="position: relative; width: 100%; height: 100vh;">
    <canvas ref="canvasEl" style="width: 100%; height: 100%; display: block;"></canvas>
  </div>
</template>

<script>
// Phase 1 migration viewer -- grows toward feature parity with Viewport.vue in
// isolation, reachable only via the dev-only route. See
// docs/molstar-migration-scoping.md and the molstar-migration plan for context.
// Takes the same props as the real Viewport.vue so later phases can keep extending
// this as a true drop-in candidate, even though only `path` is used so far.
import { ref, onMounted, onBeforeUnmount } from 'vue'
import useStage from '@/modules/molstar/useStage'
import useComponents from '@/modules/molstar/useComponents'

export default {
  name: 'MolstarViewport',
  props: ["path", "isProject", "isTraj", "isTemplate"],
  setup(props) {
    const canvasEl = ref(null)
    const containerEl = ref(null)
    const { createStage } = useStage()
    const { loadFileToStage } = useComponents()
    let stage = null

    onMounted(async () => {
      stage = await createStage(canvasEl.value, containerEl.value)

      const ipcRenderer = window.ipcRenderer
      const content = await ipcRenderer.invoke('file-content', props.path)
      const ext = props.path.split('.').pop()
      await loadFileToStage(stage, content, ext)
    })

    onBeforeUnmount(() => {
      stage?.dispose()
    })

    return { canvasEl, containerEl }
  }
}
</script>
