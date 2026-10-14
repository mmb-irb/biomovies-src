<template>
  <!-- A still picture of the editor (empty stage with the tools strip, controls panel, timeline), dimmed, used behind
       the start dialog (Home.vue) and the project loader (LoaderProject.vue), so going from the start screen to the
       editor never shows a blank page. Colours follow Main.vue's layout. -->
  <div class="ss-editor" aria-hidden="true">
    <div class="ss-top">
      <div class="ss-stage"><div class="ss-tools"></div></div>
      <div class="ss-controls"></div>
    </div>
    <div class="ss-timeline">
      <div class="ss-tml-toolbar"></div>
      <div class="ss-tml-ruler"></div>
      <div class="ss-tml-row"></div>
      <div class="ss-tml-row"></div>
    </div>
  </div>
  <div class="ss-overlay"></div>
</template>

<script>
export default {
  name: 'EditorBackdrop'
}
</script>

<style>
.ss-editor { position: absolute; inset: 0; display: flex; flex-direction: column; background: #101011; }
.ss-top { flex: 1; display: flex; }
.ss-stage { flex: 1; background: #f1f1f1; position: relative; }
.ss-tools { position: absolute; left: 10px; top: 20px; width: 34px; height: 360px; background: #3a3a3b; border-radius: 4px; opacity: .8; }
.ss-controls { width: 20%; background: #1e1e1f; border-left: 7px solid #2a2a2b; }
.ss-timeline { height: 18%; border-top: 7px solid #2a2a2b; display: flex; flex-direction: column; }
.ss-tml-toolbar { height: 34px; background: #1a1a1b; }
.ss-tml-ruler { height: 30px; background: #101011; border-bottom: 1px solid #333; }
.ss-tml-row { height: 36px; background: #252526; margin-top: 1px; }
.ss-overlay { position: absolute; inset: 0; background: rgba(0, 0, 0, .35); }
/* a dialog centred over the backdrop */
.ss-dialog {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: 640px; max-width: calc(100vw - 32px);
  background: #222224; color: #d6d6d6; border-radius: 6px; overflow: hidden;
  box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; font-size: 14px;
}
</style>
