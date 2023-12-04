<template>
  <div id="controls">
    <div style="height:100%;" v-if="isKeyFrame && currRepr && !isTransition && !isKeyFrameCaption">

        <img src="@/assets/error.png" class="controls-error" />

        <div class="controls-repr">
          <div>
            <Button icon="fa-solid fa-plus" @click="createNewRepresentation" v-tooltip.bottom="newr" />

            <!-- **************** -->
            <Button icon="fa-regular fa-circle-check" @click="showStage" v-tooltip.bottom="'TEST BUTTON'" />
            <!-- **************** -->

          </div>
          <div>
            <Button :icon="allVisible ? 'fa-regular fa-eye' : 'fa-regular fa-eye-slash'" class="mr-2" @click="toggleVisibility" v-tooltip.bottom="allVisible ? visibility[0] : visibility[1]" />
            <Button :icon="allShown ? 'fa-solid fa-angles-up' : 'fa-solid fa-angles-down'" @click="toggleCollapsed" :disabled="!allVisible" v-tooltip.left="allShown ? show[0] : show[1]" />
          </div>
        </div>

        <DynamicRepresentation
        v-for="(item, index) in representationsList"
        :key="index"
        :item="item"
        :parentName="parentName"
        />

        <!--<div class="controls-repr">
          <Button icon="fa-solid fa-plus" class="p-button-rounded" @click="createNewRepresentation" v-tooltip.bottom="newr" />
        </div>-->

        <TrajectoryControls v-if="isTraj == 'true'" :parentName="parentName" />

    </div>

    <div v-if="!isKeyFrame && !isKeyFrameCaption && !currCaption || !currRepr"> <img src="@/assets/error.png" class="controls-error" /> </div>

    <div class="mt-3 px-4 controls-message" v-if="!isKeyFrame && !isKeyFrameCaption && !currCaption || !currRepr" style="padding: 1rem!important;" id="ctrls-err">
      <img :src="tip_kf_img" >
      <span>Please, select a <strong>clip</strong> keyframe in the timeline to edit representations or descriptions</span>
    </div>

    <!--<div v-if="isKeyFrame && isTransition && !isKeyFrameCaption"> <img src="@/assets/error.png" class="controls-error" /> </div>

    <div class="mt-3 px-4 controls-message" v-if="isKeyFrame && isTransition && !isKeyFrameCaption" style="padding: 1rem!important;">
      <img :src="tip_kf_img" >
      <span>The representations of the transitions can't be edited, please select a keyframe</span>
    </div>-->

    <div v-if="isKeyFrameCaption && currCaption /*&& currRep === null*/">
      <img src="@/assets/error.png" class="controls-error" />
      <Caption :caption="currCaption" />
    </div>
    
  </div>
</template>

<script>
import { computed, reactive, toRefs /*, onMounted*/ } from 'vue'
import useStage from '@/modules/ngl/useStage'
import useRepresentations from '@/modules/representations/useRepresentations'
import useComponents from '@/modules/ngl/useComponents'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import useStructureHistory from '@/modules/structure/useStructureHistory'
import drawRepresentation from '@/modules/ngl/drawRepresentation'
import commonUtils from '@/modules/utils/common'
import structureHistory from '@/modules/structure/structureHistory'
import globals from '@/globals'
import DynamicRepresentation from '@/components/controls/DynamicRepresentation'
import Caption from '@/components/controls/Caption'
import TrajectoryControls from '@/components/controls/TrajectoryControls'

import commonRepresentations from '@/modules/representations/commonRepresentations'

