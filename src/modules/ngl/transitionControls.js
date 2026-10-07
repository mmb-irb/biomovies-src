import { computed } from 'vue'
import structureStorage from '@/modules/structure/structureStorage'
import commonUtils from '@/modules/utils/common'
import useEntityRefs from '@/modules/ngl/useEntityRefs'
// Phase 7g-iii: same dev-only backend-resolution seam every other Phase 7
// checkpoint already established. Lazily loaded, not statically imported --
// this composable is used by the always-mounted useTimeline.js, and every
// molstar/* module transitively pulls in the real `molstar` package.
import useDevBackendFlag from '@/modules/molstar/devBackendFlag'

const { getLabels } = structureStorage()
const { hex2rgba } = commonUtils()

const labels = computed(() => getLabels())

let molstarModulesPromise = null
// The RESOLVED modules, once available -- so the per-tick fade below can run
// fully synchronously instead of always deferring itself by at least a microtask
// (see setRepresentationsOpacity's own Molstar branch for why that matters now).
let molstarModules = null
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useRepresentations')
        ]).then(([entityRefsMod, stageMod, reprMod]) => {
            molstarModules = {
                getMolstarRef: entityRefsMod.default().getRef,
                getMolstarStage: stageMod.default().getStage,
                ...reprMod.default()
            }
            return molstarModules
        })
    }
    return molstarModulesPromise
}

// Which styles actually ENVELOP another representation of the same atoms -- i.e.
// where one representation disappearing underneath the other is genuinely
// invisible, because there is no pixel where the inner one shows and the outer
// one does not.
//
// An earlier version of this table tried to rank all 13 styles in globals.style
// by apparent "bulk" (line < licorice < ball+stick/cartoon < hyperball <
// spacefill < surface). The user's own systematic manual testing of the real
// pairs disproved that: EVERY pair they reported as still jumping was one where
// this ranking claimed the incoming side enveloped the outgoing one when it
// actually does not -- backbone<->ball+stick, backbone<->cartoon,
// ball+stick<->cartoon, line->backbone, line->cartoon. None of those nest. A
// `line` covers every side chain a `backbone` omits; an all-atom stick model
// sticks out past a smoothed backbone ribbon while the ribbon is thicker along
// the backbone. Meanwhile every pair they reported as WORKING was one where the
// outgoing side was the enveloping one, or where the incoming side was
// spacefill/surface over something thin.
//
// So only the two space-filling styles get a rank at all, and everything else
// shares the bottom rank.
//
// `spacefill` and `surface` share ONE rank rather than surface ranking above
// spacefill, on the user's own evidence: they reported spacefill->surface as
// still jumping while surface->spacefill was "weird but better". A molecular
// surface does lie outside the van der Waals spheres in the open, so ranking it
// higher looks defensible on paper -- but its probe-radius smoothing cuts into
// those spheres in crevices, so it does not actually envelop a spacefill, and the
// asymmetry in what the user saw is precisely the signature of a wrongly-claimed
// envelope. Equal rank puts BOTH directions of that pair on the
// outgoing-fades-out pattern, which is the direction they found better.
const STYLE_ENVELOPE_RANK = { surface: 2, spacefill: 2 }
const THIN_ENVELOPE_RANK = 1

