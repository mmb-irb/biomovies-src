<template>
  <div id="letterboxing" v-if="letterboxingEnabled">
        <div id="letterboxing-top"> </div>
        <div id="letterboxing-bottom"> </div>
  </div>
</template>

<script>
import useFlags from '@/modules/common/useFlags'
import { computed, onMounted, ref } from 'vue'
export default {
    setup() {
        const { flags } = useFlags()

        const letterboxingEnabled = computed(() => flags.letterboxingEnabled)

        let width = ref(document.querySelector("#viewport div canvas").offsetWidth)
        let height = ref(125)

        // CALCULATE SIZES / POSITIONS IN useLetterbox

        onMounted(() => {
            document.querySelector("#letterboxing #letterboxing-top").style.width = `${width.value}px`
            document.querySelector("#letterboxing #letterboxing-top").style.height = `${height.value}px`
            document.querySelector("#letterboxing #letterboxing-top").style.top = `0px`
            document.querySelector("#letterboxing #letterboxing-bottom").style.width = `${width.value}px`
            document.querySelector("#letterboxing #letterboxing-bottom").style.height = `${height.value}px`
            document.querySelector("#letterboxing #letterboxing-bottom").style.top = `730px`
        })

        window.addEventListener( "resize", () => {
            width.value = document.querySelector("#viewport div canvas").offsetWidth

            document.querySelector("#letterboxing #letterboxing-top").style.width = `${width.value}px`
            document.querySelector("#letterboxing #letterboxing-top").style.height = `${height.value}px`
            document.querySelector("#letterboxing #letterboxing-bottom").style.width = `${width.value}px`
            document.querySelector("#letterboxing #letterboxing-bottom").style.height = `${height.value}px`
        })

        //console.log(document.querySelector("#viewport div canvas").offsetWidth, document.querySelector("#viewport div canvas").offsetHeight)
        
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
</style>