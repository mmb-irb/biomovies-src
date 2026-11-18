// The tour "Ask the assistant" (roadmap item 48; the video tutorial 4, docs/plans/tutorials.md): the assistant's panel
// on the start screen, its settings (Assistant > Connection…: in biomovies, other apps), the request and what a reply
// gives. Without a key: it sends nothing to a provider (a request is the user's own, after the tour or during it).
import { shortcutKeys, IS_MAC } from '@/modules/common/shortcutKeys'
import { visible, sleep, press, menu, connectionWindow } from '@/modules/tours/tourHelpers'
import { DOCS } from '@/modules/tours/tourCommon'

export default {
    id: 'assistant',
    title: 'Ask the assistant',
    summary: 'Its panel, setting it up, a request in your words, its replies; the other apps.',
    minutes: 2,
    video: 'https://youtu.be/xLoqBcUJVDI',
    docs: `${DOCS}ai-assistants.html`,
    steps: [
        {
            title: 'The assistant',
            text: 'New project with the assistant: a movie from a request in your words. It opens the assistant\'s panel beside the start screen.',
            target: () => visible('.ap') || visible('#btn-new-assistant'),
            done: () => !!visible('.ap'),
            showMe: () => press('#btn-new-assistant')
        },
        {
            title: 'Set it up once',
            text: 'The gear in the panel, or Assistant > Connection…: the assistant\'s settings.',
            menu: ['Assistant', 'Connection…'],
            target: () => visible('.ap-head a.ap-icon:has(.fa-gear)') || visible('.ap'),
            done: () => connectionWindow().visible,
            showMe: () => menu('Assistant', 'Connection…')
        },
        {
            title: 'In biomovies',
            text: 'Choose a provider (Google AI Studio, Anthropic, OpenRouter, a model on this computer with Ollama or LM Studio…), paste your key (kept on this computer, encrypted) and pick a model. Some providers have a free tier. Nothing is sent until you ask for something.',
            target: () => visible('.cc-box'),
            begin: async () => {
                connectionWindow().tab = 'app'
                await sleep(200)
            }
        },
        {
            title: 'Other apps',
            text: 'Other apps (MCP): Claude Code, Claude Desktop, opencode or VS Code\'s Copilot can make and change movies here too, while the connection is on. Add gives them the biomovies tools.',
            target: () => visible('.cc-tabs button', 'Other apps') || visible('.cc-box'),
            done: () => connectionWindow().tab === 'apps',
            showMe: async () => {
                if(!await press('.cc-tabs button', 'Other apps')) connectionWindow().tab = 'apps'
            }
        },
        {
            title: 'Your request',
            text: 'Once it is set up, type the movie you want here, e.g. "a 15-second movie of 1HSG: the protein turning, then a close-up of the inhibitor, and a title", and press Enter. The first time, it shows what is sent to the provider, and what is not. Then it builds the movie in the editor as you watch.',
            target: () => visible('#ap-request') || visible('.ap'),
            // the settings closed, the panel open
            begin: async () => {
                connectionWindow().visible = false
                await sleep(200)
                if(!visible('.ap')) await press('#btn-new-assistant')
            }
        },
        {
            title: 'Its replies',
            text: `Each reply says what it made; Preview the movie plays it, and Undo all of it takes a whole request back in one step. Ask for changes the same way. In the editor, the panel is the Assistant tab (${shortcutKeys([], 'L', IS_MAC)}).`,
            target: () => visible('.ap'),
            last: true
        }
    ]
}
