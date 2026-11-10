<template>
  <!-- A still picture of the editor (empty stage with the tools strip, controls panel, timeline, status bar), dimmed,
       used behind the start dialog (Home.vue) and the project loader (LoaderProject.vue), so going from the start
       screen to the editor never shows a blank page. Sizes and colours copy the real components (Main.vue's split
       layout, Tools.vue, Controls.vue, Timeline.vue and the timeline canvas options in globals.js, StatusBar.vue)
       through the same theme variables, so it follows the dark/light theme too.
       KEEP IN SYNC -- this is a hand-made copy, nothing updates it automatically. When any of these change, change it here too:
       - Tools.vue / tools/*.vue: a tool added, removed or reordered, a default icon, the strip's size or colours -> `tools` below and .ss-tools / .ss-tool-btn
       - Timeline.vue: a toolbar button added, removed or reordered, its default disabled state, the outline column -> `toolbar` below and .ss-tml-*
       - globals.js timeline options (headerHeight, stepPx / stepSmallPx, leftMargin, row heights / marginBottom, cursor) -> the ruler SVG and .ss-tml-*
       - globals.js themeColors.timeline colours -> the --tml-fill / --tml-header / --tml-tick / --tml-row variables (main.css and themeColors.css)
       - Main.vue split sizes / gutters / timeline height (160 px), controls panel width / background, StatusBar.vue height -> .ss-gutter, .ss-controls, .ss-timeline, .ss-status-bar
       - Main.vue's right-column tabs (Clips | Assistant, .ctrl-tabs) -> .ss-ctrl-tabs
       Each of those places carries a KEEP IN SYNC note pointing here. -->
  <div class="ss-editor" aria-hidden="true">
    <div class="ss-main">
      <div class="ss-top">
        <div class="ss-stage">
          <div class="ss-tools">
            <div class="ss-handler"></div>
            <span v-for="icon in tools" :key="icon.name" class="ss-tool-btn"><i :class="icon.name" :style="icon.style"></i></span>
          </div>
        </div>
        <div class="ss-gutter ss-gutter-h"></div>
        <!-- empty: no project behind the start screen, so no clip under the timeline cursor for the representations panel -->
        <div class="ss-controls">
          <!-- the right column's tabs (Main.vue .ctrl-tabs) -->
          <div class="ss-ctrl-tabs"><span class="on">Clips</span><span>Assistant</span></div>
        </div>
      </div>
      <div class="ss-gutter ss-gutter-v"></div>
      <div class="ss-timeline">
        <div class="ss-tml-toolbar">
          <div class="ss-timer">00:00:000</div>
          <span class="ss-btn-new"><i class="fa-solid fa-plus"></i> New<span class="ss-btn-new-arrow"><i class="fa-solid fa-chevron-down"></i></span></span>
          <template v-for="(item, i) in toolbar" :key="i">
            <i v-if="item === '|'" class="ss-tml-separator"></i>
            <span v-else :class="['ss-tml-btn', { 'ss-disabled': item.disabled }]"><i :class="item.name" :style="item.style"></i></span>
          </template>
        </div>
        <div class="ss-tml-content">
          <div class="ss-tml-outline">
            <div class="ss-tml-outline-header"></div>
            <div class="ss-tml-outline-items">
              <div class="ss-tml-outline-node"></div>
              <div class="ss-tml-outline-node"></div>
            </div>
          </div>
          <!-- the canvas of animation-timeline-js: header with the ruler (major ticks dashed every 120 px with their
               second, small ticks every 24 px, starting 25 px in), two rows, and the time cursor at 0 -->
          <div class="ss-tml-canvas">
            <svg class="ss-tml-ruler" width="100%" height="45">
              <defs>
                <pattern id="ss-ticks" x="25" y="0" width="120" height="45" patternUnits="userSpaceOnUse">
                  <line class="ss-tick" x1="0.5" y1="22.5" x2="0.5" y2="45" stroke-dasharray="4" />
                  <line v-for="x in [24, 48, 72, 96]" :key="x" class="ss-tick" :x1="x + 0.5" y1="34.6" :x2="x + 0.5" y2="45" />
                </pattern>
              </defs>
              <rect x="25" y="0" width="100%" height="45" fill="url(#ss-ticks)" />
              <text v-for="n in 40" :key="n" class="ss-tick-label" :x="25 + 120 * (n - 1)" y="10" text-anchor="middle">{{ n - 1 }}</text>
            </svg>
            <div class="ss-tml-row"></div>
            <div class="ss-tml-row"></div>
            <div class="ss-tml-cursor"><div class="ss-tml-cursor-cap"></div></div>
          </div>
        </div>
      </div>
    </div>
    <div class="ss-status-bar"></div>
  </div>
  <div class="ss-overlay"></div>
</template>

<script>
// the tool buttons of Tools.vue, in order, with their default icons
const tools = [
  { name: 'fa-solid fa-binoculars' },
  { name: 'fas fa-bullseye' },
  { name: 'fas fa-image' },
  { name: 'fa-solid fa-ruler' },
  { name: 'fa-solid fa-tags' },
  { name: 'fas fa-camera-retro' },
  { name: 'fa-solid fa-arrows-to-dot' },
  { name: 'fa-solid fa-comment-dots' },
  { name: 'fa-regular fa-square fa-rotate-by', style: '--fa-rotate-angle: 45deg;' },
  { name: 'fa-solid fa-grip-lines-vertical' },
  { name: 'fas fa-circle' },
  { name: 'fa-solid fa-bars-staggered' }
]

// the toolbar of Timeline.vue after the New button ('|' = separator), disabled as with nothing selected
const toolbar = [
  { name: 'fa-solid fa-trash-can', disabled: true },
  { name: 'fa-solid fa-scissors', disabled: true },
  { name: 'fa-solid fa-object-group', disabled: true },
  '|',
  { name: 'fa-solid fa-rotate-right' },
  { name: 'fa-solid fa-hand' },
  { name: 'fa-solid fa-magnifying-glass' },
  '|',
  { name: 'fa-solid fa-layer-group fa-rotate-by', style: '--fa-rotate-angle: -90deg;', disabled: true },
  { name: 'fa-solid fa-layer-group fa-rotate-by', style: '--fa-rotate-angle: 90deg;', disabled: true },
  { name: 'fa-solid fa-arrows-to-circle', disabled: true },
  { name: 'fa-solid fa-check-to-slot' },
  { name: 'fa-brands fa-staylinked fa-rotate-by', style: '--fa-rotate-angle: -45deg;', disabled: true },
  { name: 'fa-solid fa-square-arrow-up-right fa-rotate-by', style: '--fa-rotate-angle: -135deg;', disabled: true },
  { name: 'fa-solid fa-square-arrow-up-right fa-rotate-by', style: '--fa-rotate-angle: 45deg;', disabled: true },
  '|',
  { name: 'fa-solid fa-backward-fast' },
  { name: 'fa-solid fa-backward-step' },
  { name: 'fa-solid fa-play' },
  { name: 'fa-solid fa-forward-step' },
  { name: 'fa-solid fa-forward-fast' }
]

export default {
  name: 'EditorBackdrop',
  setup() {
    return { tools, toolbar }
  }
}
</script>

<style>
.ss-editor { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--black-background); user-select: none; overflow: hidden; }
.ss-main { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.ss-top { flex: 1; display: flex; min-height: 0; }

/* stage + tools (Tools.vue, Handler.vue) */
.ss-stage { flex: 1; background: #f1f1f1; position: relative; }
.ss-tools { position: absolute; left: .5%; top: 48px; width: 45px; box-sizing: content-box; background: var(--tools-background); border: solid 1px #d1d1d1df; padding: .25rem 0; border-radius: 5px; text-align: center; }
.ss-handler { height: 25px; background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII='); background-repeat: no-repeat; background-position: center; }
.ss-tool-btn { display: flex; align-items: center; justify-content: center; width: 2.2rem; height: 2rem; margin: .2rem auto 0; background: var(--button-grey); border: 1px solid var(--button-grey); border-radius: 3px; color: var(--light-text); font-size: 1rem; box-sizing: border-box; box-shadow: 0 3px 1px -2px rgba(0,0,0,.2), 0 2px 2px 0 rgba(0,0,0,.14), 0 1px 5px 0 rgba(0,0,0,.12); }

/* split.js gutters (Main.vue) */
.ss-gutter { background-color: var(--gutter-color); background-repeat: no-repeat; background-position: 50%; flex: none; }
.ss-gutter-h { width: 7px; background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAeCAYAAADkftS9AAAAIklEQVQoU2M4c+bMfxAGAgYYmwGrIIiDjrELjpo5aiZeMwF+yNnOs5KSvgAAAABJRU5ErkJggg=='); }
.ss-gutter-v { height: 7px; background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII='); }

/* controls panel (Controls.vue) */
.ss-controls { width: 20%; background: var(--black-background); }
.ss-ctrl-tabs { display: flex; gap: 2px; padding: 6px 8px; border-bottom: 1px solid rgba(128, 128, 128, .25); }
.ss-ctrl-tabs span { font: 600 12px Figtree, sans-serif; color: var(--light-text); opacity: .7; border-radius: 4px; padding: 4px 12px; }
.ss-ctrl-tabs span.on { opacity: 1; background: #6b9080; color: #fff; }

/* timeline (Timeline.vue): 160 px, as Main.vue sizes it */
.ss-timeline { height: 160px; flex: none; display: flex; flex-direction: column; background: var(--black-background); }
.ss-tml-toolbar { height: 36px; flex: none; display: flex; overflow: hidden; background-color: var(--tml-toolbar); }
.ss-timer { width: 13%; min-width: 150px; color: var(--light-text); font-family: 'Roboto Mono', monospace; font-size: 20px; padding-top: .25rem; margin-right: .5rem; text-align: center; }
.ss-btn-new { display: inline-flex; align-items: center; gap: .3rem; height: 1.5rem; margin-top: .4rem; padding: 0 0 0 .6rem; background: var(--light-text); color: var(--button-grey); border-radius: 2rem; font-size: 14px; font-weight: 600; box-sizing: border-box; }
.ss-btn-new i { font-size: 12px; }
.ss-btn-new-arrow { display: inline-flex; align-items: center; justify-content: center; width: 1.5rem; margin-left: .1rem; }
.ss-btn-new-arrow i { font-size: 10px; }
.ss-tml-btn { display: inline-flex; align-items: center; justify-content: center; width: 2.357rem; height: 36px; flex: none; color: var(--toolbar-btn); font-size: 1rem; }
.ss-tml-btn.ss-disabled { color: var(--toolbar-btn-disabled); }
.ss-tml-separator { background: #aaa; width: 1px; height: 60%; margin: .5rem; flex: none; }

.ss-tml-content { flex: 1; display: flex; min-height: 0; }
.ss-tml-outline { width: 15%; min-width: 150px; flex: none; display: flex; flex-direction: column; }
.ss-tml-outline-header { height: 45px; flex: none; }
.ss-tml-outline-items { border-top: 1px solid var(--common-grey); }
.ss-tml-outline-node { height: 35px; margin-bottom: 2px; box-sizing: border-box; border-bottom: 1px solid var(--common-grey); }

.ss-tml-canvas { flex: 1; position: relative; overflow: hidden; background: var(--tml-fill); }
.ss-tml-ruler { display: block; background: var(--tml-header); }
.ss-tick { stroke: var(--tml-tick); stroke-width: 1; }
.ss-tick-label { fill: var(--tml-tick); font: 11px sans-serif; }
.ss-tml-row { height: 35px; margin-bottom: 2px; background: var(--tml-row); }
.ss-tml-cursor { position: absolute; left: 24px; top: 15px; bottom: 0; width: 2px; background: var(--tml-tick); }
.ss-tml-cursor-cap { position: absolute; left: -3px; top: 0; width: 8px; height: 18px; background: var(--tml-tick); }

/* status bar (StatusBar.vue) */
.ss-status-bar { height: 20px; flex: none; box-sizing: border-box; background: var(--sbar-background); border-top: 1px solid var(--sbar-border); }

.ss-overlay { position: absolute; inset: 0; background: rgba(0, 0, 0, .35); }
/* a dialog centred over the backdrop */
.ss-dialog {
  position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
  width: 660px; max-width: calc(100vw - 32px);
  /* the inline forms (structure code, MDposit) make it taller: scroll instead of leaving the window */
  max-height: calc(100vh - 32px); overflow-x: hidden; overflow-y: auto;
  background: #222224; color: #d6d6d6; border-radius: 6px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, .5); text-align: left; font-size: 14px;
}
</style>
