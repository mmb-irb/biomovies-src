<template>
  <div id="controls">
    <div v-if="isKeyFrame">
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
import DynamicRepresentation from '@/components/controls/DynamicRepresentation'
export default {
  components: { DynamicRepresentation },
  setup() {

    // TODO: CREATE NEW REPRESENTATION AT NGL LEVEL. THAT MEANS THAT IF currentRepresentation == repr_1.1 & currentRepresentationName == repr_1
    // THE NEW ONE MUST BE repr_1.2

    //const { getStage } = useStage()
    const { /*currentRepresentation,*/ currentRepresentationName } = useRepresentations()
    const { representations, getKeyframe, setLoading, updateRepresentationProp } = structureSettings()

    // trick to give time to show the progress spinner
    setTimeout(() => setLoading(false), 1000)
    
    // **********
    //let modelRepr = ref({ name: 'None', id: 'none' })
    // *******
    //const reprList = globals.representation

    // provisional trick 
    /*let count = 1
    let representations = ref([
      { name: `repr${count}` }
    ]);
    count ++*/
    //const count = computed(() => representations.filter(item => item.id === currentRepresentationName.value)[0].list)
    const representationsList = computed(() => representations.filter(item => item.id === currentRepresentationName.value)[0].list)

    //const currRepr = computed(() => currentRepresentation.value)
    //console.log(currRepr)
    //const repr_name = computed(() => currRepr.value.name)
    //const stage = getStage()
    const isKeyFrame = computed(() => getKeyframe() !== null)
    //console.log(getKeyframe())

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
      var c = representations.filter(item => item.id === currentRepresentationName.value)[0].count
      c ++
      console.log(`create new representation ${currentRepresentationName.value}.${c}`)
      representations.filter(item => item.id === currentRepresentationName.value)[0].list
        .push({ 
          id: `${currentRepresentationName.value}.${c}`,
          name: `${currentRepresentationName.value}.${c}`,
          show: true,
          visible: true,
          properties: {
            selection: globals.representations.initSettings.selection,
            selectionText: '',
            style: globals.representations.initSettings.style,
            colorScheme: globals.representations.initSettings.colorScheme,
            color: globals.representations.initSettings.color,
            opacity: globals.representations.initSettings.opacity
          }
        })
      updateRepresentationProp(currentRepresentationName.value, 'count', c)

      /**************** */
      console.log(representations)
      /**************** */
    }

    onMounted(async () => {

      //currRepr = await ipcRenderer.invoke('curr-repr');
      //console.log(`currently working on ${currRepr}`)

    });

    return {
      //representations, 
      representationsList,
      isKeyFrame,
      //modelRepr, reprList,
      //selectRepresentation,
      createNewRepresentation,
      currentRepresentationName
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
    padding: 1rem;
    display: flex;
    justify-content: flex-end;
  }  
</style>