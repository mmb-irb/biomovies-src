import globals from '@/globals'
import useLegend from '@/modules/viewport/useLegend'
import useFlags from '@/modules/common/useFlags'
import structureSettings from '@/modules/structure/structureSettings'
import structureStorage from '@/modules/structure/structureStorage'

export default function mouseObserver() {

    const { flags } = useFlags()
    const { updateLegend } = useLegend()
    const { getKeyframe } = structureSettings()
    const { setKeyframeOrientation } = structureStorage()

    const saveOrientation = function(orientation) {

        const kf = getKeyframe()

        if(kf) {
            //console.log(orientation)
            setKeyframeOrientation(kf, orientation)
        }

    }

    // TODO
    /*const chainImpostor = (ch) => {
        if(ch === '') {
            if(getChains(currReprVal.value).length > 1) return '@'
            else return 'A'
        } else return ch
    }*/

    const checkMouseSignals = (stage) => {

        // on hover actions: show atoms / bonds in legend
        stage.signals.hovered.add( (pickingProxy) => { 
            // update / show legend
            if (pickingProxy && pickingProxy.atom && flags.legendEnabled) {
                //const model = pickingProxy.atom.modelIndex
                //const chain = chainImpostor(pickingProxy.atom.chainname)
                //const chain = pickingProxy.atom.chainname
                const resname = pickingProxy.atom.resname
                //const resnum = pickingProxy.atom.resno
                //const atomname = pickingProxy.atom.atomname
                const aminoacid = globals.aminoacids[resname.toLowerCase()]
                let residue_name = resname
                if(pickingProxy.atom.isProtein() ||
                    pickingProxy.atom.isNucleic()) {
                        const aminoacid_name = (aminoacid !== undefined) ? aminoacid.name : 'modified residue'
                        residue_name = resname + ' (<span class="lowercase-legend">' + aminoacid_name + '</span>)'
                }
                updateLegend({
                    model: pickingProxy.atom.modelIndex,
                    //chainname: chainImpostor(pickingProxy.atom.chainname),
                    chainname: pickingProxy.atom.chainname,
                    resname: residue_name,
                    resno: pickingProxy.atom.resno,
                    atomname: pickingProxy.atom.atomname
                })
            }
            if (pickingProxy && pickingProxy.bond && flags.legendEnabled) {
                const resname = pickingProxy.bond.atom1.resname
                const aminoacid = globals.aminoacids[resname.toLowerCase()]
                let residue_name = resname
                if(pickingProxy.bond.atom1.isProtein() ||
                    pickingProxy.bond.atom1.isNucleic()) {
                        const aminoacid_name = (aminoacid !== undefined) ? aminoacid.name : 'modified residue'
                        residue_name = resname + ' (<span class="lowercase-legend">' + aminoacid_name + '</span>)'
                }
                updateLegend({
                    model: pickingProxy.bond.atom1.modelIndex,
                    //chainname: chainImpostor(pickingProxy.bond.atom1.chainname),
                    chainname: pickingProxy.bond.atom1.chainname,
                    resname: residue_name,
                    resno: pickingProxy.bond.atom1.resno,
                    atomname: pickingProxy.bond.atom1.atomname + '-' + pickingProxy.bond.atom2.atomname
                })
            }
        })

        // on drag / scroll actions: save orientation
        stage.mouseObserver.signals.dragged.add(function (delta) {
            saveOrientation(stage.viewerControls.getOrientation())
        })

        stage.mouseObserver.signals.scrolled.add(function (scroll) {
            saveOrientation(stage.viewerControls.getOrientation())
        })

        stage.mouseObserver.signals.doubleClicked.add(function (scroll) {
            saveOrientation(stage.viewerControls.getOrientation())
        })

    }

    return {

        checkMouseSignals,
        saveOrientation

    }

}