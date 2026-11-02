import { Color } from 'molstar/lib/mol-util/color'
import { StructureElement } from 'molstar/lib/mol-model/structure/structure'
import useEntityRefs from '@/modules/molstar/useEntityRefs'

// mirrors src/modules/structure/useMeasurements.js's shape, but each function takes/
// returns refs directly -- same ref-based identity pattern as Phase 2's
// drawRepresentation.js. addDistance/addAngle/addLabel all take raw
// StructureElement.Loci (from click-picks), confirmed in
// node_modules/molstar/lib/mol-plugin-state/manager/structure/measurement.js.
export default function useMeasurements() {

    const { registerRef } = useEntityRefs()

    // `id` (Phase 7e-i) is the persisted structureStorage.js id this measurement
    // belongs to, when the caller has one -- when given, self-registers into the
    // same molstar/useEntityRefs.js map drawRepresentation.js's drawNewRepresentation
    // already registers representations into (one shared id->ref registry across
    // every entity kind, matching ngl/useEntityRefs.js's own established shape).
    // Optional and defaulted last so the existing Phase 4 debug-harness call sites
    // (window.__molstarPhase2, which hold refs in local closures, not persisted ids)
    // are unaffected.
    const createDistance = async (plugin, lociA, lociB, options, id = null) => {
        const result = await plugin.managers.structure.measurement.addDistance(lociA, lociB, options)
        if(!result) throw new Error('Failed to create distance measurement')
        if(id) registerRef(id, result.representation.ref)
        return result.representation.ref
    }

    const createAngle = async (plugin, lociA, lociB, lociC, options, id = null) => {
        const result = await plugin.managers.structure.measurement.addAngle(lociA, lociB, lociC, options)
        if(!result) throw new Error('Failed to create angle measurement')
        if(id) registerRef(id, result.representation.ref)
        return result.representation.ref
    }

    const createLabel = async (plugin, loci, options, id = null) => {
        const result = await plugin.managers.structure.measurement.addLabel(loci, options)
        if(!result) throw new Error('Failed to create label')
        if(id) registerRef(id, result.representation.ref)
        return result.representation.ref
    }

    // Phase 7g-ii: "Clone Clip"/"Clone Transition" (structure/useLabels.js's own
    // cloneLabel, and this file's own cloneDistance/cloneAngle below) need a
    // distance/angle/label counterpart -- NGL's version of a label just clones the
    // DOM annotation node wholesale (getElementById(oldFullId).cloneNode(true)),
    // which carries its position along for free since it's the same element, and
    // its own distance/angle clone (commonRepresentations.js's
    // cloneListOfMeasurements) just re-derives fresh geometry from the *storage*
    // atom-selector strings, which never needed a live NGL object at all. Molstar
    // has no equivalent shortcut for either: addDistance/addAngle/addLabel above all
    // take a live StructureElement.Loci per picked atom, not a stored id or a
    // biomovies atom-selector string (there's no parser from that NGL-specific
    // syntax to a Molstar Loci anywhere in this codebase) -- so re-deriving the
    // ORIGINAL loci from the SOURCE measurement/label's own already-live Molstar
    // node is the real work here, not re-styling.
    //
    // The manager's own addDistance/addAngle/addLabel (mol-plugin-state/manager/
    // structure/measurement.js) never keep the Loci object(s) themselves -- each
    // serializes every input Loci into a StructureElement.Bundle (structure-index
    // based, so it survives regardless of which representation/camera state is
    // active later) and stores the whole list as the PARENT selection node's own
    // params (`MultiStructureSelectionFromBundle`, `{selections: [{key, ref,
    // bundle}, ...]}` -- one entry per picked atom: 1 for a label, 2 for a
    // distance, 3 for an angle), with the representation `ref` this module already
    // tracks (via registerRef) as that selection node's child. So cloning means:
    // walk from the tracked representation ref up to its parent selection cell,
    // read the bundle(s) back out, and reconstitute real Loci from them with
    // `StructureElement.Bundle.toLoci` -- confirmed the right inverse of
    // `Bundle.fromLoci` (the same manager's own serializeLoci helper) by reading
    // bundle.js in full. Each entry's own `ref` is the structure cell its bundle
    // indexes into (cellA/B/C in addDistance/addAngle/addLabel's own code) --
    // reading its `.obj.data` for the Structure instance `toLoci` needs mirrors
    // setRepresentationType's own established `cells.get(ref)?.obj?.data` pattern
    // (useRepresentations.js) rather than introducing a new way to reach a
    // structure object.
    const lociListFromRef = (plugin, sourceRef) => {
        const sourceCell = plugin.state.data.cells.get(sourceRef)
        if(!sourceCell) throw new Error(`No Molstar state cell found for ref "${sourceRef}"`)
        const selectionCell = plugin.state.data.cells.get(sourceCell.transform.parent)
        return selectionCell.transform.params.selections.map(({ ref, bundle }) => {
            const structureData = plugin.state.data.cells.get(ref)?.obj?.data
            return StructureElement.Bundle.toLoci(bundle, structureData)
        })
    }

    // Once the Loci(s) are back, this is just createLabel/createDistance/createAngle
    // again -- same functions, same registerRef-on-id contract -- so the actual
    // visual clone (new selection node + new representation, tagged under `id`) is
    // not duplicated here.
    const cloneLabel = async (plugin, sourceRef, props, id) => {
        const [loci] = lociListFromRef(plugin, sourceRef)
        return createLabel(plugin, loci, { labelParams: translateLabelProps(props) }, id)
    }

    const cloneDistance = async (plugin, sourceRef, props, id) => {
        const [lociA, lociB] = lociListFromRef(plugin, sourceRef)
        return createDistance(plugin, lociA, lociB, { labelParams: translateMeasurementProps(props, 'dist') }, id)
    }

    const cloneAngle = async (plugin, sourceRef, props, id) => {
        const [lociA, lociB, lociC] = lociListFromRef(plugin, sourceRef)
        return createAngle(plugin, lociA, lociB, lociC, { labelParams: translateMeasurementProps(props, 'angle') }, id)
    }

    // no dedicated remove() exists on StructureMeasurementManager -- removal is the
    // same generic state-tree delete used for representations (see
    // useRepresentations.js's removeRepresentation, which this could reuse directly).
    const removeMeasurement = async (plugin, ref) => {
        const update = plugin.build()
        update.delete(ref)
        await update.commit()
    }

    // Phase 7e-i: a distance/angle/label's own transform (StructureSelectionsDistance3D/
    // Angle3D/Label3D) has a FLAT params object -- confirmed in
    // node_modules/molstar/lib/mol-repr/shape/loci/{distance,angle,label}.js, all three
    // widen `...LociLabelTextParams` (common.js) at the top level, unlike a plain
    // structure representation's nested `{type:{name,params},...}` shape (see
    // useRepresentations.js's setRepresentationOpacity comment for that contrast). So
    // unlike setRepresentationColor/Opacity/Radius above (each a dedicated, narrow
    // setter), a plain Object.assign of already-Molstar-shaped props (textSize/
    // textColor/backgroundColor/borderColor) directly onto the draft is enough -- no
    // per-field special-casing needed, mirroring NGL's own updatePropsMeasurement
    // (src/modules/structure/useMeasurements.js), which takes the same kind of flat,
    // multi-field props object.
    const updateMeasurement = async (plugin, ref, props) => {
        const update = plugin.build()
        update.to(ref).update((old) => { Object.assign(old, props) })
        await update.commit()
    }

    return {
        createDistance,
        createAngle,
        createLabel,
        cloneLabel,
        cloneDistance,
        cloneAngle,
        removeMeasurement,
        updateMeasurement
    }

}

