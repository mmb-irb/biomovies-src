<template>
  <div id="controls">
    <div v-if="isKeyFrame" class="grid">
        <div class="col-12 mt-3">
          <p>{{ repr_name }}</p>
        </div>
        <div class="col-12">
          <Dropdown 
            v-model="modelRepr" 
            :options="reprList" 
            optionLabel="name"
            @change="selectRepresentation"
          />
        </div>
    </div>
    <div class="grid">
        <div class="col-12 pt-5" style="height:800px;">
          Super fake content
        </div>
    </div>
  </div>
</template>

<script>
import { computed, ref, onMounted } from 'vue'
import globals from '@/globals'
import useStage from "@/modules/ngl/useStage"
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
export default {
  setup() {

    // TODO: CREATE NEW REPRESENTATION AT NGL LEVEL. THAT MEANS THAT IF currentRepresentation == repr_1.1 & currentRepresentationName == repr_1
    // THE NEW ONE MUST BE repr_1.2

    // TODO: DISABLE CREATE NEW REPRESENTATIONS WHEN NO KF SELECTED

    const { getStage } = useStage()
    const { currentRepresentation } = useRepresentations()
    const { getKeyframe, setLoading } = structureSettings()

    // trick to give time to show the progress spinner
    setTimeout(() => setLoading(false), 1000)
    
    // **********
    let modelRepr = ref({ name: 'None', id: 'none' })
    // *******
    const reprList = globals.representation

    const currRepr = computed(() => currentRepresentation.value)
    const repr_name = computed(() => currRepr.value.name)
    const stage = getStage()
    const isKeyFrame = computed(() => getKeyframe() !== null)
    //console.log(getKeyframe())

    const selectRepresentation = (e) => {
      // THAT WON'T WORK WITH MORE REPRESENTATION GROUPS!!!
      var viewer = stage.compList[0]
      var cr = stage.getRepresentationsByName(currRepr.value.name).list[0]
      viewer.removeRepresentation(cr)
      console.log(currRepr.value.name)
      // ESTIC CREANT UNA NOVA REPRESENTACIÓ AMB EL MATEIX NOM. TRICKY!!!
      if(e.value.id !== "none") viewer.addRepresentation( e.value.id, { name: currRepr.value.name, sele: "*",  color:'sstruc' })

      // CADA COP QUE CANVIEM DE REPRESENTACIÓ HAURÍEM D'ACTUALITZAR storedRepresentations A structureStorage

    }

    onMounted(async () => {

      //currRepr = await ipcRenderer.invoke('curr-repr');
      //console.log(`currently working on ${currRepr}`)

    });

    return {
      isKeyFrame,
      modelRepr, reprList,
      selectRepresentation,

      repr_name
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
    background:#1e1e1e; 
    z-index:1;
    overflow-y: auto!important;
  }
</style>