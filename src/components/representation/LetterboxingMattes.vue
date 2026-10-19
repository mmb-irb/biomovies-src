<template>
  <!-- Tools > video frame (Letterboxing.vue): darkens the sides of the stage that a video will not contain (useLetterbox.js).
       Videos keep the stage's full height (useExport.js), so only a stage wider than 16:9 has anything outside the video. -->
  <div id="letterboxing" v-if="letterboxingEnabled && matte > 0 && !hiddenByRecorder">
    <div class="video-matte video-matte-left" :style="{ width: `${matte}px` }">
      <span v-if="matte >= 24">Not in the video</span>
    </div>
    <div class="video-matte video-matte-right" :style="{ width: `${matte}px` }">
      <span v-if="matte >= 24">Not in the video</span>
    </div>
  </div>
</template>

<script>
import { computed, onUnmounted, ref, watch } from 'vue'
import { useToast } from 'primevue/usetoast'
import useFlags from '@/modules/common/useFlags'
import useLetterbox from '@/modules/videos/useLetterbox'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer
        const toast = useToast()

        const { flags } = useFlags()
        const { sideMatte } = useLetterbox()

        const letterboxingEnabled = computed(() => flags.letterboxingEnabled)
        const matte = ref(0)
        // the old recorder (Create Video > Old Recorder) films the screen: no mattes in its preview/GIF recordings
        const hiddenByRecorder = ref(false)

        // the captions follow the mattes (main.css, --video-side-matte), so that they sit where the video will have them
        const applyCaptionInset = () => {
            const stage = document.querySelector('#stage')
            if(!stage) return
            if(letterboxingEnabled.value && matte.value > 0 && !hiddenByRecorder.value) stage.style.setProperty('--video-side-matte', `${matte.value}px`)
            else stage.style.removeProperty('--video-side-matte')
        }

        const recalculate = () => {
            const canvas = document.querySelector('#viewport div canvas')
            if(!canvas) return
            matte.value = sideMatte(canvas.offsetWidth, canvas.offsetHeight)
            applyCaptionInset()
        }

        watch(letterboxingEnabled, (on) => {
            recalculate()
            if(on && matte.value === 0) {
                toast.add({
                    severity: 'info',
                    summary: 'The whole stage is in the video',
                    detail: 'The stage is narrower than 16:9, so videos show all of it (and a little more on each side). The sides that a video leaves out are darkened when the stage is wider.',
                    group: 'bc',
                    life: 10000
                })
            }
        })

        ipcRenderer.on("full-screen", async (state, type) => {
            if(type === 'gif' || type === 'low') {
                hiddenByRecorder.value = !!state
                applyCaptionInset()
            }
        })

        // Debounced past Molstar's own canvas resize (debounceTime 50 + throttleTime 100 ms, mol-plugin/context.js): the
        // canvas measured right when #viewport resizes still has its previous size.
        let recalcTimer
        const resizeHandler = () => {
            clearTimeout(recalcTimer)
            recalcTimer = setTimeout(recalculate, 250)
        }
        window.addEventListener("resize", resizeHandler)
        // any change of the stage's size (dividers, DevTools, fullscreen), not only the window's
        const viewportResizeObserver = new ResizeObserver(resizeHandler)
        viewportResizeObserver.observe(document.querySelector("#viewport"))

        onUnmounted(() => {
            clearTimeout(recalcTimer)
            window.removeEventListener("resize", resizeHandler)
            viewportResizeObserver.disconnect()
            document.querySelector('#stage')?.style.removeProperty('--video-side-matte')
        })

        return {
            letterboxingEnabled, matte, hiddenByRecorder
        }
    }
}
</script>

<style>
    #letterboxing {
        position: absolute;
        z-index: 2;
        inset: 0;
        pointer-events: none;
    }
    .video-matte {
        position: absolute;
        top: 0;
        bottom: 0;
        background: rgba(0, 0, 0, .5);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
    }
    .video-matte-left { left: 0; }
    .video-matte-right { right: 0; }
    .video-matte span {
        writing-mode: vertical-rl;
        white-space: nowrap;
        user-select: none;
        color: #fff;
        opacity: .8;
        font-size: 12px;
    }
    .video-matte-left span { transform: rotate(180deg); }
</style>
