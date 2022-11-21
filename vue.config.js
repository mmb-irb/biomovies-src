module.exports = {
    publicPath: '/',
    pluginOptions: {
      electronBuilder: {
        builderOptions: {
          fileAssociations: [
            {
              ext: 'biomovies',
              name: 'Biomovies File',
              role: 'Editor',
              icon: 'build/biomovies.icns'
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
                  //'x64',
                  'arm64'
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
            //darkModeSupport: true,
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