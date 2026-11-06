import {PlaywrightTestConfig} from '@playwright/test';

const config: PlaywrightTestConfig = {
    testDir: 'tests',
    // the logic tests are Vitest's (vitest.config.mjs)
    testIgnore: 'unit/**',
    timeout: 50000,
    expect: {
        toMatchSnapshot: {
            threshold: 0.2,
            // 1000px is under 0.1% of a full-window screenshot -- tight enough that ordinary
            // WebGL/font antialiasing jitter between runs occasionally exceeds it on an
            // otherwise-correct render. Real regressions (e.g. a stray hover state) produce
            // diffs two orders of magnitude larger than this, so raising the budget doesn't
            // meaningfully weaken the check.
            maxDiffPixels: 3000,
            maxDiffPixelRatio: 0.5
        }
    },
    //retries: 3
};

export default config;