// What the tours' steps share (modules/tours/tours.js and a file per tour): the editor's commands, the movie as
// describeTimeline gives it, the timeline's buttons, playing.
import { tl, visible, sleep, movieItems } from '@/modules/tours/tourHelpers'

export const DOCS = 'https://biomovies-documentation.readthedocs.io/en/latest/'

export const toolButton = (icon) => visible(`.tml-toolbar button:has(.${icon})`)

// an editor command (commands/runner.js), as the assistants run them
export const run = async (name, input) => (await import('@/modules/commands/runner')).runCommand(name, input)

// the movie as describeTimeline gives it (null: no project); clip `n` of it (1: the first)
export const movie = async () => {
    const outcome = await run('describeTimeline', {})
    return outcome.ok ? outcome.result : null
}
export const clipOf = (described, n) => described?.structures?.[0]?.clips?.[n - 1] || null
const allClips = (described) => described?.structures?.[0]?.clips || []
// how many labels, measurements, representations the movie has, all clips together
export const countOf = (described, key) => allClips(described).reduce((sum, clip) => sum + (clip[key]?.length || 0), 0)
// every representation of the movie, all clips together (the user may change a card in another clip than the one the
// step names: the panel shows the clip at the cursor)
export const allReps = async () => allClips(await movie()).flatMap(clip => clip.representations)
// a property of every representation, as text: changed when any card's changed
export const repsSignature = async (key) => JSON.stringify((await allReps()).map(rep => rep[key] ?? null))

// whether the timeline played and is paused again (a step's base keeps what it saw)
export const playedAndPaused = async (base) => {
    const { isTimelinePlaying } = await import('@/modules/timeline/useTimeline')
    if(isTimelinePlaying()) base.played = true
    return !!base.played && !isTimelinePlaying()
}
// Show me: play, then pause; what it saw playing noted in the step's base (its checks wait while Show me runs)
export const playAndPause = async (base, ms) => {
    const { isTimelinePlaying } = await import('@/modules/timeline/useTimeline')
    // the cursor at the movie's end (a step before clicked its last keyframe): nothing left to play, back to its start
    const end = Math.max(0, ...movieItems().items.map(item => item.end))
    if((tl()?.getTime() ?? 0) >= end - 40) {
        toolButton('fa-backward-fast')?.click()
        await sleep(300)
    }
    toolButton('fa-play')?.click()
    await sleep(500)
    if(isTimelinePlaying()) base.played = true
    await sleep(ms)
    toolButton('fa-pause')?.click()
    await sleep(300)
}
