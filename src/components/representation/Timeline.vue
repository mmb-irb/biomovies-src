<template>
  <div id="timeline">
    <div class="grid">
        <div class="col-12 pt-5" style="color:#fff;">Timeline</div>
    </div>
  </div>
</template>

<script>
import { inject } from 'vue'
export default {
  setup() {

    /*const app_name = inject('$app_name')
    const app_version = inject('$app_version')

    const { ipcRenderer } = window.require("electron");
    const closeMyself = () => {
      ipcRenderer.send("close-modal");
    }

    return { app_name, app_version, closeMyself }*/

  }
}
</script>

<style>
  #timeline {
    position:absolute; 
    left:0; 
    top:75%; 
    width:100%; 
    height:25%; 
    background:#555; 
    z-index:1;
  }
</style>