export default {
  components: { DynamicRepresentation, Caption, TrajectoryControls },
  props: ["isTraj"],
  setup(props) {

    //const { ipcRenderer } = window.require("electron");

    const { getStage } = useStage()
    const { currentRepresentationName, setVisibilityClip } = useRepresentations()
    const { timeline, getKeyframe, getKeyframeC, setLoading, getProperty, getTimeline, getSettings, setSaved } = structureSettings()
    const { /*representations,*/ addNewRepresentation, getClipRepresentations, checkTransAndInsertToRepr, getStorage } = structureStorage()
    const { initHistory } = useStructureHistory()
    const { currentComponentName } = useComponents()
    const { drawNewRepresentation, drawTransitionRepresentations } = drawRepresentation()
    const { generateStructure } = commonUtils()
    const { pushToHistory } = structureHistory()

    const { cloneRepresentation } = commonRepresentations()

    console.log("controls loaded")

    const allStructure = generateStructure(getStorage(), getTimeline(), getSettings())
    initHistory(allStructure)

    const tooltips = reactive({
      visibility: ['Hide all', 'Show all'],
      show: ['Collapse all', 'Expand all'],
      newr: 'Create new representation'
    })

    /*ipcRenderer.on("full-screen", async (event, state) => {
        if(state) document.querySelector("#controls").style.display = 'none';
        else document.querySelector("#controls").style.display = 'block';
    });*/

    // trick to give time to show the progress spinner
    setTimeout(() => setLoading(false), 1000)

     // dirty trick for "resetting" the timeline and avoid firtst time error when perspective == orthographic
    setTimeout(() => {
      timeline.object.setTime(1)
      timeline.object.setTime(0)
    }, 100 )

    //const isProject = ref(props.isProject)

    const stage = getStage()
    const representationsList = computed(() => {
      //try {
        //return representations.filter(item => item.id === currentRepresentationName.value)[0].list
        return getClipRepresentations(currentRepresentationName.value)
      /*} catch {
        return []
      }*/
    })
    const currRepr = computed(() => currentRepresentationName.value )
    const isKeyFrame = computed(() => getKeyframe() !== null)
    const isKeyFrameCaption = computed(() => getKeyframeC() !== null)
    const isTransition = computed(() => getKeyframe() !== null && getKeyframe() !== undefined && getKeyframe().includes('trans'))
    const currCompName = computed(() => currentComponentName.value)
    const currCaption = computed(() => getProperty('currentCaption'))
    const tip_kf_img = computed(() => require(`@/assets/representations/tip_kf_${getProperty('theme')}.png`))

    const parentName = computed(() => currentRepresentationName.value ? currentRepresentationName.value : 'repr_1')
    //const parentName = currentRepresentationName.value

    const allVisible = computed(() => {
      /*console.log(representations)
      console.log(currentRepresentationName.value)*/
      //try {
        //var all_visibles = representations.filter(item => item.id === currentRepresentationName.value)[0].list.map(item => (item.visible))
        var all_visibles = getClipRepresentations(currentRepresentationName.value).map(item => (item.visible))
        return all_visibles.every(item => item === true)
      /*} catch {
        return true
      }*/
    })
    const allShown = computed(() => {
      //try {
        //var all_shown = representations.filter(item => item.id === currentRepresentationName.value)[0].list.map(item => (item.show))
        var all_shown = getClipRepresentations(currentRepresentationName.value).map(item => (item.show))
        return all_shown.every(item => item === true)
      /*} catch {
        return true
      }*/
    })

    const createNewRepresentation = () => {
      var o = addNewRepresentation(currentRepresentationName.value)
      var comp = stage.getComponentsByName(currCompName.value).list[0]
      //console.log(o.props)
      const props = {
          sele: o.props.selection.id,
          radius: o.props.radius / 10,
          opacity: o.props.opacity,
          visible: true,
          color: o.props.colorScheme.id,
      }
      drawNewRepresentation(comp, globals.representations.initRepresentation.style, o.name, props)
      // check if associated transition
      const trans = checkTransAndInsertToRepr(currentRepresentationName.value, o.name, o.props)
      //console.log(trans)
      if(trans.in || trans.out)
        drawTransitionRepresentations(trans, comp, globals.representations.initRepresentation.style, props)

      // set saved to false & update history
      setSaved(false)
      pushToHistory('representations', { item_type: 'new', action: 'add' })      

    }

    const updateShow = (val) => {
      //var list = representations.filter(item => item.id === currentRepresentationName.value)[0].list
      var list = getClipRepresentations(currentRepresentationName.value)
      list.forEach(item => {
        item.show = val
      });
    }

    const toggleVisibility = () => {
      var visibility = allVisible.value ? false : true
      //var list = representations.filter(item => item.id === currentRepresentationName.value)[0].list
      var list = getClipRepresentations(currentRepresentationName.value)
      list.forEach(item => {
        item.visible = visibility
      });

      setVisibilityClip(stage, currentRepresentationName.value, visibility)

      if(!visibility) updateShow(false)
    }

    const toggleCollapsed = () => {
      var show = allShown.value ? false : true
      updateShow(show)
    }

    const showStage = () => {
      console.log(stage)

      const currComp = stage.getComponentsByName(currCompName.value).list[0]

      let newProps
      const re = new RegExp(`${currRepr.value}.*`, 'gm')
      for(const item of stage.getRepresentationsByName(re).list) {
          //currComp.removeRepresentation(item)
          console.log(item)

          newProps = {
            sele: item.repr.selection.string,
            radius: item.repr.radiusSize,
            opacity: item.repr.opacity,
            visible: item.repr.visible,
            color: (item.repr.colorScheme === 'uniform') ? item.repr.colorValue : item.repr.colorScheme
          }

          cloneRepresentation(stage, item.parameters.name, item.repr.type, newProps)


          currComp.removeRepresentation(item)

      }

      /*var newProps = {
          //sele: (o.properties.selection.id === 'custom') ? o.properties.selectionText : o.properties.selection.id,
          sele: sele,
          radius: o.properties.radius / 10,
          opacity: o.properties.opacity,
          visible: o.visible,
          color: (o.properties.colorScheme.id === 'uniform') ? o.properties.color : o.properties.colorScheme.id,
      }
      cloneRepresentation(stage, o.name, o.properties.style.id, newProps)*/


    }

    /*onMounted(async () => {

    });*/

    return {
      ...toRefs(tooltips),
      representationsList,
      currRepr, isKeyFrame, isKeyFrameCaption, isTransition, currCaption, tip_kf_img,
      allVisible, allShown,
      createNewRepresentation, toggleVisibility, toggleCollapsed,
      currentRepresentationName, parentName,
      // **********
      showStage
    }

  }
}
</script>

<style>
  #controls { 
    /*position:absolute; 
    left:75%; 
    top:0; 
    width:25%; 
    height:80%; */
    width:100%; 
    height:100%;
    background:var(--black-background); 
    z-index:1;
    overflow-y: auto!important;
    overflow-x: hidden;
  }
  .controls-repr { 
    padding: .5rem;
    display: flex;
    justify-content: space-between;
  } 
  .controls-repr .p-button.p-button-icon-only { padding:.2rem 0; width: 1.8rem; font-size:14px}
  .controls-message { 
    user-select: none; 
    background-color: var(--table-odd); 
    border: 1px solid var(--light-text); 
    border-radius: 5px; 
    margin:1rem; 
    display: flex;
    justify-content: space-between;
  }
  .controls-message img { height: 100%; }
  .controls-message span { padding-left: 1rem; text-align: left; }
  .controls-error { width:50%; display: none; margin: 1rem auto; opacity: .5;}
</style>