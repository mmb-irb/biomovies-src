// A transition between two clips that label the same atom holds two copies of that label, the first clip's fading out
// and the second's fading in (useTransitions.js). Drawn as two callouts, the second moved round the first (clearOf,
// calloutLabels.js): the label jumped and showed twice during the transition (the user, 2026-11-20, HOH 207 A). Two such
// copies are one label (pairTwins), drawn at one place that goes from where the first clip has it to where the second
// has it as the transition goes (the user, the same day: a label moved in clip 2 jumped there at the transition's end);
// the same look drawn once, their fades added (it stays fully shown); another look (text, colour, size...) both drawn
// there, one fading into the other. Pure: checked in node (tests/unit/calloutTwins.test.js).

// what a callout looks like, not where it goes: two copies alike in this are drawn as one
export const calloutLook = (props = {}) => JSON.stringify([
    props.text || '', props.size ?? null, props.color || null, props.background || null, props.opaque !== false
])

// `items`: the callouts shown now, in drawing order, { entry (the clip or transition holding it), atom (its atom
// selector), origin (for a transition's copy, the clip its label is from; else null), incoming (the copy of the clip
// the transition goes to), look (calloutLook), alpha }. Only a transition's copies from its two clips pair: two labels
// on one atom in the same clip stay two (apart). For each:
// - nothing more than { alpha }: drawn as it is;
// - the first of a pair: { alpha (the two fades added, up to 1, when alike), partner (the other's index), t (how far
//   the transition has gone, the incoming copy's share of the two fades: 0 at the first clip, 1 at the second) }:
//   drawn at its place moved t of the way to the partner's;
// - the second: { skip } when alike (drawn as the first), else { alpha, partner, t, follows: true } (drawn where the
//   first is).
export const pairTwins = (items) => {
    const out = items.map(item => ({ alpha: item.alpha }))
    const first = new Map()
    items.forEach((item, i) => {
        if(!item.atom || !item.origin) return
        const key = `${item.entry}\u0000${item.atom}`
        const lead = first.get(key)
        if(lead === undefined) {
            first.set(key, i)
            return
        }
        const other = items[lead]
        if(other.origin === item.origin || out[lead].partner !== undefined) return
        // the incoming copy: the one flagged, else the later
        const incoming = other.incoming && !item.incoming ? other : item
        const sum = other.alpha + item.alpha
        const share = sum > 0 ? incoming.alpha / sum : 0.5
        const t = incoming === item ? share : 1 - share
        const alike = item.look === other.look
        out[lead] = { alpha: alike ? Math.min(1, sum) : other.alpha, partner: i, t }
        out[i] = alike ? { skip: true } : { alpha: item.alpha, partner: lead, t, follows: true }
    })
    return out
}

// the point `t` of the way from `a` to `b` ([x, y])
export const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
