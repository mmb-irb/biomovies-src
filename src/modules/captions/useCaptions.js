import structureSettings from '@/modules/structure/structureSettings'
import globals from '@/globals'

export default function useCaptions() {

    const { timeline, timelineModel } = structureSettings()

    const createNewCaption = () => {

        console.log("New caption!")

        //console.log(timelineModel)

        // group (put in globals?)
        const grp = {
            style: {
                //marginTop: 0,
                fillColor: "#ffffff",
            }
        }

        // TODO IN structureStorage
        const newKeyframes = [{
            val: 0,
            selected: true,
            caption: `caption_1`,
            group: grp,
            id: `kf_caption_1_1`,
            style: {
                fillColor: "#ff0000",
                //strokeColor: '#000000'
            }
        },
        {
            val: 1000,
            caption: `caption_1`,
            group: grp,
            selected: false,
            id: `kf_caption_1_2`,
            style: {
                fillColor: "#ff0000",
                //strokeColor: '#000000'
            }
        }]

        // update timeline model
        timelineModel.rows.filter(item => item.id === 'Captions')[0].keyframes.push(...newKeyframes)

        // dirty trick for "resetting" the timeline and avoid to load at the beggining representations that souldn't be there
        const currTime = timeline.getTime()
        timeline.setTime(currTime + globals.timeline.step)
        setTimeout(() => timeline.setTime(currTime), 1 )

        // create html element 
        const caption = document.createElement("div")
        caption.setAttribute('id',`caption_1`)
        caption.classList.add('caption', 'caption-bl');
        caption.innerText = "I'm a text"
        caption.style.color = "#ffffff"
        caption.style.backgroundColor = 'rgba(0, 0, 0, .6)'
        caption.style.fontSize = `50px`


        /*caption.style.position = "absolute"
        caption.style.bottom = "0.1em"
        caption.style.left = "0"
        caption.style.right = "0"
        caption.style.marginLeft = "auto"
        caption.style.marginRight = "auto"
        caption.style.width = "fit-content"
        caption.style.color = "#ffffff"
        caption.style.backgroundColor = 'rgba(0, 0, 0, .6)'
        caption.style.padding = "15px"
        caption.style.fontSize = `50px`
        caption.style.fontFamily = "Arial"
        caption.style.textShadow =  '-1px 1px 0 #000, 1px 1px 0 #000, 1px -1px 0 #000, -1px -1px 0 #000'*/

        // append html element to stage
        document.querySelector("#stage").appendChild(caption)

        // ICONS FOR ALIGN:
        // <i class="fa-solid fa-window-maximize"></i> (top & bottom)
        //<i class="fa-solid fa-t"></i> <i class="fa-solid fa-l"></i>

    }

    return  {

        createNewCaption

    }

}