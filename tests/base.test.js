import { _electron as electron } from 'playwright';
import { test, expect } from '@playwright/test';
const { 
  findLatestBuild, 
  parseElectronApp, 
  clickMenuItemById, 
  clickMenuItem,
  stubDialog, 
  ipcMainInvokeHandler, 
  getApplicationMenu,
  findMenuItem,
  ipcMainEmit
} = require('electron-playwright-helpers');
const { name, version } = require('../package.json')
//const path = require('path');
const fs  = require('fs');

// TODO SPLIT INTO TWO FILES: LOCAL TESTS AND GITHUB ACTIONS TESTS

test.describe('GitHub Actions Linux', async () => {
  
    let electronApp;
    let context;
    let page;
    let lowResW;

    test.beforeAll(async () => {
      // find the latest build in the dist directory
      const latestBuild = findLatestBuild('dist_electron')
      // parse the packaged Electron app and find paths and other info
      const appInfo = parseElectronApp(latestBuild)
  
      expect(appInfo).toBeTruthy()
      expect(appInfo.executable).toBeTruthy()
      expect(appInfo.main).toBeTruthy()
      expect(appInfo.name).toBe(name)
      expect(appInfo.packageJson).toBeTruthy()
      expect(appInfo.packageJson.name).toBe(name)
      expect(appInfo.packageJson.version).toBe(version)
      expect(appInfo.platform).toBeTruthy()
      expect(appInfo.platform).toBe(process.platform)
      expect(appInfo.resourcesDir).toBeTruthy()

      electronApp = await electron.launch({
        args: [appInfo.main], // main file from package.json
        executablePath: appInfo.executable // path to the Electron executable
      })
  
      context = electronApp.context();
      await context.tracing.start({ screenshots: true, snapshots: true });
  
      electronApp.on('window', async (page) => {
        const filename = page.url()?.split('/').pop()
        console.log(`Window opened: ${filename}`)
  
        // capture errors
        page.on('pageerror', (error) => {
          console.error(error)
        })
        // capture console messages
        page.on('console', (msg) => {
          console.log(msg.text())
        })
      })

    })

    test.afterAll(async () => {
        await context.tracing.stop({ path: 'tests/tracing/trace.zip' });
        await electronApp.close()
    })

    // HOME MENU

    test('Get the home application menu', async () => {
        const menu = await getApplicationMenu(electronApp)
        expect(menu).toBeTruthy()
        if (!menu) return
        expect(menu).toBeTruthy()
        expect(Array.isArray(menu)).toBeTruthy()
        // at home, menu only has 3 items
        expect(menu.length).toBe(3)
    })

    test('Find a home menu item by id using `findMenuItem()`', async () => {
        const menuItem = await findMenuItem(electronApp, 'id', 'projectMenu')
        expect(menuItem).toBeTruthy()
        if (!menuItem) return
        expect(menuItem.label).toBe('Project')
        expect(menuItem.enabled).toBe(true)
    })

    test('Find a home menu item by label using `findMenuItem()`', async () => {
        const menuItem = await findMenuItem(electronApp, 'label', 'Project')
        expect(menuItem).toBeTruthy()
        if (!menuItem) return
        expect(menuItem.id).toBe('projectMenu')
        expect(menuItem.enabled).toBe(true)
    })

    // HOME

    test('Renders the home page', async () => {

        page = await electronApp.firstWindow()

        // check page title
        const title = await page.title()
        expect(title).toBe(name)

    })

    test('Check home buttons', async () => {

        // check main buttons
        expect(await page.$('#btn-new-project')).toBeTruthy()
        const text1 = await page.$eval('#btn-new-project', (el) => el.textContent)
        expect(text1).toBe("Create new project")
        expect(await page.$('#btn-new-trajectory')).toBeTruthy()
        const text2 = await page.$eval('#btn-new-trajectory', (el) => el.textContent)
        expect(text2).toBe("Create new project with trajectory")
        expect(await page.$('#btn-open-project')).toBeTruthy()
        const text3 = await page.$eval('#btn-open-project', (el) => el.textContent)
        expect(text3).toBe("Open project")

    })

    test('Check home UI', async () => {
        await page.screenshot({ path: 'tests/screenshots/home.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('home.png');
    });

    // MAIN - RENDERER COMMUNICATION

    test(`Check invoke handler`, async () => {
        const file1Content = await ipcMainInvokeHandler(electronApp, 'file-content', 'tests/files/test.pdb')
        const file2Content = fs.readFileSync('tests/files/test.pdb');   
        expect(file1Content).toBe(file2Content.toString())
    })

    // CREATE PROJECT

    test('Click the "Create new project" button to open new PDB file', async () => {
        await stubDialog(electronApp, 'showOpenDialogSync', {
        filePaths: ['tests/files/test.pdb'],
        canceled: false,
        })
        // open a file (and call the mocked dialog)
        await page.click('#btn-new-project')
        // open new mock project
        ipcMainEmit(electronApp, 'new-project-test', 'tests/files/test.pdb')
    })

    test('Check main page sections', async () => {
        // avoid loader
        await page.waitForTimeout(1500);

        // check main sections
        expect(await page.$('#tools')).toBeTruthy()
        expect(await page.$('#controls')).toBeTruthy()
        expect(await page.$('#stage')).toBeTruthy()
        expect(await page.$('#timeline')).toBeTruthy()

    })

    test('Check new project UI', async () => {
        await page.screenshot({ path: 'tests/screenshots/main_new.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_new.png');
    });

    test('Try to Create New Transition', async () => {
        await clickMenuItem(electronApp, 'label', 'Create New Transition');
    });

    test('Check UI with warning', async () => {
        await page.waitForTimeout(500);
        await page.screenshot({ path: 'tests/screenshots/main_new_warning.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_new_warning.png');
    });

    // MAIN MENU

    test('Get the main application menu (BEWARE DevTools!!)', async () => {
        const menu = await getApplicationMenu(electronApp)
        expect(menu).toBeTruthy()
        if (!menu) return
        expect(menu).toBeTruthy()
        expect(Array.isArray(menu)).toBeTruthy()
        // at main, menu has 7 items
        expect(menu.length).toBe(7)
    })

    test('Find a main menu item by id using `findMenuItem()`', async () => {
        const menuItem = await findMenuItem(electronApp, 'id', 'timelineMenu')
        expect(menuItem).toBeTruthy()
        if (!menuItem) return
        expect(menuItem.label).toBe('Timeline')
        expect(menuItem.enabled).toBe(true)
    })

    test('Find a main menu item by label using `findMenuItem()`', async () => {
        const menuItem = await findMenuItem(electronApp, 'label', 'Timeline')
        expect(menuItem).toBeTruthy()
        if (!menuItem) return
        expect(menuItem.id).toBe('timelineMenu')
        expect(menuItem.enabled).toBe(true)
    })

    // CLOSE PROJECT

    test('Close project', async () => {
        await stubDialog(electronApp, 'showMessageBox', {
            response: 1, // The "Don't Save" button
        })
        await clickMenuItemById(electronApp, 'close-project')
    });

    // OPEN PROJECT

    test('Click the "Open project" button to open new biomovies file', async () => {
        await stubDialog(electronApp, 'showOpenDialogSync', {
        filePaths: ['tests/files/test.biomovies'],
        canceled: false,
        })
        // open a project (and call the mocked dialog)
        await page.click('#btn-open-project')
        // open new mock project
        const jspn_pth = 'tests/files/project.json'
        const json_obj = fs.readFileSync(jspn_pth)
        ipcMainEmit(electronApp, 'open-project-test', 'tests/files/test.biomovies', 'tests/files/1aki.pdb', JSON.parse(json_obj))
    })

    test('Check open project UI', async () => {
        // avoid loader
        await page.waitForTimeout(1500);

        await page.screenshot({ path: 'tests/screenshots/main_prj.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj.png');
    });

    test('Go to last frame', async () => {
        await clickMenuItem(electronApp, 'label', 'Go to Last Frame');
    });

    test('Check modified UI after moving to last frame', async () => {
        await page.screenshot({ path: 'tests/screenshots/main_prj2.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj2.png');
    });

    test('Open Create Movie window', async () => {
        await clickMenuItem(electronApp, 'label', 'Create Movie');
        lowResW = await electronApp.waitForEvent('window')
        expect(lowResW).toBeTruthy()
    });

    test('Create Movie window has correct title', async () => {
        const title = await lowResW.title()
        expect(title).toBe(name)
    })

    test('Check UI after opening Create Movie window', async () => {
        // avoid loader
        await page.waitForTimeout(1500);

        await page.screenshot({ path: 'tests/screenshots/create_movie.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('create_movie.png');
    });

    test('Close Create Movie window', async () => {
        lowResW.close()
    });

    test('Check UI after closing Create Movie window', async () => {
        // avoid loader
        await page.waitForTimeout(1500);

        await page.screenshot({ path: 'tests/screenshots/main_prj3.png', fullPage: false });
        expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj3.png');
    });
})

test.describe('GitHub Actions Windows', async () => {
  
  let electronApp;
  let context;
  let page;
  let lowResW;

  test.beforeAll(async () => {
    // find the latest build in the dist directory
    const latestBuild = findLatestBuild('dist_electron')
    // parse the packaged Electron app and find paths and other info
    const appInfo = parseElectronApp(latestBuild)

    expect(appInfo).toBeTruthy()
    expect(appInfo.executable).toBeTruthy()
    expect(appInfo.main).toBeTruthy()
    expect(appInfo.name).toBe(name)
    expect(appInfo.packageJson).toBeTruthy()
    expect(appInfo.packageJson.name).toBe(name)
    expect(appInfo.packageJson.version).toBe(version)
    expect(appInfo.platform).toBeTruthy()
    expect(appInfo.platform).toBe(process.platform)
    expect(appInfo.resourcesDir).toBeTruthy()

    electronApp = await electron.launch({
      args: [appInfo.main], // main file from package.json
      executablePath: appInfo.executable // path to the Electron executable
    })

    context = electronApp.context();
    await context.tracing.start({ screenshots: true, snapshots: true });

    electronApp.on('window', async (page) => {
      const filename = page.url()?.split('/').pop()
      console.log(`Window opened: ${filename}`)

      // capture errors
      page.on('pageerror', (error) => {
        console.error(error)
      })
      // capture console messages
      page.on('console', (msg) => {
        console.log(msg.text())
      })
    })

  })

  test.afterAll(async () => {
      await context.tracing.stop({ path: 'tests/tracing/trace.zip' });
      await electronApp.close()
  })

  // HOME MENU

  test('Get the home application menu', async () => {
      const menu = await getApplicationMenu(electronApp)
      expect(menu).toBeTruthy()
      if (!menu) return
      expect(menu).toBeTruthy()
      expect(Array.isArray(menu)).toBeTruthy()
      // at home, menu only has 3 items
      expect(menu.length).toBe(3)
  })

  test('Find a home menu item by id using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'id', 'projectMenu')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.label).toBe('Project')
    expect(menuItem.enabled).toBe(true)
  })

  test('Find a home menu item by label using `findMenuItem()`', async () => {
      const menuItem = await findMenuItem(electronApp, 'label', 'Project')
      expect(menuItem).toBeTruthy()
      if (!menuItem) return
      expect(menuItem.id).toBe('projectMenu')
      expect(menuItem.enabled).toBe(true)
  })

  // HOME

  test('Renders the home page', async () => {

      page = await electronApp.firstWindow()

      // check page title
      const title = await page.title()
      expect(title).toBe(name)

  })

  test('Check home buttons', async () => {

      // check main buttons
      expect(await page.$('#btn-new-project')).toBeTruthy()
      const text1 = await page.$eval('#btn-new-project', (el) => el.textContent)
      expect(text1).toBe("Create new project")
      expect(await page.$('#btn-new-trajectory')).toBeTruthy()
      const text2 = await page.$eval('#btn-new-trajectory', (el) => el.textContent)
      expect(text2).toBe("Create new project with trajectory")
      expect(await page.$('#btn-open-project')).toBeTruthy()
      const text3 = await page.$eval('#btn-open-project', (el) => el.textContent)
      expect(text3).toBe("Open project")

  })

  test('Check home UI', async () => {
      await page.screenshot({ path: 'tests/screenshots/home.png', fullPage: false });
      expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('home.png');
  });

  // MAIN - RENDERER COMMUNICATION

  test(`Check invoke handler`, async () => {
    const file1Content = await ipcMainInvokeHandler(electronApp, 'file-content', 'tests/files/test.pdb')
    const file2Content = fs.readFileSync('tests/files/test.pdb');   
    expect(file1Content).toBe(file2Content.toString())
  })

  // CREATE PROJECT

  test('Click the "Create new project" button to open new PDB file', async () => {
    await stubDialog(electronApp, 'showOpenDialogSync', {
      filePaths: ['tests/files/test.pdb'],
      canceled: false,
    })
    // open a file (and call the mocked dialog)
    await page.click('#btn-new-project')
    // open new mock project
    ipcMainEmit(electronApp, 'new-project-test', 'tests/files/test.pdb')
  })

  test('Check main page sections', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    // check main sections
    expect(await page.$('#tools')).toBeTruthy()
    expect(await page.$('#controls')).toBeTruthy()
    expect(await page.$('#stage')).toBeTruthy()
    expect(await page.$('#timeline')).toBeTruthy()

  })

  test('Check new project UI', async () => {
    await page.screenshot({ path: 'tests/screenshots/main_new.png', fullPage: false });
    //expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_new.png');
  });

  test('Try to Create New Transition', async () => {
    await clickMenuItem(electronApp, 'label', 'Create New Transition');
  });

  test('Check UI with warning', async () => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: 'tests/screenshots/main_new_warning.png', fullPage: false });
    //expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_new_warning.png');
  });

  // MAIN MENU

  test('Get the main application menu (BEWARE DevTools!!)', async () => {
    const menu = await getApplicationMenu(electronApp)
    expect(menu).toBeTruthy()
    if (!menu) return
    expect(menu).toBeTruthy()
    expect(Array.isArray(menu)).toBeTruthy()
    // at main, menu has 7 items
    expect(menu.length).toBe(7)
  })

  test('Find a main menu item by id using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'id', 'timelineMenu')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.label).toBe('Timeline')
    expect(menuItem.enabled).toBe(true)
  })

  test('Find a main menu item by label using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'label', 'Timeline')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.id).toBe('timelineMenu')
    expect(menuItem.enabled).toBe(true)
  })

  // CLOSE PROJECT

  test('Close project', async () => {
    await stubDialog(electronApp, 'showMessageBox', {
        response: 1, // The "Don't Save" button
    })
    await clickMenuItemById(electronApp, 'close-project')
  });

  // OPEN PROJECT

  test('Click the "Open project" button to open new biomovies file', async () => {
    await stubDialog(electronApp, 'showOpenDialogSync', {
      filePaths: ['tests/files/test.biomovies'],
      canceled: false,
    })
    // open a project (and call the mocked dialog)
    await page.click('#btn-open-project')
    // open new mock project
    const jspn_pth = 'tests/files/project.json'
    const json_obj = fs.readFileSync(jspn_pth)
    ipcMainEmit(electronApp, 'open-project-test', 'tests/files/test.biomovies', 'tests/files/1aki.pdb', JSON.parse(json_obj))
  })

  test('Check open project UI', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    await page.screenshot({ path: 'tests/screenshots/main_prj.png', fullPage: false });
    //expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj.png');
  });

  test('Go to last frame', async () => {
    await clickMenuItem(electronApp, 'label', 'Go to Last Frame');
  });

  test('Check modified UI after moving to last frame', async () => {
    await page.screenshot({ path: 'tests/screenshots/main_prj2.png', fullPage: false });
    //expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj2.png');
  });

  test('Open Create Movie window', async () => {
    await clickMenuItem(electronApp, 'label', 'Create Movie');
    lowResW = await electronApp.waitForEvent('window')
    expect(lowResW).toBeTruthy()
  });

  test('Create Movie window has correct title', async () => {
    const title = await lowResW.title()
    expect(title).toBe(name)
  })

  test('Check UI after opening Create Movie window', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    await page.screenshot({ path: 'tests/screenshots/create_movie.png', fullPage: false });
    //expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('create_movie.png');
  });

  test('Close Create Movie window', async () => {
    lowResW.close()
  });

  test('Check UI after closing Create Movie window', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    await page.screenshot({ path: 'tests/screenshots/main_prj3.png', fullPage: false });
    //expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj3.png');
  });

})


