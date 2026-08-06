import useEntityRefs from '@/modules/ngl/useEntityRefs'

export default function drawRepresentation() {

  const { registerRef } = useEntityRefs()

  const drawNewRepresentation = (component, mol_repr, repname, props, visibility = true) => {
      console.log(`drawing ${repname} ${mol_repr}`)
      let new_repr
      switch (mol_repr) {
          // in case of cartoon, add base (just in case is nucleic)
          case 'cartoon':
              new_repr = component.addRepresentation( 'cartoon', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  radius: props.radius,
                  visible: props.visible,
                  opacity: props.opacity,
                  side: 'front'
              } )
              // if nucleic, add base representation
              // FOR NOW, DISABLE BASE REPRESENTATION
              /*if(getType(component) === 'nucleic') {
                component.addRepresentation( 'base', { 
                    name: repname + '.base', 
                    sele: props.sele, 
                    color: props.color,
                    visible: props.visible, 
                    opacity: props.opacity,
                    side: 'front'
                } )
              }*/
            break
          case 'base':
            new_repr = component.addRepresentation( 'base', { 
                name: repname, 
                sele: props.sele, 
                color: props.color,
                radius: props.radius,
                visible: props.visible, 
                opacity: props.opacity,
                side: 'front'
              } )
            break
          case 'licorice':
            new_repr = component.addRepresentation( 'licorice', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  radius: props.radius,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'hyperball':
            new_repr = component.addRepresentation( 'hyperball', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'ball+stick':
            new_repr = component.addRepresentation( 'ball+stick', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  radius: props.radius,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'backbone':
            new_repr = component.addRepresentation( 'backbone', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  radius: props.radius,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'line':
            new_repr = component.addRepresentation( 'line', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'spacefill':
            new_repr = component.addRepresentation( 'spacefill', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  radius: props.radius,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'surface':
            new_repr = component.addRepresentation( 'surface', { 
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
            new_repr = component.addRepresentation( 'ribbon', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'rope':
            new_repr = component.addRepresentation( 'rope', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'trace':
            new_repr = component.addRepresentation( 'trace', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          case 'tube':
            new_repr = component.addRepresentation( 'tube', { 
                  name: repname, 
                  sele: props.sele, 
                  color: props.color,
                  visible: props.visible,
                  opacity: props.opacity
              } )
            break
          default:
            console.error(`unrecognized representation type: ${mol_repr}`)
            break
      }

      //console.log(component)
      if(new_repr) {
        new_repr.setVisibility(visibility)
        registerRef(repname, new_repr)
      }

    }

    const drawTransitionRepresentations = (trans, component, mol_repr, props) => {

      console.log(trans.in, trans.out)

      if(trans.in !== null)
        drawNewRepresentation(component, mol_repr, trans.in.representation, props)

      if(trans.out !== null)
        drawNewRepresentation(component, mol_repr, trans.out.representation, props)

    }
  
    return { drawNewRepresentation, drawTransitionRepresentations }
  
  }