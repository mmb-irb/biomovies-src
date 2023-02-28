export default function useLetterbox() {

    const mattesSizes = (viewportWidth, viewportHeight) => {

        // calculate HD height from 16:9 aspect ratio
        const videoH = 9*viewportWidth / 16

        const h = Math.floor((viewportHeight - videoH) / 2)

        const t = viewportHeight - h

        return {
            height: h,
            top: t
        }

    }

    return  { 

        mattesSizes

    }

}