// A keyboard shortcut as each system writes it: ⇧⌘N on macOS, Ctrl+Shift+N on Windows and Linux. `mods`: 'alt' and / or
// 'shift' with the menu's CommandOrControl (main-process/menu.js accelerators); `key`: the letter.
export const shortcutKeys = (mods, key, isMac) => {
    if(isMac) return `${mods.includes('alt') ? '⌥' : ''}${mods.includes('shift') ? '⇧' : ''}⌘${key}`
    return ['Ctrl', mods.includes('alt') && 'Alt', mods.includes('shift') && 'Shift', key].filter(Boolean).join('+')
}

// the keys as this system names them in the hints and tooltips (the status bar, the timeline's buttons): ⌘ and ⌥ on
// macOS, Ctrl and Alt on Windows and Linux. The editor takes Ctrl or ⌘ on macOS alike (useTimeline.js selectKey,
// timelineZoom.js), and the menus show ⌘ there
export const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform)
export const KEYS = IS_MAC ? { ctrl: '⌘', alt: '⌥' } : { ctrl: 'Ctrl', alt: 'Alt' }
