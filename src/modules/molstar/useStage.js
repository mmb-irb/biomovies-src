import { reactive } from 'vue'
import { PluginContext } from 'molstar/lib/mol-plugin/context'
import { DefaultPluginSpec } from 'molstar/lib/mol-plugin/spec'
import useCameraAnimation from '@/modules/molstar/useCameraAnimation'

let stage = reactive({})

// Stage interactions -- mirrors src/modules/ngl/useStage.js's shape
export default function useStage() {

    const createStage = async function (canvas, container) {
        if(stage && stage.dispose) stage.dispose()
        const plugin = new PluginContext(DefaultPluginSpec())
        await plugin.init()
        const ok = await plugin.initViewerAsync(canvas, container)
        if(!ok) throw new Error('Molstar failed to initialize viewer')

        // Molstar's default click/hover "Picking Level" is 'residue' -- clicking a
        // cartoon/backbone representation (Molstar's own default preset) resolves to
        // a whole-residue Loci, not a specific atom, which is why atom-level picks
        // for measurements only worked once an atom-resolving representation
        // (ball+stick) was drawn. 'element' keeps picks at atom granularity
        // regardless of which representation is shown -- confirmed via the reference
        // project (BioBB/webs/checking/components/checking/PdbViewer.vue:180).
        plugin.managers.interactivity.setProps({ granularity: 'element' })

        // Phase 5 -- register the custom keyframed-camera animation once per plugin
        // instance, so it's available for plugin.managers.animation.play(...) later.
        useCameraAnimation().registerCameraAnimation(plugin)

        stage = plugin
        return stage
    }

    const getStage = function () {
        return stage
    }

    return {
        stage,
        createStage,
        getStage
    }

}
