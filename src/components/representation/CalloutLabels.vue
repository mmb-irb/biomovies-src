<template>
  <!-- The callout labels on the stage (molstar/calloutLabels.js; roadmap item 24), over Mol*'s canvas: redrawn whenever
       Mol* draws (the camera, the trajectory, the transitions' fades). The mouse always goes through to Mol*; a plain
       press on a clip's callout text is caught on its way to Mol*'s canvas (its parent listens first) and drags the
       text (one undo step): a fixed one to where it is let go, one placed by itself to that side and distance out of the
       structure (let go where it cannot be, inside the structure, it becomes a fixed one there). -->
  <canvas ref="overlayEl" class="callout-overlay"></canvas>
</template>

<script>
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'
import useStage from '@/modules/molstar/useStage'
import { drawCalloutsNow, autoPlacementAt } from '@/modules/molstar/calloutLabels'
import { exportState } from '@/modules/videos/useExport'
import structureSettings from '@/modules/structure/structureSettings'
import structureHistory from '@/modules/structure/structureHistory'
import { notify } from '@/modules/common/notify'

// the changes themselves (in the label's copies too) are labelsAndMeasurements.js's
let coresPromise = null
const getCores = () => coresPromise || (coresPromise = import('@/modules/molstar/labelsAndMeasurements'))

export default {
  name: 'CalloutLabels',
  setup() {
    const overlayEl = ref(null)
    const { setSaved } = structureSettings()
    const { pushToHistory } = structureHistory()

    let plugin = null
    let subscription = null
    let frame = null
    // the text boxes drawn last, in pixels of the stage
    let boxes = []
    // the offset of the label being dragged: { id, clip, start: { x, y } mouse, from: offset, offset }
    let drag = null
    const dragged = new Map()

    const draw = () => {
      frame = null
      const canvas = overlayEl.value
      if(!canvas || !plugin) return
      const W = canvas.clientWidth
      const H = canvas.clientHeight
      const ratio = window.devicePixelRatio || 1
      if(canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
        canvas.width = Math.round(W * ratio)
        canvas.height = Math.round(H * ratio)
      }
      const ctx = canvas.getContext('2d')
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      // a video being made stops Mol*'s drawing on the stage: nothing would follow it here
      if(exportState.running || !W || !H) {
        boxes = []
        return
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      boxes = drawCalloutsNow(plugin, ctx, W, H, 1, dragged)
    }
    const redraw = () => { if(frame === null) frame = requestAnimationFrame(draw) }

    // a clip's own callout under the mouse (a transition's copy follows its clip's: not dragged)
    const boxAt = (event) => {
      const rect = overlayEl.value.getBoundingClientRect()
      const x = event.clientX - rect.left
      const y = event.clientY - rect.top
      for(let i = boxes.length - 1; i >= 0; i--) {
        const box = boxes[i]
        if(!box.source && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return box
      }
      return null
    }

    // over a callout's text, the cursor says it moves (not while a button is down: Mol* may be turning the camera); on
    // Mol*'s canvas, which has its own cursor
    let cursorSet = false
    const onMove = (event) => {
      if(drag) return
      const over = event.buttons === 0 && !!boxAt(event)
      const target = plugin?.canvas3d?.webgl?.gl?.canvas
      if(!target || over === cursorSet) return
      target.style.cursor = over ? 'move' : ''
      cursorSet = over
    }

    // a plain press (with a key held it is Mol*'s: e.g. Alt+Shift+click to add a label)
    const startDrag = (event) => {
      if(event.button !== 0 || event.altKey || event.shiftKey || event.ctrlKey || event.metaKey) return
      const box = boxAt(event)
      if(!box) return
      event.preventDefault()
      event.stopPropagation()
      const H = overlayEl.value.clientHeight || 1
      // dragged from where it is now, whether placed by itself or fixed
      const from = { x: (box.cx - box.at[0]) / H, y: (box.cy - box.at[1]) / H }
      drag = { id: box.id, clip: box.clip, placement: box.placement, start: { x: event.clientX, y: event.clientY }, from, moved: false }
      window.addEventListener('mousemove', moveDrag)
      window.addEventListener('mouseup', endDrag)
    }
    const moveDrag = (event) => {
      if(!drag) return
      const H = overlayEl.value.clientHeight || 1
      const dx = event.clientX - drag.start.x
      const dy = event.clientY - drag.start.y
      if(Math.abs(dx) + Math.abs(dy) > 1) drag.moved = true
      const round = (value) => Math.round(value * 1000) / 1000
      dragged.set(drag.id, { x: round(drag.from.x + dx / H), y: round(drag.from.y + dy / H) })
      redraw()
    }
    const endDrag = async () => {
      window.removeEventListener('mousemove', moveDrag)
      window.removeEventListener('mouseup', endDrag)
      const done = drag
      drag = null
      if(!done) return
      const offset = dragged.get(done.id)
      // where it was let go: a fixed text keeps that offset; one placed by itself keeps the side and the distance out
      // of the structure that make it land there now (it goes on placing itself as the structure turns), unless no side
      // and distance can (let go inside the structure: it stays outside it): then it becomes fixed there, and says so
      const box = boxes.find(item => item.id === done.id)
      let changes = !offset ? null : { offset }
      if(offset && done.placement === 'auto' && box?.outline) {
        const { turn, gap, miss } = autoPlacementAt(box, box.cx, box.cy, overlayEl.value.clientHeight || 1)
        if(miss <= Math.max(box.h, 4)) changes = { turn, gap }
        else {
          changes = { placement: 'fixed', offset }
          if(done.moved) notify({ severity: 'info', summary: 'Label fixed where you put it', detail: 'A label placed by itself stays outside the structure: this one now stays where you let it go (Labels window, Style: callout where dragged).', group: 'bc', life: 8000 })
        }
      }
      if(done.moved && changes) {
        const c = await getCores()
        await c.changeLabel(done.clip, done.id, changes)
        setSaved(false)
        pushToHistory('stage', { item_type: 'label', action: 'modify' })
      }
      dragged.delete(done.id)
      redraw()
    }

    let parent = null
    onMounted(() => {
      plugin = useStage().getStage()
      subscription = plugin?.canvas3d?.didDraw.subscribe(redraw)
      parent = overlayEl.value.parentElement
      parent.addEventListener('mousemove', onMove)
      parent.addEventListener('mousedown', startDrag, true)
      redraw()
    })
    watch(() => exportState.running, redraw)
    onBeforeUnmount(() => {
      subscription?.unsubscribe()
      if(frame !== null) cancelAnimationFrame(frame)
      parent?.removeEventListener('mousemove', onMove)
      parent?.removeEventListener('mousedown', startDrag, true)
      window.removeEventListener('mousemove', moveDrag)
      window.removeEventListener('mouseup', endDrag)
    })

    return { overlayEl }
  }
}
</script>

<style>
.callout-overlay { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
</style>
