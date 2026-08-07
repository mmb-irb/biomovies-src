export default function commonUtils() {

    const padToDigits = (num, pad) => {
        return num.toString().padStart(pad, '0');
    }
  
    const convertMsToMinutesSecondsMs = (milliseconds) => {
        const mm = Math.floor(milliseconds / 60000);
        const ss = Math.floor((milliseconds % 60000) / 1000);
        var totalss = Math.floor(milliseconds / 1000);
        const ms = milliseconds - (totalss * 1000)
  
        return ss === 60
          ? `${padToDigits(mm + 1, 2)}:00:${padToDigits(ms, 3)}`
          : `${padToDigits(mm, 2)}:${padToDigits(ss, 2)}:${padToDigits(ms, 3)}`;
    }

    const hex2rgba = (hex, alpha) => {
        const validHEXInput = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
        if (!validHEXInput) return false
        const  output = {
            r: parseInt(validHEXInput[1], 16),
            g: parseInt(validHEXInput[2], 16),
            b: parseInt(validHEXInput[3], 16),
            a: alpha
        }
        return `rgba(${output.r}, ${output.g}, ${output.b}, ${output.a})`;
    }

    const createRandomColor = () => {
        return `#${((1 << 24) * Math.random() | 0).toString(16).padStart(6, "0")}`
    }

    const createRandomLightColor = () => {
        let color = "#";
        for (let i = 0; i < 3; i++)
            color += ("0" + Math.floor(((1 + Math.random()) * Math.pow(16, 2)) / 2).toString(16)).slice(-2);
        return color;
    }

    const createRandomDarkColor = () => {
        let color = "#";
        for (let i = 0; i < 3; i++)
          color += ("0" + Math.floor(Math.random() * Math.pow(16, 2) / 2).toString(16)).slice(-2);
        return color;
    }

    const getDateTime = (dt = null) => {
        var currentdate = dt ?  dt : new Date(); 
        var datetime = ('0' + currentdate.getDate()).slice(-2) + "/"
                + ('0' + (currentdate.getMonth()+1)).slice(-2)  + "/" 
                + currentdate.getFullYear() + " @ "  
                + ('0' + currentdate.getHours()).slice(-2) + ":"  
                + ('0' + currentdate.getMinutes()).slice(-2) /*+ ":" 
                + ('0' + currentdate.getSeconds()).slice(-2);*/

        return datetime
    }

    const generateStructure = (storage, timeline, settings) => {

        return {
            representations: JSON.parse(JSON.stringify(storage.representations)), // convert storage object into plain old JS object (to avoid error sending through ipc)
            storedRepresentations: JSON.parse(JSON.stringify(storage.storedRepresentations)),
            representationNames: JSON.parse(JSON.stringify(storage.representationNames)),
            transitionNames: JSON.parse(JSON.stringify(storage.transitionNames)),
            mappedKeyframes: JSON.parse(JSON.stringify(storage.mappedKeyframes)),
            mappedFrames: JSON.parse(JSON.stringify(storage.mappedFrames)),
            captions: JSON.parse(JSON.stringify(storage.captions)),
            storedCaptions: JSON.parse(JSON.stringify(storage.storedCaptions)),
            captionNames: JSON.parse(JSON.stringify(storage.captionNames)),
            mappedKeyframesC: JSON.parse(JSON.stringify(storage.mappedKeyframesC)),
            mappedFramesC: JSON.parse(JSON.stringify(storage.mappedFramesC)),
            timelineGroups: JSON.parse(JSON.stringify(storage.timelineGroups)),
            entityCounter: storage.entityCounter,
            timeline: JSON.parse(JSON.stringify(timeline)), // convert timeline object into plain old JS object (to avoid error sending through ipc)
            settings: JSON.parse(JSON.stringify(settings))
        }

    }

    return {
        convertMsToMinutesSecondsMs,
        hex2rgba,
        createRandomColor, createRandomLightColor, createRandomDarkColor,
        getDateTime,
        generateStructure,
    }

}