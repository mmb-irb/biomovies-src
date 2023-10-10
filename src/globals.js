module.exports = {
  timeline: {
    step: 40,
    model: { 
      rows: [
        {
          selected: false,
          draggable: false,
          id: 'Representations',
          height: 35,
          style: {
            height: 35
          },
          // *********************
          /*style: {
            fillColor: '#6B9080',
            marginTop: 4,
          },*/
          // *********************
          keyframes: [],
        },
        {
          id: 'Descriptions',
          selected: false,
          hidden: false,
          height: 35,
          style: {
            height: 35
          },
          keyframes: [],
        }
      ]
    },
    kf_regex: /kf_(.*)_\d+/,
    kf_type_regex: /kf_(?:.*)_\d+_(\d+)/,
    f_regex: /(.*)_\d/,
    r_regex: /repr_(\d+)/,
    rr_regex: /repr_(\d+).(\d+)/,
    t_regex: /trans_(\d+)/,
    c_regex: /(repr_\d+)\.\d+/,
    ct_regex: /(trans_\d+)\.\d+/,
    m_regex: /(repr_\d+)\.(angle|dist|label)\.(.+)/,
    mt_regex: /(trans_\d+)\.(angle|dist|label)\.(.+)/,
    rt_regex: /(.*)\.(angle|dist|label)\.(.+)/,
    capt_regex: /caption_(\d+)/,
    options: { 
      id: 'tml', 
      headerHeight: 45, 
      fillColor: '#101011', // timeline background
      headerFillColor: '#101011', // timeline header background
      tickColor: '#ffffff',  // timeline ticks color (steps under numbers)
      labelsColor: '#ffffff', // timeline labels color (numbers)
      //snapStep: 100,
      rowsStyle: { 
        fillColor: '#252526', // row background
        //groupFillColor: '#a6c9ba',
        keyframesStyle: { 
          //fillColor: '#fff',
          selectedFillColor: '#ffffff'
        }
      },
      timelineStyle: {
          fillColor: '#ffffff',
          strokeColor: '#ffffff',
          capStyle: {
            width: 8,
            height: 18,
            strokeColor: '#ffffff',
            fillColor: '#ffffff'
          }
      }
    },
    captions: 'Descriptions'
  },
  timeOutHistory: 500,
  representations: {
    kf_min: 0,
    kf_gap: 1000,
    t_gap: 400,
    first_name: 'repr_1',
    initRepresentation: {
      style: 'licorice',
      properties: { sele: '*', radius: .2, color:'sstruc' }
    },
    initSettings: {
      selection: { name: 'All', id: '*' },
      style: { name: 'Licorice', id: 'licorice', radius: { min: 1, max: 10, def: 2 } },
      radius: 2,
      colorScheme: { name: 'Secondary structure', id: 'sstruc', color:'#9600fa' },
      color: '#f1f1f1',
      opacity: 1,
      distBased: false,
      distance: 10,
      wholeRes: false
    },
    trajSettings: {
      step: 1,
      timeout: 100,
      range: [0, 0],
      frameCount: 0,
      interpolation: "linear",
      loop: false,
      bounce: false
    },
    trajSettingsFit: {
      step: 1,
      timeout: 1,
      jump: 1,
      range: [1, 0],
      frameCount: 0,
      loop: false,
      iterations: 1,
      bounce: false,
      fit: false
    },
    interpolation: [
      { name: 'None', id: '' },
      { name: 'Linear', id: 'linear' },
      { name: 'Spline', id: 'spline' }
    ],
  },
  captions: {
    fonts : [
      { name: 'Anton', id: 'anton' },
      { name: 'Arial', id: 'arial' },
      { name: 'Avenir', id: 'avenir' },
      { name: 'Caveat', id: 'caveat' },
      { name: 'Merriweather', id: 'merriweather' },
      { name: 'Quicksand', id: 'quicksand' }
    ],
    positions : [
      { name: 'Top Left', id: 'tl', icon: '<i class="fa-solid fa-chevron-left fa-rotate-by" style="--fa-rotate-angle: 45deg;"></i>' },
      { name: 'Top Center', id: 'tc', icon:'<i class="fa-solid fa-t" style="height:10px; overflow:hidden;"></i>' },
      { name: 'Top Right', id: 'tr', icon:'<i class="fa-solid fa-chevron-right fa-rotate-by" style="--fa-rotate-angle: -45deg;"></i>' },
      { name: 'Middle Left', id: 'ml', icon:'<i class="fa-solid fa-t fa-rotate-270" style="height:10px; overflow:hidden;"></i>' },
      { name: 'Middle Center', id: 'mc', icon:'<i class="fa-solid fa-plus"></i>' },
      { name: 'Middle Right', id: 'mr', icon:'<i class="fa-solid fa-t fa-rotate-90" style="height:10px; overflow:hidden;"></i>' },
      { name: 'Bottom Left', id: 'bl', icon:'<i class="fa-solid fa-chevron-left fa-rotate-by" style="--fa-rotate-angle: -45deg;"></i>' },
      { name: 'Bottom Center', id: 'bc', icon:'<i class="fa-solid fa-t fa-flip-vertical" style="height:10px; overflow:hidden;"></i>' },
      { name: 'Bottom Right', id: 'br', icon:'<i class="fa-solid fa-chevron-right fa-rotate-by" style="--fa-rotate-angle: 45deg;"></i>' },
    ],
  },
  aminoacids: {
    ala: { name: 'alanine', id: 'A' },
    arg: { name: 'arginine', id: 'R' },
    asn: { name: 'asparagine', id: 'N' },
    asp: { name: 'aspartic acid', id: 'D' },
    cys: { name: 'cysteine', id: 'C' },
    gln: { name: 'glutamine', id: 'Q' },
    glu: { name: 'glutamic acid', id: 'E' },
    gly: { name: 'glycine', id: 'G' },
    his: { name: 'histidine', id: 'H' },
    ile: { name: 'isoleucine', id: 'I' },
    leu: { name: 'leucine', id: 'L' },
    lys: { name: 'lysine', id: 'K' },
    met: { name: 'methionine', id: 'M' },
    phe: { name: 'phenylalanine', id: 'F' },
    pro: { name: 'proline', id: 'P' },
    ser: { name: 'serine', id: 'S' },
    thr: { name: 'threonine', id: 'T' },
    trp: { name: 'tryptophan', id: 'W' },
    tyr: { name: 'tyrosine', id: 'Y' },
    val: { name: 'valine', id: 'V' },
    da: { name: 'deoxyadenosine', id: 'DA' },
    dc: { name: 'deoxycytidine', id: 'DC' },
    dg: { name: 'deoxyguanosine', id: 'DG' },
    dt: { name: 'deoxythymidine', id: 'DT' },
    di: { name: 'deoxyinosine', id: 'DI' },
    a: { name: 'adenosine', id: 'A' },
    c: { name: 'cytidine', id: 'C' },
    g: { name: 'guanosine', id: 'G' },
    u: { name: 'uridine', id: 'U' },
    i: { name: 'inosine', id: 'I' }
  },
  selection: [
    { name: 'All', id: '*' },
    { name: 'Custom', id: 'custom' },
    { name: 'Side Chain', id: 'sidechain' },
    { name: 'Side Chain Attached', id: 'sidechainAttached' },
    { name: 'Backbone', id: 'backbone' },
    { name: 'Protein', id: 'protein' },
    { name: 'Nucleic', id: 'nucleic' },
    { name: 'RNA', id: 'rna' },
    { name: 'DNA', id: 'dna' },
    { name: 'Hetero', id: 'hetero' },
    { name: 'Ligand', id: 'ligand' },
    { name: 'Ion', id: 'ion' },
    { name: 'Saccharide / Sugar', id: 'sugar' },
    { name: 'Polymer', id: 'polymer' },
    { name: 'Water', id: 'water' },
    { name: 'Hydrogen', id: 'hydrogen' },
    { name: 'Helix', id: 'helix' },
    { name: 'Sheet', id: 'sheet' },
    { name: 'Turn', id: 'turn' },
    { name: 'Small', id: 'small' },
    { name: 'Nucleophilic', id: 'nucleophilic' },
    { name: 'Hydrophobic', id: 'hydrophobic' },
    { name: 'Aromatic', id: 'aromatic' },
    { name: 'Amid', id: 'amid' },
    { name: 'Acidic', id: 'acidic' },
    { name: 'Basic', id: 'basic' },
    { name: 'Charged', id: 'charged' },
    { name: 'Polar', id: 'polar' },
    { name: 'Non Polar', id: 'nonpolar' },
    { name: 'Cyclic', id: 'cyclic' },
    { name: 'Aliphatic', id: 'aliphatic' },
    { name: 'Bonded', id: 'bonded' },
    { name: 'Ring', id: 'ring' },
  ],
  style: [
    { name: 'Backbone', id: 'backbone', radius: { min: 1, max: 10, def: 4 } },
    { name: 'Ball and stick', id: 'ball+stick', radius: { min: 1, max: 6, def: 3 } },
    { name: 'Cartoon', id: 'cartoon', radius: { min: 1, max: 10, def: 4 } },
    { name: 'Hyperball', id: 'hyperball' },
    { name: 'Licorice', id: 'licorice', radius: { min: 1, max: 10, def: 2 } },
    { name: 'Line', id: 'line' },
    { name: 'Ribbon', id: 'ribbon' },
    { name: 'Rope', id: 'rope' },
    { name: 'Spacefill', id: 'spacefill', radius: { min: 10, max: 30, def: 15 } },
    { name: 'Surface', id: 'surface' },
    { name: 'Trace', id: 'trace' },
    { name: 'Tube', id: 'tube' },
    { name: 'Base', id: 'base', radius: { min: 1, max: 10, def: 4 } },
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
  ],
  resolutions: {
    low: {
      s: { w: 800, h: null },
      m: { w: 1024, h: null },
      l: { w: 1280, h: null }
    },
    gif: {
      xs: { w: 480, h: null },
      s: { w: 640, h: null },
      m: { w: 800, h: null },
      l: { w: 1024, h: null }
    },
    hd: {
      hd: { w: 1280, h: 720 },
      fullhd: { w: 1920, h: 1080 },
      qhd: { w: 2560, h: 1440 },
      //'4k': { w: 3860, h: 2160 }
    }
  },
  framerate: {
    low: {
      10: 100,
      20: 50,
      25: 40 
    },
    gif: {
      2: 500,
      5: 200,
      10: 100 
    },
    hd: {
      10: 100,
      20: 50,
      25: 40 
    }
  },
  videoHeader: {
    low: 'New Movie',
    gif: 'Animated GIF',
    hd: 'New HD Movie',
  },
  web: 'https://gbayarri.github.io/biomovies/',
  repo: 'https://github.com/gbayarri/biomovies-src/',
  readthedocs: 'https://biomovies-documentation.readthedocs.io/',
}
