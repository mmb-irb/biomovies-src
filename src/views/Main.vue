<template>
  <LoaderProject v-if="loadingProject" :isTraj="is_traj" :message="flags.loadingTrajectory ? 'Loading trajectory…' : null" />
  <!-- KEEP IN SYNC: the start screen draws a still copy of this layout (split sizes, gutters, timeline height, status bar) (src/components/common/EditorBackdrop.vue). When changing them, update it there as well. -->
  <div id="main-container">

    <ModalMeasurements v-if="stageLoaded" />
    <ModalLabels v-if="stageLoaded" />
    <ModalBlock />
    <ModalExport v-if="stageLoaded" />
    <TrajectoryWindow v-if="stageLoaded && timelineLoaded" />

    <CustomToast position="top-left" group="tl" />
    <CustomToast position="top-center" group="tc" />
    <CustomToast position="top-right" group="tr" />
    <CustomToast position="bottom-left" group="bl" />
    <CustomToast position="bottom-center" group="bc" />
    <CustomToast position="bottom-right" group="br" />

    <div class="split-h">
      <div id="split-top">
          <div class="split-v">
              <div id="split-stg">
                <Tools v-if="stageLoaded" />
                <MolstarViewport :path="pdb_path" :isProject="is_project" :isTraj="is_traj" :isTemplate="is_temp" />
                <!-- the sequences, under the stage (the tools strip's Sequence button; roadmap item 26) -->
                <SequenceStrip v-if="stageLoaded && sequenceShown" />
              </div>
              <div id="split-ctrl">
                <!-- the right column: the clip's representations (Clips) or the in-app assistant (roadmap item 9, part 4);
                     Clips stays mounted while hidden, and cannot be chosen while the assistant works -->
                <div v-if="stageLoaded && timelineLoaded" class="ctrl-tabs" role="tablist">
                  <button type="button" role="tab" :aria-selected="panel.tab === 'clips'" :class="{ on: panel.tab === 'clips' }" :disabled="assistantState.working" @click="panel.tab = 'clips'">Clips</button>
                  <button type="button" role="tab" :aria-selected="panel.tab === 'assistant'" :class="{ on: panel.tab === 'assistant' }" @click="panel.tab = 'assistant'">Assistant</button>
                </div>
                <div class="ctrl-body">
                  <Controls v-if="stageLoaded && timelineLoaded" v-show="panel.tab === 'clips'" :isProject="is_project" :isTraj="is_traj" />
                  <AssistantPanel v-if="stageLoaded && timelineLoaded && panel.tab === 'assistant'" />
                </div>
              </div>
          </div>
      </div>
      <div id="split-tml">
        <Timeline v-if="stageLoaded" :isProject="is_project" :isTraj="is_traj" />
      </div>
    </div>

  </div>

  <StatusBar v-if="stageLoaded" />
  
</template>

<script>
import { ref, computed, onMounted, defineAsyncComponent } from 'vue'
import Split from 'split.js'
import structureSettings from '@/modules/structure/structureSettings'
import useFlags from '@/modules/common/useFlags'
import useStatusBar from '@/modules/statusbar/useStatusBar'
import StatusBar from '@/components/status/StatusBar'
import Controls from '@/components/controls/Controls'
import AssistantPanel from '@/components/common/AssistantPanel'
import { assistantPanel } from '@/modules/assistant/assistantPanel'
import { assistant as assistantState } from '@/modules/assistant/assistantLoop'
import Timeline from '@/components/timeline/Timeline'
import Tools from '@/components/representation/Tools'
import LoaderProject from '@/components/common/LoaderProject'
import ModalMeasurements from '@/components/representation/modals/ModalMeasurements'
import ModalLabels from '@/components/representation/modals/ModalLabels'
import ModalBlock from '@/components/representation/modals/ModalBlock'
import ModalExport from '@/components/representation/modals/ModalExport'
import TrajectoryWindow from '@/components/controls/TrajectoryWindow'
import { sequenceStripShown } from '@/modules/representations/sequenceSelection'
// Lazy (async component) rather than a static import: it sidesteps the exact category
// of dev-mode-only circular-import issue found and fixed during Phase 7c-ii-e's own
// testing -- unrelated code elsewhere mounting MolstarViewport.vue can no longer affect
// Main.vue's own module evaluation at all.
const MolstarViewport = defineAsyncComponent(() => import('@/components/representation/MolstarViewport'))
// lazy for the same reason: it reads the structure through Mol*
const SequenceStrip = defineAsyncComponent(() => import('@/components/representation/SequenceStrip'))

export default {
  components: { MolstarViewport, SequenceStrip, Tools, Controls, AssistantPanel, Timeline, StatusBar, LoaderProject, ModalMeasurements, ModalLabels, ModalBlock, ModalExport, TrajectoryWindow },
  props: ["path", "isProject", "isTraj", "isTemplate"],
  setup(props) {

    const ipcRenderer = window.ipcRenderer

    const { loading, setProperty, getProperty, timeline, /* getKeyframe, getKeyframeC, setKeyframe, setKeyframeC, setLoading, setStructureSettings*/ } = structureSettings()
    const { flags, setFlagStatus } = useFlags()
    const { changeTheme } = useStatusBar()

    // height the timeline opens with (whole toolbar + ruler + the two rows visible at any resolution)
    const INIT_TIMELINE_HEIGHT = 160
    // the stage keeps at least this fraction of the window height; the timeline can grow up to the rest (it used to
    // stop at INIT_TIMELINE_HEIGHT, too little once the timeline gets more rows)
    const MIN_STAGE_FRACTION = .35
    // widest the representations panel can get (Split.js maxSize below)
    const MAX_CONTROLS_WIDTH = 500
    // Split.js snapOffset of each split: a pane dragged closer than this to its minimum snaps to it
    const SNAP_TIMELINE = 10
    const SNAP_CONTROLS = 20

    const pdb_path = ref(props.path);
    const is_project = ref(props.isProject);
    // from the store, not the route: a trajectory can be loaded into an open project (Project > Load Trajectory)
    const is_traj = computed(() => getProperty('isTraj') ? 'true' : 'false')
    const is_temp = ref(props.isTemplate);
    const has_letterboxing = ref(false)

    const loadingProject = computed(() => loading.value)
    const stageLoaded = computed(() => flags.stageLoaded)
    const timelineLoaded = computed(() => flags.timelineLoaded)
    const sequenceShown = computed(() => sequenceStripShown())
    const letterboxingEnabled = computed(() => flags.letterboxingEnabled)
    //const winsize = computed(() => { return { w: window.innerWidth, h: window.innerHeight }})

    // BACKGROUND LOG
    ipcRenderer.on("background-log", (log) => {
      console.warn('background log', log)
    })

    //const vmin = ref(window.innerHeight*.65)
    /*const vmin = reactive({
      value: window.innerHeight*.65
    })*/
    
    // While a divider is dragged both canvases lag behind their containers: Molstar sets its canvas size in px and
    // only updates it from a debounced/throttled ResizeObserver (50-150 ms), so the old canvas spilled over the
    // representations panel for a moment (the stage colour flashing on it); the timeline only rescales on window
    // resize. #split-stg now clips the canvas (overflow: hidden, style below) and both are resized once per frame.
    let refreshPending = false
    const refreshCanvases = () => {
      if(refreshPending) return
      refreshPending = true
      requestAnimationFrame(() => {
        refreshPending = false
        import('@/modules/molstar/useStage').then(m => {
          const plugin = m.default().getStage()
          if(plugin && typeof plugin.handleResize === 'function') plugin.handleResize()
        })
        if(timeline.object) {
          timeline.object.rescale()
          timeline.object.redraw()
        }
      })
    }

    // letterboxing is switched off while dragging and back on at the end
    const startLayoutDrag = () => {
      if(letterboxingEnabled.value) {
        has_letterboxing.value = true
        setFlagStatus('letterboxingEnabled', false)
      }
    }
    const endLayoutDrag = () => {
      if(has_letterboxing.value) setFlagStatus('letterboxingEnabled', true)
      has_letterboxing.value = false
      refreshCanvases()
      keepToolsInStage()
    }

    // the tools strip can only be dragged inside the stage, but the stage can shrink afterwards, and it now clips
    // what goes past its borders: bring the strip back inside
    const keepToolsInStage = () => {
      const tools = document.querySelector("#tools")
      const stg = document.querySelector("#stage")
      if(!tools || !stg) return
      const maxTop = stg.clientHeight - tools.offsetHeight
      const maxLeft = stg.clientWidth - tools.offsetWidth
      if(tools.offsetTop > maxTop) tools.style.top = `${Math.max(maxTop, 0)}px`
      if(tools.offsetLeft > maxLeft) tools.style.left = `${Math.max(maxLeft, 0)}px`
    }

    // hide the panel's contents when it gets too narrow for them
    const updateControlsVisibility = () => {
      var ctrls_w = document.querySelector("#controls") ? document.querySelector("#controls").clientWidth : 0
      if(ctrls_w < 180) {
        document.querySelectorAll(".block-repr").forEach(item => item.style.visibility = 'hidden')
        document.querySelectorAll(".controls-message").forEach(item => item.style.visibility = 'hidden')
        if(document.querySelector(".controls-repr")) document.querySelector(".controls-repr").style.visibility = 'hidden'
        if(document.querySelector(".base-trj-controls")) document.querySelector(".base-trj-controls").style.visibility = 'hidden'
        if(document.querySelector(".controls-error")) document.querySelector(".controls-error ").style.display = 'block'
      } else {
        document.querySelectorAll(".block-repr").forEach(item => item.style.visibility = 'visible')
        document.querySelectorAll(".controls-message").forEach(item => item.style.visibility = 'visible')
        if(document.querySelector(".controls-repr")) document.querySelector(".controls-repr").style.visibility = 'visible'
        if(document.querySelector(".base-trj-controls")) document.querySelector(".base-trj-controls").style.visibility = 'visible'
        if(document.querySelector(".controls-error")) document.querySelector(".controls-error ").style.display = 'none'
      }
    }

    // Corner handle where the two dividers meet: dragging it moves both at once (Split.js only drags one). It is a
    // child of the stage/representations divider, at its bottom end, so it follows that divider by itself and always
    // sits on the timeline divider. The same limits and snapping as the two Split.js instances apply.
    const startCornerDrag = (e) => {
      if(e.button !== 0) return
      // the divider it lives in would start its own (one-way) drag
      e.preventDefault()
      e.stopPropagation()
      startLayoutDrag()
      document.body.style.cursor = 'move'
      const onMove = (ev) => {
        const v = document.querySelector('#split-top > .split-v').getBoundingClientRect()
        const h = document.querySelector('#main-container > .split-h').getBoundingClientRect()
        let ctrl = Math.min(Math.max(v.right - ev.clientX, 0), MAX_CONTROLS_WIDTH)
        if(ctrl < SNAP_CONTROLS) ctrl = 0
        let tml = Math.min(Math.max(h.bottom - ev.clientY, 0), h.height * (1 - MIN_STAGE_FRACTION))
        if(tml < SNAP_TIMELINE) tml = 0
        const pc = ctrl / v.width * 100
        const pt = tml / h.height * 100
        instance_v.setSizes([100 - pc, pc])
        instance_h.setSizes([100 - pt, pt])
        updateControlsVisibility()
        refreshCanvases()
      }
      const onUp = () => {
        window.removeEventListener('mousemove', onMove)
        window.removeEventListener('mouseup', onUp)
        document.body.style.cursor = ''
        endLayoutDrag()
      }
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    }

    let instance_h, instance_v
    onMounted(() => {
      instance_h = Split(['#split-top', '#split-tml'], {
          sizes: [82, 18],
          // the stage keeps MIN_STAGE_FRACTION of the window; the timeline can collapse to 0 and grow up to the rest
          minSize: [window.innerHeight * MIN_STAGE_FRACTION, 0],
          snapOffset: SNAP_TIMELINE,
          direction: 'vertical',
          gutterSize: 7,
          onDragStart: startLayoutDrag,
          onDragEnd: endLayoutDrag,
          onDrag: refreshCanvases
      })
      instance_v = Split(['#split-stg', '#split-ctrl'], {
          sizes: [80, 20],
          // computed in vue????
          minSize: [Infinity, 0],
          // only reduces smallest block (in case unable to compute)
          maxSize: [Infinity, MAX_CONTROLS_WIDTH],
          snapOffset: SNAP_CONTROLS,
          direction: 'horizontal',
          gutterSize: 7,
          onDragStart: startLayoutDrag,
          onDragEnd: endLayoutDrag,
          onDrag: () => {
            updateControlsVisibility()
            refreshCanvases()
          }
      })

      // the timeline opens INIT_TIMELINE_HEIGHT tall, whatever the window height. This used to be done on the first
      // window resize while the project was loading (the window grew from the start screen to full size); since the
      // start screen is inside the full-size window that resize no longer happens then, and the rule fired on the
      // first resize of the session instead -- the full-screen switch of New Preview / Movie / GIF (which also sets
      // the loading flag), leaving the stage "editor minus the timeline" tall there, the first time only
      const splitHeight = document.querySelector('#main-container > .split-h').clientHeight
      if(splitHeight > 0) {
        const tml = Math.min(INIT_TIMELINE_HEIGHT, splitHeight * (1 - MIN_STAGE_FRACTION)) / splitHeight * 100
        instance_h.setSizes([100 - tml, tml])
      }

      const corner = document.createElement('div')
      corner.className = 'gutter-corner'
      corner.addEventListener('mousedown', startCornerDrag)
      document.querySelector('#split-top .gutter-horizontal').appendChild(corner)

    })

    window.onresize = () => {

      // the stage never gets smaller than MIN_STAGE_FRACTION of the window (the timeline keeps its share otherwise)
      if(document.querySelector("#split-tml") && (document.querySelector("#split-tml").offsetHeight > window.innerHeight * (1 - MIN_STAGE_FRACTION))) {
        instance_h.setSizes([MIN_STAGE_FRACTION * 100, (1 - MIN_STAGE_FRACTION) * 100])
      }

    }

    // calls from View menu

    ipcRenderer.on("view-stage", () => {
      instance_h.setSizes([100, 0])
      instance_v.setSizes([100, 0])
    });

    ipcRenderer.on("view-timeline", () => {
      instance_h.setSizes([82, 18])
    });

    ipcRenderer.on("view-representations", () => {
      instance_v.setSizes([80, 20])
    });

    // set tools 
    let tooling = ref(false)
    ipcRenderer.on("view-tools", () => {

      var vt = getProperty('viewTools')
      document.querySelector("#tools").style.display = vt ? 'none' : 'block'
      setProperty('viewTools', !vt)

      // control animation
      /*if(!tooling.value) {
        tooling.value = true
        var vt = getProperty('viewTools')
        // get translate classes
        var clss_in = vt ? 'leftTranslate' : 'rightTranslate'
        var clss_out = vt ? 'rightTranslate' : 'leftTranslate'
        // add / remove translate class
        document.querySelector("#tools").classList.add(clss_in)
        document.querySelector("#tools").classList.remove(clss_out)

        // modifiy variables after animation
        setTimeout(() => {
          setProperty('viewTools', !vt)
          tooling.value = false
          ipcRenderer.send("modify-menu-tools", { checked: !vt })
        }, 250);
      }*/
    });

    ipcRenderer.on("status-bar", (status) => {
      setProperty('statusBar', status)
      document.querySelector("#status-bar").style.display = status ? 'flex' : 'none'
      document.querySelector("#main-container").style.height =  status ? 'calc(100vh - 20px)' : '100%'
    });

    ipcRenderer.on("change-theme", () => {
      //const thm = getProperty('theme')
      changeTheme()      
    });

    return {
      loadingProject,
      pdb_path,
      is_project, is_traj, is_temp,
      stageLoaded, timelineLoaded, sequenceShown, flags,
      panel: assistantPanel, assistantState
    }

  },
};
</script>

<style>

  /* the right column's tabs (Clips | Assistant): KEEP IN SYNC with EditorBackdrop.vue's .ss-ctrl-tabs */
  #split-ctrl { display: flex; flex-direction: column; min-width: 0; }
  .ctrl-tabs { flex: none; display: flex; gap: 2px; padding: 6px 8px; background: var(--black-background); border-bottom: 1px solid rgba(128, 128, 128, .25); }
  .ctrl-tabs button { font: 600 12px Figtree, sans-serif; color: var(--light-text); opacity: .7; background: transparent; border: 0; border-radius: 4px; padding: 4px 12px; cursor: pointer; }
  .ctrl-tabs button.on { opacity: 1; background: #6b9080; color: #fff; }
  .ctrl-tabs button:disabled { opacity: .35; cursor: default; }
  .ctrl-body { flex: 1; min-height: 0; position: relative; }

  #main-container {
    width:100%; 
    height:calc(100vh - 20px);
  }

  .split-v {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: row;
    }

    .split-h {
        width: 100%;
        height: 100%;
    }

    .gutter {
        position: relative;
        z-index: 3;
        background-repeat: no-repeat;
        background-position: 50%;
    }
    
    .gutter:hover { background-color: var(--gutter-hover)!important; }

    /* the stage clips the Molstar canvas, which keeps its old px size for a moment while a divider is dragged */
    #split-stg { overflow: hidden; }
    /* the stage over the sequence strip (SequenceStrip.vue), which takes the height it needs when shown */
    #split-stg { display: flex; flex-direction: column; }
    #split-stg > #stage { flex: 1 1 0; min-height: 0; height: auto; overflow: hidden; }

    /* above the timeline divider, so that the corner handle (its child) is on top of it */
    .gutter.gutter-horizontal { z-index: 4; }
    /* where both dividers meet (see startCornerDrag): a bit bigger than the 7x7 px crossing, easier to grab */
    .gutter-corner { position: absolute; left: -4px; bottom: -11px; width: 15px; height: 15px; cursor: move; z-index: 5; }

    .gutter.gutter-horizontal {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAUAAAAeCAYAAADkftS9AAAAIklEQVQoU2M4c+bMfxAGAgYYmwGrIIiDjrELjpo5aiZeMwF+yNnOs5KSvgAAAABJRU5ErkJggg==');
        cursor: col-resize;
        background-color: var(--gutter-color);
    }

    .gutter.gutter-vertical {
        background-image: url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAB4AAAAFAQMAAABo7865AAAABlBMVEVHcEzMzMzyAv2sAAAAAXRSTlMAQObYZgAAABBJREFUeF5jOAMEEAIEEFwAn3kMwcB6I2AAAAAASUVORK5CYII=');
        cursor: row-resize;
        background-color: var(--gutter-color);
    }

</style>