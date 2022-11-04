import { reactive, ref } from 'vue'
import { Timeline } from 'animation-timeline-js'
import globals from '@/globals'

const loading = ref(false)

const settings = reactive({
    currentKeyframe: null,
    bgColor: 'f1f1f1',
    stageTooltips: false,
    cameraType: 'perspective',
    currentFile: null,
    timelineStep: globals.timeline.step
})

let representations = reactive([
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
                    colorScheme: globals.representations.initSettings.colorScheme,
                    color: globals.representations.initSettings.color,
                    opacity: globals.representations.initSettings.opacity
                }
            }
        ],
        count: 1
    }
])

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

    const removeRepresentationFromList = (parent, child) => {
        var list = representations.filter(item => item.id === parent)[0].list.filter(item => item.id !== child)
        representations.filter(item => item.id === parent)[0].list = list
    }

    const addNewRepresentation = (name) => {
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
                        colorScheme: globals.representations.initSettings.colorScheme,
                        color: globals.representations.initSettings.color,
                        opacity: globals.representations.initSettings.opacity
                      }
                }
            ],
            count: 1
        })
    }

    // update main representation property 
    const updateRepresentationProp = (parent, prop, value) => {
        representations.filter(item => item.id === parent)[0][prop] = value
    }

    // update 1st level property from representation
    const updateRepresentationList = (parent, child, prop, value) => {
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0][prop] = value

        console.log(representations)
    }

    // update representation name
    /*const updateRepresentationListName = (parent, child, value) => {
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0].name = value

        console.log(representations)
    }

    // update representation show property
    const updateRepresentationListShow = (parent, child, value) => {
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0].show = value
    }*/

    // update representation property
    const updateRepresentationListProp = (parent, child, prop, value) => {
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.id === child)[0].properties[prop] = value

        //console.log(representations)
    }

    return {
        loading,
        settings,
        representations,
        timeline,
        timelineModel,
        setLoading,
        setKeyframe,
        getFirstKeyframe,
        getKeyframe,
        setProperty,
        getProperty,
        removeRepresentationFromList,
        addNewRepresentation,
        updateRepresentationProp,
        /*updateRepresentationListName,
        updateRepresentationListShow,*/
        updateRepresentationList,
        updateRepresentationListProp
    }

}