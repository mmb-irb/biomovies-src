module.exports = {
    window_margin_h: 10,
    window_margin_v: 35,
    main_window: {
        width: 1200,
        height: 768,
        x: 0,
        y: 0
    },
    controls_window: {
        width: 710,
        height: 768,
        x: 1210,
        y: 0
    },
    timeline_window: {
        width: 1660,
        height: 250,
        x: 0,
        y: 800
    },
    lowres_window: {
        width: 350,
        height: 285,
        x: 900,
        y: 0
    },
    gif_window: {
        width: 350,
        height: 285,
        x: 900,
        y: 0
    },
    hd_window: {
        width: 450,
        height: 310,
        x: 900,
        y: 0
    },
    structure_extensions: ['pdb', 'cif', 'mcif', 'mmcif'],
    trajectory_extensions: ['xtc', 'netcdf', 'nc', 'dcd'],
    project_extensions: ['biomovies'],
    template_extensions: ['tbiomovies'],
    docs_extensions: ['pdf'],
    trajectory_equivalences: {
        xtc: 'xtc',
        netcdf: 'nc',
        nc: 'nc',
        dcd: 'dcd',
    },
    allowDialogConfirmation: false,
    quitting: false,
    tmpPath: null,
    newWin: null,
    isMac: process.platform === 'darwin',
    isLinux: process.platform === 'linux',
    isWindows: process.platform === 'win32',
    web: 'https://gbayarri.github.io/biomovies/',
    readthedocs: 'https://biomovies-documentation.readthedocs.io/',
    repo: 'https://github.com/gbayarri/biomovies-app/'
}