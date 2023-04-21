import {PlaywrightTestConfig} from '@playwright/test';

const config: PlaywrightTestConfig = {
    testDir: 'tests',
    timeout: 200000,
    expect: {
        toMatchSnapshot: {
            threshold: 0.2,
            maxDiffPixels: 1000,
            maxDiffPixelRatio: 0.5
        }
    },
    //retries: 3
};

export default config;