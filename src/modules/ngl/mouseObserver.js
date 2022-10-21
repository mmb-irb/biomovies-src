//import { Vector3 } from "ngl"
//import * as THREE from 'three';
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'

export default function mouseObserver() {

    //console.log(Vector3)

    /*let init_tr = new THREE.Vector3()
    let init_rot = new THREE.Quaternion()
    let init_sc = new THREE.Vector3()*/

    const { getKeyframe } = structureSettings()
    const { setKeyframeOrientation } = structureStorage()

    const saveOrientation = function(orientation) {

        const kf = getKeyframe()

        if(kf) {
            console.log(orientation)

            setKeyframeOrientation(kf, orientation)

            // IF I'M IN A KEYFRAME, CREATE A STORAGE FUNCTION TO UPDATE THE ORIENTATION FOR THIS KF
            // ONCE THIS IS SAVED, I'VE TO UPDATE ORIENTATION WHEN I'M IN A KF OF THE TIMELINE
            // AFTER THAT, TRY THE INTERPOLATION XD

        }

        // *********************
        // decompose matrix4 orientation element in translation, rotation and orientation
        /*var translation = new THREE.Vector3()
        var rotation = new THREE.Quaternion()
        var scale = new THREE.Vector3()
        orientation.decompose(translation, rotation, scale);

        //console.log(translation, rotation, scale)
        console.log(translation)

        var lrp1 = init_tr.lerp(translation, 0.1)
        var lrp2 = translation.lerp(lrp1, 0.1)

        console.log(lrp1, lrp2)*/
        // *********************

    }

    const checkMouseSignals = (stage) => {

        // *********************
        /*var init_m4 = stage.viewerControls.getOrientation()
        init_m4.decompose(init_tr, init_rot, init_sc);
        console.log(init_tr, init_rot, init_sc)*/
        // *********************

        // on drag / scroll actions: save orientation
        stage.mouseObserver.signals.dragged.add(function (delta) {
            saveOrientation(stage.viewerControls.getOrientation())
        })

        stage.mouseObserver.signals.scrolled.add(function (scroll) {
            saveOrientation(stage.viewerControls.getOrientation())
        })

        stage.mouseObserver.signals.doubleClicked.add(function (scroll) {
            saveOrientation(stage.viewerControls.getOrientation())
        })

    }

    return {

        checkMouseSignals,
        saveOrientation

    }

}