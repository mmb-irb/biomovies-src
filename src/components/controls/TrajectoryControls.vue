<template>
    <!-- At the bottom of the right panel: whether the clip plays its trajectory. Its settings are in a floating window
         (TrajectoryWindow.vue, roadmap item 18): switching this on opens it, the button next to it opens it again. -->
    <div class="base-trj-controls">
        <div class="grid mt-0 pt-2 trajectory-controls main-trj-controls">
            <div class="col-2" style="text-align:left">
                <InputSwitch v-model="modelPlayer" style="margin-top: -0.2rem;" />
            </div>
            <div class="col-8">
                <label class="label-repr">Play trajectory for this clip</label>
            </div>
            <div class="col-2 pt-0 trj-menu" style="text-align:right;">
                <Button icon="fa-solid fa-sliders" class="collapse-button" @click="openTrajectoryWindow" :disabled="!modelPlayer" v-tooltip.left="topen" />
            </div>
        </div>
    </div>
</template>

<script>
import { onMounted, onUpdated, watch, computed } from 'vue'
import structureStorage from '@/modules/structure/structureStorage'
import structureSettings from '@/modules/structure/structureSettings'
import useTimeline from '@/modules/timeline/useTimeline'
import structureHistory from '@/modules/structure/structureHistory'
import { openTrajectoryWindow, closeTrajectoryWindow } from '@/modules/timeline/trajectoryWindow'
import commonUtils from '@/modules/utils/common'
export default {
    props: ["parentName"],
    setup(props) {

        const { checkTimer, getClipGroupStyle, getTrajectoryClip, setTrajectoryStatus } = structureStorage()
        const { timeline, getProperty, setSaved } = structureSettings()
        const { hex2rgba } = commonUtils()
        const { setFrameActions } = useTimeline()
        const { pushToHistory } = structureHistory()

        const trajSettings = computed(() => getTrajectoryClip(props.parentName))
        const topen = 'Trajectory settings'

        // the clip's colour on the border, as worked out when drawn (timeline/clipColors.js), a little different on the
        // light theme
        const paintBorder = () => {
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => {
                item.style.borderTopColor = hex2rgba(clipStyle.color, 1)
                item.style.borderBottomColor = hex2rgba(clipStyle.color, 1)
                item.style.borderLeftColor = hex2rgba(clipStyle.color, 1)
            })
        }
        onMounted(paintBorder)
        onUpdated(paintBorder)
        watch(() => getProperty('theme'), paintBorder)

        // saved with the clip
        const modelPlayer = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)
                // clips playing their trajectory are striped on the timeline (timeline/timelineLook.js)
                timeline.object?.redraw()
                if(val) openTrajectoryWindow()
                else closeTrajectoryWindow()
                setFrameActions(checkTimer(timeline.object.getTime()), timeline.object.getTime())
                // set saved to false & update history
                setSaved(false)
                pushToHistory('trajectories', { item_type: 'status', action: 'modify' })
            }
        })

        return { modelPlayer, topen, openTrajectoryWindow }
    }
}
</script>

<style>
    .trajectory-controls {
        background: var(--dark-background);
        border-left: 7px solid #7c7c7c;
    }
    .main-trj-controls {
        border-top: 3px solid #7c7c7c;
        border-bottom: 3px solid #7c7c7c;
        border-radius: 5px;
    }
    /* at the bottom of the panel (Controls.vue's column), over the representations when they scroll under it */
    .base-trj-controls {
        position: sticky;
        bottom:0;
        z-index: 3;
        border-radius: 3px;
        margin: 0 3px;
        -webkit-box-shadow: 0px -5px 2px 0px var(--trj-controls-shadow);
        -moz-box-shadow: 0px -5px 2px 0px var(--trj-controls-shadow);
        box-shadow: 0px -5px 2px 0px var(--trj-controls-shadow);
    }
    /* (DynamicRepresentation.vue's last block uses it too, as it did when the settings were here) */
    .block-trj .col-4, .block-trj .col-6, .block-trj .col-8, .block-trj .col-12 { padding-top:0; }
    .trj-menu { padding-bottom: 0!important; display: flex; justify-content:flex-end; padding-right: .5rem; }
    .trj-menu .collapse-button {
        color: var(--light-grey)!important;
        height: 1.5rem!important;
        width: 1.5rem!important;
        font-size: 12px;
        background: transparent;
        border-color: #5050505f;
    }
    .trj-menu .collapse-button:hover { color:var(--light-text)!important; background: transparent!important; }
</style>
