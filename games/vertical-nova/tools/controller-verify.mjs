import assert from 'node:assert/strict';
import { createVerificationProfile } from './verification-career.mjs';
import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import {
  createCareerSlots,
  createMemoryStorage,
  CAREER_SLOTS_KEY,
} from '../src/progression/careers.js';

// Synthetic standard hardware at the browser boundary; no shipped test hooks.
// Run --responsive only after desktop implementation/verification is final.
if (!process.env.VN_URL)
  throw new Error('Set VN_URL to this checkout’s server.');
const responsive = process.argv.includes('--responsive');
const tunes = process.argv.includes('--tunes');
const audioSettings = process.argv.includes('--audio');
const career = process.argv.includes('--career');
const pauseOnly = process.argv.includes('--pause');
const desktopControls = process.argv.includes('--desktop-controls');
const careerStorage = createMemoryStorage();
const careers = createCareerSlots({
  storage: () => careerStorage,
  now: () => 1,
});
careers.create(1);
const gear = createVerificationProfile(careers.storageFor(1));
const controlsOnly = process.argv.includes('--bindings');
if (controlsOnly) {
  for (let i = 0; i < 24; i++)
    gear.recordRace({ id: 'bindings-' + i, position: 1 });
  gear.recordCup('founders');
  gear.recordCup('frontier');
  gear.recordCup('horizon');
}
const careerSeed = Array.from({ length: careerStorage.length }, (_, index) => {
  const key = careerStorage.key(index);
  return [key, careerStorage.getItem(key)];
});
const browser = await launchVerificationBrowser();
const context = await browser.newContext({
  hasTouch: responsive,
  viewport: responsive
    ? { width: 390, height: 844 }
    : { width: 1440, height: 1000 },
});
const errors = [];
try {
  await context.addInitScript(
    ({ careerSeed, registryKey, tunes, audioSettings }) => {
      if (localStorage.getItem(registryKey) === null)
        for (const [key, value] of careerSeed) localStorage.setItem(key, value);
      if (tunes && !localStorage.getItem('vertical-nova.music'))
        localStorage.setItem(
          'vertical-nova.music',
          JSON.stringify({ song: 'ionwake', volume: 0.4, collapsed: true }),
        );
      if (!localStorage.getItem('vertical-nova.settings'))
        localStorage.setItem(
          'vertical-nova.settings',
          JSON.stringify({
            quality: 'low',
            volume: audioSettings ? 0.6 : 0,
            masterVolume: audioSettings ? 0.8 : 1,
            musicVolume: audioSettings ? 0.5 : 0.4,
            reducedMotion: true,
          }),
        );
      if (audioSettings) localStorage.setItem('startUpMusicOn', 'false');
      window.__controllerTest = {
        id: 'Synthetic Xbox controller',
        index: 0,
        connected: true,
        mapping: 'standard',
        axes: [0, 0],
        buttons: Array.from({ length: 17 }, () => ({
          pressed: false,
          value: 0,
        })),
      };
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () =>
          window.__controllerTest.connected ? [window.__controllerTest] : [],
      });
    },
    { careerSeed, registryKey: CAREER_SLOTS_KEY, tunes, audioSettings },
  );
  if (desktopControls)
    await context.addInitScript(() => {
      // Renderer contract test only; native availability is checked in the Electron probe.
      let fullscreen = false;
      const listeners = new Set();
      window.__setNativeFullscreen = (value) => {
        fullscreen = value;
        for (const listener of listeners) listener(fullscreen);
      };
      window.verticalNovaDesktop = {
        getFullscreen: async () => fullscreen,
        onFullscreenChange: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        toggleFullscreen: () => window.__setNativeFullscreen(!fullscreen),
        quit() {},
      };
    });
  const page = await context.newPage();
  await page.routeWebSocket('**/*', () => {});
  collectPageErrors(page, errors);
  const settleInput = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  const snapshot = () => page.evaluate(() => window.__VN.getSnapshot());
  const button = async (index, value) => {
    await page.evaluate(
      ({ index, value }) => {
        window.__controllerTest.buttons[index] = {
          value,
          pressed: value > 0.5,
        };
      },
      { index, value },
    );
    await settleInput();
  };
  const tap = async (index) => {
    await button(index, 1);
    await button(index, 0);
  };
  const axis = async (x) => {
    await page.evaluate((x) => {
      window.__controllerTest.axes[0] = x;
    }, x);
    await settleInput();
  };
  const neutral = async () => {
    await page.evaluate(() => {
      window.__controllerTest.axes = [0, 0];
      for (const b of window.__controllerTest.buttons) {
        b.pressed = false;
        b.value = 0;
      }
    });
    await settleInput();
  };
  const navigate = async (selector) => {
    for (let i = 0; i < 40; i++) {
      if (
        await page.evaluate(
          (selector) => document.activeElement?.matches(selector),
          selector,
        )
      )
        return;
      const navigation = await page.evaluate((selector) => {
        const wanted = document.querySelector(selector);
        const music = document.querySelector(
          '[data-music-player][data-menu-active]',
        );
        return {
          leaveMusic: !!music && !music.contains(wanted),
          wantedWindow: !!wanted?.closest('.desktop-window-controls'),
          inGarage: !!document.querySelector('.dedicated-garage'),
          focusedGarageUpgrade:
            document.activeElement?.matches('.garage-upgrade'),
          wantedHeader: !!wanted?.closest('.menu-top-tabs'),
          focusedHeader: !!document.activeElement?.closest('.menu-top-tabs'),
        };
      }, selector);
      await tap(
        navigation.leaveMusic
          ? 1
          : navigation.wantedWindow && navigation.inGarage
            ? navigation.focusedGarageUpgrade
              ? 15
              : 13
            : navigation.wantedHeader
              ? navigation.focusedHeader
                ? 15
                : 12
              : 13,
      );
    }
    throw new Error(
      `Controller could not reach ${selector}; focused ${await page.evaluate(() => document.activeElement.outerHTML)}`,
    );
  };
  const waitMode = (mode) =>
    page.waitForFunction(
      (mode) => window.__VN?.getSnapshot().mode === mode,
      mode,
      { timeout: 90000 },
    );
  if (controlsOnly) {
    await page.goto(
      new URL('?intro=0&level=orbital&music=0', process.env.VN_URL).href,
    );
    await page.locator('[data-action="settings"]').waitFor();
    await page.keyboard.press('s');
    const press = (code) => page.keyboard.press(code);
    const race = page.locator('[data-list="race"]');
    const find = (action, device = 'keyboard') =>
      race.locator(`[data-bind="${action}"][data-device="${device}"]`);
    const dialog = page.locator('.binding-dialog');
    const focused = (selector) =>
      page.waitForFunction(
        (sel) => document.activeElement.matches(sel),
        selector,
        { timeout: 4000 },
      );
    await find('airbrake').focus();
    await press('Enter');
    await press('g');
    await focused('[data-bind=airbrake]');
    assert.equal(await find('airbrake').textContent(), 'G');
    await press('Enter');
    await press('q');
    await dialog.getByText('Swap').waitFor();
    await press('Escape');
    assert.equal(await find('airbrake').textContent(), 'G');
    await press('Enter');
    await press('q');
    await press('Enter');
    assert.equal(await find('airbrake').textContent(), 'Q');
    assert.equal(await find('equipment1').textContent(), 'G');
    await tap(15);
    await focused('[data-bind="airbrake"][data-device="pad"]');
    await tap(0);
    await tap(1);
    await dialog.getByText('Swap').waitFor();
    await tap(0);
    await focused('[data-bind="airbrake"][data-device="pad"]');
    assert.equal(await find('airbrake', 'pad').textContent(), 'B');
    assert.equal(await find('equipment3', 'pad').textContent(), 'LB');
    assert.equal(
      await page.locator('[data-setting="padLayout"]').inputValue(),
      'custom',
    );
    await tap(0);
    await tap(0);
    await tap(1);
    assert.equal(await find('airbrake', 'pad').textContent(), 'B');
    await tap(0);
    await tap(9);
    await dialog.waitFor({ state: 'detached' });
    await tap(0);
    await button(12, 1);
    await settleInput();
    await focused('.binding-dialog button:last-child');
    await button(12, 0);
    await tap(1);
    await focused('[data-bind="airbrake"][data-device="pad"]');
    await page
      .locator('[data-setting="glyphStyle"]')
      .selectOption('playstation');
    assert.equal(await find('airbrake', 'pad').textContent(), '○');
    await page.locator('[data-mode-choice="freestyle"]').click();
    const free = page.locator('[data-list="freestyle"]');
    assert.equal(
      await free
        .locator('[data-bind="spinLeft"][data-device=pad]')
        .textContent(),
      'L1',
    );
    await free.locator('[data-bind="steer"]').focus();
    await tap(0);
    await page.evaluate(() => {
      window.__controllerTest.axes = [0, 0, 1, 0];
    });
    await settleInput();
    await neutral();
    await tap(0);
    assert.equal(
      await free.locator('[data-bind="attitude"]').textContent(),
      'Left stick',
    );
    await page.reload();
    await page.locator('[data-action="settings"]').waitFor();
    await press('s');
    assert.equal(await find('equipment1').textContent(), 'G');
    assert.equal(await find('airbrake', 'pad').textContent(), '○');
    await tap(1);
    await page.locator('[data-action="garage-tab"]').click();
    await page.locator('button[data-section="equipment"]').press('Enter');
    const slot = (i) => page.locator('.garage-slot').nth(i);
    await slot(1).locator('[data-slot]').press('Enter');
    const item = (i) => page.locator('[data-equip]').nth(i);
    await item(0).press('Enter');
    await slot(0).locator('[data-slot]').focus();
    await tap(0);
    await tap(15);
    await tap(0);
    const names = await page.locator('[data-equip] strong').allTextContents();
    const fitted = (index) =>
      slot(index).locator('[data-slot] span').textContent();
    assert.equal(await fitted(0), names[1]);
    assert.equal(await fitted(1), names[0]);
    await slot(0).locator('[data-slot]').focus();
    await tap(0);
    await tap(0);
    assert.equal(await fitted(0), names[0]);
    assert.equal(await fitted(1), names[1]);
    await slot(0).locator('[data-device=keyboard]').press('Enter');
    await press('v');
    await focused('[data-bind=equipment1][data-device=keyboard]');
    await tap(15);
    await tap(0);
    await tap(10);
    await focused('[data-bind=equipment1][data-device=pad]');
    await page.locator('[data-action="settings"]').click();
    assert.equal(await find('equipment1').textContent(), 'V');
    assert.equal(await find('equipment1', 'pad').textContent(), 'L3');
    await page.locator('[data-action="race-tab"]').click();
    await page.locator('[data-action="launch"]').click();
    await waitMode('racing');
    const equipmentKey = page.locator('[data-equipment-slot="0"] kbd');
    await button(1, 1);
    assert.equal((await snapshot()).input.airbrake, true);
    await button(1, 0);
    assert.equal(await equipmentKey.textContent(), 'L3');
    await page.keyboard.down('q');
    await settleInput();
    assert.equal((await snapshot()).input.airbrake, true);
    assert.equal(await equipmentKey.textContent(), 'V');
    await page.keyboard.up('q');
    await button(10, 1);
    assert.equal((await snapshot()).input.equipment1, true);
    assert.equal(await equipmentKey.textContent(), 'L3');
    await button(10, 0);
    await tap(9);
    await waitMode('paused');
    await navigate('#pause-settings');
    await tap(0);
    await page.locator('[data-reset="keyboard"]').click();
    assert.equal(await find('equipment1').textContent(), 'Q');
    assert.equal(await find('equipment1', 'pad').textContent(), 'L3');
    await page.locator('[data-reset="pad"]').click();
    assert.equal(await find('airbrake', 'pad').textContent(), 'LB');
    console.log(
      'PASS keyboard and controller capture, conflict swap/cancel, glyphs, Freestyle sticks, save, Garage swap, rebind and reset',
    );
  } else if (pauseOnly) {
    await page.goto(
      new URL('?intro=0&music=0&tab=race', process.env.VN_URL).href,
    );
    await page.locator('[data-action="launch"]').click();
    await waitMode('racing');
    const focused = () => page.evaluate(() => document.activeElement.id);
    const cameraSetting = '[data-setting="cameraMode"]';
    const checkCamera = async (mode, tick) => {
      const current = await snapshot();
      assert.equal(current.mode, 'paused');
      assert.equal(
        current.tick,
        tick,
        'camera changes must not advance the race',
      );
      assert.equal(current.camera.mode, mode);
      assert.equal(current.settings.cameraMode, mode);
      assert.equal(
        await page.locator('#pause-camera').getAttribute('data-value'),
        mode,
      );
      assert.equal(
        await page.evaluate(
          () =>
            JSON.parse(localStorage.getItem('vertical-nova.settings'))
              .cameraMode,
        ),
        mode,
        'the selected camera is saved',
      );
    };
    const drivingFocus = await focused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await focused(), drivingFocus, 'Tab stays in the race');
    await page.keyboard.press('Escape');
    await waitMode('paused');
    assert.equal(await focused(), 'resume');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(), 'quality');
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(), 'pause-camera');
    const keyboardTick = (await snapshot()).tick;
    await page.keyboard.press('ArrowRight');
    await checkCamera('cockpit', keyboardTick);
    await page.keyboard.press('ArrowDown');
    assert.equal(await focused(), 'volume');
    await page.keyboard.press('Escape');
    await waitMode('racing');
    assert.equal((await snapshot()).camera.mode, 'cockpit');
    await page.keyboard.press('c');
    assert.equal((await snapshot()).camera.mode, 'vista');
    await page.mouse.click(2, 2);
    await tap(9);
    await waitMode('paused');
    await tap(13);
    assert.equal(await focused(), 'quality');
    assert.equal(
      await page.locator('#quality').getAttribute('data-controller-focus'),
      '',
      'controller focus remains visible after pointer input',
    );
    assert.notEqual(
      await page
        .locator('#quality')
        .evaluate((el) => getComputedStyle(el).outlineStyle),
      'none',
    );
    await tap(13);
    assert.equal(await focused(), 'pause-camera');
    const controllerTick = (await snapshot()).tick;
    await checkCamera('vista', controllerTick);
    await tap(14);
    await checkCamera('cockpit', controllerTick);
    await tap(13);
    assert.equal(await focused(), 'volume');
    await tap(1);
    await waitMode('racing');
    await tap(9);
    await waitMode('paused');
    await navigate('#pause-difficulty');
    await page.keyboard.press('Home');
    await tap(15);
    await tap(15);
    assert.equal(
      await page.locator('#pause-difficulty').getAttribute('data-value'),
      'hard',
    );
    await navigate('#restart');
    await tap(0);
    assert.equal(await focused(), 'cancel-restart');
    await tap(15);
    assert.equal(await focused(), 'confirm-restart');
    await tap(1);
    assert.equal(await focused(), 'restart');
    assert.equal((await snapshot()).mode, 'paused');
    await page.keyboard.press('Enter');
    assert.equal(await focused(), 'cancel-restart');
    await page.keyboard.press('Tab');
    assert.equal(await focused(), 'confirm-restart');
    await page.keyboard.press('Escape');
    assert.equal(await focused(), 'restart');
    await page.keyboard.press('ArrowUp');
    assert.equal(await focused(), 'pause-settings');
    const settingsTick = (await snapshot()).tick;
    await page.keyboard.press('Enter');
    await page.locator('[data-action="settings-back"]').waitFor();
    await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    const camera = page.locator(cameraSetting);
    assert.ok(await camera.evaluate((el) => el === document.activeElement));
    assert.equal(await camera.getAttribute('aria-valuetext'), 'Cockpit');
    await page.keyboard.press('ArrowRight');
    assert.equal(await camera.getAttribute('aria-valuetext'), 'Vista');
    await checkCamera('vista', settingsTick);
    await page.keyboard.press('Escape');
    assert.equal(await focused(), 'pause-settings');
    await tap(0);
    await navigate('[data-tab="gameplay"]');
    await tap(0);
    await navigate(cameraSetting);
    assert.equal(await camera.getAttribute('aria-valuetext'), 'Vista');
    await tap(14);
    assert.equal(await camera.getAttribute('aria-valuetext'), 'Cockpit');
    await tap(1);
    assert.equal(await focused(), 'pause-settings');
    await checkCamera('cockpit', settingsTick);
    await navigate('#home');
    await tap(0);
    await page.locator('[data-action="resume-session"]').waitFor();
    await page.route('**/__sprint-hud-input', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><div id="app"></div>',
      }),
    );
    await page.goto(new URL('/__sprint-hud-input', process.env.VN_URL).href);
    await page.evaluate(async () => {
      const [
        { createUI },
        { createShatterlineTrack },
        { default: metadata },
        { createRace },
        { createVehicleState },
        { loadSettings },
        { bindMenuGamepad },
      ] = await Promise.all([
        import('/src/ui/index.js'),
        import('/src/levels/shatterline/track/model.js'),
        import('/src/levels/shatterline/metadata.js'),
        import('/src/race/index.js'),
        import('/src/physics/index.js'),
        import('/src/progression/index.js'),
        import('/src/input/menu-gamepad.js'),
      ]);
      const track = createShatterlineTrack();
      const host = document.querySelector('#app');
      const controls = createUI(
        host,
        {
          home: () => {
            host.dataset.action = 'home';
          },
          restart: () => {
            host.dataset.action = 'retry';
          },
        },
        loadSettings(),
        track,
        { metadata },
      );
      bindMenuGamepad(new AbortController().signal);
      controls.setMode('racing');
      const race = createRace(track);
      race.complete = true;
      controls.update(createVehicleState(), race);
    });
    assert.equal(await focused(), 'sprint-home');
    await page.keyboard.press('ArrowRight');
    assert.equal(await focused(), 'sprint-retry');
    await page.keyboard.press('Enter');
    assert.equal(
      await page.locator('#app').getAttribute('data-action'),
      'retry',
    );
    await tap(14);
    assert.equal(await focused(), 'sprint-home');
    await tap(0);
    assert.equal(
      await page.locator('#app').getAttribute('data-action'),
      'home',
    );
    console.log(
      'PASS race pause and sprint finish keyboard/controller navigation, synced camera selection, settings, restart confirmation, focus return and Tab lock',
    );
  } else if (audioSettings) {
    const approximate = (actual, expected, message) =>
      assert.ok(
        Math.abs(actual - expected) < 1e-8,
        `${message}: ${actual} != ${expected}`,
      );
    const stored = () =>
      page.evaluate(() =>
        JSON.parse(localStorage.getItem('vertical-nova.settings')),
      );
    const audioVolume = () =>
      page.locator('audio').evaluate((audio) => audio.volume);
    const settingsRange = (key) => page.locator(`[data-setting="${key}"]`);
    const viewports = responsive
      ? [
          { width: 390, height: 844 },
          { width: 320, height: 700 },
          { width: 844, height: 390 },
        ]
      : [{ width: 1440, height: 1000 }];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.goto(
        new URL('?intro=0&level=orbital', process.env.VN_URL).href,
      );
      await page.locator('[data-action="settings"]').waitFor();
      await navigate('[data-action="settings"]');
      await tap(0);
      await navigate('[data-tab="audio"]');
      await tap(0);
      for (const [key, label] of [
        ['masterVolume', 'Master volume'],
        ['volume', 'Game SFX'],
        ['musicVolume', 'Tunes'],
      ]) {
        const range = settingsRange(key);
        assert.equal(await range.getAttribute('type'), 'range');
        assert.equal(await range.getAttribute('aria-label'), label);
        await navigate(`[data-setting="${key}"]`);
        const before = Number(await range.inputValue());
        const direction = before < 1 ? 1 : -1;
        const step = Number(await range.getAttribute('step'));
        await tap(direction > 0 ? 15 : 14);
        const next = Number(await range.inputValue());
        approximate(
          next,
          before + direction * step,
          `${key} controller adjustment`,
        );
        approximate((await stored())[key], next, `${key} persists live`);
        assert.equal(
          await page.locator(`[data-setting-output="${key}"]`).textContent(),
          `${Math.round(next * 100)}%`,
          `${key} output tracks its lane`,
        );
        const settings = await stored();
        approximate(
          await audioVolume(),
          settings.masterVolume * settings.musicVolume,
          'Tunes obeys master and its own lane',
        );
        approximate(
          Number(
            await page.locator('[aria-label="Music volume"]').inputValue(),
          ),
          settings.musicVolume,
          'player displays raw Tunes lane',
        );
        await range.scrollIntoViewIfNeeded();
        const box = await range.boundingBox();
        assert.ok(
          box.x >= 0 && box.x + box.width <= viewport.width + 1,
          `${key} fits ${viewport.width}x${viewport.height}`,
        );
        assert.ok(
          box.y >= 0 && box.y + box.height <= viewport.height + 1,
          `${key} scrolls fully into view`,
        );
      }
      // Native keyboard changes use the same live input path as controller input.
      await settingsRange('masterVolume').focus();
      await page.keyboard.press('Home');
      approximate(await audioVolume(), 0, 'master zero silences Tunes');
      approximate(
        (await stored()).masterVolume,
        0,
        'keyboard master mute persists',
      );
      await page.keyboard.press('End');
      approximate(
        await audioVolume(),
        (await stored()).musicVolume,
        'master full restores raw Tunes gain',
      );
      const effects = (await stored()).volume;
      await page.keyboard.press('Escape');
      assert.ok(
        await page
          .locator('[data-action="settings"]')
          .evaluate((element) => element === document.activeElement),
        'Settings Back restores opener',
      );
      await navigate('[data-action="tunes"]');
      await tap(0);
      await navigate('[aria-label="Music volume"]');
      const playerBefore = Number(
        await page.locator('[aria-label="Music volume"]').inputValue(),
      );
      const direction = playerBefore < 1 ? 1 : -1;
      await tap(direction > 0 ? 15 : 14);
      const playerAfter = Number(
        await page.locator('[aria-label="Music volume"]').inputValue(),
      );
      approximate(
        playerAfter,
        playerBefore + direction * 0.01,
        'player controller Tunes adjustment',
      );
      approximate(
        (await stored()).musicVolume,
        playerAfter,
        'player updates shared Tunes preference',
      );
      approximate(
        (await stored()).volume,
        effects,
        'Tunes adjustment preserves Game SFX',
      );
      await tap(1);
      assert.ok(
        await page
          .locator('[data-action="tunes"]')
          .evaluate((element) => element === document.activeElement),
        'Tunes Back restores opener',
      );
      await navigate('[data-action="settings"]');
      await tap(0);
      approximate(
        Number(await settingsRange('musicVolume').inputValue()),
        playerAfter,
        'Settings reflects player Tunes change',
      );
      assert.equal(
        await page.evaluate(
          () =>
            document.querySelector('#front-shell').scrollWidth <=
            innerWidth + 1,
        ),
        true,
        'audio Settings have no horizontal overflow',
      );
      assert.equal(
        await page.locator('canvas#world').count(),
        0,
        'audio Settings never load a game world',
      );
      await page.reload();
      await page.locator('[data-action="settings"]').waitFor();
      await page.locator('[data-action="settings"]').click();
      approximate(
        Number(await settingsRange('musicVolume').inputValue()),
        playerAfter,
        'shared Tunes preference survives reload',
      );
      approximate(
        await audioVolume(),
        playerAfter,
        'effective gain survives reload',
      );
      console.log(
        `PASS audio Settings ${viewport.width}x${viewport.height}: keyboard/controller lanes, master mute, shared Tunes gain, persistence and focus return`,
      );
    }
  } else if (desktopControls) {
    await page.goto(new URL('?intro=0&tab=race', process.env.VN_URL).href);
    await page.waitForFunction(() =>
      document.querySelector('.entry-continue, .race-menu'),
    );
    if (await page.locator('.entry-continue').count()) {
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await page.locator('[data-career-slot="1"]').click();
    }
    const floating = '.desktop-window-controls button';
    await page.locator(floating).waitFor();
    assert.equal(
      await page
        .locator('.menu-links [data-action="desktop-fullscreen"]')
        .count(),
      0,
    );
    await navigate(floating);
    await tap(0);
    assert.equal(
      await page.locator(floating).getAttribute('aria-pressed'),
      'true',
    );
    await page.keyboard.press('Enter');
    assert.equal(
      await page.locator(floating).getAttribute('aria-pressed'),
      'false',
    );
    await page.locator('[data-action="settings"]').click();
    for (const viewport of [
      { width: 1440, height: 1000 },
      { width: 800, height: 600 },
      { width: 2560, height: 1440 },
    ]) {
      await page.setViewportSize(viewport);
      await page.locator(floating).focus();
      const box = await page.locator(floating).boundingBox();
      const tunesBox = await page.locator('[data-music-player]').boundingBox();
      assert(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width);
      assert(
        box.x + box.width <= tunesBox.x,
        'fullscreen stays clear of Tunes',
      );
      const back = await page
        .locator('[data-action="settings-back"]')
        .boundingBox();
      assert(
        box.x >= back.x + back.width ||
          box.y + box.height <= back.y ||
          box.y >= back.y + back.height,
        'fullscreen stays clear of Back',
      );
    }
    if (process.env.VN_EVIDENCE)
      await page.screenshot({
        path: process.env.VN_EVIDENCE.replace('.png', '-menu.png'),
      });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.keyboard.press('Escape');
    assert.equal(
      await page.locator('[data-action="inspect"]').count(),
      0,
      'compiled desktop omits developer inspector',
    );
    // A packaged career can boot into Campaign. Back returns to the page
    // that opened the garage, so enter from Quick Race explicitly.
    await page.locator('[data-action="race-tab"]').click();
    await page.locator('.race-menu').waitFor();
    await page.locator('[data-action="garage-tab"]').click();
    await page.locator('.dedicated-garage').waitFor();
    await navigate(floating);
    await tap(0);
    assert.equal(
      await page.locator(floating).getAttribute('aria-pressed'),
      'true',
    );
    await tap(1);
    await page.locator('.race-menu').waitFor();
    await page.locator('[data-action="practice"]').click();
    await page.locator('[data-action="launch"]').click();
    await page.waitForFunction(
      () =>
        document.body.dataset.screen === 'race' &&
        document.querySelector('#hud:not(.hidden)'),
      null,
      { timeout: 90000 },
    );
    assert.equal(
      await page.locator(floating).count(),
      0,
      'no floating control during race',
    );
    await tap(9);
    await page.locator('#pause-panel:not(.hidden)').waitFor();
    const checkbox = '#pause-panel [data-desktop-fullscreen]';
    assert(
      await page.locator(checkbox).isChecked(),
      'pause reflects fullscreen from Garage',
    );
    await navigate(checkbox);
    await tap(0);
    assert.equal(await page.locator(checkbox).isChecked(), false);
    await page.evaluate(() => window.__setNativeFullscreen(true));
    assert(
      await page.locator(checkbox).isChecked(),
      'native shortcut updates checkbox',
    );
    await page.keyboard.press('Space');
    assert.equal(await page.locator(checkbox).isChecked(), false);
    await page.locator('#pause-settings').click();
    await page.locator(floating).waitFor();
    assert.equal(
      await page.locator(floating).getAttribute('aria-pressed'),
      'false',
    );
    await page.evaluate(() => window.__setNativeFullscreen(true));
    assert.equal(
      await page.locator(floating).getAttribute('aria-label'),
      'Exit fullscreen',
    );
    await page.keyboard.press('Escape');
    assert(
      await page.locator(checkbox).isChecked(),
      'pause state remains synchronized after Settings',
    );
    assert(await page.locator('#pause-panel:not(.hidden)').isVisible());
    if (process.env.VN_EVIDENCE)
      await page.screenshot({ path: process.env.VN_EVIDENCE });
    console.log(
      'PASS desktop controls: setup, Settings, Garage, pause, keyboard/controller access, native state updates, 800–2560px layout',
    );
  } else if (career) {
    const focused = async (selector) =>
      assert.equal(
        await page.locator(`${selector}:focus`).count(),
        1,
        selector,
      );
    const settingsRoundTrip = async (selector) => {
      await focused(selector);
      await page.keyboard.press('s');
      await page.locator('[data-action="settings-back"]').waitFor();
      await tap(1);
      await focused(selector);
    };
    await page.goto(new URL('?intro=0&music=0', process.env.VN_URL).href);
    await page.locator('[data-action="career"]').waitFor();
    await navigate('[data-action="career"]');
    await tap(0);
    await navigate('[data-beat="5"]');
    await tap(0);
    await page.locator('[data-action="saga-current"]').waitFor();
    await tap(1);
    await focused('[data-action="saga-play"]');
    await page.locator('[data-beat="1"][aria-pressed="true"]').waitFor();
    await navigate('[data-action="saga-collection"]');
    await tap(0);
    const rules = page.locator('details.career-rules');
    const summary = rules.locator('summary');
    assert.equal(await rules.getAttribute('open'), null);
    await navigate('.career-rules summary');
    assert.ok(
      await summary.evaluate((element) => element === document.activeElement),
      'controller reaches the native reward explanation',
    );
    await tap(0);
    assert.ok(await rules.locator('.career-intro').isVisible());
    await tap(0);
    assert.equal(await rules.locator('.career-intro').isVisible(), false);
    await tap(0);
    assert.ok(await rules.locator('.career-intro').isVisible());
    await settingsRoundTrip('.career-rules summary');
    assert.ok(await rules.locator('.career-intro').isVisible());
    await tap(1);
    assert.equal(
      await page.evaluate(() => window.__VN_FRONTEND.getState().screen),
      'home',
    );
    assert.ok(
      await page
        .locator('.menu-top-tabs [data-action="career"]')
        .evaluate((element) => element === document.activeElement),
      'controller Back restores the Career tab',
    );
    await page.goto(new URL('?campaign=6&music=0', process.env.VN_URL).href);
    await page.locator('[data-action="saga-apex"]').waitFor();
    await navigate('[data-apex-round="1"]');
    await tap(0);
    await focused('[data-apex-round="1"][aria-pressed="true"]');
    assert.match(await page.locator('#apex-detail').innerText(), /Worldspire/i);
    assert.match(
      await page.locator('[data-action="saga-apex"]').innerText(),
      /Start round 1/i,
    );
    await tap(1);
    await focused('[data-apex-round="0"][aria-pressed="true"]');
    await tap(0);
    assert.equal(
      await page.evaluate(() => window.__VN_FRONTEND.getState().cup.state),
      null,
    );
    await navigate('[data-action="saga-apex"]');
    const tour = '[data-chapter="tour"]';
    await navigate(tour);
    await tap(0);
    await focused(tour + '[aria-expanded="true"]');
    assert.equal(await page.locator('[data-action="saga-apex"]').count(), 0);
    await tap(0);
    await focused(tour + '[aria-expanded="false"]');
    assert.equal(await page.locator('[data-invitation]').count(), 0);
    await tap(0);
    await navigate('[data-beat="9"]');
    await tap(15);
    await focused('[data-beat="10"]');
    await tap(15);
    await focused('[data-beat="11"]');
    await tap(0);
    await focused('[data-action="saga-accept"]');
    assert.equal(await page.locator('[data-invitation]').count(), 3);
    assert.equal(await page.locator('.saga-tour [data-beat]').count(), 8);
    assert.equal(await page.locator('.saga-tour details').count(), 0);
    assert.equal(
      await page.locator('.saga-brief h2').textContent(),
      'Neon Narrows',
    );
    await tap(0);
    await settingsRoundTrip('[data-action="saga-play"]');
    await tap(1);
    await focused('[data-beat="11"][aria-pressed="true"]');
    await tap(13);
    await focused('[data-beat="12"]');
    await tap(14);
    await focused('[data-beat="11"][aria-pressed="true"]');
    await tap(14);
    await focused('[data-beat="10"]');
    await tap(15);
    await focused('[data-beat="11"][aria-pressed="true"]');
    await tap(15);
    await focused('[data-beat="12"]');
    await tap(0);
    await settingsRoundTrip('[data-action="saga-current"]');
    await tap(1);
    await focused('[data-beat="12"][aria-pressed="true"]');
    await tap(15);
    await focused('[data-beat="13"]');
    await tap(0);
    await focused('[data-action="saga-play"]');
    await tap(1);
    await focused('[data-beat="13"]');
    await navigate('[data-action="saga-trophies"]');
    await tap(0);
    await navigate('[data-trophy="apex"]');
    await settingsRoundTrip('[data-trophy="apex"]');
    await navigate('[data-action="saga-collection"]');
    await tap(0);
    await navigate('[data-reward-group="ships"]');
    await settingsRoundTrip('[data-reward-group="ships"]');
    assert.equal(await page.locator('canvas#world').count(), 0);
    await page.goto(new URL('?campaign=1&music=0', process.env.VN_URL).href);
    const license = '[data-action="saga-license"]';
    await page.locator(license).waitFor();
    const trials = '[data-chapter="trials"]';
    await page.locator(trials).click();
    await focused(trials + '[aria-expanded="false"]');
    assert.equal(await page.locator('[data-beat]').count(), 0);
    await page.keyboard.press('Enter');
    await settingsRoundTrip(trials + '[aria-expanded="true"]');
    assert.equal(await page.locator('[data-beat]').count(), 7);
    await navigate(license);
    await tap(0);
    await page.locator('dialog .pilot-license[data-license="D"]').waitFor();
    await tap(1);
    await focused(license);
    console.log(
      'PASS Career: pilot license, Pilot Trials, chapter toggles, World Tour race selection, contracts, trophies, collection help, completed groups and Settings return focus',
    );
  } else if (tunes) {
    const releasedTunes = async (selector) => {
      assert.equal(
        await page.locator('[data-music-player][data-menu-active]').count(),
        0,
        'closed Tunes must release its controller scope',
      );
      const opener = page.locator(selector);
      assert.ok(
        await opener.evaluate((element) => element === document.activeElement),
        'closed Tunes restores its opener',
      );
      if ((await opener.getAttribute('aria-expanded')) !== null)
        assert.equal(await opener.getAttribute('aria-expanded'), 'false');
    };
    const moveFromTunesTab = async () => {
      for (const tab of ['switch-career', 'career', 'race-tab', 'cup-hub']) {
        await tap(15);
        assert.ok(
          await page
            .locator(`.menu-top-tabs [data-action="${tab}"]`)
            .evaluate((element) => element === document.activeElement),
          `D-pad right reaches ${tab} after closing Tunes`,
        );
      }
    };
    await page.goto(new URL('?intro=0&level=orbital', process.env.VN_URL).href);
    await page.locator('[data-action="tunes"]').waitFor();
    // A real browser gesture unlocks HTML audio; the pad remains synthetic.
    await page.keyboard.press('Tab');
    const setupScreen = await page.evaluate(
      () => window.__VN_FRONTEND.getState().screen,
    );
    await navigate('[data-action="tunes"]');
    await tap(0);
    assert(
      await page
        .locator('.music-play')
        .evaluate((el) => el === document.activeElement),
    );
    assert.equal(
      await page.locator('[data-music-player][data-menu-active]').count(),
      1,
    );
    assert.ok(await page.locator('#music-controls').isVisible());
    assert.equal(
      await page.evaluate(() => window.__VN_FRONTEND.getState().screen),
      setupScreen,
      'Tunes expands over the current screen',
    );
    assert.equal(
      await page
        .locator('.menu-top-tabs [aria-pressed="true"]')
        .getAttribute('data-action'),
      'race-tab',
    );
    assert.equal(await page.locator('.music-song').inputValue(), 'blue-hour');
    assert.equal(
      await page.evaluate(() =>
        ['song', 'volume'].some((key) =>
          Object.hasOwn(
            JSON.parse(localStorage.getItem('vertical-nova.music')),
            key,
          ),
        ),
      ),
      false,
    );
    if (await page.locator('audio').evaluate((el) => el.paused)) await tap(0);
    await page.waitForFunction(() => !document.querySelector('audio').paused);
    await navigate('[aria-label="Music volume"]');
    const volume = await page
      .locator('[aria-label="Music volume"]')
      .inputValue();
    await tap(15);
    assert.equal(
      await page.locator('audio').evaluate((el) => el.volume),
      Math.round((Number(volume) + 0.01) * 100) / 100,
    );
    const song = await page.locator('.music-song').inputValue();
    await navigate('.music-song');
    await tap(15);
    assert.notEqual(await page.locator('.music-song').inputValue(), song);
    await tap(8);
    await page.waitForFunction(() => document.querySelector('audio').paused);
    await tap(8); // View works even with a select focused.
    await page.waitForFunction(() => !document.querySelector('audio').paused);
    assert.equal(
      await page.evaluate(() =>
        ['song', 'volume'].some((key) =>
          Object.hasOwn(
            JSON.parse(localStorage.getItem('vertical-nova.music')),
            key,
          ),
        ),
      ),
      false,
      'song changes stay in memory and volume lives in shared Settings',
    );
    await navigate('.music-loop');
    await page.keyboard.press('Tab');
    assert.equal(
      await page.evaluate(
        () => !!document.activeElement.closest('[data-music-player]'),
      ),
      true,
      'floating Tunes retains keyboard focus until dismissed',
    );
    await tap(1);
    assert(
      await page
        .locator('[data-action="tunes"]')
        .evaluate((el) => el === document.activeElement),
    );
    assert.equal(
      await page.evaluate(() => window.__VN_FRONTEND.getState().screen),
      setupScreen,
      'controller Back closes Tunes without navigating',
    );
    await releasedTunes('[data-action="tunes"]');
    await moveFromTunesTab();
    for (const selector of [
      '[aria-label="Music volume"]',
      '[aria-label="Music position"]',
      '.music-shuffle',
      '.music-loop',
    ]) {
      await navigate('[data-action="tunes"]');
      await tap(0);
      await page.locator(`${selector}:not(:disabled)`).waitFor();
      await navigate(selector);
      await tap(1);
      await releasedTunes('[data-action="tunes"]');
      await moveFromTunesTab();
      assert.equal(
        await page.evaluate(() => window.__VN_FRONTEND.getState().screen),
        setupScreen,
      );
    }
    if (responsive)
      for (const viewport of [
        { width: 844, height: 390 },
        { width: 390, height: 844 },
      ]) {
        await navigate('[data-action="tunes"]');
        await tap(0);
        await navigate('[aria-label="Music volume"]');
        await page.setViewportSize(viewport);
        await page.waitForFunction(
          () =>
            !document.querySelector('[data-music-player][data-menu-active]'),
        );
        await releasedTunes('[data-action="tunes"]');
        await moveFromTunesTab();
      }
    await page.locator('[data-action="practice"]').click();
    await page.locator('[data-action="launch"]').click();
    await waitMode('racing');
    if (!responsive)
      assert(
        await page.locator('#legend').isVisible(),
        'browser keeps shortcut strip',
      );
    await button(8, 1);
    await page.waitForTimeout(650);
    assert(
      await page.locator('audio').evaluate((el) => el.paused),
      'holding View toggles once',
    );
    assert.equal((await snapshot()).mode, 'racing');
    await button(8, 0);
    await tap(8);
    await page.waitForFunction(() => !document.querySelector('audio').paused);
    await tap(9);
    await waitMode('paused');
    const tick = (await snapshot()).tick;
    await navigate('#pause-tunes');
    await tap(0);
    assert(
      await page
        .locator('.music-play')
        .evaluate((el) => el === document.activeElement),
    );
    assert(await page.locator('#music-controls').isVisible());
    await navigate('[aria-label="Music volume"]');
    const before = await page.locator('audio').evaluate((el) => el.volume);
    await tap(14);
    assert.equal(
      await page.locator('audio').evaluate((el) => el.volume),
      Math.round((before - 0.01) * 100) / 100,
    );
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      assert(
        await page.evaluate(
          () => !!document.activeElement.closest('[data-music-player]'),
        ),
        'Tunes traps Tab',
      );
    }
    assert.equal(
      (await snapshot()).tick,
      tick,
      'Tunes never advances paused simulation',
    );
    await tap(1);
    await releasedTunes('#pause-tunes');
    assert(
      await page
        .locator('#pause-tunes')
        .evaluate((el) => el === document.activeElement),
    );
    assert.equal((await snapshot()).mode, 'paused');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert(
      await page
        .locator('.music-next')
        .evaluate((el) => el === document.activeElement),
    );
    await page.keyboard.press('Escape');
    await releasedTunes('#pause-tunes');
    assert(
      await page
        .locator('#pause-tunes')
        .evaluate((el) => el === document.activeElement),
    );
    await page.keyboard.press('Shift+Tab');
    assert(
      await page
        .locator('#pause-settings')
        .evaluate((el) => el === document.activeElement),
    );
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await tap(9);
    assert.equal(
      (await snapshot()).mode,
      'paused',
      'Start closes Tunes before resuming',
    );
    if (responsive) {
      for (const viewport of [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(viewport);
        await navigate('#pause-tunes');
        await tap(0);
        for (const selector of [
          '.music-play',
          '.music-song',
          '[aria-label="Music volume"]',
        ]) {
          const box = await page.locator(selector).boundingBox();
          assert(
            box &&
              box.x >= 0 &&
              box.x + box.width <= viewport.width &&
              box.y >= 0 &&
              box.y + box.height <= viewport.height,
            `${selector} fits ${viewport.width}x${viewport.height}`,
          );
        }
        await tap(1);
        await releasedTunes('#pause-tunes');
      }
    }
    if (process.env.VN_EVIDENCE) {
      await navigate('#pause-tunes');
      await tap(0);
      await page.screenshot({ path: process.env.VN_EVIDENCE });
      await tap(1);
    }
    await tap(9);
    await waitMode('racing');
    console.log(
      'PASS Tunes: Blue Hour startup, floating setup/pause access, controller transport/song/volume, View while driving, keyboard focus/back, paused simulation' +
        (responsive ? ', portrait/landscape' : ''),
    );
  } else {
    await page.goto(
      new URL('?intro=0&level=orbital&music=0', process.env.VN_URL).href,
    );
    await page.locator('[data-action="settings"]').waitFor();
    await navigate('[data-action="settings"]');
    await tap(0);
    const raceList = page.locator('[data-list="race"]');
    assert.deepEqual(
      await raceList
        .locator('[data-bind^="equipment"][data-device="keyboard"]')
        .allTextContents(),
      ['Q', 'J', 'E', 'K', '1', 'L', '4', ';'],
    );
    assert.deepEqual(
      await raceList
        .locator('[data-bind^="equipment"][data-device="pad"]')
        .allTextContents(),
      ['X', 'Y', 'B', 'RB'],
    );
    await navigate('[data-tab="audio"]');
    await tap(0);
    assert.equal(
      await page.locator('[data-action="resume-session"]').count(),
      0,
      'no resume without a session',
    );
    const quality = page.locator('[data-setting="quality"]');
    await navigate('[data-setting="quality"]');
    await tap(14);
    assert.equal(await quality.getAttribute('data-value'), 'high');
    await tap(15);
    assert.equal(await quality.getAttribute('data-value'), 'low');
    // Return from Graphics to the tabs and open Race Controls.
    for (let i = 0; i < 3; i++) await tap(12);
    await tap(0);
    await navigate('[data-setting="padLayout"]');
    await tap(15);
    assert.equal(
      await page.locator('[data-setting="padLayout"]').inputValue(),
      'shoulders',
    );
    await navigate('[data-setting="steeringDeadZone"]');
    await tap(15);
    assert.equal(await page.locator('#dead-zone-value').textContent(), '16%');
    await axis(0.1);
    assert.equal(await page.locator('[data-stick-value]').textContent(), '10%');
    assert.equal(
      await page.locator('[data-steering-value]').textContent(),
      '0%',
    );
    await axis(0.58); // brief input, below the menu repeat delay
    assert.equal(
      await page.locator('[data-steering-value]').textContent(),
      '50%',
    );
    await neutral();
    await navigate('[data-reset="pad"]');
    await tap(0);
    assert.equal(
      await page.locator('[data-setting="padLayout"]').inputValue(),
      'race',
    );
    assert.equal(await page.locator('#dead-zone-value').textContent(), '15%');
    if (responsive) {
      for (const viewport of [
        { width: 390, height: 844 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(viewport);
        for (const selector of [
          '[data-tab="gameplay"]',
          '[data-setting="padLayout"]',
          '[data-setting="steeringDeadZone"]',
          '[data-reset="pad"]',
        ]) {
          await page.locator(selector).focus();
          await page.locator(selector).scrollIntoViewIfNeeded();
          const box = await page.locator(selector).boundingBox();
          assert.ok(
            box.x >= 0 && box.x + box.width <= viewport.width,
            `${selector} fits at ${viewport.width}`,
          );
        }
        assert.equal(
          await page.evaluate(
            () =>
              document.querySelector('#front-shell').scrollWidth <= innerWidth,
          ),
          true,
        );
      }
      console.log(
        'PASS controller settings: portrait/landscape layout, focus, preset, slider, live meter and reset',
      );
    } else {
      await tap(1);
      await page.locator('[data-action="practice"]').click();
      await page.locator('[data-action="launch"]').click();
      await waitMode('racing');
      await page.waitForTimeout(250);
      for (const [preset, throttle, boost, airbrake, index] of [
        ['race', 7, 0, 4, 0],
        ['shoulders', 7, 5, 4, 1],
        ['arcade', 0, 7, 4, 2],
      ]) {
        await tap(9);
        await waitMode('paused');
        if (index > 0) {
          await navigate('#restart');
          await tap(0);
          await page.locator('#pause-restart-confirm[open]').waitFor();
          assert.equal(
            await page.evaluate(() => document.activeElement.id),
            'cancel-restart',
          );
          if (index === 1) {
            await tap(1);
            await page
              .locator('#pause-restart-confirm')
              .waitFor({ state: 'hidden' });
            assert.equal(
              await page.evaluate(() => document.activeElement.id),
              'restart',
            );
            assert.equal((await snapshot()).mode, 'paused');
            await tap(0);
          }
          await navigate('#confirm-restart');
          await tap(0);
          await waitMode('racing');
          await tap(9);
          await waitMode('paused');
        }
        const tick = (await snapshot()).tick;
        if (index === 0) {
          for (
            let step = 0;
            step < 20 &&
            !(await page.evaluate(
              () => document.activeElement.id === 'pause-settings',
            ));
            step++
          )
            await page.keyboard.press('Tab');
          assert.equal(
            await page.evaluate(() => document.activeElement.id),
            'pause-settings',
          );
          await page.keyboard.press('Enter');
        } else {
          await navigate('#pause-settings');
          await tap(0);
        }
        assert.match(
          await page.locator('[data-action="resume-session"]').textContent(),
          /Resume Practice/,
        );
        assert.equal(await page.locator('#pause-explore').count(), 0);
        await navigate('[data-setting="padLayout"]');
        await tap(14);
        await tap(14);
        for (let i = 0; i < index; i++) await tap(15);
        assert.equal(
          await page.locator('[data-setting="padLayout"]').inputValue(),
          preset,
        );
        assert.equal(
          await raceList
            .locator('[data-bind="boost"][data-device="pad"]')
            .textContent(),
          ['A', 'RB', 'RT'][index],
        );
        await navigate('[data-setting="steeringDeadZone"]');
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowRight');
        await page.waitForFunction(
          () => document.querySelector('#dead-zone-value').textContent === '1%',
        );
        for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight');
        await page.waitForFunction(
          () =>
            document.querySelector('#dead-zone-value').textContent === '15%',
        );
        assert.equal(
          (await snapshot()).tick,
          tick,
          'settings never advances the race',
        );
        await page.keyboard.press('Escape');
        assert.equal(
          (await snapshot()).mode,
          'paused',
          'Escape restores pause, without resuming accidentally',
        );
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'pause-settings',
        );
        await page.keyboard.press('Enter');
        await navigate('[data-action="resume-session"]');
        await tap(0);
        await waitMode('paused');
        await button(0, 1); // held confirm must not become boost/throttle
        await waitMode('racing');
        assert.equal((await snapshot()).input.throttle, 0);
        assert.equal((await snapshot()).input.boost, false);
        await button(0, 0);
        await button(throttle, 0.7);
        assert.equal((await snapshot()).input.throttle, 0.7);
        const speed = (await snapshot()).vehicle.speed;
        await page.waitForTimeout(650);
        assert.ok(
          (await snapshot()).vehicle.speed > speed,
          `${preset}: real throttle accelerates`,
        );
        await button(boost, 1);
        assert.equal((await snapshot()).input.boost, true);
        await button(boost, 0);
        await button(airbrake, 1);
        assert.equal((await snapshot()).input.airbrake, true);
        await button(airbrake, 0);
        await button(6, 0.6);
        assert.equal((await snapshot()).input.brake, 0.6);
        await neutral();
        await axis(0.15);
        assert.equal((await snapshot()).input.steer, 0);
        await axis(-0.575);
        assert.ok(Math.abs((await snapshot()).input.steer + 0.5) < 1e-10);
        await neutral();
        const camera = (await snapshot()).camera.mode;
        await button(12, 1);
        const changed = (await snapshot()).camera.mode;
        assert.equal(camera, 'chase');
        assert.equal(changed, 'cockpit');
        await page.waitForTimeout(300);
        assert.equal(
          (await snapshot()).camera.mode,
          changed,
          'held D-pad up changes camera once',
        );
        await button(12, 0);
        await tap(12);
        assert.equal((await snapshot()).camera.mode, 'vista');
        await tap(12);
        assert.equal((await snapshot()).camera.mode, camera);
        console.log(
          `PASS ${preset}: controller Settings navigation, retained session, live mapping, throttle/brake/boost/airbrake/steer, held confirm and camera edge`,
        );
      }
      await tap(9);
      await navigate('#restart');
      await tap(0);
      await navigate('#confirm-restart');
      await tap(0);
      // Inspect only the lights until green: diagnostics must not do input polling
      // on behalf of the runtime while testing release/repress during countdown.
      await page
        .locator('#start-lights[data-step="3"]')
        .waitFor({ state: 'visible' });
      await button(0, 1);
      await button(7, 1);
      await page.waitForFunction(
        () => document.querySelector('#start-lights').dataset.step === '0',
      );
      assert.equal((await snapshot()).input.throttle, 1);
      assert.equal((await snapshot()).input.boost, true);
      await neutral();
      assert.equal((await snapshot()).input.throttle, 0);
      assert.equal((await snapshot()).input.boost, false);
      console.log(
        'PASS controller release/repress and held throttle/boost through countdown',
      );
      await page.evaluate(() => {
        window.__controllerTest.connected = false;
      });
      await waitMode('paused');
      await page.evaluate(() => {
        window.__controllerTest.buttons[9] = { value: 1, pressed: true };
        window.__controllerTest.buttons[0] = { value: 1, pressed: true };
        window.__controllerTest.connected = true;
      });
      await page.waitForTimeout(150);
      assert.equal(
        (await snapshot()).mode,
        'paused',
        'reconnect with A/Start held cannot auto-resume',
      );
      await neutral();
      await navigate('#pause-settings');
      await tap(0);
      await navigate('[data-setting="steeringDeadZone"]');
      await tap(15);
      assert.equal(await page.locator('#dead-zone-value').textContent(), '16%');
      await page.reload();
      await page.locator('[data-action="settings"]').waitFor();
      await page.keyboard.press('s');
      assert.equal(
        await page.locator('[data-setting="padLayout"]').inputValue(),
        'arcade',
      );
      assert.equal(
        await page.locator('[data-setting="steeringDeadZone"]').inputValue(),
        '0.16',
      );
      console.log(
        'PASS controller disconnect/reconnect and saved preferences after reload',
      );
      // The retained Settings action works for every session kind, including cups.
      for (const [action, resume] of [
        ['quick-race', 'Quick Race'],
        ['time-trial', 'Time Trial'],
        ['cup-hub', 'Cup Race'],
      ]) {
        await page.keyboard.press('Escape');
        await page.locator(`[data-action="${action}"]`).click();
        const launch = action === 'cup-hub' ? 'cup-start' : 'launch';
        await page.locator(`[data-action="${launch}"]`).click();
        await waitMode('racing');
        await tap(9);
        await navigate('#pause-settings');
        await tap(0);
        assert.match(
          await page.locator('[data-action="resume-session"]').textContent(),
          new RegExp(`Resume ${resume}`),
        );
        await navigate('[data-action="resume-session"]');
        await tap(0);
        await waitMode('paused');
        await page.locator('#home').click();
        await page.locator('[data-action="settings"]').click();
        console.log(
          `PASS ${resume}: Settings retains the session and resume action`,
        );
      }
    }
  }
  assert.deepEqual(errors, [], 'uncaught browser errors');
} finally {
  await context.close();
  await browser.close();
}
