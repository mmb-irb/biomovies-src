import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'

export default function mouseObserver() {

    const { getKeyframe } = structureSettings()
    const { setKeyframeOrientation } = structureStorage()

    const saveOrientation = function(orientation) {

        const kf = getKeyframe()

        if(kf) {
            //console.log(orientation)
            setKeyframeOrientation(kf, orientation)
        }

    }

    const checkMouseSignals = (stage) => {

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