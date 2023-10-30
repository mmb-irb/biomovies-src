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
            // ENABLE FOR BUILDING DIFFERENT BINARY VERSIONS
            /*target: [
              {
                target: 'exe',
                arch: [
                  'x64',
                  // ENABLE FOR BUILDING arm64 .exe
                  //'arm64'
                ]
              },
              {
                target: 'zip',
                arch: [
                  'x64',
                  // ENABLE FOR BUILDING arm64 .zip
                  //'arm64'
                ]
              },
              {
                target: 'msi',
                arch: [
                  'x64',
                  // ENABLE FOR BUILDING arm64 .msi
                  //'arm64'
                ]
              }
            ]*/
          },
          linux: {
            // https://www.electron.build/icons#linux
            icon: 'build/',
            //icon: 'dist/.icon-set/icon_256x256.png',
            category: 'Science',
            asarUnpack: "./favicon.png",
            target: [
              {
                target: 'deb',
                arch: [
                  'x64',
                  // ENABLE FOR BUILDING arm64 .deb
                  //'arm64'
                ]
              },
              // ENABLE FOR BUILDING AppImage
              /*{
                target: 'default',
                arch: [
                  'x64',
                  // ENABLE FOR BUILDING arm64 .AppImage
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
            // ENABLE FOR BUILDING INTEL AND ARM64 VERSION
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