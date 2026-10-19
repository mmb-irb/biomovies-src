// The part of the stage a video contains (useExport.js): the stage's full height, 16:9 wide and centred, since Mol*'s
// camera keeps its vertical field of view whatever the aspect. A stage wider than that loses its sides (the side
// mattes); a narrower one is entirely in the video (which then shows a bit more on each side).
export const VIDEO_ASPECT = 16 / 9

export default function useLetterbox() {

    // width of each side matte, 0 when the whole stage is in the video
    const sideMatte = (viewportWidth, viewportHeight) => {
        const videoW = viewportHeight * VIDEO_ASPECT
        return Math.max(0, Math.floor((viewportWidth - videoW) / 2))
    }

    return  {

        sideMatte

    }

}
