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
const getMolstarModules = () => {
    if(!molstarModulesPromise) {
        molstarModulesPromise = Promise.all([
            import('@/modules/molstar/useEntityRefs'),
            import('@/modules/molstar/useStage'),
            import('@/modules/molstar/useRepresentations')
        ]).then(([entityRefsMod, stageMod, reprMod]) => ({
            getMolstarRef: entityRefsMod.default().getRef,
            getMolstarStage: stageMod.default().getStage,
            ...reprMod.default()
        }))
    }
    return molstarModulesPromise
}

export default function transitionControls() {

    const { getRef } = useEntityRefs()
    const { useMolstarBackend } = useDevBackendFlag()

    // runs every timeline tick during a transition -- trans_types/labels.value already
    // give the exact ids involved, so this looks each one up directly instead of
    // regex-sweeping every live representation/annotation on the stage
    const setRepresentationsOpacity = function(stage, trans_id, trans_types, opacity, sector) {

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
        // Fire-and-forget per id, not awaited -- same convention as this file's
        // sibling per-tick Molstar calls (`useTimeline.js`'s own
        // applyOrientationToMolstar/setMolstarInteractionEnabled, 7f), since this
        // runs every timeline tick during a transition and no caller here needs to
        // know when any single id's fade has actually committed.
        if(useMolstarBackend.value) {
            getMolstarModules().then(m => {
                const plugin = m.getMolstarStage()

                trans_types.forEach(o => {
                    const ref = m.getMolstarRef(o.id)
                    if(!ref) return
                    var type = o.initial ? 'init' : 'end'
                    var value = (o.kind === 'repr') ? o.opacity * opacity[type] : opacity[type]
                    m.setRepresentationOpacity(plugin, ref, value)
                })

                labels.value.filter(label => label.repr === trans_id).forEach(label => {
                    const ref = m.getMolstarRef(label.name)
                    if(!ref) return
                    var tp = label.initial ? 'init' : 'end'
                    m.setRepresentationOpacity(plugin, ref, opacity[tp])
                })
            })
            return
        }

        trans_types.forEach(o => {
            const item = getRef(o.id)
            if(!item) return

            var type = o.initial ? 'init' : 'end'
            var repr_opacity = o.opacity

            if(o.kind === 'repr')
                item.setParameters( { opacity: repr_opacity * opacity[type]} )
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