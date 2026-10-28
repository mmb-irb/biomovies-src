// What a download from MDposit takes and how far it is: the frames proposed by default, how many a frames expression
// selects and the size it makes, and the progress as a sentence. The MDposit form (components/common/MdpositForm.vue)
// and the createProject command (commands/projectCommands.js). Pure.

// at most this many frames proposed by default (a step is added for longer simulations)
export const DEFAULT_FRAMES = 200
// XTC bytes per atom and frame, measured on MDposit downloads (compressed coordinates)
export const BYTES_PER_ATOM_FRAME = 3.8

// the characters a frames expression is made of ("1-100", "1:5000:25", several separated by commas)
export const framesExpressionValid = (expr) => /^[0-9:,\- ]*$/.test(expr)

// number of frames a frames expression selects (null when it cannot be told)
export const countFrames = (expr, total) => {
    const text = expr.replace(/\s/g, '')
    if(!text) return total
    let count = 0
    for(const part of text.split(',')) {
        let m
        if((m = part.match(/^(\d+)$/))) count += 1
        else if((m = part.match(/^(\d+)-(\d+)$/))) count += Math.max(0, +m[2] - +m[1] + 1)
        else if((m = part.match(/^(\d+):(\d+)(?::(\d+))?$/))) count += Math.max(0, Math.floor((+m[2] - +m[1]) / (+(m[3] || 1))) + 1)
        else return null
    }
    return total ? Math.min(count, total) : count
}

// all frames ('') up to DEFAULT_FRAMES, else about that many evenly spaced
export const defaultFrames = (total) => {
    if(!total) return ''
    if(total <= DEFAULT_FRAMES) return ''
    return `1:${total}:${Math.ceil(total / DEFAULT_FRAMES)}`
}

export const formatBytes = (b) => b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} kB` : b < 1024 * 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`

// the download's progress (main-process/mdposit.js reports { stage, bytes, retry }), with the size expected if known
export const mdpositProgressText = (p = {}, estimateBytes = null) => {
    if(p.retry) return `MDposit is slow to answer, asking again (attempt ${p.retry})…`
    if(p.stage === 'structure') return 'Downloading the structure…'
    if(p.stage === 'trajectory') {
        if(!p.bytes) return 'Waiting for MDposit to prepare the trajectory…'
        return `Downloading the trajectory: ${formatBytes(p.bytes)}${estimateBytes ? ` of about ${formatBytes(estimateBytes)}` : ''}`
    }
    return 'Connecting to MDposit…'
}
