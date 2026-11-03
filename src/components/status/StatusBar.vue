<template>
  <div id="status-bar">
    <div id="sb-tips">
      <i class="fa-regular fa-lightbulb" style="position:relative; margin-right:3px;"></i> Click on any area for getting some tiny hints
    </div>
    <div id="sb-info">
      <span id="sb-last-saved">{{ lastSaved }}</span>
      <i class="fa-solid fa-ellipsis-vertical text-white-alpha-70" style="font-size:12px;"></i>
      <span id="sb-version">v{{ pckg.version }}</span>
      <!-- a newer release (main-process/updates.js): the update window -->
      <span v-if="update.release" id="sb-update" :title="`biomovies ${update.release.version} is available: click to see what is new and update`" @click="openUpdateWindow"><i class="fa-solid fa-circle-arrow-up"></i> {{ update.release.version }}</span>
    </div>
    <div id="sb-theme" @click="switchTheme">
      <i class="fa-solid fa-circle-half-stroke"></i>
    </div>
  </div>
</template>

<script>
import { inject, computed, onMounted } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useStatusBar from '@/modules/statusbar/useStatusBar'
import { updateState, openUpdateWindow } from '@/modules/common/updates'

export default {

  setup() {

    const { setMessage, changeTheme } = useStatusBar()
    const { getProperty } = structureSettings()

    const pckg = inject('$package')

    const lastSaved = computed(() => getProperty('lastSaved'))

    document.querySelector("#split-tml").addEventListener("mouseover", () => setMessage('timeline'))

    document.querySelector("#stage").addEventListener("mouseover", () => setMessage('stage'))

    document.querySelector("#tools").addEventListener("mouseover", () => setMessage('tools'))

    document.querySelector("#split-ctrl").addEventListener("mouseover", () => setMessage('controls'))

    document.querySelector(".gutter-vertical").addEventListener("mouseover", () => setMessage('gvertical'))
    
    document.querySelector(".gutter-horizontal").addEventListener("mouseover", () => setMessage('ghorizontal'))

    // the corner handle lives inside the divider above: stop its message from being replaced by the divider's one
    const gutterCorner = document.querySelector(".gutter-corner")
    if(gutterCorner) gutterCorner.addEventListener("mouseover", (e) => { e.stopPropagation(); setMessage('gcorner') })

    const switchTheme = () => {
      changeTheme()
    }

    // 
    onMounted(() => changeTheme(getProperty('theme')))

    const update = updateState

    return {
      pckg, lastSaved, update, openUpdateWindow,
      switchTheme
    }

  }


}
</script>

<style>

  #status-bar {
    width:100%; 
    height: 20px; 
    position:relative; 
    background: var(--sbar-background);
    z-index: 1;
    display: flex;
    border-top: 1px solid var(--sbar-border);
    justify-content: space-between;
  }

  /* a small green pill, readable on the dark and the light theme */
  #sb-update {
    margin-left: 8px;
    padding: 0 7px;
    border-radius: 8px;
    background: #4c6b5e;
    color: #fff;
    font-size: 12px;
    cursor: pointer;
  }

  #sb-theme {
    position: absolute;
    right:0;
    width:30px;
    height: 100%;
    background: var(--light-text);
    color: var(--dark-text);
    font-size: 15px;
    padding-top: 2px;
    cursor: pointer;
  }

  /* one line: a hint longer than the window ends in an ellipsis instead of wrapping out of the 20 px bar */
  #sb-tips {
    padding: 3px 20px;
    color:var(--light-text);
    font-size:12px;
    width: auto;
    flex: 1 1 auto;
    min-width: 0;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: left;
    user-select: none;
  }

  #sb-info {
    color:var(--light-text);
    padding: 0 40px 0 0;
    text-align: right;
    user-select: none;
    flex-shrink: 0;
    white-space: nowrap;
  }

  #sb-last-saved {
    color: var(--sbar-last-saved);
    font-size:14px;
    margin-right: 7px;
  }

  #sb-version {
    color:var(--sbar-version);
    font-size:14px;
    margin-left: 7px;
    font-weight: bold;
  }

  .img-sbar {
    filter: invert(0%);
  }

</style>