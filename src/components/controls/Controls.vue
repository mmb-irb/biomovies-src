<template>
  <div id="controls" @pointerdown="pressOutsideCards">
    <!-- a column at least as tall as the panel: the trajectory switch (TrajectoryControls.vue) stays at its bottom, and
         over the representations (sticky) when they need a scroll -->
    <div class="controls-reprs" v-if="showRepresentations">

        <img src="@/assets/error.png" class="controls-error" />

        <div class="controls-repr">
          <div>
            <Button icon="fa-solid fa-plus" @click="createNewRepresentation" v-tooltip.bottom="newr" />
            <!-- the representation copied with a card's "Copy to other clips" (representationClipboard.js), only then -->
            <Button v-if="clipboard.copied" icon="fa-solid fa-paste" class="ml-2" @click="pasteRepresentation" v-tooltip.bottom="`Paste representation: ${clipboard.copied.label}`" />
          </div>
          <!-- the clip's name as the assistant gives it (timeline/itemNames.js) -->
          <div v-if="clipName" class="controls-clip-name">{{ clipName }}</div>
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

        <template v-if="isTraj == 'true'">
          <div class="controls-trj-spacer"></div>
          <TrajectoryControls :parentName="parentName" />
        </template>

    </div>

    <div v-if="showMessage"> <img src="@/assets/error.png" class="controls-error" /> </div>

    <div class="mt-3 px-4 controls-message" v-if="showMessage" style="padding: 1rem!important;" id="ctrls-err">
      <!-- the timeline cursor on a clip (themed: the timeline's colours, the first structure's first clip colour) -->
      <svg class="controls-tip" viewBox="0 0 75 73" width="75" height="73">
        <rect x="0" y="0" width="75" height="16" style="fill: var(--tml-header)" />
        <line v-for="x in [12, 37.5, 63]" :key="x" :x1="x" :x2="x" y1="10" y2="16" style="stroke: var(--tml-tick)" stroke-width="1" />
        <rect x="0" y="16" width="75" height="57" style="fill: var(--tml-fill)" />
        <rect x="0" y="27" width="75" height="36" style="fill: var(--tml-row)" />
        <rect x="9" y="31" width="57" height="28" rx="3" :fill="tipClipColor" />
        <line x1="37.5" x2="37.5" y1="4" y2="73" :stroke="tipCursorColor" stroke-width="1.5" />
        <rect x="33.5" y="1" width="8" height="12" rx="1" :fill="tipCursorColor" />
      </svg>
      <span v-if="preparing && !playing"><strong>{{ preparing[0].toUpperCase() + preparing.slice(1) }}</strong> is being prepared on the stage: its representations can be edited in a moment</span>
      <span v-else-if="playing">The timeline is <strong>playing</strong>: stop it and place the timeline <strong>cursor</strong> on a <strong>clip</strong> to edit its representations</span>
      <span v-else-if="cursorOnTransition && cursorItemName">The cursor is on <strong>{{ cursorItemName.name.toLowerCase() }}</strong><template v-if="cursorItemName.detail"> ({{ cursorItemName.detail }})</template>, which shows the clips next to it: place the timeline <strong>cursor</strong> on a <strong>clip</strong> to edit its representations</span>
      <span v-else-if="cursorOnTransition">The cursor is on a <strong>transition</strong> or a <strong>fade</strong>, which show the clips next to them: place the timeline <strong>cursor</strong> on a <strong>clip</strong> to edit its representations</span>
      <span v-else>Place the timeline <strong>cursor</strong> on a <strong>clip</strong> to edit its representations, or select a <strong>description</strong> keyframe to edit it</span>
    </div>

    <!--<div v-if="isKeyFrame && isTransition && !isKeyFrameCaption"> <img src="@/assets/error.png" class="controls-error" /> </div>

    <div class="mt-3 px-4 controls-message" v-if="isKeyFrame && isTransition && !isKeyFrameCaption" style="padding: 1rem!important;">
      <img :src="tip_kf_img" >
      <span>The representations of the transitions can't be edited, please select a keyframe</span>
    </div>-->

    <div v-if="showCaption">
      <img src="@/assets/error.png" class="controls-error" />
      <Caption :caption="currCaption" />
    </div>
    
  </div>
</template>

<script>
import { computed, reactive, toRefs, watch /*, onMounted*/ } from 'vue'
import useRepresentations from '@/modules/representations/useRepresentations'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'
import useStructureHistory from '@/modules/structure/useStructureHistory'
import { stageWindowStatus } from '@/modules/structure/stageWindowState'
import { newRepresentationProperties, copyRepresentationProperties } from '@/modules/representations/representationProperties'
import { representationClipboard, sameRepresentation } from '@/modules/representations/representationClipboard'
import { notify } from '@/modules/common/notify'
import commonUtils from '@/modules/utils/common'
import structureHistory from '@/modules/structure/structureHistory'
import globals from '@/globals'
import DynamicRepresentation from '@/components/controls/DynamicRepresentation'
import Caption from '@/components/controls/Caption'
import TrajectoryControls from '@/components/controls/TrajectoryControls'
import { cursorClip, cursorItem, timelineRevision } from '@/modules/timeline/cursorClip'
import { itemName } from '@/modules/timeline/itemNames'
import { isTimelinePlaying } from '@/modules/timeline/useTimeline'
import { clipColor } from '@/modules/timeline/clipColors'
import { clearStripRepresentation } from '@/modules/representations/sequenceSelection'

