<template>
  <div id="controls">
    <div v-if="isKeyFrame">

        <div class="controls-repr">
          <Button :icon="allVisible ? 'fa-regular fa-eye' : 'fa-regular fa-eye-slash'" class="p-button-rounded mr-2" @click="toggleVisibility" />
          <Button :icon="allShown ? 'fa-solid fa-angles-up' : 'fa-solid fa-angles-down'" class="p-button-rounded" @click="toggleCollapsed" :disabled="!allVisible" />
        </div>

        <DynamicRepresentation
        v-for="(item, index) in representationsList"
        :key="index"
        :item="item"
        :parentName="currentRepresentationName"
        />

        <div class="controls-repr">
          <Button icon="fa-solid fa-plus" class="p-button-rounded" @click="createNewRepresentation" />
        </div>
    </div>
    <div class="mt-3" v-else>Please, select a keyframe in the timeline to edit representations</div>
  </div>
</template>

<script>
import { computed, ref, onMounted } from 'vue'
import globals from '@/globals'
//import useStage from "@/modules/ngl/useStage"
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import DynamicRepresentation from '@/components/controls/DynamicRepresentation'
export default {
  components: { DynamicRepresentation },
  setup() {

    // TODO: CREATE NEW REPRESENTATION AT NGL LEVEL. THAT MEANS THAT IF currentRepresentation == repr_1.1 & currentRepresentationName == repr_1
    // THE NEW ONE MUST BE repr_1.2

    //const { getStage } = useStage()
    const { /*currentRepresentation,*/ currentRepresentationName } = useRepresentations()
    const { /*representations,*/ getKeyframe, setLoading/*, addNewRepresentation*/ } = structureSettings()
    const { representations, addNewRepresentation } = structureStorage()
    

    // trick to give time to show the progress spinner
    setTimeout(() => setLoading(false), 1000)
    
    // **********
    //let modelRepr = ref({ name: 'None', id: 'none' })
    // *******
    //const reprList = globals.representation

    const representationsList = computed(() => representations.filter(item => item.id === currentRepresentationName.value)[0].list)

    //const currRepr = computed(() => currentRepresentation.value)
    //console.log(currRepr)
    //const repr_name = computed(() => currRepr.value.name)
    //const stage = getStage()
    const isKeyFrame = computed(() => getKeyframe() !== null)
    //console.log(getKeyframe())

    const allVisible = computed(() => {
      var all_visibles = representations.filter(item => item.id === currentRepresentationName.value)[0].list.map(item => (item.visible))
      return all_visibles.every(item => item === true)
    })
    const allShown = computed(() => {
      var all_shown = representations.filter(item => item.id === currentRepresentationName.value)[0].list.map(item => (item.show))
      return all_shown.every(item => item === true)
    })

    /*const selectRepresentation = (e) => {
      // THAT WON'T WORK WITH MORE REPRESENTATION GROUPS!!!
      var viewer = stage.compList[0]
      var cr = stage.getRepresentationsByName(currRepr.value.name).list[0]
      viewer.removeRepresentation(cr)
      console.log(currRepr.value.name)
      // ESTIC CREANT UNA NOVA REPRESENTACIÓ AMB EL MATEIX NOM. TRICKY!!!
      if(e.value.id !== "none") viewer.addRepresentation( e.value.id, { name: currRepr.value.name, sele: "*",  color:'sstruc' })

      // CADA COP QUE CANVIEM DE REPRESENTACIÓ HAURÍEM D'ACTUALITZAR storedRepresentations A structureStorage

    }*/

    const createNewRepresentation = () => {
      addNewRepresentation(currentRepresentationName.value)
    }

    const updateShow = (val) => {
      var list = representations.filter(item => item.id === currentRepresentationName.value)[0].list
      list.forEach(item => {
        item.show = val
      });
    }

    const toggleVisibility = () => {
      var visibility = allVisible.value ? false : true
      var list = representations.filter(item => item.id === currentRepresentationName.value)[0].list
      list.forEach(item => {
        item.visible = visibility
      });

      if(!visibility) updateShow(false)
    }

    const toggleCollapsed = () => {
      var show = allShown.value ? false : true
      updateShow(show)
    }

    onMounted(async () => {

      //currRepr = await ipcRenderer.invoke('curr-repr');
      //console.log(`currently working on ${currRepr}`)

    });

    return {
      //representations, 
      representationsList,
      isKeyFrame,
      allVisible, allShown,
      //modelRepr, reprList,
      //selectRepresentation,
      createNewRepresentation, toggleVisibility, toggleCollapsed,
      currentRepresentationName,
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
    /*width:100%; 
    height:100%;*/
    background:#1e1e1e; 
    z-index:1;
    overflow-y: auto!important;
  }
  .controls-repr { 
    padding: 1rem 1rem .3rem 1rem;
    display: flex;
    justify-content: flex-end;
  }  
</style>