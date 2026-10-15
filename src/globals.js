export default {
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
    // Phase 7b-ii-c-5: only f_regex survives -- it parses mappedFrames/mappedFramesC's
    // own non-persisted, non-entity `${id}_${frameNum}` bookkeeping keys (structureStorage.js),
    // which works correctly regardless of what the id itself looks like. Every other
    // regex here parsed the old repr_N/trans_N/caption_N/dot-joined entity-id format and
    // is now fully dead: identity is opaque flat ids (id_N) plus explicit kind/parentId
    // fields, resolved structurally (nesting, getKeyframeInfo) instead of by parsing.
    f_regex: /(.*)_\d/,
    // KEEP IN SYNC: the start screen draws a still copy of the timeline canvas drawn with these options (src/components/common/EditorBackdrop.vue). When changing headerHeight, step sizes, row heights/margins or colours, update it there as well.
    options: { 
      id: 'tml', 
      headerHeight: 45, 
      fillColor: '#101011', // timeline background
      headerFillColor: '#101011', // timeline header background
      tickColor: '#ffffff', // timeline ticks color (steps under numbers)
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
          strokeColor: '#ffffff', // cursor line
          capStyle: {
            width: 8,
            height: 18,
            strokeColor: '#ffffff',
            fillColor: '#ffffff' // cursor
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
    first_name: 'id_1',
    first_repr_id: 'id_2',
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
      wholeRes: false,
      // Molstar-only "Show interactions" toggle (DynamicRepresentation.vue) --
      // off by default, matching this app's own earlier explicit decision to
      // disable Molstar's native click-to-focus interactions overlay.
      showInteractions: false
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
    low: {
      icon: 'video',
      header: 'Create Preview'
    },
    gif: {
      icon: 'photo-film',
      header: 'Create GIF'
    },
    hd: {
      icon: 'film',
      header: 'Create Movie'
    }
  },
  themeColors: {
    css: {
      '--light-text': {
        dark: '#fff',
        light: '#2a2a2a'
      },
      '--dark-text': {
        dark: '#1a1a1a',
        light: '#f1f1f1'
      },
      '--dark-background': {
        dark: '#3c3c3c',
        light: '#c3c3c3'
      },
      '--black-background': {
        dark: '#1e1e1e',
        light: '#d9d7d7'
      },
      '--common-grey': {
        dark: '#555',
        light: '#969494'
      },
      '--button-grey': {
        dark: '#626262',
        light: '#939191'
      },
      '--button-light-grey': {
        dark: '#898989',
        light: '#898989'
      },
      '--light-grey': {
        dark: '#ccc',
        light: '#565656'
      },
      '--input-background': {
        dark: '#333',
        light: '#dadada'
      },
      '--input-color': {
        dark: '#f2f2f2',
        light: '#141414'
      },
      '--dialog-text': {
        dark: '#eeeeee',
        light: '#545454'
      },
      '--table-even': {
        dark: '#2c2c2c',
        light: '#b1b1b1'
      },
      '--table-odd': {
        dark: '#474747',
        light: '#a5a5a5'
      },
      '--tabview-color': {
        dark: '#8b8b8b',
        light: '#e7e7e7'
      },
      '--tabview-hover': {
        dark: '#cecece',
        light: '#f2f2f2'
      },
      '--tools-background': {
        dark: '#242424df',
        light: '#fefefee8'
      },
      '--tml-toolbar': {
        dark: '#373837',
        light: '#bababa'
      },
      // the timeline canvas colours (same values as `timeline` below), as CSS for EditorBackdrop.vue
      '--tml-fill': {
        dark: '#101011',
        light: '#fefefe'
      },
      '--tml-header': {
        dark: '#101011',
        light: '#e2e2e2'
      },
      '--tml-tick': {
        dark: '#ffffff',
        light: '#000000'
      },
      '--tml-row': {
        dark: '#252526',
        light: '#c3c3c3'
      },
      '--toolbar-btn': {
        dark: '#bdbdbd',
        light: '#878787'
      },
      '--toolbar-btn-disabled': {
        dark: '#666666',
        light: '#969696'
      },
      '--frames-disabled': {
        dark: '#818181',
        light: '#818181'
      },
      '--gutter-color': {
        dark: '#505050',
        light: '#dfdfdf'
      },
      '--gutter-hover': {
        dark: '#626262',
        light: '#ababab'
      },
      '--sbar-background': {
        dark: '#363636',
        light: '#c4c3c3'
      },
      '--sbar-border' : {
        dark: '#4e4e4e',
        light: '#a1a1a1'
      },
      '--sbar-last-saved': {
        dark: '#858585',
        light: '#858585'
      },
      '--sbar-version': {
        dark: '#a3a3a3',
        light: '#4e4e4e'
      },
      '--trj-controls-shadow': {
        dark: '#000000bf',
        light: '#c7c7c7bf'
      },
      '--hover-repr-btns': {
        dark: '#5a5a5a',
        light: '#ababab'
      },
      '--hover-rem-repr': {
        dark: '#c40101',
        light: '#d55151'
      },
      '--dropdown-item': {
        dark: '#bbbbbb',
        light: '#454545'
      },
      '--dropdown-item-selected': {
        dark: '#eeeeee',
        light: '#5a5a5a'
      },
      '--dropdown-item-selected-bg': {
        dark: '#222222',
        light: '#939393'
      },
      '--tooltip-color': {
        dark: '#cccccc',
        light: '#1a1a1a'
      },
      '--tooltip-background': {
        dark: '#1a1a1a',
        light: '#cccccc'
      }
    },
    // the same colours are also the CSS variables --tml-fill / --tml-header / --tml-tick / --tml-row above (EditorBackdrop.vue): change both
    timeline: {
      fillColor: {
        dark: '#101011', 
        light: '#fefefe'
      },
      headerFillColor: {
        dark: '#101011', 
        light: '#e2e2e2'
      },
      tickColor: {
        dark: '#ffffff', 
        light: '#000000'
      },
      labelsColor: {
        dark: '#ffffff', 
        light: '#000000'
      },
      rowsStyle: {
        fillColor: {
          dark: '#252526', 
          light: '#c3c3c3'
        }
      },
      timelineStyle: {
        strokeColor: {
          dark: '#ffffff', 
          light: '#1a1a1a'
        },
        capStyle: {
          fillColor: {
            dark: '#ffffff', 
            light: '#1a1a1a'
          }
        }
      }
    }
  },
  web: 'https://gbayarri.github.io/biomovies/',
  repo: 'https://github.com/gbayarri/biomovies-app/',
  readthedocs: 'https://biomovies-documentation.readthedocs.io/',
}
