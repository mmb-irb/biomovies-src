// Where the in-app assistant's panel is (roadmap item 9, part 4, step 3): the right column's tab in the editor
// ('clips' or 'assistant', Main.vue) and, on the start screen, whether it is open beside the start dialog (Home.vue);
// the request being typed, kept when the panel moves from the start screen to the editor. Assistant > Assistant panel
// (Cmd/Ctrl+L, main-process/menu.js 'assistant-panel') and the start screen's "New project with the assistant" open it.
import { reactive } from 'vue'

// noticeSeen: the "Before your first request" window accepted in this session (AssistantPanel.vue)
export const assistantPanel = reactive({ tab: 'clips', startOpen: false, draft: '', focus: 0, noticeSeen: false })

// shows the panel where the user is, and puts the cursor in its request box
export const openAssistantPanel = () => {
    assistantPanel.tab = 'assistant'
    assistantPanel.startOpen = true
    assistantPanel.focus++
}
