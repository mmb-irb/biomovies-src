<template>
  <!-- banner of the start dialog and of the project loader -->
  <div class="ss-banner">
    <img :src="logo" alt="" class="ss-logo" />
    <div class="ss-banner-text">
      <div class="ss-name">{{ pckg.name }}</div>
      <div class="ss-subtitle">{{ pckg.versionName }}</div>
    </div>
    <div class="ss-version">v{{ pckg.version }}</div>
  </div>
</template>

<script>
import { inject } from 'vue'
// fully opaque white logo (logo_white.png is 40% transparent by itself)
import logo from '@/assets/logo_white_100.png'

export default {
  name: 'StartBanner',
  setup() {
    const pckg = inject('$package')
    return { pckg, logo }
  }
}
</script>

<style>
.ss-banner { display: flex; align-items: center; gap: 16px; padding: 22px 26px; background: linear-gradient(135deg, #6b9080, #4c6b5e); color: #fff; }
.ss-logo { height: 54px; }
.ss-banner-text { flex: 1; }
.ss-name { font-size: 28px; font-weight: 600; letter-spacing: .5px; }
.ss-subtitle { font-size: 13px; opacity: .8; }
.ss-version { align-self: flex-start; font-size: 12px; opacity: .85; }
</style>
