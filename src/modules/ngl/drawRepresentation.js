export default function drawRepresentation() {

    const drawNewRepresentation = (component, mol_repr, repname, props) => {
        console.log(`drawing ${repname} ${mol_repr}`)
        switch (mol_repr) {
            // in case of cartoon, add base (just in case is nucleic)
            case 'cartoon':
                component.addRepresentation( 'cartoon', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    radius: props.radius,
                    visible: props.visible,
                    opacity: props.opacity,
                    side: 'front'
                } )
                // TODO FOR NUCLEIC!!!
                /*c2 = component.addRepresentation( 'base', { 
                    name: name_new + '-base', 
                    ///********************************************************************* 
                    sele: selection, 
                    ///********************************************************************* 
                    //sele: '*', 
                    //colorScheme: color_scheme.value,
                    color: color_scheme.value,
                    //color: color.value,
                    visible: representation.visible, 
                    opacity: representation.opacity,
                    side: 'front'
                } )*/
              break
            case 'licorice':
                component.addRepresentation( 'licorice', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    radius: props.radius,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'hyperball':
                component.addRepresentation( 'hyperball', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'ball+stick':
                component.addRepresentation( 'ball+stick', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    radius: props.radius,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'backbone':
                component.addRepresentation( 'backbone', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    radius: props.radius,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'line':
                component.addRepresentation( 'line', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'spacefill':
                component.addRepresentation( 'spacefill', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    radius: props.radius,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'surface':
                component.addRepresentation( 'surface', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity,
                    surfaceType: 'ms',
                    side: 'front'
                } )
              break
            case 'ribbon':
                component.addRepresentation( 'ribbon', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'rope':
                component.addRepresentation( 'rope', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'trace':
                component.addRepresentation( 'trace', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            case 'tube':
                component.addRepresentation( 'tube', { 
                    name: repname, 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible,
                    opacity: props.opacity
                } )
              break
            default:
              
              break
        }

    }
  
    return { drawNewRepresentation }
  
  }