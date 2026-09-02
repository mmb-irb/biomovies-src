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

// How long the held-opaque side stays effectively opaque before easing to 0,
// as the exponent p in `1 - t^p`. See getCoverageOpacity for the trade-off
// these two numbers encode; tunable live via
// `window.__setTransitionHoldExponents` (registered below).
const holdExponent = {
    // The outer side genuinely envelops the inner one, so the inner one's fade
    // is mostly hidden anyway -- stay close to a hard hold, which keeps the
    // background bleed this curve costs down to ~5.7% at its worst.
    enveloped: 6,
    // Neither side envelops the other, so the held side really is visible where
    // it overflows and its fade has to be gradual there. Costs ~10.5% worst-case
    // bleed to buy that.
    mutual: 3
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
// So exactly one side fades and the other is held opaque underneath it. Which one
// fades is not arbitrary -- for the perceived mix to still be (1-t) : t, the side
// held opaque has to be the one BEHIND. Behind, for two representations of the
// same atoms, means the less bulky one (a cartoon ribbon sits inside a spacefill
// surface of the same residues), hence STYLE_BULK_RANK above. Working the `over`
// algebra through both cases:
//
//   end side is outer:  a_end = t,     a_init = 1  -> visible end = t,
//                                                     visible init = 1*(1-t) = 1-t
//   init side is outer: a_init = 1-t,  a_end = 1   -> visible init = 1-t,
//                                                     visible end = 1*(1-(1-t)) = t
//
// Both give the intended linear mix at coverage 1 on every single frame. The
// difference is direction: a GROWING transition (cartoon -> spacefill) has the
// incoming side outer, so the new representation grows in over a solid old one; a
// SHRINKING one (spacefill -> cartoon) has the outgoing side outer, so the old
// representation dissolves to reveal a solid new one underneath. Both read as a
// real, smooth transformation, which the old schedule managed for neither.
//
// ---- Second pass, after the user's own systematic testing of the real pairs ----
//
// The first version of this held the inner side at a hard `1` and then dropped it
// to 0 the instant the outer side reached alpha 1. That is continuous in what the
// viewer sees ONLY where the outer side genuinely covers the inner one -- there,
// the inner side's perceived contribution is already `1 - 1 = 0` when it is
// dropped. The user tested the real pairs one by one and every remaining "jump"
// was a case where that premise is false: where the inner side OVERFLOWS the
// outer one, those overflowing pixels went from 100% to 0% in a single frame,
// with nothing in front of them to hide it. Their own words: "when the first
// representation fits into the second one there is no problem ... but when first
// is cartoon and the second is spacefill with low radius, the problem persists
// because part of the cartoon representation overflows the spacefill one".
//
// Two changes, both from their data:
//
// 1. The pattern is now only chosen by a STRICT envelope-rank increase, and the
//    rank table (STYLE_ENVELOPE_RANK above) no longer pretends thin styles nest
//    in each other. Every same-rank pair -- which is all of
//    backbone/ball+stick/cartoon/line/etc. against each other, including a pure
//    colour change -- now takes the "outgoing fades out gradually" pattern, which
//    is the one they confirmed works (it is what spacefill->cartoon and
//    surface->spacefill were already getting, purely by accident of their high
//    rank).
// 2. The held side is no longer held at a hard `1`. It follows `1 - t^p`, which
//    leaves 1 exactly at t=0, reaches 0 exactly at t=1, and stays near 1 for most
//    of the transition before easing down -- so an overflowing inner side
//    dissolves over several frames instead of vanishing in one, and there is no
//    piecewise corner anywhere in the curve.
//
// Change 2 is a real trade-off, not a free win, and it is worth being explicit
// about why it cannot be avoided. Bleed (background showing through where both
// sides overlap) is `(1 - a_init)(1 - a_end)`, and full coverage needs one of the
// two to be exactly 1. Softening the held side away from 1 therefore MUST cost
// some bleed; the only question is how much and where. For `1 - t^p` the worst
// case is `(1/(p+1)) * (p/(p+1))^p`: ~10.5% at p=3, ~8.2% at p=4, ~5.7% at p=6,
// against the 25% of the original symmetric crossfade. It peaks late (at
// t = p/(p+1)), where the outer side is already at ~75-86% alpha and visually
// dominant, which is the cheapest place to spend it. `holdExponent` picks a
// higher p when the outer side really does envelop the inner one (bleed matters,
// the hidden fade does not) and a lower one when neither envelops the other
// (the overflowing fade matters more than the bleed).
//
// Working the `over` algebra through both patterns, with `h` the hold curve:
//
//   end side outer:  a_end = t,     a_init = 1 - t^p        -> visible end = t,
//                                                              visible init ~ 1-t
//   init side outer: a_init = 1 - t, a_end = 1 - (1-t)^p     -> visible init = 1-t,
//                                                              visible end ~ t
//
// Both are exact at both boundary keyframes (t=0 -> {1,0}, t=1 -> {0,1}) with no
// special-casing, which the previous `t < 1 ? 1 : 0` form needed.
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
        return { rank, styles, radius: atRank.reduce((max, o) => Math.max(max, o.radius ?? 0), 0) }
    }

    const init = profileOf(true)
    const end = profileOf(false)

    // A side with no representations at all (a Fade In/Fade Out, where one side is
    // genuinely empty) has nothing to hold opaque and nothing to enclose -- there
    // is no second layer to lose coverage against either, so the plain linear fade
    // is already correct and is what a fade is supposed to look like.
    if(!init || !end) return opacity

    let endIsOuter
    if(end.rank !== init.rank) {
        endIsOuter = end.rank > init.rank
    } else if(init.styles.size === 1 && end.styles.size === 1 && [...init.styles][0] === [...end.styles][0]) {
        // Same single style on both sides, so radius is directly comparable and is
        // exactly what decides whether one grows out of the other. Straight from
        // the user's own report: "when both representations have the same mol repr
        // and the second one's radius is greater than the first one's then it
        // works. When the second one's radius is lower or equal than the first
        // one, then it does the jump." Equal radii fall to the outgoing-fades
        // pattern too, which is safe for the identical-representation case they
        // already confirmed fixed -- when both sides look the same, any schedule
        // that keeps coverage at 1 is equally invisible.
        endIsOuter = end.radius > init.radius
    } else {
        // Same rank, different styles: neither envelops the other (this is the
        // whole set of pairs the user found still jumping). Fade the outgoing side
        // out gradually, which is the pattern they confirmed works.
        endIsOuter = false
    }

    const p = (Math.abs(end.rank - init.rank) >= 1) ? holdExponent.enveloped : holdExponent.mutual

    return endIsOuter
        ? { init: 1 - Math.pow(t, p), end: t }
        : { init: 1 - t, end: 1 - Math.pow(1 - t, p) }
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

    // The two hold exponents trade background bleed against how gradually an
    // overflowing representation dissolves (see getCoverageOpacity), and which
    // point on that trade-off looks best is a visual judgement on real projects --
    // the user asked to "experiment with some kind of asymmetrical fade", so
    // expose it live the same DevTools-only way devBackendFlag.js exposes the
    // backend switch and useStage.js the transparency mode, instead of needing a
    // rebuild per value. Takes effect on the next timeline tick; scrub the cursor
    // back and forth across a transition to see it.
    window.__setTransitionHoldExponents = (enveloped, mutual) => {
        if(enveloped !== undefined) holdExponent.enveloped = enveloped
        if(mutual !== undefined) holdExponent.mutual = mutual
        const worst = (p) => (1 / (p + 1)) * Math.pow(p / (p + 1), p)
        console.log(`Transition hold exponents -- enveloped: ${holdExponent.enveloped} (worst-case bleed ${(worst(holdExponent.enveloped) * 100).toFixed(1)}%), mutual: ${holdExponent.mutual} (worst-case bleed ${(worst(holdExponent.mutual) * 100).toFixed(1)}%). 1 = plain symmetric crossfade (25% bleed, the original bug); higher = closer to a hard hold.`)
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
                    m.setRepresentationAlphaFactor(plugin, ref, values[type])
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