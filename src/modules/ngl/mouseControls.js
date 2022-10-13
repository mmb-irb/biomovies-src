import { MouseActions } from "ngl"

export default function mouseControls() {

    const disableControls = function(stage) {
        stage.mouseControls.clear()
    }

    const enableControls = function(stage) {
        stage.mouseControls.add( "scroll", MouseActions.zoomScroll )
        stage.mouseControls.add("drag-left", MouseActions.rotateDrag);
        stage.mouseControls.add("drag-right", MouseActions.panDrag);
    }

    return {

        enableControls,
        disableControls

    }

}