// Phase 7e-i: NGL's own updatePropsMeasurement prop names (src/modules/structure/
// useMeasurements.js's props shape, e.g. `labelSize`/`labelBackgroundColor`) -> the
// matching flat Molstar param on a Distance/Angle/Label transform (see
// updateMeasurement's own comment above for why the shape is flat, not nested).
// Exported (not inlined into the editor composable) because the hex-string ->
// packed-Color conversion is Molstar-specific knowledge, same reasoning
// useRepresentations.js's resolveColorTheme is exported from the molstar/ module
// rather than duplicated at each call site.
//
// Deliberately does NOT map `labelBorderColor` -> `borderColor` -- confirmed via
// the user's own manual testing (Phase 7e-iii follow-up) that setting it to the
// same value as the text/background color (what NGL's own changeBackground does,
// all three in lockstep) makes the border blend into the text and become
// unreadable. Leaving `borderColor` untouched keeps Molstar's own built-in default
// (a fixed grey, `mol-geo/geometry/text/text.js`'s `ColorNames.grey`) in place
// always -- exactly the legible-regardless-of-text-color behavior labels already
// got "for free" (LABEL_PROP_MAP below never mapped a border color either), now
// extended to distances/angles too.
//
// `color`'s own mapping went through two wrong drafts before landing here, both
// corrected by the user's own manual testing rather than guessed right the first
// time: draft 1 mapped `color` -> `textColor` only (matched NGL's own picker
// behavior for the text, but the line/vectors never moved off their default
// color). Draft 2, reasoning from NGL's own createDistance/createAngle
// (component.addRepresentation("distance", {color: ap.color, ...}) is the LINE's
// color; the text is a separate, hardcoded-white `labelColor: 0xffffff` NGL's own
// color picker never touches), mapped `color` to ONLY the line/shape param and
// left `textColor` alone -- technically faithful to NGL's own convention, but the
// user explicitly wants both the line/vectors AND the label text to follow the
// same picked color for the Molstar backend, not NGL's split convention. `color`
// now maps to BOTH: the text (`textColor`, always) and the line/shape param
// (which differs by kind -- Distance exposes it as `linesColor`,
// mol-repr/shape/loci/distance.js's own LineParams; Angle exposes it as a single
// shared `color`, mol-repr/shape/loci/angle.js's own SharedParams, reused by its
// vectors/arc/sector visuals -- confirmed by reading both files' own Params
// objects rather than assuming the same name applies to both).
const MEASUREMENT_PROP_MAP = {
    labelSize: 'textSize',
    labelBackgroundColor: 'backgroundColor'
}

