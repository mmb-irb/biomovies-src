<template>
  <router-view/>
</template>

<script>
import { runScriptFile } from '@/modules/commands/runner'

export default {
  setup() {
    // Debugging > Run Script... (main-process/scripts.js): a script of the editor's commands, on the start screen or in
    // the editor, so listened to here, where it is not removed with a project (roadmap item 9)
    window.ipcRenderer.on('run-script', (payload) => runScriptFile(payload))
  }
}
</script>

<style>
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
  position:absolute; left:0; top:0; width:100%; height:100%; overflow: hidden;
}
</style>
