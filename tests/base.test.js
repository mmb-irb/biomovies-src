import { _electron as electron } from 'playwright';
import { test, expect } from '@playwright/test';

test('Launch electron app', async() => {
    const electronApp = await electron.launch({ args: ['src/background.js'] });

    const windowState = await electronApp.evaluate(async ({ BrowserWindow }) => {
        const mainWindow = BrowserWindow.getAllWindows()[0];

        const getState = () => ({
            isVisible: mainWindow.isVisible(),
            isDevToolsOpened: mainWindow.webContents.isDevToolsOpened(),
            isCrashed: mainWindow.webContents.isCrashed(),
            windowSize: mainWindow.getSize()
        });

        return new Promise((resolve) => {
            if (mainWindow.isVisible()) {
                resolve(getState());
            } else {
                mainWindow.once('ready-to-show', () => setTimeout(() => resolve(getState()), 0));
            }
        });
  });

  expect(windowState.isVisible).toBeTruthy();
  //expect(windowState.isDevToolsOpened).toBeFalsy();
  expect(windowState.isCrashed).toBeFalsy();
  expect(windowState.windowSize).toStrictEqual([800,600]);

  await electronApp.close();
});

/*test.describe('Check Application', async () => {
    let electronApp;
    let firstWindow;
    let context;

    test.beforeAll( async () => {
        electronApp = await electron.launch({ args: ['src/background.js'] });
        context = electronApp.context();
        await context.tracing.start({ screenshots: true, snapshots: true });
        firstWindow = await electronApp.firstWindow();
    })

    test('Check title', async () => {
        const title = await firstWindow.title();
        expect(title).toBe("Hello World!");
    });

    test('Check home UI', async () => {
        await firstWindow.screenshot({ path: 'tests/screenshot/firstWindow.png', fullPage: true });
        expect(await firstWindow.screenshot({ fullPage: true })).toMatchSnapshot('firstWindow.png');
    });

    // for sections screenhots: 
    // https://www.programsbuzz.com/article/take-screenshot-playwright

    test('Check title', async () => {
        const title = await firstWindow.title();
        expect(title).toBe("Hello World!");
    });

    test('Check h1', async () => {
        const headerText = await firstWindow.locator('#the-h1').textContent()
        expect(headerText).toBe("💖 Hello World!");
    });

    test.afterAll( async () => {
        await context.tracing.stop({ path: 'tests/tracing/trace.zip' });
        await electronApp.close();
    })
})*/