module.exports = {
    publicPath: '/',
    configureWebpack: {
      /*resolve: {
        alias: {
          src: path.resolve(__dirname, 'src')
        }
      },*/
      devServer: {
        /*before: app => {
        app.use('/node_modules/', express.static(path.resolve(__dirname, 'node_modules')))
        },*/
        headers: {
          'Cross-Origin-Embedder-Policy':'require-corp',
          'Cross-Origin-Opener-Policy':'same-origin',
        },
        // Add Embedder Policy In order to resolve sharedarraybuffer issue
      }
    },
    pluginOptions: {
      electronBuilder: {
        builderOptions: {
          appId: "com.biomovies.app",
          fileAssociations: [
            {
              ext: 'biomovies',
              name: 'Biomovies File',
              role: 'Editor',
              icon: 'build/biomovies.icns'
            },
            {
              ext: 'tbiomovies',
              name: 'Biomovies Template File',
              role: 'Editor',
              icon: 'build/tbiomovies.icns'
            }
          ],
          win: {
            // https://www.electron.build/icons#windows-nsis
            icon: 'build/icon.png',
            /*"target": [
              {
                "target": "zip",
                "arch": [
                  "x64"
                ]
              },
              {
                "target": "msi",
                "arch": [
                  "x64"
                ]
              }
            ]*/
          },
          linux: {
            // https://www.electron.build/icons#linux
            icon: 'build/',
            //icon: 'dist/.icon-set/icon_256x256.png',
            target: [
              {
                target: 'deb',
                arch: [
                  // ENABLE FOR BUILDING x64 .DEB
                  'x64',
                  //'arm64'
                ]
              },
              // ENABLE FOR BUILDING AppImage
              /*{
                target: 'default',
                arch: [
                  'x64',
                  //'arm64'
                ]
              }*/
            ],
          },
          mac: {
            // https://www.electron.build/icons#macos
            icon: 'build/icon.icns',
            identity: null,
            strictVerify: false,
            type: 'development',
            // for development!!
            //compression: 'store'
            // ACTIVATE FOR BUILDING INTEL VERSION
            /*target: {
              target: 'dmg',
              arch: [
                'x64',
                'arm64'
              ],
            }*/
          },
          // NOT NECESSARY IF NOT CHANGING background.png NAME OR WINDOW SIZE
          /*dmg: {
            background: "build/background.png",
            window: {
              width: 540,
              height: 380
            }
          }*/
        }
      }
    }
}