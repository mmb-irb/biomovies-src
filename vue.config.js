module.exports = {
    publicPath: '/',
    pluginOptions: {
      electronBuilder: {
        builderOptions: {
          win: {
            // https://www.electron.build/icons#windows-nsis
            icon: "build/icon.png",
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
            icon: "build/512x512.png",
            /*target: {
              target: 'default',
              arch: [
                'x64',
                'arm64'
              ]
            }*/
          },
          mac: {
            // https://www.electron.build/icons#macos
            icon: "build/icon.icns",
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