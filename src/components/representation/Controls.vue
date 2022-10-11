<template>
  <div id="controls">
    <div class="grid" id="special-grid">
        <div class="col-6 pt-5">
          <Dropdown 
            v-model="modelRepr" 
            :options="reprList" 
            optionLabel="name"
            @change="selectRepresentation"
          />
        </div>
        <div class="col-6 pt-5">
          <Dropdown 
            v-model="modelRepr" 
            :options="reprList" 
            optionLabel="name"
            @change="selectRepresentation"
          />
        </div>
    </div>
  </div>
</template>

<script>
import { computed, ref, onMounted } from 'vue'
import globals from "@/globals"
import useStage from "@/modules/ngl/useStage"
import useRepresentations from '@/modules/representations/useRepresentations'
export default {
  setup() {

    const { getStage } = useStage();
    const { currentRepresentation } = useRepresentations()

    // **********
    let modelRepr = ref({ name: 'None', id: 'none' })
    // *******
    const reprList = globals.representation

    const currRepr = computed(() => currentRepresentation.value)
    const stage = getStage()

    const selectRepresentation = (e) => {
      var viewer = stage.compList[0]
      var cr = stage.getRepresentationsByName(currRepr.value.name).list[0]
      viewer.removeRepresentation(cr)
      // ESTIC CREANT UNA NOVA REPRESENTACIÓ AMB EL MATEIX NOM. TRICKY!!!s
      if(e.value.id !== "none") viewer.addRepresentation( e.value.id, { name: currRepr.value.name, sele: "*",  color:'sstruc' })

    }

    onMounted(async () => {

      //currRepr = await ipcRenderer.invoke('curr-repr');
      //console.log(`currently working on ${currRepr}`)

    });

    return {
      modelRepr, reprList,
      selectRepresentation
    }

  }
}
</script>

<style>
  #controls { 
    position:absolute; 
    left:75%; 
    top:0; 
    width:25%; 
    height:80%; 
    background:#000; 
    z-index:1;
  }
</style>