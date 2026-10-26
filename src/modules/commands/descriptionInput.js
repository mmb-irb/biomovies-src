// The description commands' look and effects (commands/definitions.js DESCRIPTION_PROPERTIES) in the storage's terms (a
// description's props: captions/useCaptions.js newCaptionProps, captionAnimation.js, captionEffects.js). What cannot be
// is a CommandError naming it. Pure: checked in node.
import { CommandError } from '@/modules/commands/errors'

const GIVEN = ['text', 'position', 'size', 'font', 'color', 'background', 'backgroundVisible', 'opacity', 'appear', 'fadeIn', 'disappear', 'fadeOut']
// an effect chosen with no duration takes half a second, as in the panel (Caption.vue), or what the other end leaves
const EFFECT_MS = 500

const ms = (s) => Math.round(s * 1000)
const secs = (v) => Math.round(v / 10) / 100

// What `input` changes on a description whose props are `props` (a new description's, or a stored one) and which lasts
// `length` ms: `changes` to its props (useCaptions.js changeCaption) and `values` at its first keyframe (position, size,
// opacity: those all along, unless it changes between its keyframes; a place chosen drops the drag from the place
// before, as in the panel). With `requireSome`, nothing given is an error (updateDescription).
export const descriptionChanges = (input, props, length, { requireSome = false } = {}) => {
    if(requireSome && !GIVEN.some(key => input[key] !== undefined)) {
        throw new CommandError(`Nothing to change: give at least one of ${GIVEN.join(', ')} (its time: setDuration).`)
    }
    if(input.text !== undefined && !input.text.trim()) throw new CommandError('"text" is empty.')
    const changes = {}
    if(input.text !== undefined) changes.text = input.text
    if(input.font !== undefined) changes.font = input.font
    if(input.color !== undefined) changes.color = input.color
    if(input.background !== undefined) changes.background = input.background
    if(input.backgroundVisible !== undefined) changes.opaque = input.backgroundVisible
    if(input.appear !== undefined) changes.appear = input.appear
    if(input.disappear !== undefined) changes.disappear = input.disappear
    if(input.fadeIn !== undefined) changes.fadeIn = ms(input.fadeIn)
    if(input.fadeOut !== undefined) changes.fadeOut = ms(input.fadeOut)
    const now = (key) => changes[key] !== undefined ? changes[key] : (Number(props[key]) || 0)
    if(input.appear !== undefined && input.fadeIn === undefined && !(now('fadeIn') > 0)) changes.fadeIn = Math.max(0, Math.min(EFFECT_MS, length - now('fadeOut')))
    if(input.disappear !== undefined && input.fadeOut === undefined && !(now('fadeOut') > 0)) changes.fadeOut = Math.max(0, Math.min(EFFECT_MS, length - now('fadeIn')))
    if(now('fadeIn') + now('fadeOut') > length) {
        throw new CommandError(`"fadeIn" and "fadeOut" together (${secs(now('fadeIn') + now('fadeOut'))} s) are longer than the description (${secs(length)} s).`)
    }
    const appear = changes.appear || props.appear || 'fade'
    const opaque = changes.opaque !== undefined ? changes.opaque : props.opaque
    if(appear === 'highlight' && now('fadeIn') > 0 && !opaque) {
        throw new CommandError('The "highlight" appear effect sweeps the background in: it needs "backgroundVisible" true.')
    }
    const values = {}
    if(input.position !== undefined) Object.assign(values, { position: input.position, x: 0, y: 0, fx: undefined, fy: undefined })
    if(input.size !== undefined) values.size = input.size
    if(input.opacity !== undefined) values.opacity = input.opacity
    return { changes, values }
}
