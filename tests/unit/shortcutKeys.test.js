// The start screen's shortcuts as each system writes them (common/shortcutKeys.js): "⇧Ctrl+N" was shown on Windows and
// Linux, where it is Ctrl+Shift+N.
import { expect, test } from 'vitest'
import { shortcutKeys } from '@/modules/common/shortcutKeys'

test('macOS: the symbols, in the order of its menus', () => {
    expect(shortcutKeys(['shift'], 'N', true)).toBe('⇧⌘N')
    expect(shortcutKeys(['alt', 'shift'], 'C', true)).toBe('⌥⇧⌘C')
})

test('Windows and Linux: the names, Ctrl first', () => {
    expect(shortcutKeys(['shift'], 'N', false)).toBe('Ctrl+Shift+N')
    expect(shortcutKeys(['alt'], 'I', false)).toBe('Ctrl+Alt+I')
    expect(shortcutKeys(['shift', 'alt'], 'C', false)).toBe('Ctrl+Alt+Shift+C')
})

test('the keys of the hints: one system\'s names, never both', async () => {
    const { KEYS } = await import('@/modules/common/shortcutKeys')
    expect([['⌘', '⌥'], ['Ctrl', 'Alt']]).toContainEqual([KEYS.ctrl, KEYS.alt])
})
