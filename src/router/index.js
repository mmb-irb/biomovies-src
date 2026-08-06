import { createRouter, createWebHashHistory } from 'vue-router'
import Home from '../views/Home.vue'
//import About from '../views/About.vue'
import VideoMenu from '../views/VideoMenu.vue'
import Main from '../views/Main.vue'
// Dev-only Molstar migration route -- not reachable from the real app UI, used to
// grow MolstarViewport.vue toward parity in isolation (see molstar-migration plan)
import MolstarViewport from '../components/representation/MolstarViewport.vue'

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home,
    props: true
  },
  {
    path: '/main',
    name: 'Main',
    component: Main,
    props: true
  },
  {
    path: '/video/:type',
    name: 'VideoMenu',
    component: VideoMenu,
    props: true
  },
  {
    path: '/molstar-spike',
    name: 'MolstarSpike',
    component: MolstarViewport,
    props: (route) => ({ path: route.query.path, trajPath: route.query.trajPath })
  }/*,
  {
    path: '/about',
    name: 'About',
    component: About
  }*/
]

const router = createRouter({
  // electron only works with hash history
  history: createWebHashHistory(),
  routes
})

export default router
