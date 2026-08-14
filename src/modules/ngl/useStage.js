import { reactive } from 'vue'
//import { Stage, Selection, DatasourceRegistry, MdsrvDatasource, /*setListingDatasource,*/ setTrajectoryDatasource, TrajectoryPlayer } from 'ngl'
import * as NGL from 'ngl'
//import structureSettings from '@/modules/structure/structureSettings'

// null until createStage() actually runs -- see getStage()'s own comment below for
// why this matters (Phase 7c-i-a).
let stage = null
let selection = reactive({})

// Phase 7c-i-a -- when Main.vue's dev-only backend flag points it at
// MolstarViewport.vue instead of the real Viewport.vue, createStage() below never
// runs, so `stage` stays null. A large, not fully enumerable set of other
// components/composables (Background.vue/Camera.vue/Tooltips.vue/Center.vue and
// others, found the hard way via live crashes while testing that checkpoint) call
// methods -- including chained property accesses like
// `stage.viewerControls.getOrientation()` or `stage.mouseObserver.signals.dragged.
// add(fn)` -- on whatever getStage() returns, unconditionally, often directly in
// setup() rather than behind any interaction guard. Rather than hunting down and
// individually guarding every such call site (open-ended and unrelated to that
// checkpoint's actual goal), getStage() falls back to this infinitely chainable
// no-op stand-in: any property access or function call on it silently returns
// itself instead of throwing -- the same "silently no-op rather than crash"
// behavior already accepted for Controls.vue's own live-mutation buttons when the
// Molstar backend is active, just applied uniformly to every NGL-stage caller
// instead of one at a time.
// Real bug found by the user's own manual testing: "RangeError: Maximum call
// stack size exceeded" in Vue's own `toRaw`, seen "randomly" (i.e. whenever
// this proxy ends up somewhere Vue's reactivity system inspects it, not tied
// to any one feature). `toRaw` is `observed["__v_raw"] ? toRaw(observed["__v_raw"])
// : observed` -- since this proxy already returns itself for ANY prop by
// design, `NOOP_STAGE["__v_raw"]` returned `NOOP_STAGE` too, so `toRaw` kept
// "unwrapping" it into itself forever. Same failure mode for Vue's other
// reactivity marker props (`__v_isReactive`/`__v_isReadonly`/`__v_isShallow`/
// `__v_skip`, `__v_isRef`, `__isVue`) -- anywhere Vue checks "is this already
// a ref/reactive/etc" by probing one of these keys, this proxy answered
// truthily instead of undefined. Excluded the same way `Symbol.toPrimitive`/
// `'then'` already are, for the same reason: those aren't real stage
// properties this proxy is meant to stand in for, they're a different
// library's own introspection probes.
const VUE_REACTIVITY_PROBE_KEYS = new Set(['__v_raw', '__v_isReactive', '__v_isReadonly', '__v_isShallow', '__v_skip', '__v_isRef', '__isVue'])

const createNoopStage = () => {
    const handler = {
        get: (target, prop) => (prop === Symbol.toPrimitive || prop === 'then' || VUE_REACTIVITY_PROBE_KEYS.has(prop)) ? undefined : proxy,
        apply: () => proxy
    }
    const proxy = new Proxy(function() {}, handler)
    return proxy
}
const NOOP_STAGE = createNoopStage()

