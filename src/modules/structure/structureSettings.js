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
                name: `${globals.representations.first_name}.1`,
                properties: globals.representations.initSettings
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
        var list = representations.filter(item => item.id === parent)[0].list.filter(item => item.name !== child)
        representations.filter(item => item.id === parent)[0].list = list
    }

    const addNewRepresentation = (name) => {
        representations.push({
            id: name,
            list: [
                { 
                    name: `${name}.1`,
                    properties: globals.representations.initSettings
                }
            ],
            count: 1
        })
    }

    const updateRepresentationProp = (parent, prop, value) => {
        representations.filter(item => item.id === parent)[0][prop] = value
    }

    // TO IMPLEMENT
    const updateRepresentationListName = (parent, child, value) => {
        representations.filter(item => item.id === parent)[0].list
            .filter(item => item.name === child)[0].name = value
    }

    // THIS PART IS NOT WORKING: IT'S SAVING IN ALL REPRESENTATIONS
    const updateRepresentationListProp = (parent, child, prop, value) => {
        /*representations.filter(item => item.id === parent)[0].list
            .filter(item => item.name === child)[0].properties[prop] = value*/

        /*representations.filter(item => item.id === 'repr_1')[0].list
            .filter(item => item.name === 'repr_1.2')[0].properties.style = value*/

        //representations.filter(item => item.id == parent)[0].list.filter(item => item.name == child)[0].properties[prop] = value

        var list = representations.filter(item => item.id === parent)[0].list
        list.filter(item => item.name === child)[0].properties[prop] = value

        representations.filter(item => item.id === parent)[0].list = list


        console.log(representations[0].list[0].name)
        console.log(representations[0].list[0].properties[prop])
        console.log(representations[0].list[1].name)
        console.log(representations[0].list[1].properties[prop])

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
        updateRepresentationListName,
        updateRepresentationListProp
    }

}