const { Octokit } = require("@octokit/core");
const { version } = require('../package.json');
const { compareVersions } = require('./common');

const getReleases = async () => {

    const octokit = new Octokit({
        auth: process.env.GH_TOKEN
    })
    
    try {

        const releases = await octokit.request('GET /repos/{owner}/{repo}/releases', {
            owner: process.env.OWNER,
            repo: process.env.REPO,
            headers: {
                'X-GitHub-Api-Version': '2022-11-28'
            }
        })

        return releases

    } catch (e) {

        // no internet connection or repository is private
        return e.response;

    }

}

module.exports.checkReleases = (win) => {
    setTimeout(async () => {
        const releases = await getReleases(); 
        const current_version = `v${version}`
        //************** 
        //win.webContents.send('notify-updates', '3.0.1')
        //************** 
        console.log(`Current version is ${current_version}`)
        if(releases) {
          if(Array.isArray(releases.data) && releases.data.length > 0) {
            // compared as version numbers: as strings, v0.10.0 sorted before v0.9.0
            const tags = releases.data.map(item => item.tag_name)
            tags.sort(compareVersions)
            const latest = tags[tags.length - 1]
            if(compareVersions(current_version, latest) < 0) win.webContents.send('notify-updates', latest)
          } else {
            const msg = releases.data.message ? releases.data.message : 'No releases yet'
            console.log('Releases', msg)
          }
        }
    }, 500);
}



// do some function to check if last release is > current one