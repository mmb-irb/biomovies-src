<template>
  <Button icon="fa-solid fa-tag" class="p-shadow-2" v-tooltip.right="ttp" @click="handleClick" />
</template>

<script>
import { computed } from 'vue'
import useStage from '@/modules/ngl/useStage'
import useComponents from '@/modules/ngl/useComponents'
import vector3Utils from '@/modules/utils/vector3'

export default {
  setup() {

    const { getStage } = useStage()
    const { currentComponentName } = useComponents()
    const { arrayToVector3 } = vector3Utils()

    const ttp = "Add label"
    const stage = getStage()
    const currCompName = computed(() => currentComponentName.value)

    const handleClick = () => {
        
        var component = stage.getComponentsByName(currCompName.value).list[0]

        //const ap = representation.label.position === null ? component.getCenterUntransformed(selection) : arrayToVector3(representation.label.position)
        const ap = component.getCenterUntransformed('137/3')

        const elm = document.createElement("div")
            elm.innerText = "LABEL"
            elm.style.color = "#fff"
            //elm.style.backgroundColor = hex2rgba(representation.label.color, .5)
            elm.style.backgroundColor = `rgba(125, 125, 125, .5)`
            elm.style.padding = "15px"
            elm.style.fontSize = "20px"
            elm.style.fontFamily = "Arial"
            elm.style.textShadow =  '-1px 1px 0 #000, 1px 1px 0 #000, 1px -1px 0 #000, -1px -1px 0 #000'

        const ann = component.addAnnotation(ap, elm)
    }

    return { ttp, handleClick }
  }
}
</script>

<style>

</style>