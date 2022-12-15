export default function transitionControls() {

    const setRepresentationsOpacity = function(stage, trans_id, trans_types, opacity) {

        console.log(trans_id, opacity)

        const re = new RegExp(`${trans_id}.*`, 'gm')
        for(const item of stage.getRepresentationsByName(re).list) {

            const repr_opacity = item.getParameters().opacity

            var type = trans_types.filter(o => o.id === item.name)[0].initial ? 'init' : 'end'

            //console.log(trans_types.filter(o => o.id === item.name))

            //console.log(item.name, type)

            item.setParameters( { opacity: /*repr_opacity * */ opacity[type]} )

            // ES POSEN TOTES A 0?????? REVISAR I TAL
            // repr_opacity NO POT VENIR DE LA OPACITAT ACTUAL, SINÓ DE representations, MIRAR getTransitionTypes O ALGUNA FUNCIÓ!!!!!


            console.log(item.name, repr_opacity *  opacity[type])
        }
    }

    return {

        setRepresentationsOpacity

    }

}