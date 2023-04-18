import {PlaywrightTestConfig} from '@playwright/test';
const path = require('path');

const config: PlaywrightTestConfig = {
    testDir: path.join(__dirname, 'tests'),
    timeout: 60000,
    expect: {
        toMatchSnapshot: {
            threshold: 0.2
        }
    },
};

export default config;