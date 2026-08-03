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

        onUpdated(() => {
            if(letterboxingEnabled.value && !disableByFS.value) {
                createMattes()
            }
            if(!letterboxingEnabled.value ) {
                updateCaptions()
            }
        })

        const resizeHandler = () => {
            if(letterboxingEnabled.value && !disableByFS.value) {
                createMattes()
            }
            if(!letterboxingEnabled.value ) {
                updateCaptions()
            }
        }
        window.addEventListener("resize", resizeHandler)

        onUnmounted(() => {
            window.removeEventListener("resize", resizeHandler)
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