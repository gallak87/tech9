// Two passes use the normal Start → career path. Only the Vite response gets a
// finish-line probe. The compiled renderer runs unmodified with a window stub.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer, preview } from 'vite';
import config from '../vite.config.js';
import { DEMO_CAREER_SLOTS_KEY } from '../src/progression/edition.js';
import { CAREER_SLOTS_KEY } from '../src/progression/careers.js';
import { PROFILE_KEY } from '../src/progression/profile.js';
import { setupDeveloperRace } from '../src/progression/developer-runtime.js';
import { routeRuntimeProbe } from './runtime-probe.mjs';
import { seedVerificationCareer } from './verification-career.mjs';
import {
  collectPageErrors,
  launchVerificationBrowser,
} from './verification-browser.mjs';

const root = resolve(import.meta.dirname, '..');
const flags = new Set(process.argv.slice(2));
assert.ok(!flags.has('--source-only') || !flags.has('--compiled-only'));
const helmets = ['carbon', 'blaze', 'flux', 'solar'];
const equipment = ['jump', 'slipstream'];
const ranks = { speed: 1, acceleration: 1, handling: 1, boost: 1 };
const upgrades = Object.keys(ranks)
  .map((id) => id + '-1')
  .sort();
const browser = await launchVerificationBrowser();
const errors = [];
async function shot(page, name) {
  if (process.env.VN_DEMO_SCREENSHOTS)
    await page.screenshot({
      path: resolve(process.env.VN_DEMO_SCREENSHOTS, name + '.png'),
    });
}
const action = (page, name) => page.locator('[data-action="' + name + '"]');
const profile = (page, slot = 1) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    DEMO_CAREER_SLOTS_KEY + '.slot.' + slot + '.' + PROFILE_KEY,
  );
const fullSaves = (page) =>
  page.evaluate(
    (prefix) =>
      Object.fromEntries(
        Object.entries(localStorage).filter(([key]) => key.startsWith(prefix)),
      ),
    CAREER_SLOTS_KEY,
  );
const values = (locator, attribute) =>
  locator.evaluateAll(
    (rows, key) => rows.map((row) => row.getAttribute(key)),
    attribute,
  );

async function pad(page, index) {
  for (const pressed of [true, false])
    await page.evaluate(
      ({ index, pressed }) => {
        window.testPad.buttons[index] = { pressed, value: Number(pressed) };
        return new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      },
      { index, pressed },
    );
}

async function open(page, compiled) {
  await seedVerificationCareer(page.context());
  await page.addInitScript((desktop) => {
    localStorage.setItem(
      'vertical-nova.settings',
      JSON.stringify({ quality: 'low', volume: 0, reducedMotion: true }),
    );
    window.testPad = {
      id: 'demo-check',
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [window.testPad],
    });
    if (desktop)
      window.verticalNovaDesktop = {
        toggleFullscreen() {},
        getFullscreen: async () => false,
        onFullscreenChange: () => () => {},
        quit() {},
      };
  }, compiled);
  page.setDefaultTimeout(60000);
  collectPageErrors(page, errors, (message) => console.error(message));
  page.on('response', (response) => {
    if (response.status() >= 400)
      errors.push(response.status() + ' ' + response.url());
  });
  if (!compiled)
    await routeRuntimeProbe(
      page.context(),
      `
      demoBuild() { return structuredClone(playerBuild); },
      demoFinish(place) {
        cancelCountdown();
        (${setupDeveloperRace})(
          { track, state, race, runtime, racers, timeTrial, singleLap },
          { finish: true, place },
        );
        prev = { ...state };
        accumulator = 0;
        mode = 'racing';
        rig.reset();
        ui.setMode(mode);
      },`,
    );
}

