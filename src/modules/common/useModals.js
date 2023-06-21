import { reactive, ref } from 'vue'

const dialog = reactive({
  measurements: false,
  labels: false,
  block: false
})

const blockProperties = [
  {
    status: 'save_file',
    header: 'Saving file',
    message: (fn) => `Saving <strong>${fn}</strong> file, please wait.`
  },
  {
    status: 'save_file_trj',
    header: 'Saving file',
    message: (fn) => `Saving <strong>${fn}</strong> file, depending on the trajectory size, this process can take a while.`
  },
  {
    status: 'export_template',
    header: 'Exporting template',
    message: (fn) => `Exporting <strong>${fn}</strong> template, please wait.`
  }
]

const blockUI = reactive({
  header: '',
  message: ''
})

export default function useModals() {

  const openModal = function (label) {
    dialog[label] = true
  }

  const closeModal = function (label) {
    dialog[label] = false
  }

  const setBlockUI = function(status, fn) {
    const bps = blockProperties.filter(item => item.status === status)[0]
    blockUI.header =  bps.header
    blockUI.message = bps.message(fn) 
  }
  

  return { dialog, blockUI, openModal, closeModal, setBlockUI }

}