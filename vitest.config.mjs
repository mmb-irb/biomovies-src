// The logic tests (`npm test`): pure modules checked in node, in seconds, without the app (tests/unit). The test on
// the running app is the smoke test (tests/smoke/smoke.mjs), run by GitHub Actions on the Linux and Windows builds.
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
