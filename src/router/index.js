import { createRouter, createWebHistory, createWebHashHistory } from 'vue-router'
import Home from '../views/Home.vue'
//import List from '../views/List.vue'
import About from '../views/About.vue'
import VideoMenu from '../views/VideoMenu.vue'
import Main from '../views/Main.vue'
/*import Controls from '../views/Controls.vue'
import Timeline from '../views/Timeline.vue'*/

const routes = [
  {
    path: '/',
    name: 'Home',
    component: Home
  },
  /*{
    path: '/list',
    name: 'List',
    component: List
  },*/
  {
    path: '/main',
    name: 'Main',
    component: Main,
    props: true
  },
  /*{
    path: '/controls',
    name: 'Controls',
    component: Controls,
    props: true
  },
  {
    path: '/timeline',
    name: 'Timeline',
    component: Timeline,
    props: true
  },*/
  {
    path: '/video/:type',
    name: 'VideoMenu',
    component: VideoMenu,
    props: true
  },
  {
    path: '/about',
    name: 'About',
    component: About
  }
]

const router = createRouter({
  //history: createWebHistory(process.env.BASE_URL),
  history: process.env.IS_ELECTRON ? createWebHashHistory() : createWebHistory(),
  //history: createWebHashHistory(),
  routes
})

export default router
