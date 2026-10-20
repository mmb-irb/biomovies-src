<template>
  <div
    :class="containerClass"
    role="alert"
    aria-live="assertive"
    aria-atomic="true"
  >
    <div class="p-toast-message-content">
      <i :class="['p-toast-message-icon', icon]"></i>
      <div class="p-toast-message-text">
        <span class="p-toast-summary">{{ message.summary }}</span>
        <div class="p-toast-detail" v-html="message.detail"></div>
      </div>
      <button
        class="p-toast-icon-close p-link"
        @click="onCloseClick"
        v-if="message.closable !== false"
        type="button"
        v-ripple
      >
        <span class="p-toast-icon-close-icon pi pi-times"></span>
      </button>
    </div>
  </div>
</template>

<script>
import ToastMessage from "primevue/toast/ToastMessage.vue";
import { noticeIcon } from "@/components/custom/noticeIcons";

// The notices not tied to the timeline (the timeline's are TimelineNoticeMessage.vue), styled with the theme's notice
// colours (main.css, "toast"); Font Awesome icons like the rest of the app
export default {
  extends: ToastMessage,
  computed: {
    icon() {
      return noticeIcon(this.message.severity)
    }
  }
};
</script>