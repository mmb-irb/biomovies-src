const { desktopCapturer, BrowserWindow } = require('electron');

module.exports.getVideoSources = async () => {

    const inputSources = await desktopCapturer.getSources({
        types: ['window']
    });

    // get main app window
    return inputSources.filter( item => item.name.includes("biomovies - "))[0].id

}