// Where the transition hands the "opaque" role over from the outgoing side to
// the incoming one (see getCoverageOpacity). Before this point the outgoing side
// is exactly opaque and the incoming one fades in; after it, the incoming side is
// exactly opaque and the outgoing one fades out. The split decides how much of
// the duration each of the two fades gets, so it is placed to give the fade that
// is actually VISIBLE most of the time. Tunable live via
// `window.__setTransitionPhaseSplit` (registered below).
// Deliberately only a mild lean rather than something like 0.75/0.25: the phase
// that is nominally hidden (the counterpart's fade, behind a fully opaque side)
// is only hidden to the extent the envelope is real, and the user's own report
// shows it often is not -- "when first is cartoon and the second is spacefill
// with low radius ... part of the cartoon representation overflows the spacefill
// one". Since that fade may well be visible after all, its per-frame step is
// worth keeping small too. On a 13-frame transition these splits keep every step
// under ~0.19; 0.75/0.25 would have pushed the short phase to ~0.31.
const phaseSplit = {
    // The incoming side envelops the outgoing one, so the incoming fade-in is the
    // visible transformation and gets the larger share; the outgoing side then
    // fades out underneath it.
    endEnvelops: 0.6,
    // Mirror image: the outgoing side envelops the incoming one, so the outgoing
    // fade-out is the visible transformation.
    initEnvelops: 0.4,
    // Neither envelops the other, so both fades are visible somewhere (each side
    // overflows the other) and they split the duration evenly.
    mutual: 0.5,
    // NOT a split -- the exponent for the one case that cannot use the two-phase
    // handover at all (see getCoverageOpacity's coincident-geometry branch).
    coincidentBlendExponent: 3,
    // NOT a split between two sides either -- see getFadeAlpha. Within a Fade In/Out
    // (one side only) this is the fraction of the fade spent on the THIN
    // representations; the bulky (spacefill/surface) ones take the remainder.
    fade: 0.6
}