export default function useStage() {

    //const { getProperty } = structureSettings()

    const createStage = function (layer) {

        /*DatasourceRegistry.add("file", new MdsrvDatasource( window.location.origin + "/tool-mdsrv/" ))
        DatasourceRegistry.listing = DatasourceRegistry.get( "file" )
        DatasourceRegistry.trajectory = DatasourceRegistry.get( "file" )*/

        // Load MDSRV API as Datasource
        //const mdsrvDatasource = new NGL.MdsrvDatasource( process.env.VUE_APP_MDSRV )
        //NGL.DatasourceRegistry.add("file", mdsrvDatasource)
        //setListingDatasource(mdsrvDatasource)
        //NGL.setTrajectoryDatasource(mdsrvDatasource)
        //console.log(DatasourceRegistry)
        /*NGL.setListingDatasource(mdsrvDatasource)
        NGL.setTrajectoryDatasource(mdsrvDatasource)*/

        if(stage && stage.dispose) stage.dispose()
        stage = new NGL.Stage(layer, { tooltip:false })
        //console.log('stage created')
        return stage
    }
    
    const getStage = function () {
        //console.log('return stage')
        return stage || NOOP_STAGE
    }

    // resolves after NGL actually completes its next render pass. NGL schedules
    // rendering via requestAnimationFrame, so it never happens synchronously within a
    // call like stage.animationControls.orient(...) -- and annotation (label) DOM
    // positions are only recalculated in response to the viewer's 'rendered' signal
    // (see NGL's Annotation._update). Capturing a frame before this resolves reads the
    // label's previous position, which is the "jumping labels" bug in HD video export.
    const waitForRender = function (s) {
        return new Promise((resolve) => {
            const onRendered = () => {
                s.viewer.signals.rendered.remove(onRendered)
                resolve()
            }
            s.viewer.signals.rendered.add(onRendered)
        })
    }


    const createSelection = function (sel) {
        selection = new NGL.Selection(sel)
        return selection 
    }

    const createTrajectory =  async (component, blob, extension) => {
        let trajectory
        return await new Promise((resolve, reject) => {
            NGL.autoLoad( blob, { ext: extension })
                .then( function( frames ){
                    trajectory = component.addTrajectory( frames ).trajectory;
                    resolve(trajectory)
                })
                .catch(reject)
        })

        /*var framesPromise = NGL.autoLoad( blob, { ext: extension })
        .then( function( frames ){
            trajectory = component.addTrajectory( frames ).trajectory;

            return traj

            //console.log(trajectory.frameCount)
            //var totalFrames = traj.frames.length;
            //console.log(traj, frames)
            //traj.player.play();
        })*/

        //return traj
    }

    const createTrajectoryPlayer = function (traj, settings) {
        return new NGL.TrajectoryPlayer( traj, {
            step: settings.step,
            timeout: settings.timeout,
            start: settings.range[0],
            end: settings.range[1],
            interpolateType: settings.interpolation,
            mode: settings.loop ? "loop": "once",
            direction: settings.bounce ? "bounce": "forward"
        } ) 
    }

    /*const createSuperposition = function (str1, str2, sele1, sele2) {
        const c1 = stage.getComponentsByName(str1).list[0]
        const c2 = stage.getComponentsByName(str2).list[0]

        const s1 = c1.structure
        const s2 = c2.structure

        NGL.superpose(s1, s2, true, sele1, sele2)
        c1.updateRepresentations({ position: true })
        c1.autoView()
    }

    const calculateDistance = function (atom1, atom2) {
        const outer = new NGL.Vector3(atom1.x, atom1.y, atom1.z)
        const inner = new NGL.Vector3(atom2.x, atom2.y, atom2.z)
        return parseFloat(outer.distanceTo(inner).toFixed(2))
    }

    const calculateAngle = function (atom1, atom2, atom3) {
        const v1 = new NGL.Vector3(atom1.x - atom2.x, atom1.y - atom2.y, atom1.z - atom2.z)
        const v2 = new NGL.Vector3(atom3.x - atom2.x, atom3.y - atom2.y, atom3.z - atom2.z)

        const r = v1.angleTo(v2)
        const d = (r*180) / Math.PI

        return parseFloat(d.toFixed(1))
    }

    const arrayToVector3 = function (array) {
        return new NGL.Vector3(array[0], array[1], array[2])
    }*/

    const distanceBasedSelection = function (o, sele, distance, wholeRes) {
        var selection = new NGL.Selection( sele )
        var radius = parseInt(distance)
        // get original selection
        var atomSetOrig = o.structure.getAtomSet( selection )
        // get distance-based selection
        var atomSet = o.structure.getAtomSetWithinSelection( selection, radius )
        // substract original selection from distance-based selection leaving only the pocket
        var outputAS = atomSet.difference(atomSetOrig)
        // expand selection to complete groups
        if(wholeRes) outputAS = o.structure.getAtomSetWithinGroup( outputAS )
        // return atom set
        return outputAS
    }
  
    return {
        stage,
        selection,
        createStage,
        getStage,
        createSelection,
        distanceBasedSelection,
        createTrajectory,
        createTrajectoryPlayer,
        waitForRender


        /*createTrajectoryPlayer, 
        createSuperposition, 
        calculateDistance, 
        calculateAngle, 
        arrayToVector3,
        distanceBasedSelection*/
    }
  
  }