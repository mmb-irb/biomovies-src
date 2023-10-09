<template>
  <div id="status-bar">
    <div id="sb-tips">
      <i class="fa-regular fa-lightbulb" style="position:relative; margin-right:3px;"></i> Click on any area for getting some tiny hints
    </div>
    <div id="sb-info">
      <span id="sb-last-saved">Remember to save your project!</span>
      <i class="fa-solid fa-ellipsis-vertical" style="font-size:12px;"></i>
      <span id="sb-version">v{{ pckg.version }}</span>
    </div>
  </div>
</template>

<script>
import { inject } from 'vue'
import useStatusBar from '@/modules/statusbar/useStatusBar'

export default {

  setup() {

    const { setMessage } = useStatusBar()

    const pckg = inject('$package')

    document.querySelector("#split-tml").addEventListener("mousedown", () => {
      //console.log('timeline clicked!!!')
      setMessage('timeline')
    });

    document.querySelector("#split-stg").addEventListener("mousedown", () => {
      //console.log('stage clicked!!!')
      setMessage('stage')
    });

    document.querySelector("#split-ctrl").addEventListener("mousedown", () => {
      //console.log('controls clicked!!!')
      setMessage('controls')
    });

    return {
      pckg
    }

  }


}
</script>

<style>

  #status-bar {
    width:100%; 
    height: 20px; 
    position:relative; 
    background:#363636;
    z-index: 1;
    display: flex;
    border-top: 1px solid #4e4e4e;
    justify-content: space-between;
  }

  #sb-tips {
    padding: 3px 20px;
    color:#fff;
    font-size:12px;
    width: auto;
    text-align: left;
  }

  #sb-info {
    color:#fff;
    padding: 0 10px;
    text-align: right;
  }

  #sb-last-saved {
    color:#858585;
    font-size:14px;
    margin-right: 7px;
  }

  #sb-version {
    color:#a3a3a3;
    font-size:14px;
    margin-left: 7px;
    font-weight: bold;
  }

</style>