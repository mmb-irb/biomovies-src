import processStructure from '@/modules/ngl/processStructure'

export default function drawRepresentation() {

  const { getType } = processStructure()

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
              component.addRepresentation( 'base', { 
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

      //console.log(component)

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