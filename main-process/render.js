const { desktopCapturer/*, BrowserWindow*/ } = require('electron');
const { name } = require('../package.json')

module.exports.getVideoSources = async () => {

    const inputSources = await desktopCapturer.getSources({
        types: ['window']
    });

    // get main app window
    const source = inputSources.find( item => item.name.includes(`${name} - `))
    return source ? source.id : undefined

}