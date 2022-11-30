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

    return {
        convertMsToMinutesSecondsMs,
        hex2rgba
    }

}