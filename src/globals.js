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
    first_name: 'repr_1'
  },
  representation: [
      { name: 'None', id: 'none' },
      { name: 'Backbone', id: 'backbone' },
      { name: 'Ball and stick', id: 'ball+stick' },
      { name: 'Cartoon', id: 'cartoon' },
      { name: 'Hyperball', id: 'hyperball' },
      { name: 'Licorice', id: 'licorice' },
      { name: 'Line', id: 'line' },
      { name: 'Ribbon', id: 'ribbon' },
      { name: 'Rope', id: 'rope' },
      { name: 'Spacefill', id: 'spacefill' },
      { name: 'Surface', id: 'surface' },
      { name: 'Trace', id: 'trace' },
      { name: 'Tube', id: 'tube' },
  ],
  frameOptions: [
    { name: '10fps', value: 100 },
    { name: '20fps', value: 50 },
    { name: '25fps', value: 40 }
  ]
}
