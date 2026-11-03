// Updates (roadmap item 7; main-process/updates.js): the newer release GitHub has, announced on the start screen
// (Home.vue) and in the editor's status bar (StatusBar.vue), and the update window (ModalUpdate.vue) with its download.
import { reactive } from 'vue'

export const updateState = reactive({
    // { version, name, notes, url, asset: { name, url, size } | null } of a release newer than this one, once known
    release: null,
    current: null,
    visible: false,
    // Check for Updates...: this is the latest, or why GitHub could not be asked
    upToDate: false,
    error: null,
    // 'idle' | 'downloading' | 'done' | 'error'
    download: { state: 'idle', received: 0, total: 0, path: null, error: null }
})

// the window with the newer release known (the start screen's Update, the status bar's mark)
export const openUpdateWindow = async () => {
    const { current, release } = await window.ipcRenderer.invoke('update-latest')
    Object.assign(updateState, { current, upToDate: false, error: null, visible: true })
    if(release) updateState.release = release
}

// The release notes (GitHub's markdown, as docs/releases/ writes them: headings, lists, bold, italics, code) as HTML,
// escaped first: nothing of the text runs as HTML
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inline = (text) => escape(text)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
export const notesHtml = (markdown) => {
    const html = []
    let list = false
    const closeList = () => { if(list) html.push('</ul>'); list = false }
    for(const raw of (markdown || '').split(/\r?\n/)) {
        const line = raw.trim()
        const heading = line.match(/^(#{1,6})\s+(.*)$/)
        const item = line.match(/^[-*]\s+(.*)$/)
        if(heading) {
            closeList()
            html.push(`<h4>${inline(heading[2])}</h4>`)
        } else if(item) {
            if(!list) html.push('<ul>')
            list = true
            html.push(`<li>${inline(item[1])}</li>`)
        } else if(line) {
            closeList()
            html.push(`<p>${inline(line)}</p>`)
        } else closeList()
    }
    closeList()
    return html.join('')
}