async function checkMenu(page) {
  assert.equal(
    await page
      .locator(
        [
          '.career-progress',
          '.reward-milestone',
          '.earned-rewards',
          '[data-reward-info]',
          '[data-action="saga-collection"]',
          '[data-action="track-editor"]',
          '[data-save-file]',
          '[data-import]',
          '[data-export]',
          '[data-backup]',
        ].join(','),
      )
      .count(),
    0,
  );
  assert.doesNotMatch(
    await page.locator('body').innerText(),
    /\bXP\b|\d+\s*\/\s*(?:37|4)\s*unlocks|(?:import|export) (?:your )?save/i,
  );
}

async function firstPilot(page, slot) {
  await page.locator('[data-career-slot="' + slot + '"]').click();
  await page.locator('[data-finish="carbon"]:focus').waitFor();
  assert.deepEqual(
    await values(page.locator('[data-finish]'), 'data-finish'),
    helmets,
  );
  await page.locator('.ship-preview[data-pilot][data-state="ready"]').waitFor();
  await page
    .locator('.finish-swatch img')
    .evaluateAll((images) =>
      Promise.all(images.map((image) => image.decode())),
    );
  assert.match(await page.locator('.pilot-jacket').innerText(), /Kestrel/i);
  await shot(page, 'pilot');
  await page.keyboard.press('ArrowDown');
  await pad(page, 0);
  await page.locator('[data-finish="blaze"][aria-pressed="true"]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-action="pilots-finish"]:focus').waitFor();
  assert.equal((await profile(page, slot)).pilotStyle, null);
  await pad(page, 0);
  await page.locator('[data-action="saga-play"]:focus').waitFor();
  const saved = await profile(page, slot);
  assert.equal(saved.pilotStyle, 'blaze');
  assert.deepEqual(saved.loadouts.kestrel, equipment);
  await shot(page, 'exhibition');
  assert.deepEqual(saved.saga, []);
  assert.deepEqual(
    await values(page.locator('[data-beat]:enabled'), 'data-beat'),
    ['0', '1'],
  );
  await checkMenu(page);
}

async function garage(page) {
  await action(page, 'garage-tab').press('Enter');
  await page
    .locator('.ship-preview:not([data-pilot])[data-state="ready"]')
    .waitFor();
  assert.deepEqual(
    await values(page.locator('.garage-fleet [data-ship]'), 'data-ship'),
    ['kestrel'],
  );
  assert.deepEqual(
    (
      await values(
        page.locator('[data-fleet-state="unlocked"]'),
        'data-fleet-upgrade',
      )
    ).sort(),
    upgrades,
  );
  await page.locator('button[data-section="equipment"]').press('Enter');
  assert.deepEqual(
    (await values(page.locator('[data-equip]:enabled'), 'data-equip')).sort(),
    ['deflector', ...equipment],
  );
  assert.equal(await page.locator('[data-slot]').count(), 2);
  for (const id of equipment)
    assert.equal(
      await page
        .locator('[data-equip="' + id + '"]')
        .getAttribute('aria-pressed'),
      'true',
    );
  await checkMenu(page);
  await shot(page, 'garage');
  await page.locator('[data-slot="0"]').press('Enter');
  await page.locator('[data-equip="deflector"]').focus();
  await pad(page, 0);
  assert.deepEqual((await profile(page)).loadouts.kestrel, [
    'deflector',
    'slipstream',
  ]);
}

async function tracks(page) {
  await page.locator('.circuit-grid [data-level]').first().waitFor();
  assert.deepEqual(
    (
      await values(page.locator('.circuit-grid [data-level]'), 'data-level')
    ).sort(),
    ['jackpot', 'nacre'],
  );
  await checkMenu(page);
}

async function session(page, id) {
  await page.waitForFunction((track) => {
    const state = window.__VN_FRONTEND.getState();
    return (
      state.screen === 'race' &&
      state.loadedId === track &&
      window.__VN?.getSnapshot().sessionActive
    );
  }, id);
  return page.evaluate(() => window.__VN.demoBuild());
}

