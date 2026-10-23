// How the stage takes the mouse (molstar/useStage.js setInteractionMode), worked out from the editor's state:
// - 'camera', all of it: a single clip keyframe selected, whose camera the mouse edits (saved into it,
//   molstar/useCameraActions.js saveOrientation), or exploration mode (exploration.js: the camera is free, not saved);
// - 'pick', clicks and hover with the camera gestures off: nothing selected and the timeline cursor resting on a clip,
//   the clip the right panel edits (cursorClip.js, roadmap item 17). Alt + clicks add that clip's distances, angles
//   and labels (molstar/mouseObserver.js), which used to need a selected keyframe; a drag cannot move a camera that
//   nothing would keep;
// - 'none': anything else (the timeline playing, the cursor moving, a transition, a fade or an empty part under it, a
//   description keyframe, a whole clip or several keyframes selected).
// The stage (MolstarViewport.vue) follows it; the status bar's hints (useStatusBar.js) say the same.
import { computed } from 'vue'
import structureSettings from '@/modules/structure/structureSettings'
import { cursorClip, cursorResting } from '@/modules/timeline/cursorClip'
import { exploration } from '@/modules/timeline/exploration'
import { isTimelinePlaying } from '@/modules/timeline/useTimeline'

const { getKeyframe, getKeyframeC, getProperty, isReprKeyframe } = structureSettings()

// one clip keyframe alone, not a whole clip or several keyframes: what the camera tools edit (tools/Center.vue,
// tools/CenterAtom.vue)
export const singleClipKeyframe = computed(() => !!isReprKeyframe() && getProperty('currentClip') === null && (getProperty('multipleKFs') || []).length < 2)

// nothing selected and the timeline stopped with its cursor on a clip: the clip the right panel edits (Controls.vue)
export const clipAtCursor = computed(() => getKeyframe() === null && getKeyframeC() === null && !!cursorClip.value && !isTimelinePlaying())

export const stageInteraction = computed(() => {
    if(exploration.on || singleClipKeyframe.value) return 'camera'
    if(clipAtCursor.value && cursorResting.value) return 'pick'
    return 'none'
})
