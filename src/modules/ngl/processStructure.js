import useStage from '@/modules/ngl/useStage'
//import globals from '@/globals'

// get object structure from NGL
export default function processStructure() {

    const { createSelection } = useStage()

    const getType = (component) => {

        const selection_type = createSelection('not ( water or ion or hetero )')
        const structureView = component.structure.getView(selection_type)

        let isNucleic = false
        let isProtein = false
        structureView.eachResidue(function (rp) {
            if(rp.isNucleic()) isNucleic = true
            if(rp.isProtein()) isProtein = true
        })
        //return { isNucleic, isProtein }
        return isProtein ? 'protein' : 'nucleic'
    }

    return {
        getType
    }

}