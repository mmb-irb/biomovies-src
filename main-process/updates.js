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

// The latest release is asked to GitHub only ONCE per app session and reused: checkReleases is called at start-up,
// whenever the start screen comes back (every project close) and when the window is recreated, and unauthenticated
// GitHub API calls are limited to 60 per hour per IP address -- shared by everybody behind the same institute network
// ("API rate limit exceeded"). A failed check (offline, rate limit) is retried, at most every 30 minutes.
let latestRelease = null    // tag name of the newest release, once known
let pendingCheck = null
let lastFailure = 0
const RETRY_AFTER_MS = 30 * 60 * 1000

const fetchLatestRelease = async () => {
    const releases = await getReleases()
    if(!releases) return null
    if(Array.isArray(releases.data) && releases.data.length > 0) {
        // compared as version numbers: as strings, v0.10.0 sorted before v0.9.0
        const tags = releases.data.map(item => item.tag_name)
        tags.sort(compareVersions)
        return tags[tags.length - 1]
    }
    const msg = releases.data && releases.data.message ? releases.data.message.split('.')[0] : 'No releases yet'
    console.log(`Releases check skipped: ${msg}`)
    return null
}

module.exports.checkReleases = (win) => {
    setTimeout(async () => {
        if(!latestRelease && (pendingCheck || Date.now() - lastFailure > RETRY_AFTER_MS)) {
            if(!pendingCheck) pendingCheck = fetchLatestRelease().finally(() => { pendingCheck = null })
            latestRelease = await pendingCheck
            if(!latestRelease) lastFailure = Date.now()
        }
        if(!latestRelease || !win || win.isDestroyed()) return
        if(compareVersions(`v${version}`, latestRelease) < 0) win.webContents.send('notify-updates', latestRelease)
    }, 500);
}

// do some function to check if last release is > current one