// The crossfade schedule for a transition's REPRESENTATIONS (not its
// measurements/labels -- see setRepresentationsOpacity for why those keep the
// plain linear fade).
//
// Real bug found by the user's own manual testing, with two real HD exports as
// evidence: a transition between two IDENTICAL representations, which should be
// completely invisible, instead visibly washed out around its midpoint -- and a
// pure colour-change transition (same geometry, uniform white -> secondary
// structure) showed the same dip plus two abrupt shading changes.
//
// Root cause of the washout is arithmetic, not a rendering bug. The old schedule
// was the obvious symmetric crossfade, `{init: 1-t, end: t}`. Two overlapping
// layers composited with the standard `over` operator have combined coverage
// `a1 + a2 - a1*a2`, so at t=0.5 that is 0.5 + 0.5 - 0.25 = **0.75** -- a quarter
// of the background bleeds straight through the middle of every transition.
// Solving `a1 + a2 - a1*a2 = 1` gives `(1 - a1)(1 - a2) = 0`: full coverage
// REQUIRES one of the two sides to be exactly opaque. There is no symmetric
// crossfade that holds coverage at 1; that is a property of alpha compositing,
// not something to tune.
//
// So exactly one side can fade at a time, and the other has to sit at exactly 1
// while it does. Two earlier attempts got this wrong in opposite directions and
// are worth recording, because each one's failure is what proves the current
// shape:
//
// Attempt 1 held ONE side at a hard 1 for the whole transition and dropped it to
// 0 at t=1. Correct wherever the fading side covers the held one -- there, the
// held side's perceived contribution is already `1 - 1 = 0` when it is dropped --
// but the user's own systematic sweep of the real style pairs found every
// remaining "jump" was a case where that premise is false. Where the held side
// OVERFLOWS its counterpart, those pixels went 100% -> 0% in one frame with
// nothing in front to hide it. Their words: "when the first representation fits
// into the second one there is no problem ... but when first is cartoon and the
// second is spacefill with low radius, the problem persists because part of the
// cartoon representation overflows the spacefill one".
//
// Attempt 2 therefore softened the held side from a hard 1 to `1 - t^p`,
// accepting the resulting coverage bleed (~5-10%) as the price. That was a bad
// trade, for a reason that only shows up in Molstar's own renderer: alpha is not
// a smooth dial there, it is a CATEGORICAL switch. `mol-gl/renderer.js`'s
// `checkOpaque` requires `alpha === 1` exactly (alpha being
// `values.alpha * state.alphaFactor`), so a representation at 0.999 leaves the
// opaque pass entirely and joins the transparent one -- which under 'dpoit' is
// capped at `dpoitIterations` peeled layers per pixel, with everything deeper
// silently dropped. Softening the held side put BOTH sides in that capped pass
// for the whole transition, and the user's own screenshot of a
// spacefill -> ball+stick transition showed exactly the consequence: the
// ball+stick rendered visibly "cut", its sticks chopped wherever the spacefill
// spheres in front had already used up the peel budget. It also reintroduced
// enough bleed to make a transition between two IDENTICAL representations
// visible again -- the very bug attempt 1 had fixed.
//
// ---- Current shape: hand the opaque role over mid-transition ----
//
// Both sides fade gradually AND one side is always at exactly 1, by splitting the
// transition at `s` and swapping which side is opaque:
//
//   t <= s:  a_init = 1,                 a_end  = t / s          (incoming fades in)
//   t >= s:  a_init = (1 - t) / (1 - s), a_end  = 1               (outgoing fades out)
//
// Properties, all verified numerically before this was built:
// - Coverage is exactly 1 on every frame -- one side is always exactly 1, so the
//   `(1 - a_init)(1 - a_end)` bleed term is always zero. No approximation.
// - Exactly ONE side is ever below 1, so only one side is ever in the capped
//   transparent pass and the other keeps the opaque pass (and its real depth
//   buffer) populated. This is what fixes the "cut" artifact, and it also keeps
//   `scene.hasOpaque` true throughout, which stabilises ambient occlusion.
// - Neither side ever makes a one-frame jump: both fades are plain linear ramps.
// - Both boundary keyframes come out exact (t=0 -> {1,0}, t=1 -> {0,1}) with no
//   special-casing, unlike attempt 1's `t < 1 ? 1 : 0` form.
// - Two representations that are genuinely IDENTICAL are invisible through the
//   whole transition for free, with no identical-pair detection anywhere: one of
//   them is always fully opaque and the other looks exactly the same, so no
//   mixture of the two can differ from either. This is what the user asked for
//   ("just R1 at 100% and R2 at 0%, one or 2 frames with both at 100% and then R1
//   at 0% and R2 at 100%") -- and it falls out of the schedule rather than being
//   a special case, so it holds for the awkward variant they flagged too, where
//   one side carries a representation identical to the other side's AND a second,
//   completely different one. Each side's own representations share a schedule,
//   so the identical pair stays invisible while the odd one out really does fade.
//
// `s` only decides how the duration is divided between the two fades, so it is
// placed to give whichever fade is actually visible the larger share -- see
// `phaseSplit` above and the envelope reasoning below.
// The Fade In / Fade Out counterpart of the handover above. A fade has ONE side,
// so getCoverageOpacity has nothing to hand the opaque role to and returns the
// plain linear fade -- and under Molstar that is wrong for the same reason the
// plain crossfade was: alpha is a categorical switch (`checkOpaque` needs
// `alpha === 1` exactly), so on the very first tick every representation leaves
// the opaque pass and joins the transparent one, which under 'dpoit' resolves only
// `dpoitIterations` layers per pixel and silently drops the rest. A dense
// translucent spacefill sitting on the same atoms as a ball+stick uses up that
// whole budget, so the sticks inside it are dropped for the entire fade and only
// appear on the exact frame their alpha reaches 1 (the user's fadein01/02 and
// fadeout01/02 frames, project transtions-fades.biomovies: ball+stick at opacity
// 1 plus a 0.16 spacefill).
//
// Same cure as the transitions: only one group is ever below 1 at a time, the
// other sits at exactly 1 (opaque pass, real depth buffer) or exactly 0 (nothing
// drawn). Representations at the lowest envelope rank on the side (the thin ones)
// fade over the first `phaseSplit.fade` of the fade-IN and the last of the
// fade-OUT; the bulkier ones (spacefill/surface) take the rest, so they always
// fade over thin geometry that is already fully opaque. Both directions are the
// same formula in terms of `a`, the side's own opacity factor (0 -> 1 on a fade
// in, 1 -> 0 on a fade out), so there is nothing direction-specific.
//
// Returns null when the plain linear fade is already right: every representation
// on the side shares one rank (nothing to sequence), or the transition has two
// sides (getCoverageOpacity's job).
const getFadeAlpha = (trans_types, opacity) => {
    const reprs = trans_types.filter(o => o.kind === 'repr')
    if(!reprs.length) return null
    const initial = !!reprs[0].initial
    if(reprs.some(o => !!o.initial !== initial)) return null

    const rankOf = (o) => STYLE_ENVELOPE_RANK[o.style] ?? THIN_ENVELOPE_RANK
    const lowest = Math.min(...reprs.map(rankOf))
    if(reprs.every(o => rankOf(o) === lowest)) return null

    const a = opacity[initial ? 'init' : 'end']
    const s = phaseSplit.fade
    return (o) => rankOf(o) === lowest
        ? Math.min(1, a / s)
        : Math.max(0, (a - s) / (1 - s))
}

