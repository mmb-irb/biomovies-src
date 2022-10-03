<template>
    <Dropdown 
      v-model="initRepr" 
      :options="reprList" 
      optionLabel="name"
      @change="selectRepresentation"
    />
</template>

<script>
import globals from "@/globals"
export default {
  setup() {

    document.title = `Visualization controls`;

    const initRepr = { name: 'None', id: 'none' }

    const selectRepresentation = (e) => {
      /*var viewer = stage.compList.find(o => o.name === t)
      var currRepr = viewer.reprList[0]
      viewer.removeRepresentation(currRepr)
      if(e !== "none") viewer.addRepresentation( e, { color: color[t].id } )*/
      console.log(e.value)
    }

    const reprList = globals.representation

    return {
      initRepr, reprList,
      selectRepresentation
    }

  }
}
</script>

<style>

</style>