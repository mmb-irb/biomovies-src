import { reactive, ref } from 'vue'
import { Timeline } from 'animation-timeline-js'
import globals from '@/globals'

const loading = ref(false)

const settings = reactive({
    currentKeyframe: null,
    currentClip: null,
    bgColor: 'f1f1f1',
    stageTooltips: false,
    cameraType: 'perspective',
    currentFile: null,
    timelineStep: globals.timeline.step,
    removeClipEnabled: false
})

/*let representations = reactive([
    {
        id: globals.representations.first_name,
        list: [
            { 
                id: `${globals.representations.first_name}.1`,
                name: `${globals.representations.first_name}.1`,
                show: true,
                visible: true,
                properties: {
                    selection: globals.representations.initSettings.selection,
                    selectionText: '',
                    style: globals.representations.initSettings.style,
                    radius: globals.representations.initSettings.radius,
                    colorScheme: globals.representations.initSettings.colorScheme,
                    color: globals.representations.initSettings.color,
                    opacity: globals.representations.initSettings.opacity
                }
            }
        ],
        count: 1
    }
])*/

const timelineModel = reactive(globals.timeline.model)

const timeline = reactive(new Timeline())

// navigation for settings module
export default function structureSettings() {

    const setLoading = (val) => {
        loading.value = val
    }

    const setKeyframe = (kf) => {
        settings.currentKeyframe = kf
        if(kf)
            timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
                .filter(item => item.id === kf)[0].selected = true
    }

    // sets two keyframes at the same time when selecting group in timeline
    const setClip = (c, kf1) => {
        // ???????????
        settings.currentKeyframe = kf1
        settings.currentClip = c
        // ???????????
        timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
            .filter(item => item.group === c)
            .map((item) => { 
                item.selected = true; 
                return item
              });

        //console.log(timelineModel)
    }

    const setCurrentClip = (clip) => {
        settings.currentClip = clip
    }

    const unsetClip = () => {
        settings.currentClip = null
    }

    const deselectAllKeyFrames = () => {
        timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
        .filter(item => item.group !== undefined)
        .map((item) => { 
            item.selected = false; 
            return item
        });

        //console.log(timelineModel)
    }

    const getFirstKeyframe = () => {
        return timelineModel.rows.filter(item => item.id === settings.currentFile)[0].keyframes
        .filter(item => item.selected === true)[0].id
    }

    const getKeyframe = () => {
        return settings.currentKeyframe
    }

    const setProperty = (prop, val) => {
        settings[prop] = val
    }

    const getProperty = (prop) => {
        return settings[prop]
    }

    /* REPRESENTATIONS TOREMOVE

    const removeRepresentationFromList = (parent, child) => {
        var list = representations.filter(item => item.id === parent)[0].list.filter(item => item.id !== child)
        representations.filter(item => item.id === parent)[0].list = list
    }

    const addFirstRepresentation = (name) => {
        representations.push({
            id: name,
            list: [
                { 
                    id: `${name}.1`,
                    name: `${name}.1`,
                    show: true,
                    visible: true,
                    properties: {
                        selection: globals.representations.initSettings.selection,
                        selectionText: '',
                        style: globals.representations.initSettings.style,
                        radius: globals.representations.initSettings.radius,
                        colorScheme: globals.representations.initSettings.colorScheme,
                        color: globals.representations.initSettings.color,
                        opacity: globals.representations.initSettings.opacity
                      }
                }
            ],
            count: 1
        })
    }

    const addNewRepresentation = (repr) => {
        var c = representations.filter(item => item.id === repr)[0].count
        c ++
        console.log(`create new representation ${repr}.${c}`)
        representations.filter(item => item.id === repr)[0].list
            .push({ 
                id: `${repr}.${c}`,
                name: `${repr}.${c}`,
                show: true,
                visible: true,
                properties: {
                    selection: globals.representations.initSettings.selection,
                    selectionText: '',
                    style: globals.representations.initSettings.style,
                    radius: globals.representations.initSettings.radius,
                    colorScheme: globals.representations.initSettings.colorScheme,
                    color: globals.representations.initSettings.color,
                    opacity: globals.representations.initSettings.opacity
                }
            })
        updateRepresentationProp(repr, 'count', c)

        console.log(representations)
    }

    // update main representation property 
    const updateRepresentationProp = (parent, prop, value) => {
        representations.filter(item => item.id === parent)[0][prop] = value
    }

    // update 1st level property from representation
    const updateRepresentationList = (parent, child, prop, value) => {
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0][prop] = value

        //console.log(representations)
    }

    const cloneRepresentationFromList = (repr, child) => {
        var r = representations.filter(item => item.id === repr)[0].list.filter(item => item.id === child)[0]
        //representations.filter(item => item.id === parent)[0].list = list

        var c = representations.filter(item => item.id === repr)[0].count
        c ++
        console.log(`cloning new representation ${repr}.${c} from ${r.id}`)
        representations.filter(item => item.id === repr)[0].list
            .push({ 
                id: `${repr}.${c}`,
                name: `${repr}.${c}`,
                show: true,
                visible: true,
                properties: {
                    selection: r.properties.selection,
                    selectionText: r.properties.selectionText,
                    style: r.properties.style,
                    radius: r.properties.radius,
                    colorScheme: r.properties.colorScheme,
                    color: r.properties.color,
                    opacity: r.properties.opacity
                }
            })
        updateRepresentationProp(repr, 'count', c)
    }

    // update representation property
    const updateRepresentationListProp = (parent, child, prop, value) => {
        console.log(child)
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0].properties[prop] = value

        //console.log(representations)
    }*/

    return {
        loading,
        settings,
        //representations,
        timeline,
        timelineModel,
        setLoading,
        setKeyframe,
        setClip,
        setCurrentClip,
        unsetClip,
        deselectAllKeyFrames,
        getFirstKeyframe,
        getKeyframe,
        setProperty,
        getProperty,
        /*removeRepresentationFromList,
        addFirstRepresentation,
        addNewRepresentation,
        updateRepresentationProp,
        updateRepresentationList,
        cloneRepresentationFromList,
        updateRepresentationListProp*/
    }

}