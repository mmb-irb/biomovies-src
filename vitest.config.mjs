// The logic tests (`npm test`): pure modules checked in node, in seconds, without the app (tests/unit). The tests on
// the running app are tests/*.test.js (Playwright), run by GitHub Actions.
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'url'

export default defineConfig({
    resolve: {
        alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }
    },
    test: {
        include: ['tests/unit/**/*.test.js'],
        environment: 'node'
    }
})
