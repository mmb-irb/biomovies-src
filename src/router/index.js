import { createRouter, createWebHistory, createWebHashHistory } from 'vue-router'
import Home from '../views/Home.vue'
//import About from '../views/About.vue'
import VideoMenu from '../views/VideoMenu.vue'
import Main from '../views/Main.vue'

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
  }/*,
  {
    path: '/about',
    name: 'About',
    component: About
  }*/
]

const router = createRouter({
  //history: createWebHistory(process.env.BASE_URL),
  // electron only works with hash history
  history: process.env.IS_ELECTRON ? createWebHashHistory() : createWebHistory(),
  routes
})

export default router
