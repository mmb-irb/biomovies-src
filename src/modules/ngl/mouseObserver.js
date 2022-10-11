export default function mouseObserver() {

    const saveOrientation = function(orientation) {
       console.log(orientation)
    }

    const checkMouseSignals = (stage) => {

        // on drag / scroll actions: save orientation
        stage.mouseObserver.signals.dragged.add(function (delta) {
            saveOrientation(stage.viewerControls.getOrientation().elements)
        })

        stage.mouseObserver.signals.scrolled.add(function (scroll) {
            saveOrientation(stage.viewerControls.getOrientation().elements)
        })

        stage.mouseObserver.signals.doubleClicked.add(function (scroll) {
            saveOrientation(stage.viewerControls.getOrientation().elements)
        })

    }

    return {

        checkMouseSignals

    }

}