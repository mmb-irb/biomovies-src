import { reactive } from 'vue'
import { PluginContext } from 'molstar/lib/mol-plugin/context'
import { DefaultPluginSpec } from 'molstar/lib/mol-plugin/spec'

let stage = reactive({})

// Stage interactions -- mirrors src/modules/ngl/useStage.js's shape
export default function useStage() {

    const createStage = async function (canvas, container) {
        if(stage && stage.dispose) stage.dispose()
        const plugin = new PluginContext(DefaultPluginSpec())
        await plugin.init()
        const ok = await plugin.initViewerAsync(canvas, container)
        if(!ok) throw new Error('Molstar failed to initialize viewer')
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
