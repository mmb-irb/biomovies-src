import { reactive } from 'vue'

const flags = reactive({
    stageLoaded: false,
    timelineLoaded: false,
    legendEnabled: false, 
    rotationsEnabled: false, 
    letterboxingEnabled: false,
    selectingAtom: false
})

export default function useFlags() {

  const setFlagStatus = function (label, status) {
    flags[label] = status
  }

  return { flags, setFlagStatus }

}