async function finish(page, id, place, loadout = equipment) {
  const build = await session(page, id);
  assert.deepEqual(build.equipment, loadout);
  if (id === 'orbital') {
    assert.deepEqual(build.enhancements, {
      speed: 3,
      acceleration: 3,
      handling: 3,
      boost: 3,
      braking: 3,
      toughness: 3,
    });
    await page.locator('.action-banner').waitFor();
  } else assert.deepEqual(build.enhancements, ranks);
  await shot(page, 'race-' + id);
  await page.evaluate((position) => window.__VN.demoFinish(position), place);
  await page.waitForFunction(
    () => window.__VN_FRONTEND.getState().screen === 'results',
  );
  await checkMenu(page);
}

async function checkFinale(page) {
  const finale = page.locator('[data-demo-finale]');
  await finale.waitFor();
  assert.match(await finale.innerText(), /best finish · P4/i);
  const captions = [
    'Momiji Pass',
    'Alpine Rush',
    'Neon Narrows',
    'Shrike',
    'Bastion',
    'Needle',
  ];
  for (const caption of captions)
    assert.equal(
      await finale.getByText(caption, { exact: true }).isVisible(),
      true,
      caption,
    );
  assert.equal(await finale.locator('img').count(), captions.length);
  await finale
    .locator('img')
    .evaluateAll((images) =>
      Promise.all(images.map((image) => image.decode())),
    );
  return finale;
}

async function campaign(page) {
  await garage(page);
  const swapped = ['deflector', 'slipstream'];
  await page.locator('.menu-top-tabs [data-action="career"]').press('Enter');
  await action(page, 'saga-play').press('Enter');
  await finish(page, 'orbital', 4);
  await action(page, 'saga-back').press('Enter');
  assert.deepEqual((await profile(page)).saga, ['delivery']);
  await page.locator('[data-beat="1"]').press('Enter');
  await shot(page, 'campaign-cup');
  await action(page, 'saga-play').focus();
  await pad(page, 0);
  await finish(page, 'nacre', 4, swapped);
  await action(page, 'cup-next').press('Enter');
  await finish(page, 'jackpot', 4, swapped);
  await action(page, 'saga-back').press('Enter');
  const finale = await checkFinale(page);
  await shot(page, 'finale');
  const saved = await profile(page);
  assert.deepEqual(saved.saga, ['delivery', 'demo-cup']);
  assert.equal(saved.eventBests['demo-cup'], 4);
  assert.deepEqual(saved.cups, []);
  assert.deepEqual(saved.claims, []);
  assert.equal(saved.points, 0);
  await checkMenu(page);
  await pad(page, 15);
  assert.equal(
    await page.locator('[data-action="saga-replay"]:focus').count(),
    1,
  );
  await pad(page, 0);
  await page.locator('[data-beat="1"][aria-pressed="true"]').waitFor();
  assert.equal(
    await page.locator('[data-action="saga-play"]:focus').count(),
    1,
  );
  await action(page, 'saga-story').press('Enter');
  await finale.waitFor();
  await action(page, 'saga-play').press('Enter');
  await tracks(page);
  await shot(page, 'quick-race');
  await action(page, 'switch-career').click();
  await firstPilot(page, 2);
  await action(page, 'race-tab').press('Enter');
  await tracks(page);
  await action(page, 'practice').press('Enter');
  await tracks(page);
  await action(page, 'time-trial').press('Enter');
  await tracks(page);
  await action(page, 'launch').press('Enter');
  assert.deepEqual(await session(page, 'jackpot'), {
    version: 1,
    enhancements: {},
    equipment: [],
  });
  await page.keyboard.press('Escape');
  await page.locator('#home').click();
  const cups = page.locator('.menu-top-tabs [data-action="cup-hub"]');
  await cups.press('Enter');
  assert.equal(await cups.getAttribute('aria-pressed'), 'true');
  assert.equal(
    await page.locator('.mode-picker, [data-action="records"]').count(),
    0,
  );
  await shot(page, 'cup-hub');
  await page.locator('.race-actions > .primary').press('Enter');
  await finish(page, 'nacre', 1);
  await action(page, 'cup-next').press('Enter');
  await finish(page, 'jackpot', 1);
  await action(page, 'cup-standings').press('Enter');
  await action(page, 'saga-back').press('Enter');
  const winner = await profile(page, 2);
  assert.deepEqual(winner.saga, ['demo-cup']);
  assert.deepEqual(winner.cups, ['demo']);
  assert.equal(winner.eventBests['demo-cup'], 1);
  assert.deepEqual(winner.claims, []);
  assert.equal(winner.points, 0);
  assert.deepEqual(await profile(page), saved);
  await page.locator('[data-beat="0"]:enabled').waitFor();
  await action(page, 'saga-trophies').press('Enter');
  await page.locator('.saga-cups .won').waitFor();
  assert.equal(await page.locator('.saga-cups article').count(), 1);
  await shot(page, 'trophy');
  await checkMenu(page);
  console.log(
    'PASS exhibition, non-winning Demo Cup finale, early Quick Race, stock trial and shared cup win',
  );
}

