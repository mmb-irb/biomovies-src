<template>
  <!-- The timeline's notices (toast.add with group 'timeline': New, transitions, align, remove, split, join...), drawn
       as a bar docked at the bottom of the stage (MolstarViewport.vue), just above the stage/timeline divider: next to
       the timeline without covering it (under the toolbar, it covered the ruler where the cursor is dragged). The other
       notices stay toasts (CustomToast.vue). Same toast service, so a notice only picks its group. -->
  <div class="tml-notice" v-bind="$attrs">
    <transition-group name="tml-notice" tag="div">
      <TimelineNoticeMessage
        v-for="msg of messages"
        :key="msg.id"
        :message="msg"
        @close="remove($event)"
      />
    </transition-group>
  </div>
</template>

<script>
import Toast from "primevue/toast/Toast.vue";
import TimelineNoticeMessage from "@/components/custom/TimelineNoticeMessage.vue";
import ToastEventBus from "primevue/toasteventbus";

let noticeIdx = 0

export default {
  extends: Toast,
  components: {
    TimelineNoticeMessage,
  },
  // (with Toast's own listeners, its mounted / beforeUnmount run too) the notices closed by tag (timelineNoticeBus.js)
  mounted() {
    ToastEventBus.on('remove-notice', this.onRemoveNotice)
  },
  beforeUnmount() {
    ToastEventBus.off('remove-notice', this.onRemoveNotice)
  },
  methods: {
    onRemoveNotice(tag) {
      if(tag) this.messages = this.messages.filter(item => item.tag !== tag)
    },
    // one notice at a time: a new one replaces the one shown
    add(message) {
      if(message.id == null) message.id = `tml-notice-${noticeIdx++}`
      this.messages = [message]
    },
    // (Toast's own remove splices index -1, i.e. the last notice, when the one closing was already replaced)
    remove(message) {
      this.messages = this.messages.filter(item => item !== message)
    }
  }
};
</script>

<style>
  .tml-notice { position: absolute; left: 0; right: 0; bottom: 0; z-index: 15; }
  .tml-notice > div { position: relative; }
  .tml-notice-enter-active, .tml-notice-leave-active { transition: opacity .15s ease, transform .15s ease; }
  .tml-notice-leave-active { position: absolute; left: 0; right: 0; bottom: 0; }
  .tml-notice-enter-from, .tml-notice-leave-to { opacity: 0; transform: translateY(4px); }
  @media (prefers-reduced-motion: reduce) {
    .tml-notice-enter-active, .tml-notice-leave-active { transition: none; }
  }
</style>
