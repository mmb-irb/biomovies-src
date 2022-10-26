const { desktopCapturer/*, BrowserWindow*/ } = require('electron');
const { name } = require('../package.json')

module.exports.getVideoSources = async () => {

    const inputSources = await desktopCapturer.getSources({
        types: ['window']
    });

    // get main app window
    return inputSources.filter( item => item.name.includes(`${name} - `))[0].id

}