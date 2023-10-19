<template>
  <div id="handler" v-on:dblclick="visibility"></div>
</template>

<script>
import { ref, onMounted } from 'vue'
export default {
  setup() {

    const visible = ref(true)

    onMounted(() => {
      document.querySelector("#handler").addEventListener('mousedown', () => document.querySelector("#handler").style.cursor = 'grabbing')
      document.querySelector("#handler").addEventListener('mouseup', () => document.querySelector("#handler").style.cursor = 'grab')
    })

    const visibility = () => {
      visible.value = !visible.value
      document.querySelector("#tools-buttons").style.display = visible.value ? 'block' : 'none'

      // if case of unfolding and tools is out of stage (partially over timeline), reposition
      let stgh = document.querySelector("#stage").clientHeight
      let tpos = document.querySelector("#tools").offsetTop
      let th = document.querySelector("#tools").clientHeight
      if((stgh - th) < tpos) document.querySelector("#tools").style.top = `${stgh - th}px`

    }

    return { 
      visibility
    }
  }
}
</script>

<style>
  #handler {
    width: 45px;
    height: 5px;;
    background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII=');
    background-repeat: no-repeat;
    background-position-x: center;
    background-position-y: center;
    cursor: grab;
    padding: 10px;
  }
</style>