test.describe('Check Application', async () => {

  let electronApp;
  let context;
  let page;
  let lowResW;

  test.beforeAll(async () => {
    // find the latest build in the dist directory
    const latestBuild = findLatestBuild('dist_electron')
    // parse the packaged Electron app and find paths and other info
    const appInfo = parseElectronApp(latestBuild)

    // a little testing of parseElectronApp()
    expect(appInfo).toBeTruthy()
    // it gives undefined in linux
    expect(appInfo.arch).toBeTruthy()
    expect(appInfo.arch).toBe(process.arch)
    expect(appInfo.executable).toBeTruthy()
    expect(appInfo.main).toBeTruthy()
    expect(appInfo.name).toBe(name)
    expect(appInfo.packageJson).toBeTruthy()
    expect(appInfo.packageJson.name).toBe(name)
    expect(appInfo.packageJson.version).toBe(version)
    expect(appInfo.platform).toBeTruthy()
    expect(appInfo.platform).toBe(process.platform)
    expect(appInfo.resourcesDir).toBeTruthy()

    electronApp = await electron.launch({
      args: [appInfo.main], // main file from package.json
      executablePath: appInfo.executable // path to the Electron executable
    })

    context = electronApp.context();
    await context.tracing.start({ screenshots: true, snapshots: true });

    electronApp.on('window', async (page) => {
      const filename = page.url()?.split('/').pop()
      console.log(`Window opened: ${filename}`)

      // capture errors
      page.on('pageerror', (error) => {
        console.error(error)
      })
      // capture console messages
      page.on('console', (msg) => {
        console.log(msg.text())
      })
    })
  })

  test.afterAll(async () => {
    await context.tracing.stop({ path: 'tests/tracing/trace.zip' });
    await electronApp.close()
  })

  // HOME MENU

  test('Get the home application menu', async () => {
    const menu = await getApplicationMenu(electronApp)
    expect(menu).toBeTruthy()
    if (!menu) return
    expect(menu).toBeTruthy()
    expect(Array.isArray(menu)).toBeTruthy()
    // at home, menu only has 3 items
    expect(menu.length).toBe(3)
  })

  test('Find a home menu item by id using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'id', 'projectMenu')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.label).toBe('Project')
    expect(menuItem.enabled).toBe(true)
  })

  test('Find a home menu item by label using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'label', 'Project')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.id).toBe('projectMenu')
    expect(menuItem.enabled).toBe(true)
  })

  // HOME

  test('Renders the home page', async () => {

    page = await electronApp.firstWindow()

    // check page title
    const title = await page.title()
    expect(title).toBe(name)

  })

  test('Check home buttons', async () => {

    // check main buttons
    expect(await page.$('#btn-new-project')).toBeTruthy()
    const text1 = await page.$eval('#btn-new-project', (el) => el.textContent)
    expect(text1).toBe("Create new project")
    expect(await page.$('#btn-new-trajectory')).toBeTruthy()
    const text2 = await page.$eval('#btn-new-trajectory', (el) => el.textContent)
    expect(text2).toBe("Create new project with trajectory")
    expect(await page.$('#btn-open-project')).toBeTruthy()
    const text3 = await page.$eval('#btn-open-project', (el) => el.textContent)
    expect(text3).toBe("Open project")

  })

  test('Check home UI', async () => {
    //await page.screenshot({ path: 'tests/screenshots/home.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('home.png');
  });

  // MAIN - RENDERER COMMUNICATION

  test(`Check invoke handler`, async () => {
    const file1Content = await ipcMainInvokeHandler(electronApp, 'file-content', 'tests/files/test.pdb')
    const file2Content = fs.readFileSync('tests/files/test.pdb');   
    expect(file1Content).toBe(file2Content.toString())
  })

  // CREATE PROJECT

  test('Click the "Create new project" button to open new PDB file', async () => {
    await stubDialog(electronApp, 'showOpenDialogSync', {
      filePaths: ['tests/files/test.pdb'],
      canceled: false,
    })
    // open a file (and call the mocked dialog)
    await page.click('#btn-new-project')
    // open new mock project
    ipcMainEmit(electronApp, 'new-project-test', 'tests/files/test.pdb')
  })

  test('Check main page sections', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    // check main sections
    expect(await page.$('#tools')).toBeTruthy()
    expect(await page.$('#controls')).toBeTruthy()
    expect(await page.$('#stage')).toBeTruthy()
    expect(await page.$('#timeline')).toBeTruthy()

  })

  test('Check new project UI', async () => {
    //await page.screenshot({ path: 'tests/screenshots/main_new.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_new.png');
  });

  test('Try to Create New Transition', async () => {
    await clickMenuItem(electronApp, 'label', 'Create New Transition');
  });

  test('Check UI with warning', async () => {
    await page.waitForTimeout(500);
    //await page.screenshot({ path: 'tests/screenshots/main_new_warning.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_new_warning.png');
  });

  // MAIN MENU

  test('Get the main application menu (BEWARE DevTools!!)', async () => {
    const menu = await getApplicationMenu(electronApp)
    expect(menu).toBeTruthy()
    if (!menu) return
    expect(menu).toBeTruthy()
    expect(Array.isArray(menu)).toBeTruthy()
    // at main, menu has 7 items
    expect(menu.length).toBe(7)
  })

  test('Find a main menu item by id using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'id', 'timelineMenu')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.label).toBe('Timeline')
    expect(menuItem.enabled).toBe(true)
  })

  test('Find a main menu item by label using `findMenuItem()`', async () => {
    const menuItem = await findMenuItem(electronApp, 'label', 'Timeline')
    expect(menuItem).toBeTruthy()
    if (!menuItem) return
    expect(menuItem.id).toBe('timelineMenu')
    expect(menuItem.enabled).toBe(true)
  })

  // CLOSE PROJECT

  test('Close project', async () => {
    await stubDialog(electronApp, 'showMessageBox', {
        response: 1, // The "Don't Save" button
    })
    await clickMenuItemById(electronApp, 'close-project')
  });

  // OPEN PROJECT

  test('Click the "Open project" button to open new biomovies file', async () => {
    await stubDialog(electronApp, 'showOpenDialogSync', {
      filePaths: ['tests/files/test.biomovies'],
      canceled: false,
    })
    // open a project (and call the mocked dialog)
    await page.click('#btn-open-project')
    // open new mock project
    const jspn_pth = 'tests/files/project.json'
    const json_obj = fs.readFileSync(jspn_pth)
    ipcMainEmit(electronApp, 'open-project-test', 'tests/files/test.biomovies', 'tests/files/1aki.pdb', JSON.parse(json_obj))
  })

  test('Check open project UI', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    //await page.screenshot({ path: 'tests/screenshots/main_prj.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj.png');
  });

  test('Go to last frame', async () => {
    await clickMenuItem(electronApp, 'label', 'Go to Last Frame');
  });

  test('Check modified UI after moving to last frame', async () => {
    //await page.screenshot({ path: 'tests/screenshots/main_prj2.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj2.png');
  });

  test('Open Create Movie window', async () => {
    await clickMenuItem(electronApp, 'label', 'Create Movie');
    lowResW = await electronApp.waitForEvent('window')
    expect(lowResW).toBeTruthy()
  });

  test('Create Movie window has correct title', async () => {
    const title = await lowResW.title()
    expect(title).toBe(name)
  })

  test('Check UI after opening Create Movie window', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    //await page.screenshot({ path: 'tests/screenshots/create_movie.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('create_movie.png');
  });

  test('Close Create Movie window', async () => {
    lowResW.close()
  });

  test('Check UI after closing Create Movie window', async () => {
    // avoid loader
    await page.waitForTimeout(1500);

    //await page.screenshot({ path: 'tests/screenshots/main_prj2.png', fullPage: false });
    expect(await page.screenshot({ fullPage: false })).toMatchSnapshot('main_prj2.png');
  });

  // TODO FOR TRAJECTORIES AND THEN, CLOSE APP

  // CLOSE APP

  /*test('Check cancel close', async () => {
    await stubDialog(electronApp, 'showMessageBox', {
        response: 2, // The "Cancel" button
    })
  });

  test('Check close without save', async () => {
    await stubDialog(electronApp, 'showMessageBox', {
        response: 1, // The "Don't Save" button
    })
  });*/

})