async function release(page) {
  const manifest = JSON.parse(
    await readFile(resolve(root, '.desktop/demo/release-manifest.json')),
  );
  assert.deepEqual([...manifest.levels].sort(), [
    'jackpot',
    'nacre',
    'orbital',
  ]);
  assert.deepEqual(manifest.ships, ['kestrel']);
  assert.ok(!manifest.modules.includes('src/progression/save-transfer.js'));
  const assets = (folder) =>
    manifest.files
      .filter((file) => file.path.includes(folder))
      .map((file) => file.path.split('/').pop())
      .sort();
  assert.deepEqual(
    assets('/menu/pilots/'),
    helmets.map((id) => id + '-kestrel.webp').sort(),
  );
  assert.deepEqual(
    assets('/rewards/icons-v2/'),
    [...upgrades, ...[...equipment, 'deflector'].map((id) => 'equipment-' + id)]
      .sort()
      .map((id) => id + '.png'),
  );
  await action(page, 'race-tab').press('Enter');
  await tracks(page);
  await garage(page);
  await page.reload();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.locator('[data-career-slot="1"]').click();
  await action(page, 'saga-play').waitFor();
  const saved = await profile(page);
  assert.equal(saved.pilotStyle, 'blaze');
  assert.deepEqual(saved.loadouts.kestrel, ['deflector', 'slipstream']);
  if (process.env.VN_EVIDENCE)
    await page.screenshot({ path: process.env.VN_EVIDENCE });
  await action(page, 'saga-play').click();
  await page.locator('#hud:not(.hidden) #lap').waitFor();
  assert.equal(await page.locator('#lap').innerText(), '1 / 1');
  await page.locator('.action-banner').waitFor();
  await shot(page, 'compiled-tutorial');
  assert.equal(
    await page.evaluate(() => !!window.__VN || !!window.__VN_FRONTEND),
    false,
  );
  console.log(
    'PASS compiled demo assets, loadout persistence, live tutorial and disabled dev tools',
  );
}