export default {
  components: { DynamicRepresentation, Caption, TrajectoryControls },
  props: ["isTraj"],
  setup(props) {

    //const { ipcRenderer } = window.require("electron");

    const { currentRepresentationName, setCurrentRepresentation, addRepresentationToClip, changeRepresentation } = useRepresentations()
    const { timeline, getKeyframe, getKeyframeC, setLoading, getProperty, getTimeline, getSettings, setSaved } = structureSettings()
    const { /*representations,*/ getClipRepresentations, getStorage, getKeyframeInfo } = structureStorage()
    const { initHistory } = useStructureHistory()
    const { generateStructure } = commonUtils()
    const { pushToHistory, history } = structureHistory()

    console.log("controls loaded")

    // the project's first history entry, once (a new project's history is emptied before it opens: Home.vue): shown
    // again while the project is open, the panel would add a second "first" entry
    if(!history.stack.length) initHistory(generateStructure(getStorage(), getTimeline(), getSettings()))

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
    const isTransition = computed(() => getKeyframe() !== null && getKeyframe() !== undefined && getKeyframeInfo(getKeyframe())?.parentKind === 'transition')
    const currCaption = computed(() => getProperty('currentCaption'))
    // what the panel shows: a clip keyframe's representations, a description keyframe's properties, or else the
    // message telling how to start. The message used to have its own condition (`!isKeyFrame && !isKeyFrameCaption &&
    // !currCaption || !currRepr`), which is false when nothing is selected but currentCaption still holds its default
    // ('caption_1', set on every project load, see structureSettings.js), so a project opened with nothing selected
    // showed an empty panel; it is now simply "neither of the other two" (which also covers a transition keyframe)
    //
    // With no keyframe selected, the panel edits the clip under the timeline cursor once the cursor rests
    // (modules/timeline/cursorClip.js; roadmap item 17): the current clip (currentRepresentationName, which the panel's
    // components and the measurement tools read) follows it. A selected keyframe still decides, as before; on a
    // transition, a fade or a blank part the message is shown. Anything that sets the current clip while nothing is
    // selected (creating or removing an item) is put back to the clip under the cursor, which is what the panel shows.
    const nothingSelected = computed(() => !isKeyFrame.value && !isKeyFrameCaption.value)
    watch([cursorClip, nothingSelected, currRepr], ([clip, none, curr]) => {
      if(none && curr !== clip) setCurrentRepresentation(clip)
    }, { immediate: true })
    const atCursor = computed(() => nothingSelected.value && !!cursorClip.value && currRepr.value === cursorClip.value)
    // while the timeline plays the panel shows a message: it does not follow the playback (it would be rebuilt at every
    // clip), and the clip where the playback started is no longer the one on the stage
    const playing = computed(() => isTimelinePlaying())
    // the clip at the cursor still being drawn (only the items near the cursor are on the stage, structure/stageWindow.js):
    // edited once it is there, so that what the panel changes is also on the stage
    const preparing = computed(() => !!currRepr.value && stageWindowStatus.waiting === currRepr.value ? stageWindowStatus.name : null)
    const showRepresentations = computed(() => !playing.value && !preparing.value && !!currRepr.value && !isKeyFrameCaption.value && (isKeyFrame.value ? !isTransition.value : atCursor.value))
    const showCaption = computed(() => !playing.value && isKeyFrameCaption.value && !!currCaption.value)
    const showMessage = computed(() => !showRepresentations.value && !showCaption.value)
    const cursorOnTransition = computed(() => nothingSelected.value && cursorItem.value?.kind === 'transition')
    // the names of the clip shown and of the transition or fade under the cursor, as the assistant gives them (their
    // numbers in time order follow the timeline's redraws: an item added, moved or removed)
    const clipName = computed(() => {
      void timelineRevision.value
      return showRepresentations.value ? itemName(currRepr.value)?.name || null : null
    })
    const cursorItemName = computed(() => {
      void timelineRevision.value
      return cursorOnTransition.value ? itemName(cursorItem.value?.id) : null
    })
    const tipClipColor = computed(() => clipColor(0, 0, getProperty('theme')))
    const tipCursorColor = computed(() => globals.themeColors.timeline.timelineStyle.strokeColor[getProperty('theme')] || '#ffffff')

    // parentName's only consumers (DynamicRepresentation/TrajectoryControls, above)
    // are rendered exclusively behind this file's v-if="... && currRepr && ..." guard,
    // and currRepr is exactly currentRepresentationName.value -- so it's always truthy
    // wherever parentName is actually read. The previous ternary's 'repr_1' fallback
    // was a leftover from the old id-string format (stale even on its own terms once
    // Phase 7b-ii-c-5 flipped ids to opaque id_N) and, being unreachable, masked rather
    // than handled the case it was written for.
    const parentName = computed(() => currentRepresentationName.value)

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

    // "Add a new representation to the current clip" button: every atom in ball+stick (representationProperties.js), in
    // the clip and its transitions (useRepresentations.js addRepresentationToClip, also the addRepresentation command's)
    const createNewRepresentation = async () => {
      await addRepresentationToClip(currentRepresentationName.value, newRepresentationProperties())

      // set saved to false & update history
      setSaved(false)
      pushToHistory('representations', { item_type: 'new', action: 'add' })

    }

    // the representation in biomovies' clipboard (a card's "Copy to other clips"), added to the clip on screen; not to a
    // clip that already has an identical one (a notice says so)
    const clipboard = representationClipboard
    const pasteRepresentation = async () => {
      const copied = clipboard.copied
      const clip = currentRepresentationName.value
      if(!copied || !clip) return
      if(getClipRepresentations(clip).some(item => sameRepresentation(item.properties, copied.properties))) {
        notify({ severity: 'warn', summary: 'Not pasted', detail: `This clip already has this representation (${copied.label}).`, group: 'bc', life: 6000 })
        return
      }
      await addRepresentationToClip(clip, copyRepresentationProperties(copied.properties), { visible: copied.visible })
      setSaved(false)
      pushToHistory('representations', { item_type: 'paste', action: 'add' })
    }

    const updateShow = (val) => {
      //var list = representations.filter(item => item.id === currentRepresentationName.value)[0].list
      var list = getClipRepresentations(currentRepresentationName.value)
      list.forEach(item => {
        item.show = val
      });
    }

    // Hide all / Show all: as each representation's eye button (DynamicRepresentation.vue), on the stage and in the
    // clip's transitions, one undo step (it used to change only the stored flags: the stage kept them as they were)
    const toggleVisibility = async () => {
      const visibility = !allVisible.value
      const clip = currentRepresentationName.value
      const changes = getClipRepresentations(clip)
        .filter(item => item.visible !== visibility)
        .map(item => changeRepresentation(clip, item.id, { visible: visibility }))

      if(!visibility) updateShow(false)

      // the storage has changed at once (changeRepresentation), the stage follows
      setSaved(false)
      pushToHistory('representations', { item_type: 'visibility', action: 'modify' })
      await Promise.all(changes)
    }

    const toggleCollapsed = () => {
      var show = allShown.value ? false : true
      updateShow(show)
    }

    // a press in the panel outside the cards unselects the representation the sequence strip shows (a press on a card
    // selects it: DynamicRepresentation.vue)
    const pressOutsideCards = (event) => {
      if(!event.target.closest('.block-repr')) clearStripRepresentation(currentRepresentationName.value)
    }

    /*onMounted(async () => {

    });*/

    return {
      showRepresentations, showCaption, showMessage,
      ...toRefs(tooltips),
      representationsList,
      currRepr, isKeyFrame, isKeyFrameCaption, isTransition, currCaption, cursorOnTransition, clipName, cursorItemName, playing, preparing, tipClipColor, tipCursorColor,
      allVisible, allShown,
      createNewRepresentation, clipboard, pasteRepresentation, toggleVisibility, toggleCollapsed, pressOutsideCards,
      currentRepresentationName, parentName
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
  .controls-reprs { min-height: 100%; display: flex; flex-direction: column; }
  /* fills the room left under the representations, 10 px at least */
  .controls-trj-spacer { flex: 1 0 10px; }
  .controls-repr { 
    padding: .5rem;
    display: flex;
    justify-content: space-between;
  } 
  .controls-repr .p-button.p-button-icon-only { padding:.2rem 0; width: 1.8rem; font-size:14px}
  .controls-clip-name { align-self: center; color: var(--light-text); font-size: 13px; font-weight: 600; user-select: none; white-space: nowrap; opacity: .6; }
  .controls-message { 
    user-select: none; 
    background-color: var(--table-odd); 
    border: 1px solid var(--light-text); 
    border-radius: 5px; 
    margin:1rem; 
    display: flex;
    justify-content: space-between;
  }
  .controls-message img, .controls-message .controls-tip { height: 100%; flex: none; border-radius: 3px; }
  .controls-message span { padding-left: 1rem; text-align: left; min-width: 0; overflow-wrap: break-word; }
  /* The panel can be dragged down to 180 px (narrower, Main.vue swaps the message for the error image): next to the
     75 px image there is no room for the text below ~300 px, so the image goes on top and the font follows the panel
     width (100cqi = #controls' width; the box takes 66 px of margins, border and padding; "representations", the
     longest word, is ~8.5 em wide), from 16 px down to 12 px */
  #controls { container-type: inline-size; }
  @container (max-width: 300px) {
    .controls-message { flex-direction: column; align-items: center; }
    .controls-message img, .controls-message .controls-tip { height: auto; }
    .controls-message span { padding: .5rem 0 0 0; font-size: clamp(12px, calc((100cqi - 66px) / 8.5), 16px); }
  }
  .controls-error { width:50%; display: none; margin: 1rem auto; opacity: .5;}
</style>