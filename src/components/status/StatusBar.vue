<template>
  <div id="status-bar">
    <div id="sb-tips">
      <i class="fa-regular fa-lightbulb" style="position:relative; margin-right:3px;"></i> Click on any area for getting some tiny hints
    </div>
    <div id="sb-info">
      <span id="sb-last-saved">{{ lastSaved }}</span>
      <i class="fa-solid fa-ellipsis-vertical" style="font-size:12px;"></i>
      <span id="sb-version">v{{ pckg.version }}</span>
    </div>
  </div>
</template>

<script>
import { inject, computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import useStatusBar from '@/modules/statusbar/useStatusBar'

export default {

  setup() {

    const { setMessage } = useStatusBar()
    const { getProperty } = structureSettings()

    const pckg = inject('$package')

    const lastSaved = computed(() => getProperty('lastSaved'))

    document.querySelector("#split-tml").addEventListener("mousedown", () => setMessage('timeline'))

    document.querySelector("#split-stg").addEventListener("mousedown", () => setMessage('stage'))

    document.querySelector("#split-ctrl").addEventListener("mousedown", () => setMessage('controls'))

    return {
      pckg, lastSaved
    }

  }


}
</script>

<style>

  #status-bar {
    width:100%; 
    height: 20px; 
    position:relative; 
    background:var(--sbar-background);
    z-index: 1;
    display: flex;
    border-top: 1px solid #4e4e4e;
    justify-content: space-between;
    user-select: none;
  }

  #sb-tips {
    padding: 3px 20px;
    color:var(--light-text);
    font-size:12px;
    width: auto;
    text-align: left;
  }

  #sb-info {
    color:var(--light-text);
    padding: 0 10px;
    text-align: right;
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

</style>