import { createApp } from 'vue'

// import PrimeVue and components
import PrimeVue from 'primevue/config'
import OrderList from 'primevue/orderlist'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import Textarea from 'primevue/textarea'
import Inplace from 'primevue/inplace'
import SpeedDial from 'primevue/speeddial'
import Dropdown from 'primevue/dropdown'
import ProgressSpinner from 'primevue/progressspinner'
import ProgressBar from 'primevue/progressbar'
import ColorPicker from 'primevue/colorpicker'
import Tooltip from 'primevue/tooltip'
import SplitButton from 'primevue/splitbutton'
import SelectButton from 'primevue/selectbutton'
import Checkbox from 'primevue/checkbox'
import Slider from 'primevue/slider'
import InputNumber from 'primevue/inputnumber'
import TabView from 'primevue/tabview'
import TabPanel from 'primevue/tabpanel'
import Dialog from 'primevue/dialog'
import InputSwitch from 'primevue/inputswitch'
import Badge from 'primevue/badge'
import ToastService from 'primevue/toastservice'

// custom components
import CustomToast from '@/components/custom/CustomToast'

import App from '@/App.vue'
import router from '@/router'
import { installConsoleHandle } from '@/modules/commands/runner'

// import PrimeVue resources
import 'primevue/resources/themes/saga-blue/theme.css'      
import 'primevue/resources/primevue.min.css'                
import 'primeicons/primeicons.css'                          
import 'primeflex/primeflex.css'
// import font awesome
import '@fortawesome/fontawesome-free/css/all.min.css'
// main css
import '@/css/main.css'
// package properties
import packageJson from '../package.json'

const app = createApp(App)
app.use(router)
app.use(PrimeVue, {ripple: true})
app.use(ToastService)

// create global components
app.component('OrderList', OrderList)
app.component('Button', Button)
app.component('InputText', InputText)
app.component('Textarea', Textarea)
app.component('Inplace', Inplace)
app.component('SpeedDial', SpeedDial)
app.component('Dropdown', Dropdown)
app.component('ProgressSpinner', ProgressSpinner)
app.component('ProgressBar', ProgressBar)
app.component('ColorPicker', ColorPicker)
app.component('SplitButton', SplitButton)
app.component('SelectButton', SelectButton)
app.component('Checkbox', Checkbox)
app.component('Slider', Slider)
app.component('InputNumber', InputNumber)
app.component('TabView', TabView)
app.component('TabPanel', TabPanel)
app.component('Dialog', Dialog)
app.component('InputSwitch', InputSwitch)
app.component('Badge', Badge)
app.component('CustomToast', CustomToast)

// create directives
app.directive('tooltip', Tooltip)

// the editor's commands in the DevTools console: biomovies.run(name, input) (roadmap item 9, modules/commands/runner.js)
installConsoleHandle()

//mount app
app.mount('#app')

// Every face of the app's fonts (css/main.css) loaded now, not when a text first needs it: a bold first needed while the
// main process was busy (saving a project of 1 GB) did not arrive in time and the dialog showed it in a serif font
try {
  document.fonts?.forEach(face => face.load().catch(() => {}))
} catch (e) {
  // the fallback fonts in main.css still apply
}
// provide / inject globally modules
app.provide('$router', router)
// provide / inject globally variables
app.provide('$package', packageJson)
