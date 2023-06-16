const { Octokit } = require("@octokit/core");
const { version } = require('../package.json');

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
        //************** 
        //win.webContents.send('notify-updates', '3.0.1')
        //************** 
        console.log(`Current version is ${version}`)
        if(releases) {
          if(Array.isArray(releases.data) && releases.data.length > 0) {
            console.log(releases.data)
            // TODO: parse releases.data
            //win.webContents.send('notify-updates', '3.0.1')
          } else {
            const msg = releases.data.message ? releases.data.message : 'No releases yet'
            console.log('Releases', msg)
          }
        }
    }, 500);
}



// do some function to check if last release is > current one