const getCoverageOpacity = (trans_types, opacity) => {
    // `opacity.end` IS the transition's progress t: useTimeline.js builds this
    // object as `{init: 1-t, end: t}` for interior frames (getFrameOpacity) and as
    // the exact boundary values {1,0}/{0,1} at the two keyframes, so t can be read
    // straight back off it without changing the per-tick call signature.
    const t = opacity.end

    // Per side: the highest envelope rank present, and -- among only the
    // representations actually at that rank -- their styles and the largest
    // radius. Radius is deliberately only compared when both sides turn out to be
    // the same single style, because `properties.radius` is not comparable across
    // styles (molstar/useRepresentations.js's setRepresentationRadius rescales it
    // per style, since 'uniform' sizeTheme takes an absolute size and 'physical'
    // takes a multiplier on each atom's own van der Waals radius).
    const profileOf = (side) => {
        const own = trans_types.filter(o => o.kind === 'repr' && !!o.initial === side)
        if(!own.length) return null
        const rank = own.reduce((max, o) => Math.max(max, STYLE_ENVELOPE_RANK[o.style] ?? THIN_ENVELOPE_RANK), 0)
        const atRank = own.filter(o => (STYLE_ENVELOPE_RANK[o.style] ?? THIN_ENVELOPE_RANK) === rank)
        const styles = new Set(atRank.map(o => o.style))
        const colors = new Set(atRank.map(o => o.color))
        return { rank, styles, colors, radius: atRank.reduce((max, o) => Math.max(max, o.radius ?? 0), 0) }
    }

    const sameSet = (a, b) => a.size === b.size && [...a].every(v => b.has(v))

    const init = profileOf(true)
    const end = profileOf(false)

    // A side with no representations at all (a Fade In/Fade Out, where one side is
    // genuinely empty) has nothing to hold opaque and nothing to enclose -- there
    // is no second layer to lose coverage against either, so the plain linear fade
    // is already correct and is what a fade is supposed to look like.
    if(!init || !end) return opacity

    // The one case the two-phase handover physically cannot do: geometry that is
    // EXACTLY coincident on both sides (same single style, same radius) but that
    // LOOKS different (different colour). Found by the user's own testing right
    // after the handover landed -- such a transition stopped happening at all,
    // becoming a hard cut at t = s.
    //
    // Confirmed by reading Molstar's own dpoit fragment shader
    // (mol-gl/shader/chunks/dpoit-write.glsl.js), not guessed. A transparent
    // fragment survives only if
    //
    //     preFogAlpha != 1.0 && fragmentDepth < getDepth(coords)
    //
    // i.e. only if it is STRICTLY in front of the opaque depth already written;
    // otherwise it hits the `else { discard; }`. Coincident geometry produces
    // exactly equal depths, so the moment one side is opaque the other is
    // discarded outright rather than blended -- which is why the handover shows
    // only the opaque side and flips colour in one frame when the roles swap.
    // (The same shader confirms the converse: coincident fragments that are BOTH
    // transparent do survive each other, via its `fragmentDepth == nearestDepth`
    // branch.) So here, and only here, both sides have to stay below 1 -- which
    // necessarily costs coverage bleed, since full coverage requires one side at
    // exactly 1. `1 - t` against `1 - (1-t)^p` keeps that to `t * (1-t)^p`, worst
    // case ~10.5% at p=3, and is the exact shape the user confirmed produced a
    // good colour transition in the previous iteration.
    //
    // Deliberately scoped as tightly as possible. Coincident geometry that looks
    // the SAME on both sides falls through to the handover below, where it is
    // invisible at zero bleed -- that is the identical-representations case the
    // user has already confirmed fixed, and it must stay that way. Blending is
    // only needed when there is genuinely something different to blend.
    const coincident = init.styles.size === 1 && end.styles.size === 1 &&
        [...init.styles][0] === [...end.styles][0] && init.radius === end.radius
    if(coincident && !sameSet(init.colors, end.colors)) {
        const p = phaseSplit.coincidentBlendExponent
        return { init: 1 - t, end: 1 - Math.pow(1 - t, p) }
    }

    let s
    if(end.rank !== init.rank) {
        s = end.rank > init.rank ? phaseSplit.endEnvelops : phaseSplit.initEnvelops
    } else if(init.styles.size === 1 && end.styles.size === 1 && [...init.styles][0] === [...end.styles][0]) {
        // Same single style on both sides, so radius is directly comparable and is
        // exactly what decides which one grows out of the other. Straight from the
        // user's own report: "when both representations have the same mol repr and
        // the second one's radius is greater than the first one's then it works.
        // When the second one's radius is lower or equal than the first one, then
        // it does the jump."
        //
        // Equal radii reaching this point means the two sides are coincident AND
        // look the same (a colour difference would already have been handled by
        // the coincident branch above), i.e. genuinely identical representations.
        // Those are invisible under any split, so which one is picked here does
        // not matter.
        s = end.radius > init.radius ? phaseSplit.endEnvelops : phaseSplit.initEnvelops
    } else {
        // Same rank, different styles: neither envelops the other. This is the
        // whole set of pairs the user found jumping under attempt 1
        // (backbone/ball+stick/cartoon/line against each other, and
        // spacefill<->surface), and it is precisely the case where BOTH fades are
        // visible somewhere, so they get an even split.
        s = phaseSplit.mutual
    }

    return (t <= s)
        ? { init: 1, end: t / s }
        : { init: (1 - t) / (1 - s), end: 1 }
}

