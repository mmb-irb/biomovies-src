import { MouseActions } from 'ngl'
//import mouseObserver from '@/modules/ngl/mouseObserver'

export default function mouseControls() {

    //const { getDistance } = mouseObserver()

    const disableControls = (stage) => {
        //stage.mouseControls.clear()
        stage.mouseControls.remove('scroll')
        stage.mouseControls.remove('drag-left')
        stage.mouseControls.remove('drag-right')
    }

    const disableClickPick = (stage) => {
        stage.mouseControls.remove('clickPick-left')
        stage.mouseControls.remove('clickPick-right')
    }

    /*const redefineClickPick = (stage) => {
        stage.mouseControls.add('clickPick+left', (stage, pickingProxy) => getDistance(stage, pickingProxy))
    }*/

    const enableControls = (stage) => {
        stage.mouseControls.add( "scroll", MouseActions.zoomScroll )
        stage.mouseControls.add("drag-left", MouseActions.rotateDrag);
        stage.mouseControls.add("drag-right", MouseActions.panDrag);
        //redefineClickPick(stage)
    }

    return {

        enableControls,
        disableControls,
        disableClickPick,
        //redefineClickPick

    }

}