const LINE_COLOR_PARAM_BY_KIND = { dist: 'linesColor', angle: 'color' }

export const translateMeasurementProps = (props, kind) => {
    const out = {}
    for(const [nglKey, molstarKey] of Object.entries(MEASUREMENT_PROP_MAP)) {
        if(!(nglKey in props)) continue
        out[molstarKey] = (molstarKey === 'textSize') ? props[nglKey] : Color.fromHexStyle(props[nglKey])
    }
    if('color' in props) {
        const packed = Color.fromHexStyle(props.color)
        out.textColor = packed
        out[LINE_COLOR_PARAM_BY_KIND[kind]] = packed
    }
    return out
}

// Phase 7e-ii: labels (src/modules/structure/useLabels.js's `props` shape --
// `text`/`color`/`background`/`size`/`opaque`) share the same underlying
// Label3D/LociLabelTextParams target as distance/angle above, but the *source*
// prop names differ (no `label`-prefix, and `text`/`opaque` have no measurement
// equivalent at all), so this is a second, separate map rather than a rename of
// MEASUREMENT_PROP_MAP.
const LABEL_PROP_MAP = {
    text: 'customText',
    color: 'textColor',
    background: 'backgroundColor'
}

// A real, unresolved unit mismatch, not just an untuned constant: NGL's `size` is a
// screen-space CSS font-size in pixels (constant on screen regardless of camera
// distance -- it's a DOM overlay, confirmed in useLabels.js's own
// `elm.style.fontSize`), while Molstar's `textSize` is a world-space 3D text scale
// (0.1-10, confirmed in mol-repr/shape/loci/common.js's
// MeasurementRepresentationCommonTextParams -- it shrinks/grows with zoom, since
// it's real geometry, not a DOM element). No scale factor makes those truly
// equivalent, but the ratio itself is now confirmed by the user's own manual
// testing (Phase 7e-iii follow-up), not just a proportional guess anymore -- the
// NGL-facing default/max were retuned to 50/80 (mouseObserver.js's
// DEFAULT_LABEL_PROPS / LabelsList.vue's size InputNumber) to land in a legible
// range once run through this same ratio.
const LABEL_SIZE_SCALE = 0.5 / 20

export const translateLabelProps = (props) => {
    // Label3D's own default (mol-repr/shape/loci/label.js's LabelParams,
    // `scaleByRadius: PD.Boolean(true)`) multiplies the rendered size by the
    // picked Loci's own bounding-sphere radius on top of `textSize` -- a real bug
    // found by the user's own manual testing: the exact same `size` setting
    // rendered wildly different label sizes depending on which representation was
    // active when the atom was picked (small under ball+stick/spacefill/surface,
    // where atom-level picking geometry gives a tiny per-atom bounding sphere;
    // much bigger under backbone/cartoon/line, whose pickable geometry resolves a
    // coarser, larger-radius Loci for the same click, confirmed by reading
    // buildText's own `Math.max(1, radius)` scale factor in full). NGL's own
    // labels have no such radius-dependent sizing at all -- `elm.style.fontSize`
    // is a fixed CSS value regardless of what was clicked -- so this is disabled
    // unconditionally to match, not tuned per representation.
    const out = { scaleByRadius: false }
    for(const [nglKey, molstarKey] of Object.entries(LABEL_PROP_MAP)) {
        if(!(nglKey in props)) continue
        out[molstarKey] = (molstarKey === 'customText') ? props[nglKey] : Color.fromHexStyle(props[nglKey])
    }
    if('size' in props) out.textSize = Math.min(10, Math.max(0.1, props.size * LABEL_SIZE_SCALE))
    // NGL's `opaque` doesn't mean "fully opaque" -- createLabel/updateLabelProperty
    // both treat it as "show a translucent (0.5 alpha) background box at all, vs.
    // none (0 alpha)" (see useLabels.js). Mirrored verbatim, not reinterpreted.
    // `background` (Text.Params's own boolean gate, mol-geo/geometry/text/text.js,
    // defaults to false) is a SEPARATE on/off switch from backgroundColor/Opacity --
    // confirmed by reading Text.Params in full after the user's own manual testing
    // found the background box never rendered at all despite backgroundColor being
    // set correctly. Setting color/opacity alone was never enough; the gate itself
    // has to be flipped on too.
    if('opaque' in props) {
        out.background = !!props.opaque
        out.backgroundOpacity = props.opaque ? 0.5 : 0
    }
    // A callout (roadmap item 24: molstar/calloutLabels.js draws it over the picture): the 3D text is kept, fully
    // transparent (Mol* skips an alpha of exactly 0), so the clips' visibility and the transitions' fades still go
    // through it. Always written: a label turned back into a 3D one shows again.
    out.alpha = props.callout ? 0 : 1
    return out
}
