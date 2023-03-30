<template>
    <div class="trajectory-controls">
        <div class="grid mt-2">
            <div class="col-2" style="text-align:left">
                <InputSwitch v-model="modelPlayer" style="margin-top: -0.4rem;" />
            </div>
            <div class="col-10">
                <label class="label-repr">Play trajectory for this clip</label>
            </div>
        </div>
    </div>
</template>

<script>
import { ref, onUpdated, onMounted, computed } from 'vue'
import structureStorage from '@/modules/structure/structureStorage'
import useTrajectories from '@/modules/ngl/useTrajectories'
import commonUtils from '@/modules/utils/common'
export default {
    props: ["parentName"],
    setup(props) {

        const {
            getClipGroupStyle,
            getTrajectoryClip,
            setTrajectoryStatus
        } = structureStorage()
        const { hex2rgba } = commonUtils()
        const { playTrajectory, pauseTrajectory } = useTrajectories()

        const trajSettings = computed(() => getTrajectoryClip(props.parentName))
        
        onMounted(() => {
            console.log(props.parentName)
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
        })

        onUpdated(() => {
            const clipStyle = getClipGroupStyle(props.parentName)
            document.querySelectorAll(".trajectory-controls").forEach(item => item.style.background = hex2rgba(clipStyle.color, .5))
            /*document.querySelectorAll(".switch-sel").forEach(item => {
                item.style.background = clipStyle.color
                item.style.borderColor = clipStyle.color
            })*/
        })

        //const modelPlayer = ref(false)
        // save player status to clip properties!!
        const modelPlayer = computed({
            get: () => trajSettings.value.status,
            set: val => {
                setTrajectoryStatus(props.parentName, val)

                if(val) playTrajectory()
                else pauseTrajectory()

            }
        })

        return {
            modelPlayer
        }

    }
}
</script>

<style>
    .trajectory-controls {
        height: 50px;
        background: #cae5d9;
        position: sticky;
        bottom:0;
        border-radius: 3px;
        border-top: 5px solid #fff;
        margin: 10px 3px 0 3px;
    }
</style>