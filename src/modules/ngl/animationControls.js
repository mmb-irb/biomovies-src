export default function animationControls() {

    const setStageOrientation = function(stage, orientation) {
        stage.animationControls.orient(orientation.elements, 0);
    }

    return {

        setStageOrientation

    }

}