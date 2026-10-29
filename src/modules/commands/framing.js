// How a selection (what a clip is about: its focus) sits in a picture of the movie, for the assistant's self-checks
// (roadmap item 9, part 2: the screenshot and previewMovie commands, commands/screenshotCommands.js): how much of it is
// in the frame, how big it is, where, and whether a description covers it, from its atoms projected with the picture's
// own camera and the descriptions' boxes as the video draws them (videos/useExport.js renderStill). The issues are said
// in words, for the assistant to correct. Pure: checked in node.

// below these, an issue (fractions). Measured on the atoms' centres: what is drawn around them (spheres, sticks) is a
// little larger
const IN_FRAME = 0.97
const SMALL = 0.1
const UNDER_TEXT = 0.1

const percent = (fraction) => `${Math.round(fraction * 100)}%`
const round2 = (value) => Math.round(value * 100) / 100

// `points`: the atoms projected, [x, y, depth] each, x and y in pixels from the top left of a W x H picture, depth
// between 0 (the near plane) and 1 (the far one; outside: not drawn); `boxes`: the descriptions shown, { name, x, y, w,
// h } in the same pixels; `selection`: as asked. { selection, inFrame, height, width, centre: { x, y }, issues: [...] }
export const measureFocus = ({ points, W, H, boxes = [], selection }) => {
    const count = points.length
    if(!count) return { selection, issues: ['it matches no atoms'] }
    let inside = 0
    let behind = 0
    const out = { left: 0, right: 0, top: 0, bottom: 0 }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    const seen = []
    for(const [x, y, depth] of points) {
        if(depth < 0 || depth > 1) {
            behind++
            continue
        }
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
        if(x < 0) out.left++
        else if(x > W) out.right++
        if(y < 0) out.top++
        else if(y > H) out.bottom++
        if(x >= 0 && x <= W && y >= 0 && y <= H) {
            inside++
            seen.push([x, y])
        }
    }
    const inFrame = inside / count
    const issues = []
    if(!inside) {
        issues.push(behind === count ? 'not in the picture: behind the camera or too close to it' : 'not in the picture: outside the frame')
        return { selection, inFrame: 0, issues }
    }
    const height = Math.min(maxY, H) - Math.max(minY, 0)
    const width = Math.min(maxX, W) - Math.max(minX, 0)
    const centre = { x: round2((Math.max(minX, 0) + Math.min(maxX, W)) / 2 / W), y: round2((Math.max(minY, 0) + Math.min(maxY, H)) / 2 / H) }
    if(inFrame < IN_FRAME) {
        const edges = Object.entries(out).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([edge]) => edge)
        const where = edges.length ? `at the ${edges.length === 1 ? `${edges[0]} edge` : `${edges.slice(0, -1).join(', ')} and ${edges[edges.length - 1]} edges`}` : ''
        issues.push(`cut${where ? ` ${where}` : ''}${behind ? `${where ? ',' : ''} partly too close to the camera` : ''}: ${percent(inFrame)} of it in the frame`)
    }
    if(height / H < SMALL && width / W < SMALL) issues.push(`small: ${percent(height / H)} of the frame's height`)
    for(const box of boxes) {
        const under = seen.filter(([x, y]) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h).length / seen.length
        if(under >= UNDER_TEXT) issues.push(`${percent(under)} of it under ${box.name}`)
    }
    return { selection, inFrame: round2(inFrame), height: round2(height / H), width: round2(width / W), centre, issues }
}