// Run only once desktop implementation and iteration are complete.
async function responsive(origin, localStorage, complete) {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const page = await browser.newPage({
      viewport,
      hasTouch: true,
      storageState: { origins: [{ origin, localStorage }], cookies: [] },
    });
    async function fits(selector) {
      const control = page.locator(selector);
      await control.scrollIntoViewIfNeeded();
      const bounds = await control.boundingBox();
      assert.ok(
        bounds.x >= -1 && bounds.x + bounds.width <= viewport.width + 1,
        selector,
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
    try {
      await open(page, true);
      await page.goto(origin);
      await page.getByRole('button', { name: 'Start', exact: true }).tap();
      // The card centre can be occupied by rename/delete on narrow screens.
      await page
        .locator('[data-career-slot="1"]')
        .tap({ position: { x: 20, y: 22 } });
      await fits('[data-action="saga-play"]');
      const logo = await page.locator('.menu-wordmark').boundingBox();
      const fullscreen = await page
        .locator('.desktop-window-controls')
        .boundingBox();
      assert.ok(
        logo.x + logo.width <= fullscreen.x,
        'window controls clear the wordmark',
      );
      if (complete) {
        await checkFinale(page);
        await fits('[data-action="saga-replay"]');
        await shot(page, 'finale-' + viewport.width);
        await action(page, 'saga-replay').tap();
        await page.locator('[data-beat="1"][aria-pressed="true"]').waitFor();
        await fits('[data-beat="0"]');
        await page.locator('[data-beat="0"]').tap();
        await page.locator('[data-beat="0"][aria-pressed="true"]').waitFor();
      }
      await fits('[data-action="saga-play"]');
      await shot(page, 'exhibition-' + viewport.width);
      await action(page, 'garage-tab').tap();
      await fits('button[data-section="equipment"]');
      await page.locator('button[data-section="equipment"]').tap();
      await fits('[data-equip="deflector"]');
      await shot(page, 'garage-' + viewport.width);
      await checkMenu(page);
    } catch (error) {
      await shot(page, 'error-' + viewport.width).catch(() => {});
      throw error;
    } finally {
      await page.context().close();
    }
  }
  console.log('PASS compiled demo campaign and garage in both touch layouts');
}

async function verify(compiled, campaignEntries) {
  const server = compiled
    ? await preview({
        configFile: false,
        root,
        build: { outDir: '.desktop/demo/dist' },
        preview: { host: '127.0.0.1', port: 0 },
      })
    : await createServer({
        ...config,
        configFile: false,
        root,
        cacheDir: 'node_modules/.vite-demo-campaign-verify',
        define: { 'import.meta.env.VN_EDITION': '"demo"' },
        server: {
          ...config.server,
          host: '127.0.0.1',
          port: 0,
          strictPort: false,
          hmr: false,
          ws: false,
          watch: null,
        },
      });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  try {
    if (!compiled) await server.listen();
    await open(page, compiled);
    const query = compiled ? '?intro=0&dev=2' : '?intro=1&music=0';
    await page.goto(
      'http://127.0.0.1:' + server.httpServer.address().port + '/' + query,
    );
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await page.locator('[data-career-slot="1"]').waitFor();
    await shot(page, 'careers');
    const initial = await fullSaves(page);
    assert.ok(initial[CAREER_SLOTS_KEY]);
    assert.equal(await page.locator('.entry-profile-empty').count(), 3);
    await firstPilot(page, 1);
    if (compiled) await release(page);
    else await campaign(page);
    const origin = new URL(page.url()).origin;
    const { origins } = await page.context().storageState();
    const entries = origins.find((site) => site.origin === origin).localStorage;
    assert.deepEqual(
      await fullSaves(page),
      initial,
      'the full career is untouched',
    );
    // Reopen the completed demo careers on the preview origin in fresh touch contexts.
    if (compiled && !flags.has('--desktop-only')) {
      await page.reload();
      await responsive(origin, campaignEntries ?? entries, !!campaignEntries);
    }
    assert.deepEqual(errors, []);
    return entries;
  } catch (error) {
    await shot(page, 'error').catch(() => {});
    console.error(
      'Browser state:',
      (
        await page
          .locator('body')
          .innerText()
          .catch(() => '')
      ).slice(0, 750),
      errors,
    );
    throw error;
  } finally {
    await page.context().close();
    if (compiled) await new Promise((done) => server.httpServer.close(done));
    else await server.close();
  }
}

try {
  const campaignEntries = !flags.has('--compiled-only')
    ? await verify(false)
    : null;
  if (!flags.has('--source-only')) await verify(true, campaignEntries);
} finally {
  await browser.close();
}
