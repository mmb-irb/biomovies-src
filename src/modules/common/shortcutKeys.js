// A keyboard shortcut as each system writes it: ⇧⌘N on macOS, Ctrl+Shift+N on Windows and Linux. `mods`: 'alt' and / or
// 'shift' with the menu's CommandOrControl (main-process/menu.js accelerators); `key`: the letter.
export const shortcutKeys = (mods, key, isMac) => {
    if(isMac) return `${mods.includes('alt') ? '⌥' : ''}${mods.includes('shift') ? '⇧' : ''}⌘${key}`
    return ['Ctrl', mods.includes('alt') && 'Alt', mods.includes('shift') && 'Shift', key].filter(Boolean).join('+')
}