export default function transitionControls() {

    const { getRef } = useEntityRefs()
    const { useMolstarBackend } = useDevBackendFlag()

    // Warm the lazy import as early as this composable is constructed, but ONLY
    // under the Molstar backend -- the laziness above exists purely so the NGL
    // backend never transitively pulls in the real `molstar` package through
    // always-mounted useTimeline.js, and that stays true. Under Molstar the
    // package is loaded anyway (MolstarViewport.vue mounts it), so there is
    // nothing to save by waiting.
    //
    // Without this, the very first frame of the FIRST transition of a session
    // paid a cold `import()` -- a real macrotask, unlike every subsequent tick --
    // inside the per-tick fade, while the visibility sweep's own separately-cached
    // copy of the same modules (representations/useRepresentations.js) was already
    // warm from every ordinary clip tick. That asymmetry is a second, independent
    // way to lose the same race the fade fix below closes.
    if(useMolstarBackend.value) getMolstarModules()

    // The three phase splits only divide each transition's duration between its
    // fade-in half and its fade-out half (see getCoverageOpacity) -- none of them
    // can break the coverage or single-transparent-side guarantees, whatever they
    // are set to, so this is safe to scrub through. Which division looks best is a
    // visual judgement on real projects, and the user asked to experiment, so
    // expose it live the same DevTools-only way devBackendFlag.js exposes the
    // backend switch and useStage.js the transparency mode, instead of needing a
    // rebuild per value. Takes effect on the next timeline tick; drag the timeline
    // cursor back and forth across a transition to see it.
    window.__setTransitionPhaseSplit = (endEnvelops, initEnvelops, mutual, coincidentBlendExponent, fade) => {
        if(fade !== undefined) phaseSplit.fade = fade
        if(endEnvelops !== undefined) phaseSplit.endEnvelops = endEnvelops
        if(initEnvelops !== undefined) phaseSplit.initEnvelops = initEnvelops
        if(mutual !== undefined) phaseSplit.mutual = mutual
        if(coincidentBlendExponent !== undefined) phaseSplit.coincidentBlendExponent = coincidentBlendExponent
        const worst = (p) => (1 / (p + 1)) * Math.pow(p / (p + 1), p)
        console.log(`Transition phase splits -- endEnvelops: ${phaseSplit.endEnvelops}, initEnvelops: ${phaseSplit.initEnvelops}, mutual: ${phaseSplit.mutual}. Each is the fraction of the transition spent fading the INCOMING side in (over a fully opaque outgoing side); the remainder fades the outgoing side out (over a fully opaque incoming side). Nearer 1 = the incoming fade gets more of the duration.`)
        console.log(`Coincident-geometry blend exponent: ${phaseSplit.coincidentBlendExponent} (worst-case bleed ${(worst(phaseSplit.coincidentBlendExponent) * 100).toFixed(1)}%). Only used for same-style, same-radius, DIFFERENT-colour pairs, which cannot use the phase handover at all; higher = less bleed but a faster incoming ramp.`)
        console.log(`Fade split: ${phaseSplit.fade}. Within a Fade In/Out whose representations mix thin styles with spacefill/surface, the fraction of the fade given to the thin ones (they appear first on a fade in, vanish last on a fade out).`)
    }

    // runs every timeline tick during a transition -- trans_types/labels.value already
    // give the exact ids involved, so this looks each one up directly instead of
    // regex-sweeping every live representation/annotation on the stage
    const setRepresentationsOpacity = function(stage, trans_id, trans_types, opacity, sector) {

        // Representations get the coverage-preserving schedule (getCoverageOpacity
        // above); measurements and labels deliberately keep the plain linear
        // `{init: 1-t, end: t}` crossfade they always had. The whole reason
        // representations needed a different schedule is combined COVERAGE -- two
        // overlapping solid surfaces letting the background through the middle of
        // the fade. A distance, an angle or a label is a sparse overlay (a dashed
        // line, a text sprite): there is no second solid layer underneath for it to
        // lose coverage against, and a symmetric fade is what a label crossfading
        // between two clips should actually look like.
        const reprOpacity = getCoverageOpacity(trans_types, opacity)
        // Molstar only (NGL has no capped transparent pass to protect): per-entity
        // schedule for a one-sided Fade In/Out, or null for the plain linear fade.
        const fadeAlpha = useMolstarBackend.value ? getFadeAlpha(trans_types, opacity) : null

        // Phase 7g-iii: the opacity-fade math itself, the last of 7g's three
        // planned checkpoints -- a Molstar equivalent of the crossfade below,
        // reusing the SAME already-computed `type`/value per entity rather than
        // a second, independent calculation that could drift from NGL's own.
        // Confirmed via `molstar/useRepresentations.js`'s own setRepresentationOpacity
        // comment (7c-iii-a) that it's already kind-agnostic: a plain structure
        // representation's alpha lives under `type.params.alpha`, while a
        // Distance3D/Angle3D/Label3D's (measurements AND labels alike, 7e-i/7e-ii)
        // sits as a flat top-level `alpha` -- that function already branches on
        // which shape `ref` resolves to, so ONE setter fades representations,
        // measurements, and labels alike here, unlike NGL's own three separate
        // code paths (`item.setParameters`, twice, plus a hand-rolled `innerHTML`
        // rewrite for labels' hex2rgba color-blend, which exists only because NGL
        // labels are DOM overlays with no real alpha channel of their own to set).
        // Was fire-and-forget per id via setRepresentationOpacity (a real
        // state-tree commit each), on the reasoning that "no caller here needs to
        // know when any single id's fade has actually committed". That turned out
        // to be wrong, and visibly so: the caller doesn't need to know, but the
        // RENDERER does -- useTimeline.js's setFrameActions writes the transition's
        // visibility (synchronous) before its opacity (an async commit) in the same
        // tick, so on the frame a transition first becomes current, Molstar drew
        // the newly-unhidden representations at their un-faded alpha at least one
        // animation frame before the correct value arrived. Now applied through
        // Molstar's own synchronous per-representation `alphaFactor` multiplier
        // instead, which lands in the same event-loop turn as that visibility
        // write -- see molstar/useRepresentations.js's own
        // setRepresentationAlphaFactor for the full root-cause trace and for why
        // passing the bare fade factor here (rather than the
        // `o.opacity * opacity[type]` product) reproduces the exact same final
        // alpha.
        if(useMolstarBackend.value) {
            const applyMolstarFade = (m) => {
                const plugin = m.getMolstarStage()

                trans_types.forEach(o => {
                    const ref = m.getMolstarRef(o.id)
                    if(!ref) return
                    var type = o.initial ? 'init' : 'end'
                    var values = (o.kind === 'repr') ? reprOpacity : opacity
                    m.setRepresentationAlphaFactor(plugin, ref, (o.kind === 'repr' && fadeAlpha) ? fadeAlpha(o) : values[type])
                })

                labels.value.filter(label => label.repr === trans_id).forEach(label => {
                    const ref = m.getMolstarRef(label.name)
                    if(!ref) return
                    var tp = label.initial ? 'init' : 'end'
                    m.setRepresentationAlphaFactor(plugin, ref, opacity[tp])
                })
            }

            if(molstarModules) applyMolstarFade(molstarModules)
            else getMolstarModules().then(applyMolstarFade)
            return
        }

        trans_types.forEach(o => {
            const item = getRef(o.id)
            if(!item) return

            var type = o.initial ? 'init' : 'end'
            var repr_opacity = o.opacity

            if(o.kind === 'repr')
                item.setParameters( { opacity: repr_opacity * reprOpacity[type]} )
            else
                // Phase 7e-iv: was a hard setVisibility(true/false) toggle at the
                // transition's midpoint (sector) -- a pre-existing bug, confirmed
                // by the user during Phase 7b-iii-b as not a regression from this
                // migration, and logged then as worth a real fix once distance/
                // angle rendering was verified elsewhere in the app (Phase 7e).
                // measurements have no persisted per-item opacity the way `repr`
                // entries do (no `o.opacity` here), so this crossfades on
                // `opacity[type]` alone -- the same 0-1 value the `repr` branch
                // above and the labels loop below already fade on, confirmed via
                // NGL's own Representation base class supporting a plain `opacity`
                // parameter on every representation type, distance/angle included.
                item.setParameters( { opacity: opacity[type] } )
        })

        // LABELS (NOT WORKING PROPERLY WHEN CHANGES TEXT, SIZE, ETC)
        labels.value.filter(label => label.repr === trans_id).forEach(label => {
            const annotation = getRef(label.name)
            if(!annotation) return

            var tp = label.initial ? 'init' : 'end'
            var opacity_bg = label.props.opaque ? opacity[tp] * .5 : 0;
            annotation.element.innerHTML = `<div id="${label.name}"
            style="color: ${hex2rgba(label.props.color, opacity[tp])};
            background-color: ${hex2rgba(label.props.background, opacity_bg)};
            padding: 15px;
            font-size: ${label.props.size}px;
            font-family: Arial;
            text-shadow: ${hex2rgba("#000000", opacity[tp])} -1px 1px 0px,
                         ${hex2rgba("#000000", opacity[tp])} 1px 1px 0px,
                         ${hex2rgba("#000000", opacity[tp])} 1px -1px 0px,
                         ${hex2rgba("#000000", opacity[tp])} -1px -1px 0px;">
                ${label.props.text}
            </div>`
        })

    }

    return {

        setRepresentationsOpacity

    }

}