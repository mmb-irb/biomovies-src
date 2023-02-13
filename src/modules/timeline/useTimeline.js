import { reactive, ref } from 'vue'
import globals from '@/globals'
import structureStorage from '@/modules/structure/structureStorage'
import animationControls from '@/modules/ngl/animationControls'
import transitionControls from '@/modules/ngl/transitionControls'
import useComponents from '@/modules/ngl/useComponents'
import useRepresentations from '@/modules/representations/useRepresentations'
import mouseControls from '@/modules/ngl/mouseControls'
import structureSettings from '@/modules/structure/structureSettings'
import useCaptions from '@/modules/captions/useCaptions'

/*const removeRepresentation = reactive({
    status: false,
    name: null
})*/

const playerStatus = reactive({
    playing: false
})

export default function useTimeline() {

    const { 
        mappedKeyframes, 
        mappedFrames, 
        mappedKeyframesC, 
        mappedFramesC, 
        getLastKeyframe,
        getKeyframeOrientation, 
        getFrameOrientation, 
        getFrameOpacity,
        checkTransitionSector,
        setKeyframeValue,
        setKeyframeValueC,
        recalculateMaxMinKF,
        recalculateMaxMinKFC,
        checkIfSuitableForTransition,
        getTransitionTypes,
        getNumberOfClips
    } = structureStorage()
    const { setStageOrientation } = animationControls()
    const { setRepresentationsOpacity } = transitionControls()
    const { setComponentVisibility } = useComponents()
    const { setRepresentationsVisibility, setLabelsVisibility, getRepresentationByName, setCurrentRepresentation } = useRepresentations()
    const { setKeyframe, setKeyframeC, setClip, setCaption, setCurrentClip, setCurrentCaption, unsetClip, unsetCaption, deselectAllKeyFrames, deselectAllKeyFramesC, setProperty } = structureSettings()
    const { enableControls, disableControls } = mouseControls()
    const { setCaptionsVisibility } = useCaptions()

    const clicking = ref(false)

    const checkTimer = (t) => {
        if(mappedKeyframes[t]) {
            // CURRENT REPRESENTATION VISIBLE AND ABILITY TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / keyframe / repr: ${mappedKeyframes[t].match(globals.timeline.kf_regex)[1]}`)
            return { type: 'kf', frame: mappedKeyframes[t], representation: mappedKeyframes[t].match(globals.timeline.kf_regex)[1] }
        } else if(mappedFrames[t]) {
            // CURRENT REPRESENTATION VISIBLE, BUT NOT ABLE TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / frame / repr: ${mappedFrames[t].match(globals.timeline.f_regex)[1]}`)
            return { type: 'fr', representation: mappedFrames[t].match(globals.timeline.f_regex)[1] }
        } else { 
            // ALL REPRESENTATIONS .setVisible(false)
            //console.log(`time: ${t} / blank`)
            return { type: 'bk' }
        }
    }

    const checkTimerC = (t) => {
        if(mappedKeyframesC[t]) {
            // CURRENT CAPTION VISIBLE AND ABILITY TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / keyframe / repr: ${mappedKeyframes[t].match(globals.timeline.kf_regex)[1]}`)
            return { type: 'kf', frame: mappedKeyframesC[t], caption: mappedKeyframesC[t].match(globals.timeline.kf_regex)[1] }
        } else if(mappedFramesC[t]) {
            // CURRENT CAPTION VISIBLE, BUT NOT ABLE TO INTERACT WITH THE STAGE
            //console.log(`time: ${t} / frame / repr: ${mappedFrames[t].match(globals.timeline.f_regex)[1]}`)
            return { type: 'fr', caption: mappedFramesC[t].match(globals.timeline.f_regex)[1] }
        } else { 
            // ALL CAPTIONS .setVisible(false)
            //console.log(`time: ${t} / blank`)
            return { type: 'bk' }
        }
    }

    const setFrameActions = (moment, stage, timer, currRepr) => {
        let orientation
        //console.log(moment)
        switch(moment.type) {
          case 'kf':  // set current component to visible
                      setComponentVisibility(true, stage)
                      // makes clip associated to this KF visible and invisible the rest
                      setRepresentationsVisibility(moment.representation, true)
                      // makes labels associated to this KF visible and invisible the rest
                      setLabelsVisibility(moment.representation, true)
                      // set keyframe to orientation according to storage
                      orientation = getKeyframeOrientation(moment.frame)
                      setStageOrientation(stage, orientation)
                      if(moment.representation.includes('trans')) {
                        //console.log('In transition!!!!')
                        // get all transition's representations type (init or end)
                        var trans_types_kf = getTransitionTypes(moment.representation)
                        //console.log(trans_types)
                        // check if it's first or last frame
                        var type = moment.frame.match(globals.timeline.kf_type_regex)[1]
                        // set representation opacity depending on type
                        var opacity_kf = type == 1 ? { init: 1, end: 0 } : { init: 0, end: 1 }
                        // check if at the init part or at the end part of the transition
                        var sector_kf = type == 1 ? 'init' : 'end'
                        // set opacity for all representations of the transition
                        setRepresentationsOpacity(stage, moment.representation, trans_types_kf, opacity_kf, sector_kf)
                      }
                      break;
          case 'fr':  // set current component to visible
                      setComponentVisibility(true, stage)
                      // makes clip associated to this KF visible and invisible the rest
                      // **************
                      // **************
                      setRepresentationsVisibility(moment.representation, true)
                      // **************
                      // **************
                      // set frame to orientation according to I don't know what :___(
                      orientation = getFrameOrientation(timer, moment.representation)
                      setStageOrientation(stage, orientation)
                      if(moment.representation.includes('trans')) {
                        //console.log('In transition!!!!')
                        // get all transition's representations type (init or end)
                        var trans_types_f = getTransitionTypes(moment.representation)
                        // get opacity percentage for this frame depending on the position in the transition
                        var opacity_f = getFrameOpacity(timer, moment.representation)
                        // check if at the init part or at the end part of the transition
                        var sector_f = checkTransitionSector(timer, moment.representation)
                        // set opacity for all representations of the transition
                        setRepresentationsOpacity(stage, moment.representation, trans_types_f, opacity_f, sector_f)
                      }
                      break;
          case 'bk':  // set current component to invisible
                      setComponentVisibility(false, stage)
                      break;
            
            
        }
    }

    const setFrameActionsC = (moment, timer) => {
        
        switch(moment.type) {
          case 'kf': 
          case 'fr':  // set current caption to visible
                      setCaptionsVisibility(moment.caption, true)
                      break;
          case 'bk':  // set all captions to invisible
                      setCaptionsVisibility(null, false)
                      break;
            
            
        }
    }

    // ********************
    // TIMELINE EVENTS
    // ********************

    // on time change (wether via player or ticker)
    const onTimeChanged = (event, timeline, stage, moment, momentC, timer, currRepr) => {
        disableControls(stage)
        setKeyframe(null)
        setKeyframeC(null)
        timeline.deselectAll()
        //console.log(event, timeline, stage, moment, timer, currRepr);
        timer.value = event.val
        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
        setFrameActions(moment.value, stage, timer.value, currRepr.value)

        if(timer.value >= getLastKeyframe()) {
            playerStatus.playing = false
        }

        // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank) - CAPTIONS
        setFrameActionsC(momentC.value, timer.value)
    }

    // variable to control if obj.preventDefault() when selecting clip
    let clipSelected = false
    // variable to control if obj.preventDefault() when selecting caption
    let captionSelected = false

    // click on a frame of the timeline
    const onSelected = (obj, timeline, stage, moment, timer) => {

        // IVESTIGAR A PARTIR D'AQUÍ!!
        // AIXÒ FORÇA LA SELECCIÓ DELS DOS KFS, 
        // LÒGICAMENT NO S'HA DE PSOAR AQUÍ. REVISAR I ANAR PROVANT I COMBINANT 
        // AMB setClip() I EL QUE CALGUI
        //timeline.select(kfs_selected)

        if(clicking.value) {
            // avoid calling twice this function
            clicking.value = false

            //unsetCaption()

            if(obj.selected.length === 0 && !clipSelected) {
                captionSelected = false
                clipSelected = false
                unsetCaption()
                unsetClip()
                console.log('No keyframe selected!')
            }

            //if(!("caption" in obj.selected[0])) {
            if(obj.selected.length > 0 && "caption" in obj.selected[0]) {

                // ??????????????
                // ??????????????
                //setProperty('removeClip', { status: false, name: null })
                //setProperty('kfPair', null)
                // ??????????????
                // ??????????????

                if (obj.selected.length === 1) {

                    captionSelected = false
                    //unsetCaption()
                    //************** */

                    console.log(obj.selected[0])

                    //console.log(`Selecting ${obj.selected[0].id} keyframe`)
                    timer.value = obj.selected[0].val
                    timeline.setTime(timer.value)

                    console.log("selecting caption (1 KF)!!")

                    setCurrentCaption(obj.selected[0].caption)
                    setKeyframeC(obj.selected[0].id)
    

                } else {

                    //console.log('Selecting more than one KF!!!')
                    if(obj.selected.length === 2) {

                        captionSelected = true

                        //console.log(obj.selected[0])
                        // **************************
                        // TODO WHEN CAPTIONS IN CONTROLS
                        console.log("selecting caption (2 KFs)!!")
                        //console.log(obj.selected[0])
                        setCurrentCaption(obj.selected[0].caption)
                        //console.log(obj.selected[0])
                        // ????????????????
                        //setKeyframeC(obj.selected[0].id)
                        // ????????????????
                        //setKeyframe(null)
                        // **************************

                        // CHECK IF BOTH BELONG TO THE SAME CAPTION!!!
                        setProperty('removeClip', { status: true, name: obj.selected[0].caption })
                        //console.log(obj)

                    }

                }    

            } else{

                // resetting remove representation
                /*removeRepresentation.status = false
                removeRepresentation.name = null*/
                setProperty('removeClip', { status: false, name: null })
                
                // TODO: MOVE FROM HERE WHEN ACCEPTING TRANSTIONS AT THE BEGGINING AND END OF THE TIMELINE (ONLY ONE KF SELECTED AND TRANSITION BEFORE OR AFTER IT)
                setProperty('kfPair', null)

                //console.log(obj)
                
                if(obj.selected.length === 0) {
                    // ***********************
                    // aquí només entrem, com si diguéssim, en 'onMouseUp' (entre cometes)
                    clipSelected = false
                    unsetClip()
                    console.log('Enter here only after clicking on clip')
                    // ***********************
                } else if (obj.selected.length === 1) {
                    // leaving this empty disables the option of selecting more than one keyframe via ctrl + click

                    //console.log(obj.selected)

                    // **********
                    clipSelected = false
                    unsetClip()
                    //************** 


                    //console.log(`Selecting ${obj.selected[0].id} keyframe`)
                    timer.value = obj.selected[0].val
                    // ******************************
                    // TO CHECK THAT!!!!! IT'S CALLED TWO TIMES!!!!!
                    // this function is called more than once ???? O_o'
                    // I don't like to put the cursor on the selected, KF; but at this moment, if I don't do that,
                    // it doesn't work
                    // THIS CALL MAKES THAT THE FUNCION onSelected IS CALLED AGAIN. TAKE A LOOK TO SEE WHAT HAPPENS 
                    // WITH THIS FUNCTION DISABLED
                    // if this function is disabled, when I select a KF, what I'm visualizing does not correspond with the selected KF
                    timeline.setTime(timer.value)
                    // ******************************
                    // enable controls only when selected KF belongs to a clip
                    if(!obj.selected[0].id.includes('trans')) enableControls(stage)
                    // AIXÒ DEIXA DE FUNCIONAR EN ALGUN MOMENT!!!!!!!
                    setKeyframe(moment.value.frame)
                    setKeyframeC(null)
                    //console.log(timeline.getSelectedKeyframes())
                    // change current representation
                    var rep = getRepresentationByName(moment.value.representation)
                    setCurrentRepresentation(rep, moment.value.representation)

                } else {

                    //console.log('Selecting more than one KF!!!')
                    if(obj.selected.length === 2) {
                        //console.log(obj)

                        // ***********************
                        // desactivant aquest em carrego la funcionalitat per defecte que dona pel sac,
                        // però llavors es desactiva l'onDrag!!!!
                        clipSelected = true
                        // ***********************
                        setCurrentClip(obj.selected[0].clip)

                        //console.log(obj.selected[0].clip, obj.selected[0].id)
                        setClip(obj.selected[0].clip, obj.selected[0].id)

                        //console.log(`Selecting ${obj.selected[0].id} and ${obj.selected[1].id}`)
                        //console.log(obj.selected[0].id.match(globals.timeline.kf_regex)[1])
                        // check if both are part of the same representation
                        var r = obj.selected[0].id.match(globals.timeline.kf_regex)[1]
                        if(obj.selected[0].id.includes(r) && obj.selected[1].id.includes(r)) {
                            //console.log('Both KFs are part of the same representation')
                            /*removeRepresentation.status = true
                            removeRepresentation.name = r*/

                            // check if more than one clip created
                            if(getNumberOfClips() > 1) setProperty('removeClip', { status: true, name: r })
                        } else {
                            // check if they are suitable
                            console.log(`Selecting ${obj.selected[0].id} and ${obj.selected[1].id}`)

                            //console.log(obj.selected[0]) // group, id, val
                            const suitable = checkIfSuitableForTransition(obj.selected[0], obj.selected[1])

                            if(suitable.consecutive && suitable.gap) {
                                // console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are suitable`)
                                setProperty('kfPair', { kfs: [obj.selected[0], obj.selected[1]], gap: true })
                            }

                            if(suitable.consecutive && !suitable.gap) {
                                setProperty('kfPair', { kfs: [obj.selected[0], obj.selected[1]], gap: false })
                            }

                            /*if(suitable.consecutive && !suitable.gap)
                                console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are consecutive but the gap is too small`)

                            if(!suitable.consecutive)
                                console.log(`${obj.selected[0].id} and ${obj.selected[1].id} are not suitable`)*/
                        }
                    }
                }

            }

        }

    }

    let kfs_selected

    const onMouseDown = (obj, timeline, stage, moment, timer) => {

        clicking.value = true
        //console.log('mouse down')
        //clipSelected = false

        if(obj.target && obj.target.row && obj.target.row.id !== globals.timeline.captions) {

            if(obj.target && obj.target.type === 'group') {

                // TODO (WHEN POSSIBLE): CHANGE GROUP COLOR ON SELECTED
                //console.log(`Selecting ${obj.target.group.group} clip`)
                // call to obj.preventDefault() only first time 
                console.log(`clip mousedown: ${clipSelected}`)
                //console.log(obj)
                if(!clipSelected) {
                    
                    obj.preventDefault()
                    //clipSelected = true

                    kfs_selected = obj.target.keyframes

                    timeline.select(kfs_selected)
                    //setClip(obj.target.group.group, obj.target.group.keyframes[0].model.id)
                    setClip(obj.target.keyframes[0].clip, obj.target.keyframes[0].id)
                    //var rep = getRepresentationByName(obj.target.group.group)
                    var rep = getRepresentationByName(obj.target.keyframes[0].clip)
                    //console.log(rep, obj.target.group.group)
                    //setCurrentRepresentation(rep, obj.target.group.group)
                    setCurrentRepresentation(rep, obj.target.keyframes[0].clip)

                    return
                } 

                //console.log('executing onmousedown')
                // **********************
                //clipSelected = true
                // **********************
                //console.log(obj.target.keyframes)
                
                /*timeline.select(obj.target.keyframes)
                //setClip(obj.target.group.group, obj.target.group.keyframes[0].model.id)
                setClip(obj.target.keyframes[0].clip, obj.target.keyframes[0].id)
                //var rep = getRepresentationByName(obj.target.group.group)
                var rep = getRepresentationByName(obj.target.keyframes[0].clip)
                //console.log(rep, obj.target.group.group)
                //setCurrentRepresentation(rep, obj.target.group.group)
                setCurrentRepresentation(rep, obj.target.keyframes[0].clip)*/

                //setKeyframeC(null)

                //console.log([obj.target.keyframes[0].id, obj.target.keyframes[1].id])

                //setProperty('kfPair', { kfs: [obj.target.keyframes[0].id, obj.target.keyframes[1].id], gap: true })

                //console.log(timeline)
            } else if(obj.target && obj.target.type === 'keyframe') {
                console.log('mouse down 1 kf')
                clipSelected = false
                unsetClip()
                // nothing at this moment?
                deselectAllKeyFrames()
            }

        } else {

            if(obj.target && obj.target.type === 'group') {
                if(!captionSelected) {
                    obj.preventDefault()
                    captionSelected = true
                    console.log('mouse down Captions group')
                    console.log(obj.target.keyframes[0])
                    timeline.select(obj.target.keyframes)
                    //console.log(obj.target.keyframes)
                    setCaption(obj.target.keyframes[0].caption, obj.target.keyframes[0].id)
                    return
                }
            } else if(obj.target && obj.target.type === 'keyframe') {
                captionSelected = false
                unsetCaption()
                console.log('unset caption')
                // nothing at this moment?
                deselectAllKeyFramesC()
            }

        }

    }

    // drag either group or keyframe
    const onDrag = (obj, stage, moment, momentC, timer, currKF, currRepr) => {
        //console.log(obj)
        //console.log('dragging something in timeline')

        if(obj.target && obj.target.row && obj.target.row.id !== globals.timeline.captions) {

            if(!obj.target.group) {
                //console.log(obj.elements[0].val)
                //console.log(`dragging keyframe ${currKF.value}`)
                // change current keyframe 
                setKeyframeValue(currKF.value, obj.elements[0].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKF(currKF.value, obj.elements[0].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActions(moment.value, stage, timer.value, currRepr.value)
            } else {
                //console.log(`dragging clip ${obj.target.group.group}`)
                // change both keyframes
                setKeyframeValue(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                setKeyframeValue(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKF(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                recalculateMaxMinKF(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActions(moment.value, stage, timer.value, currRepr.value)
            }

        } else {

            if(!obj.target.group) {
                // change current keyframe 
                // aquí no entenc per què se li ha de passar currKF.value, provo amb l'id de KF
                setKeyframeValueC(obj.target.keyframes[0].id, obj.elements[0].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKFC(obj.target.keyframes[0].id, obj.elements[0].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActionsC(momentC.value, timer.value)
            } else {
                // change both keyframes
                setKeyframeValueC(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                setKeyframeValueC(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // recalculate max / min after moving keyframe
                recalculateMaxMinKFC(obj.target.keyframes[0].id, obj.target.keyframes[0].val)
                recalculateMaxMinKFC(obj.target.keyframes[1].id, obj.target.keyframes[1].val)
                // set visibility / orientation according to current moment type (kf: keyframe, fr: frame, bk: blank)
                setFrameActionsC(momentC.value, timer.value)
            }

        }
    }

    // create rows (outline block)
    const createRows = (options, outlineContainer, headerElement, cmodel) => {
        headerElement.style.maxHeight = headerElement.style.minHeight = options.headerHeight + 'px';
        cmodel.value.rows.forEach(function (row, index) {
            var div = document.createElement('div');
            div.classList.add('tml-outline-node');
            div.style.maxHeight = div.style.minHeight = (row.height || options.rowsStyle.height) + 'px';
            div.style.marginBottom = options.rowsStyle.marginBottom + 'px';
            div.innerText = row.id ;
            outlineContainer.appendChild(div);
        });
    }

    // check if cursor reaches timeline bounds
    const moveTimelineIntoTheBounds = (timeline) => {
        if (timeline) {
          if (timeline._startPos || timeline._scrollAreaClickOrDragStarted) {
            // User is manipulating items, don't move screen in this case.
            return;
          }
          const fromPx = timeline.scrollLeft;
            const toPx = timeline.scrollLeft + timeline.getClientWidth();
  
          let positionInPixels = timeline.valToPx(timeline.getTime()) + timeline._leftMargin();
          // Scroll to timeline position if timeline is out of the bounds:
          if (positionInPixels <= fromPx || positionInPixels >= toPx) {
            timeline.scrollLeft = positionInPixels;
          }
        }
      }

    return { 
        //removeRepresentation,
        playerStatus,
        checkTimer,
        checkTimerC,
        setFrameActions,
        onTimeChanged,
        onSelected,
        onMouseDown,
        onDrag,
        createRows,
        moveTimelineIntoTheBounds
    }

}