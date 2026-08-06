import { StructureElement } from 'molstar/lib/mol-model/structure'
import { TransparencyStructureRepresentation3DFromBundle } from 'molstar/lib/mol-plugin-state/transforms/representation'
import { PluginCommands } from 'molstar/lib/mol-plugin/commands'

// Molstar has no direct "opacity" param on a base representation -- fading is done via
// a Transparency overlay transform applied as a child of the representation (the same
// mechanism the reference project uses, see PdbViewer.vue:367-419). Track each base
// representation's overlay child ref here so a second opacity change updates it in
// place instead of stacking overlays.
const transparencyRefs = new Map()

// mirrors src/modules/ngl/useRepresentations.js's shape, but every function takes the
// representation's own ref directly -- no name-string/regex lookup anywhere.
export default function useRepresentations() {

    const removeRepresentation = async (plugin, ref) => {
        const update = plugin.build()
        update.delete(ref)
        await update.commit()
        transparencyRefs.delete(ref)
    }

    const setRepresentationColor = async (plugin, ref, colorThemeName) => {
        // .update() with a plain object REPLACES the whole params object (type/
        // sizeTheme included) rather than merging -- confirmed in
        // node_modules/molstar/lib/mol-state/state/builder.js's update(): only the
        // callback/mutate-the-draft form actually merges with the existing params.
        // Passing a plain object here wiped out `type`, so the representation kept
        // existing in the state tree but had nothing left to render.
        const update = plugin.build()
        update.to(ref).update((old) => { old.colorTheme = { name: colorThemeName, params: {} } })
        await update.commit()
    }

    const setRepresentationOpacity = async (plugin, structureRef, ref, value) => {
        const structureData = plugin.state.data.cells.get(structureRef)?.obj?.data
        if(!structureData) throw new Error('Could not resolve structure data for opacity update')

        const loci = StructureElement.Loci.all(structureData)
        const bundle = StructureElement.Bundle.fromLoci(loci)
        const params = { layers: [{ bundle, value }] }

        const update = plugin.build()
        const existingRef = transparencyRefs.get(ref)
        if(existingRef) {
            update.to(existingRef).update(params)
        } else {
            const built = update.to(ref).apply(TransparencyStructureRepresentation3DFromBundle, params, { tags: 'phase2-opacity' })
            transparencyRefs.set(ref, built.ref)
        }
        await update.commit()
    }

    const toggleRepresentationVisibility = (plugin, ref) => {
        return PluginCommands.State.ToggleVisibility(plugin, { state: plugin.state.data, ref })
    }

    return {
        removeRepresentation,
        setRepresentationColor,
        setRepresentationOpacity,
        toggleRepresentationVisibility
    }

}
