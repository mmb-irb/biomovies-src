import {PlaywrightTestConfig} from '@playwright/test';

const config: PlaywrightTestConfig = {
    testDir: 'tests',
    timeout: 200000,
    expect: {
        toMatchSnapshot: {
            threshold: 0.2,
            maxDiffPixels: 100,
            maxDiffPixelRatio: 0.05
        }
    },
    //retries: 3
};

export default config;