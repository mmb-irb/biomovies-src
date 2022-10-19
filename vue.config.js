module.exports = {
    /*devServer: {
        host: 'http://localhost:8080',
        https: false
        hotReload: false
      },*/
    publicPath: '/',
    pluginOptions: {
      electronBuilder: {
        builderOptions: {
          win: {
            // TODO (at least 256x256): https://www.electron.build/icons#windows-nsis
            icon: "build/logo.png"
          },
          linux: {
            // TODO (the filename must contain the size): https://www.electron.build/icons#linux
            icon: "build/512x512.png"
          },
          mac: {
            // TODO (at least 512x512): https://www.electron.build/icons#macos
            icon: "build/icon.icns"
          }
        }
      }
    }
}