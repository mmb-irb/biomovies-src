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

    // Phase 7f: mirrors ngl/mouseControls.js's enableControls/disableControls --
    // NGL removes/re-adds its own named mouse-control bindings; Molstar's
    // trackball controls have no equivalent per-gesture enable/disable API at
    // any level (confirmed by reading TrackballControlsParams and canvas3d.d.ts
    // in full -- no "enabled" toggle exists), so this instead gates ALL pointer
    // interaction with the canvas itself via the DOM -- the one mechanism
    // guaranteed to block every gesture (drag/wheel/click) uniformly regardless
    // of Molstar's own internal wiring. plugin.canvas3d.webgl.gl.canvas is the
    // same real <canvas> element MolstarViewport.vue's own canvasEl ref points
    // to (a WebGL context always exposes its own backing canvas via the
    // standard gl.canvas property).
    const setInteractionEnabled = (plugin, enabled) => {
        plugin.canvas3d.webgl.gl.canvas.style.pointerEvents = enabled ? 'auto' : 'none'
    }

    return {
        stage,
        createStage,
        getStage,
        setInteractionEnabled
    }

}
