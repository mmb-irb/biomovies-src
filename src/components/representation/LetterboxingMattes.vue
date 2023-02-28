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
import { computed, onUpdated, ref } from 'vue'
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
                }

                if(!state && (type === 'gif' || type === 'low')) {
                    document.querySelector("#letterboxing").style.display = 'block'
                    disableByFS.value = false
                }

            }
        })

        let width = ref()
        let height = ref()
        let top = ref()

        onUpdated(() => {
            if(letterboxingEnabled.value && !disableByFS.value) {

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
                } else {
                    toast.add({ 
                        severity:'info', 
                        summary: 'No letterboxing', 
                        detail: `Letterboxing won't be shown because the current aspect ratio fints into HD resolution.`,
                        group: 'bc',
                        life: 15000
                    });
                    document.querySelector("#letterboxing").style.display = 'none'
                }
            }
        })

        window.addEventListener( "resize", () => {
            if(letterboxingEnabled.value && !disableByFS.value) {
                var sizes = mattesSizes(document.querySelector("#viewport div canvas").offsetWidth, document.querySelector("#viewport div canvas").offsetHeight)

                width.value = document.querySelector("#viewport div canvas").offsetWidth
                height.value = sizes.height
                top.value = sizes.top

                if(height.value > 0) {
                    document.querySelector("#letterboxing #letterboxing-top").style.width = `${width.value}px`
                    document.querySelector("#letterboxing #letterboxing-top").style.height = `${height.value}px`
                    document.querySelector("#letterboxing #letterboxing-bottom").style.width = `${width.value}px`
                    document.querySelector("#letterboxing #letterboxing-bottom").style.height = `${height.value}px`
                    document.querySelector("#letterboxing #letterboxing-bottom").style.top = `${top.value}px`
                    document.querySelector("#letterboxing").style.display = 'block'
                } else {
                    toast.add({ 
                        severity:'info', 
                        summary: 'No letterboxing', 
                        detail: `Letterboxing won't be shown because the current aspect ratio fints into HD resolution.`,
                        group: 'bc',
                        life: 15000
                    });
                    document.querySelector("#letterboxing").style.display = 'none'
                }
            }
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
    }
    #letterboxing-top span { bottom: .5rem; }
    #letterboxing-bottom span { top: .5rem; }
</style>