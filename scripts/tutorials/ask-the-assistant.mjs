// Tutorial 4, "Ask the assistant" (docs/plans/tutorials.md): the connection (Anthropic, Claude Sonnet 5.5), a movie asked
// for from the start screen, "Before your first request", the build (sped up), Preview, a follow-up, Undo all of it,
// the other apps (MCP).
//
// Run by the user in their own terminal, the key typed without echo (it never goes through a chat or a file):
//   read -s BIOMOVIES_TUTORIAL_KEY && export BIOMOVIES_TUTORIAL_KEY && node scripts/tutorial-videos.mjs ask-the-assistant
// The key is handed to the app as its settings window does ('assistant-save'), before the first frame: kept encrypted
// in the recording's own user folder, deleted with it at the end. Its hint ("saved (…1234)") is masked in the picture.
const KEY = (process.env.BIOMOVIES_TUTORIAL_KEY || '').trim()
if(!KEY) throw new Error('No key: read -s BIOMOVIES_TUTORIAL_KEY && export BIOMOVIES_TUTORIAL_KEY, then run it again')
const MODEL = 'claude-sonnet-5-5'
const REQUEST = 'Make a 15-second movie of 1HSG: the protein turning, then a close-up of the inhibitor with the residues around it, and a title'
const FOLLOW_UP = 'Colour the protein by secondary structure and make the close-up slower'

export default {
    title: 'Ask the assistant',
    subtitle: 'A movie from a request in your words',
    prepare: async (t) => {
        // the key's hint masked before anything shows it: a placeholder "saved (…1234)" becomes "saved (…••••)" as soon
        // as it is set (a mutation observer runs before the page is drawn again)
        await t.page.evaluate(() => {
            const mask = () => document.querySelectorAll('input[type="password"]').forEach(input => {
                const masked = input.placeholder.replace(/\(…[^)]*\)/, '(…••••)')
                if(masked !== input.placeholder) input.placeholder = masked
            })
            new MutationObserver(mask).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['placeholder'] })
        })
        const state = await t.page.evaluate((form) => window.ipcRenderer.invoke('assistant-save', form), { provider: 'anthropic', key: KEY, model: MODEL })
        if(!state?.keys?.anthropic?.saved) throw new Error('The key was not saved')
    },
    run: async (t) => {
        const { page, sleep } = t
        // a request is over when its reply shows its usage line ("This request: n calls...") or an error. Not the Stop
        // button: the panel moves from the start screen to the editor once the project is made, and the first one goes
        const finished = () => page.locator('.ap-reply .ap-usage, .ap-reply .ap-error').count()
        const waitForReply = async (before) => {
            const until = Date.now() + 15 * 60000
            while(await finished() <= before) {
                if(Date.now() > until) throw new Error('the assistant did not finish in 15 minutes')
                await sleep(1000)
            }
            await sleep(1500)
        }
        // the assistant's notice at the top of the stage ("finished") closed, under the captions
        const closeNotice = async () => {
            const close = page.locator('.p-toast-icon-close')
            if(await close.count()) await t.click(close.first(), 600)
            await sleep(400)
        }

        // 1. the connection
        // the captions before the window opens: it reaches the top of the picture, where they are drawn
        await t.caption('Assistant > Connection…: set it up once')
        await sleep(2000)
        await t.caption('Your provider, your key (kept on this computer, encrypted), a model')
        await sleep(2500)
        await t.caption(null)
        await t.menu('Assistant', 'Connection…')
        await sleep(1200)
        await t.click(page.locator('.cc-tabs button').filter({ hasText: 'In biomovies' }), 700)
        await sleep(600)
        await t.moveTo('.as-provider.on', 800)
        await sleep(1200)
        await t.moveTo('input.as-input[type="password"]', 800)
        await sleep(1500)
        await t.moveTo('.as-model', 800)
        await sleep(1500)
        await t.click(page.locator('.cc-box button.cc-secondary').filter({ hasText: 'Close' }).first(), 800)
        await sleep(800)

        // 2. a request
        await t.caption('New project with the assistant: ask for a movie in your words')
        await t.click('#btn-new-assistant', 900)
        await sleep(1200)
        await t.click('#ap-request', 600)
        await t.type(REQUEST, 28)
        await sleep(600)
        let done = await finished()
        await t.click(page.locator('.ap-send button').filter({ hasText: 'Send' }), 800)

        // 3. before the first request
        await page.locator('.an-button').filter({ hasText: 'Continue' }).waitFor({ state: 'visible', timeout: 30000 })
        await t.caption('First, what is sent to the provider, and what is not')
        await sleep(6500)
        await t.click(page.locator('.an-button').filter({ hasText: 'Continue' }), 800)

        // 4. the build
        // the caption a moment, then out of the way of the assistant's notice ("working") at the top
        await t.caption('It builds the movie in the editor as you watch, step by step')
        await sleep(3000)
        await t.caption(null)
        await t.fast(8, () => waitForReply(done))
        await t.fitWindow()
        await closeNotice()

        // 5. its reply
        await t.caption('Its reply: what it made. Preview the movie')
        const preview = page.locator('.ap-actions button').filter({ hasText: 'Preview the movie' }).last()
        await t.moveTo(page.locator('.ap-reply .ap-text').last(), 900)
        await sleep(3000)
        await t.click(preview, 900)
        // the caption out of the way of the movie's title
        await sleep(2500)
        await t.caption(null)
        await sleep(14000)

        // 6. a follow-up
        await t.caption('Ask for changes')
        await t.click('#ap-request', 700)
        await t.type(FOLLOW_UP, 35)
        await sleep(500)
        done = await finished()
        await page.keyboard.press('Enter')
        await sleep(2500)
        await t.caption(null)
        await t.fast(8, () => waitForReply(done))
        await closeNotice()
        await t.caption('Its reply says what it changed. Previewed')
        await t.moveTo(page.locator('.ap-reply .ap-text').last(), 900)
        await sleep(3000)
        await t.click(preview, 900)
        await sleep(2500)
        await t.caption(null)
        await sleep(14000)

        // 7. undo
        await t.caption('A whole request is one undo: Undo all of it')
        await t.click(page.locator('.ap-actions button').filter({ hasText: 'Undo all of it' }).last(), 900)
        await sleep(3000)

        // 8. the other apps
        await t.caption('Claude Code, Claude Desktop, opencode, VS Code: Assistant > Connection…, Other apps (MCP)')
        await sleep(3500)
        await t.caption(null)
        await t.menu('Assistant', 'Connection…')
        await sleep(1000)
        await t.click(page.locator('.cc-tabs button').filter({ hasText: 'Other apps (MCP)' }), 800)
        await sleep(1500)
        // the connection on: the other apps can reach this biomovies (its own user folder: no other app's settings
        // are touched, those are written only by the Add buttons)
        await t.click(page.locator('.cc-box button.cc-switch').first(), 800)
        await sleep(4500)
        await t.click(page.locator('.cc-box button.cc-secondary').filter({ hasText: 'Close' }).first(), 800)
        await sleep(600)

        await t.caption(null)
        await t.title('biomovies tutorial', 'Next: The representation options', 'biomovies-documentation.readthedocs.io')
        await sleep(3500)
    }
}
