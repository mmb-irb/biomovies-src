<template>
  <div id="letterboxing" v-if="letterboxingEnabled">
        <div id="letterboxing-top">
            <span>This part won't be rendered in HD</span>
        </div>
        <div id="letterboxing-bottom">
            <span>This part won't be rendered in HD</span>
        </div>
  </div>
</template>

<script>
import { computed, onUpdated, onUnmounted, ref } from 'vue'
import { useToast } from 'primevue/usetoast'
import useFlags from '@/modules/common/useFlags'
import useLetterbox from '@/modules/videos/useLetterbox'
export default {
    setup() {

        const ipcRenderer = window.ipcRenderer
        const toast = useToast()

        const { flags } = useFlags()
        const { mattesSizes } = useLetterbox()

        const letterboxingEnabled = computed(() => flags.letterboxingEnabled)

        let disableByFS = ref(false)

        ipcRenderer.on("full-screen", async (state, type) => {
            if(letterboxingEnabled.value) {

                if(state && (type === 'gif' || type === 'low')) {
                    document.querySelector("#letterboxing").style.display = 'none'
                    disableByFS.value = true
                    changeCSSStyle('.caption-bc', 'bottom', `10px`);
                    changeCSSStyle('.caption-bl', 'bottom', `10px`);
                    changeCSSStyle('.caption-br', 'bottom', `10px`);
                    changeCSSStyle('.caption-tc', 'top', `10px`);
                    changeCSSStyle('.caption-tl', 'top', `10px`);
                    changeCSSStyle('.caption-tr', 'top', `10px`);
                }

                if(!state && (type === 'gif' || type === 'low')) {
                    document.querySelector("#letterboxing").style.display = 'block'
                    disableByFS.value = false
                }

            } else {
                if(state && type === 'hd') {
                    var sizes = mattesSizes(document.querySelector("#viewport div canvas").offsetWidth, document.querySelector("#viewport div canvas").offsetHeight)
                    if(sizes.height > 0) {
                        toast.add({ 
                            severity:'info', 
                            summary: 'Tip: activate letterboxing', 
                            detail: `Your screen aspect ratio is lower than 16:9. As some parts of your scene can be lost in the process of HD rendering, it's recommended
                            to <strong>activate letterboxing</strong> in the tools menu.`,
                            group: 'tc',
                            life: 15000
                        });
                    }
                }
            }
        })

        const ssMain = document.styleSheets.length - 1;
        const cssRules = (document.all) ? 'rules': 'cssRules';

        const changeCSSStyle = (selector, cssProp, cssVal) => {
            for (let i=0; i < document.styleSheets[ssMain][cssRules].length; i++) {
                if (document.styleSheets[ssMain][cssRules][i].selectorText === selector) {
                    document.styleSheets[ssMain][cssRules][i].style[cssProp] = cssVal;
                return;
                }
            }
        }

        const createMattes = () => {
            var sizes = mattesSizes(document.querySelector("#viewport div canvas").offsetWidth, document.querySelector("#viewport div canvas").offsetHeight)
            width.value = document.querySelector("#viewport div canvas").offsetWidth
            height.value = sizes.height
            top.value = sizes.top

            if(height.value > 0) {
                document.querySelector("#letterboxing #letterboxing-top").style.width = `${width.value}px`
                document.querySelector("#letterboxing #letterboxing-top").style.height = `${height.value}px`
                document.querySelector("#letterboxing #letterboxing-top").style.top = `0px`
                document.querySelector("#letterboxing #letterboxing-bottom").style.width = `${width.value}px`
                document.querySelector("#letterboxing #letterboxing-bottom").style.height = `${height.value}px`
                document.querySelector("#letterboxing #letterboxing-bottom").style.top = `${top.value}px`
                document.querySelector("#letterboxing").style.display = 'block'

                changeCSSStyle('.caption-bc', 'bottom', `${height.value + 10}px`);
                changeCSSStyle('.caption-bl', 'bottom', `${height.value + 10}px`);
                changeCSSStyle('.caption-br', 'bottom', `${height.value + 10}px`);
                changeCSSStyle('.caption-tc', 'top', `${height.value + 10}px`);
                changeCSSStyle('.caption-tl', 'top', `${height.value + 10}px`);
                changeCSSStyle('.caption-tr', 'top', `${height.value + 10}px`);

            } else {
                toast.add({ 
                    severity:'info', 
                    summary: 'No letterboxing', 
                    detail: `Letterboxing won't be shown because the current aspect ratio fits into HD resolution.`,
                    group: 'bc',
                    life: 15000
                });
                document.querySelector("#letterboxing").style.display = 'none'
            }

            
        }

        const updateCaptions = () => {
            changeCSSStyle('.caption-bc', 'bottom', `10px`);
            changeCSSStyle('.caption-bl', 'bottom', `10px`);
            changeCSSStyle('.caption-br', 'bottom', `10px`);
            changeCSSStyle('.caption-tc', 'top', `10px`);
            changeCSSStyle('.caption-tl', 'top', `10px`);
            changeCSSStyle('.caption-tr', 'top', `10px`);
        }

        let width = ref()
        let height = ref()
        let top = ref()

        // Debounced via resizeHandler (declared below) rather than calling
        // recalculate() directly -- this fires on every `letterboxingEnabled`/
        // `disableByFS` toggle (e.g. exiting low-res/GIF fullscreen), which
        // races the exact same Molstar-internal-resize-debounce timing
        // resizeHandler's own comment describes, just triggered by a flag
        // flip instead of the container's own resize.
        onUpdated(() => resizeHandler())

        const recalculate = () => {
            if(letterboxingEnabled.value && !disableByFS.value) {
                createMattes()
            }
            if(!letterboxingEnabled.value ) {
                updateCaptions()
            }
        }

        // Debounced -- a real, second bug found by the user's own manual
        // testing on top of the ResizeObserver fix below: the mattes settled
        // on a STALE size (either "doesn't seem to rescale at all", or --
        // reported precisely -- "closing the movie window shows the size it
        // should have had DURING fullscreen", i.e. off by exactly one resize
        // step). Root cause: `#viewport`'s own CSS box (what the observer
        // below watches) updates immediately/synchronously with whatever
        // triggered it, but the Molstar canvas's own actual rendered size --
        // what `createMattes()` measures via `#viewport div canvas`'s own
        // `offsetWidth`/`offsetHeight` -- is driven by Molstar's own internal
        // resize handling, itself deliberately debounced/throttled
        // (`canvas3d.input.resize`'s own `debounceTime(50)` +
        // `throttleTime(100, ..., { trailing: true })`, mol-plugin/context.js)
        // to avoid thrashing on rapid resize sequences. Recalculating
        // synchronously off the container's own immediate resize measures the
        // canvas before Molstar's own debounced resize has actually caught up
        // to it -- exactly the "one step behind" symptom reported. Debounced
        // past that same window (250ms, comfortably longer than Molstar's own
        // 50+100ms) so this always measures the canvas AFTER it's actually
        // settled, regardless of which trigger fired.
        let recalcTimer
        const resizeHandler = () => {
            clearTimeout(recalcTimer)
            recalcTimer = setTimeout(recalculate, 250)
        }
        window.addEventListener("resize", resizeHandler)

        // A real, backend-agnostic gap found by the user's own manual testing
        // (surfaced now that Letterboxing is finally exercised at all under
        // Molstar, but not specific to it): the mattes never rescaled when
        // toggling DevTools or entering "movie mode" full-screen. Root cause --
        // window's own "resize" event only fires for actual OS/browser window
        // dimension changes, never for an internal element's own CSS size
        // changing (the "full-screen" IPC handlers, both NGL's Viewport.vue's
        // own and MolstarViewport.vue's, only ever resize `#split-stg`/
        // `#split-top` via inline style, and neither `letterboxingEnabled` nor
        // `disableByFS` change value for an HD/movie-mode entry specifically,
        // so `onUpdated` above never re-fires either). A ResizeObserver on
        // `#viewport` itself fires for ANY of these -- the same robust,
        // element-level mechanism Molstar's own InputObserver already uses
        // internally for its own canvas resize handling (mol-util/input/
        // input-observer.js), confirmed to exist and be preferred over a
        // window-level listener there too.
        const viewportResizeObserver = new ResizeObserver(resizeHandler)
        viewportResizeObserver.observe(document.querySelector("#viewport"))

        onUnmounted(() => {
            clearTimeout(recalcTimer)
            window.removeEventListener("resize", resizeHandler)
            viewportResizeObserver.disconnect()
        })

        return { 
            letterboxingEnabled
        }
    }
}
</script>

<style>
    #letterboxing {
        position: absolute;
        z-index: 2;
        left:0;
        top:0;
    }
    #letterboxing-top, #letterboxing-bottom {
        position: absolute;
        left:0;
        background: rgba(0, 0, 0, .5);
    }
    #letterboxing div span { 
        width: 100%;
        text-align: center;
        position: absolute;
        left:0;
        user-select: none;
    }
    #letterboxing-top span { bottom: .5rem; }
    #letterboxing-bottom span { top: .5rem; }
</style>