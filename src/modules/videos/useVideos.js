//import { ref } from 'vue'
//import structureSettings from '@/modules/structure/structureSettings'

export default function useVideos() {

    const createListFR = (framerate) => {
        var listFramerate = []
        Object.keys(framerate).forEach(key => {
            listFramerate.push({
              name: `${key}fps`,
              id: key
            })
          });
        return listFramerate
    }

    const generateFramerate = (framerate, type) => {
        var listFramerate
        var out
        switch(type){
            case 'low': listFramerate = createListFR(framerate)
                        out = {
                            list: listFramerate,
                            model: listFramerate.filter(item => item.id === '25')[0],
                            selected: '25'
                        }
                        break;
            case 'gif': listFramerate = createListFR(framerate)
                        out = {
                            list: listFramerate,
                            model: listFramerate.filter(item => item.id === '5')[0],
                            selected: '5'
                        }
                        break;
            case 'hd': listFramerate = []
                        out = {
                            list: listFramerate,
                            model: null,
                            selected: null
                        }
                        break;

        }

        return out      
    }

    const createListResLow = (resolutions, screen) => {
        var ratio = screen.width / screen.height
        resolutions['xl'] = { w: screen.width, h: screen.height }
        var listResolutions = []
        Object.keys(resolutions).forEach(key => {
            listResolutions.push({
            name: `${key.toUpperCase()} - (${resolutions[key].w}x${Math.floor(resolutions[key].w / ratio)})`,
            id: key
            })
        });
        return listResolutions;
    }

    const createListResGIF = (resolutions, screen) => {
        var ratio = screen.width / screen.height
        var listResolutions = []
        Object.keys(resolutions).forEach(key => {
            listResolutions.push({
            name: `${key.toUpperCase()} - (${resolutions[key].w}x${Math.floor(resolutions[key].w / ratio)})`,
            id: key
            })
        });
        return listResolutions;
    }

    const createListResHD = (resolutions, screen) => {
        var ratio = screen.width / screen.height
        var listResolutions = []
        Object.keys(resolutions).forEach(key => {
            listResolutions.push({
            name: `${key.toUpperCase()} - (${resolutions[key].w}x${Math.floor(resolutions[key].w / ratio)})`,
            id: key
            })
        });
        return listResolutions;
    }

    const generateResolutions = (resolutions, screen, type) => {
        var listResolutions
        var out
        switch(type){
            case 'low': listResolutions = createListResLow(resolutions, screen)
                        out = {
                            list: listResolutions,
                            model: listResolutions.filter(item => item.id === 'xl')[0],
                            selected: resolutions['xl'].w
                        }
                        break;
            case 'gif': listResolutions = createListResGIF(resolutions, screen)
                        out = {
                            list: listResolutions,
                            model: listResolutions.filter(item => item.id === 'm')[0],
                            selected: resolutions['m'].w
                        }
                        break;
            case 'hd': listResolutions = createListResHD(resolutions, screen)
                        out = {
                            list: listResolutions,
                            model: listResolutions.filter(item => item.id === 'hd')[0],
                            selected: resolutions['hd']
                        }
                        break;
        }
        return out        
    }

    return {

        generateFramerate,
        generateResolutions

    }

}