module.exports = {
  timeline: {
    step: 100,
    model: { 
      rows: [
        {
          selected: false,
          draggable: false,
          id: 'Representations',
          height: 35,
          keyframes: [],
        }/*,
        {
          id: 'Labels',
          selected: false,
          hidden: false,
          height: 35,
          keyframes: [],
        }*/
      ]
    },
    kf_regex: /kf_(.*)_\d/,
    f_regex: /(.*)_\d/,
    r_regex: /repr_(\d)/,
    options: { 
      id: 'tml', 
      headerHeight: 45, 
      //tickColor: '#ff0000', 
      //snapStep: 100,
      rowsStyle: { 
        groupFillColor: '#a6c9ba',
        keyframesStyle: { 
          fillColor: '#fff',
          selectedFillColor: '#00cc00'
        }
      },
      timelineStyle: {
          fillColor: '#ffffff',
          strokeColor: '#ffffff'
      }
    }
  },
  representations: {
    kf_min: 0,
    kf_gap: 1000,
    first_name: 'repr_1',
    initSettings: {
      selection: { name: 'All', id: '*' },
      style: { name: 'Licorice', id: 'licorice', radius: { min: 1, max: 10} },
      radius: 5,
      colorScheme: { name: 'Secondary structure', id: 'sstruc', color:'#9600fa' },
      color: '#f1f1f1',
      opacity: 1
    }
  },
  selection: [
    { name: 'All', id: '*' },
    { name: 'Backbone', id: 'backbone' },
    { name: 'Protein', id: 'protein' },
    { name: 'Nucleic', id: 'nucleic' },
    { name: 'RNA', id: 'rna' },
    { name: 'DNA', id: 'dna' },
    { name: 'Hetero', id: 'hetero' },
    { name: 'Ligand', id: 'ligand' },
    { name: 'Ion', id: 'ion' },
    { name: 'Sugar', id: 'sugar' },
    { name: 'Polymer', id: 'polymer' },
    { name: 'Water', id: 'water' },
    { name: 'Hydrogen', id: 'hydrogen' },
    { name: 'Helix', id: 'helix' },
    { name: 'Sheet', id: 'sheet' },
    { name: 'Custom', id: 'custom' }
  ],
  style: [
    { name: 'Backbone', id: 'backbone', radius: { min: 1, max: 10} },
    { name: 'Ball and stick', id: 'ball+stick', radius: { min: 1, max: 6} },
    { name: 'Cartoon', id: 'cartoon', radius: { min: 1, max: 10} },
    { name: 'Hyperball', id: 'hyperball' },
    { name: 'Licorice', id: 'licorice', radius: { min: 1, max: 10} },
    { name: 'Line', id: 'line' },
    { name: 'Ribbon', id: 'ribbon' },
    { name: 'Rope', id: 'rope' },
    { name: 'Spacefill', id: 'spacefill', radius: { min: 10, max: 30} },
    { name: 'Surface', id: 'surface' },
    { name: 'Trace', id: 'trace' },
    { name: 'Tube', id: 'tube' },
  ],
  colorScheme: [
    { name: 'Atom index', id: 'atomindex', color:'#0384fc' },
    { name: 'B-factor', id: 'bfactor', color: '#fcce03' },
    { name: 'Chain id', id: 'chainid', color:'#b00505' },
    { name: 'Chain index', id: 'chainindex', color:'#b00505' },
    { name: 'Element', id: 'element', color:'#757575' },
    { name: 'Hydrophobicity', id: 'hydrophobicity', color:'#f9facd' },
    { name: 'Model index', id: 'modelindex', color:'#ff2929' },
    { name: 'Random', id: 'random', color:'#29ff5f' },
    { name: 'Residue index', id: 'residueindex', color:'#007dfa' },
    { name: 'Residue name', id: 'resname', color:'#007dfa' },
    { name: 'Secondary structure', id: 'sstruc', color:'#9600fa' },
    { name: 'Uniform', id: 'uniform', color:'#f1f1f1' }
  ],
  frameOptions: [
    { name: '10fps', value: 100 },
    { name: '20fps', value: 50 },
    { name: '25fps', value: 40 }
  ]
}
