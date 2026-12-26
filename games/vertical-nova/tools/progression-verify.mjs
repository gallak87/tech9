import { CAREER_VERSION } from '../src/progression/profile.js';
import {
  createVerificationProfile,
  earnFleet,
  seedTrophies,
} from './verification-career.mjs';
import {
  createCareerSlots,
  createMemoryStorage,
  CAREER_SLOTS_KEY,
} from '../src/progression/careers.js';
import { DEVICE_PREVIEWS } from '../src/ships/pickup-preview-sequence.js';
import assert from 'node:assert/strict';
import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
const base = process.env.VN_URL;
if (!base) throw new Error('Set VN_URL to a running browser build.');
const responsive = process.argv.includes('--responsive');
const careerStorage = createMemoryStorage();
const careers = createCareerSlots({
  storage: () => careerStorage,
  now: () => 1,
});
careers.create(1);
createVerificationProfile(careers.storageFor(1));
const careerSeed = Array.from({ length: careerStorage.length }, (_, index) => {
  const key = careerStorage.key(index);
  return [key, careerStorage.getItem(key)];
});
const browser = await launchVerificationBrowser();
async function check(name, fn) {
  if (responsive !== name.startsWith('responsive ')) return;
  if (process.env.VN_CHECK && !new RegExp(process.env.VN_CHECK).test(name))
    return;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    hasTouch: responsive,
  });
  try {
    await context.routeWebSocket('**/*', () => {});
    await context.addInitScript(
      ({ careerSeed, registryKey }) => {
        if (localStorage.getItem(registryKey) === null)
          for (const [key, value] of careerSeed)
            localStorage.setItem(key, value);
        localStorage.setItem(
          'vertical-nova.settings',
          JSON.stringify({ quality: 'low', volume: 0, reducedMotion: true }),
        );
        window.testPad = {
          id: 'Xbox verification',
          index: 0,
          mapping: 'standard',
          connected: true,
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, () => ({
            value: 0,
            pressed: false,
          })),
        };
        Object.defineProperty(navigator, 'getGamepads', {
          value: () => [window.testPad],
        });
      },
      { careerSeed, registryKey: CAREER_SLOTS_KEY },
    );
    const page = await context.newPage(),
      errors = [];
    collectPageErrors(page, errors);
    await fn(page);
    assert.deepEqual(errors, [], 'no browser exceptions');
    console.log(`PASS ${name}`);
  } finally {
    await context.close();
  }
}
const open = async (page, query) => {
  const target = new URL(`?${query}`, base);
  target.searchParams.set('intro', '0');
  target.searchParams.set('tab', 'race');
  await page.goto(target.href);
  await page.waitForFunction(() => window.__VN_FRONTEND);
};
const action = (page, name) =>
  page.locator(`[data-action="${name}"]`).first().click();
const state = (page) => page.evaluate(() => window.__VN_FRONTEND.getState());
async function launch(page) {
  await action(page, 'launch');
  await page.waitForFunction(
    () =>
      window.__VN?.ready && window.__VN_FRONTEND.getState().screen === 'race',
    null,
    { timeout: 90000 },
  );
}
async function checkEquipmentCards(page, names) {
  const labels = page.locator('.equipment-hud-copy strong');
  await labels.first().waitFor({ state: 'visible' });
  assert.deepEqual(await labels.allTextContents(), names);
  assert.ok(
    await labels.evaluateAll((elements) =>
      elements.every((label) => {
        const rect = label.getBoundingClientRect();
        const card = label
          .closest('.equipment-hud-slot')
          .getBoundingClientRect();
        return (
          rect.width > 0 && rect.left >= card.left && rect.right <= card.right
        );
      }),
    ),
    'each equipment name fits inside its card',
  );
}
async function key(page, code) {
  await page.keyboard.down(code);
  await page.waitForTimeout(100);
  await page.keyboard.up(code);
}
async function pad(page, index) {
  for (const pressed of [true, false]) {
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
}

function fleetUpgrades(full = false, prepare) {
  const storage = createMemoryStorage();
  const slots = createCareerSlots({ storage: () => storage, now: () => 1 });
  slots.create(1);
  const profile = createVerificationProfile(slots.storageFor(1));
  earnFleet(profile, full ? undefined : 'bastion');
  for (let index = 0; index < (full ? 24 : 2); index++)
    profile.recordRace({ id: `fleet-upgrade-${index}`, position: 1 });
  for (const cup of full
    ? ['founders', 'frontier', 'horizon', 'apex']
    : ['founders'])
    profile.recordCup(cup);
  seedTrophies(slots.storageFor(1), profile.snapshot().state);
  if (full) {
    profile.acknowledgeChampionship();
    profile.recordTrial('orbital', true);
    profile.recordTrial('nacre', true);
    profile.chooseExotic('kestrel');
  }
  prepare?.(profile);
  const entries = Array.from({ length: storage.length }, (_, index) => {
    const name = storage.key(index);
    return [name, storage.getItem(name)];
  });
  return { entries, state: profile.snapshot().state };
}

function writeFleet(values) {
  for (const [name, value] of values) localStorage.setItem(name, value);
}

async function seedFleetUpgrades(page, full = false) {
  const fixture = fleetUpgrades(full);
  await page.addInitScript(writeFleet, fixture.entries);
  return fixture.state;
}

const fleetUpgradeIds = (page) =>
  page
    .locator('.garage-performance:not([inert]) [data-fleet-upgrade]:visible')
    .evaluateAll((items) => items.map((item) => item.dataset.fleetUpgrade));

const openEquipment = (page) =>
  page.locator('button[data-section="equipment"]').click();

// The selected hull and fleet upgrades both lead down to the active section.
async function reachFirstSlot(page, controller = false) {
  const press = (code, index) =>
    controller ? pad(page, index) : key(page, code);
  await press('ArrowDown', 13);
  assert.equal(
    await page
      .locator('button[data-section="equipment"][aria-pressed="true"]:focus')
      .count(),
    1,
  );
  await press('ArrowDown', 13);
  assert.equal(
    await page
      .locator('.garage-pane .garage-slot [data-slot="0"]:focus')
      .count(),
    1,
  );
}

try {
  await check(
    'fleet upgrades show shared earned tiers with keyboard and controller details',
    async (page) => {
      await open(page, '');
      await action(page, 'garage-tab');
      assert.deepEqual(await fleetUpgradeIds(page), [
        'speed-1',
        'acceleration-1',
        'handling-1',
        'braking-1',
        'boost-1',
        'toughness-1',
      ]);
      assert.equal(
        await page.locator('[data-fleet-state="locked"]').count(),
        6,
      );
      assert.deepEqual(
        await page.locator('[data-fleet-upgrade]').allTextContents(),
        Array(6).fill(''),
        'unearned stat categories have no earned tier numeral',
      );
      const detail = page.locator(
        '.garage-upgrades .reward-tooltip:not([hidden])',
      );
      const freshProfile = (await state(page)).career.state;
      await page.locator('[data-fleet-upgrade="speed-1"]').hover();
      assert.match(await detail.innerText(), /Top speed I/);
      assert.match(await detail.innerText(), /Finish your first race/i);
      await page.mouse.move(10, 10);
      assert.equal(await detail.count(), 0);
      assert.deepEqual((await state(page)).career.state, freshProfile);

      const profile = await seedFleetUpgrades(page);
      await open(page, '');
      await action(page, 'garage-tab');
      await page.waitForFunction(
        () =>
          document.querySelector('.ship-preview')?.dataset.state === 'ready',
      );
      const expected = [
        'speed-2',
        'acceleration-1',
        'handling-1',
        'braking-1',
        'boost-1',
        'toughness-1',
      ];
      const performance = page.locator('.garage-performance');
      const railHidden = () =>
        performance.evaluate(
          (panel) =>
            panel.inert && !panel.checkVisibility({ opacityProperty: true }),
        );
      assert.deepEqual(
        await page
          .locator('.garage-sections button')
          .evaluateAll((tabs) => tabs.map((tab) => tab.dataset.section)),
        ['equipment', 'tuning', 'appearance', 'statistics'],
      );
      for (const section of ['equipment', 'tuning', 'statistics']) {
        if (section !== 'equipment')
          await page.locator(`button[data-section="${section}"]`).click();
        assert.equal(
          await page
            .locator('.garage-sections [aria-pressed="true"]')
            .getAttribute('data-section'),
          section,
        );
        assert.deepEqual(await fleetUpgradeIds(page), expected);
        const rows = performance.locator(
          '.performance-stat[data-stat]:visible',
        );
        assert.equal(await rows.count(), 10);
        assert.ok(
          await rows.evaluateAll((elements) =>
            elements.every((row) => {
              const total = row.querySelector('.stat-total')?.textContent;
              const meter = row.querySelector('[role="meter"]');
              return (
                !!total &&
                Number.isFinite(Number(total)) &&
                total === meter?.getAttribute('aria-valuenow')
              );
            }),
          ),
          'each displayed total matches its accessible meter value',
        );
      }
      await page.locator('button[data-section="appearance"]').click();
      assert.equal(await performance.count(), 0);
      assert.ok(await page.locator('.garage-liveries').isVisible());
      await action(page, 'pilots');
      assert.ok(await railHidden());
      assert.equal(await page.locator('.garage-liveries').count(), 0);
      await action(page, 'pilots-back');
      assert.ok(await page.locator('.garage-liveries').isVisible());
      await openEquipment(page);
      await action(page, 'pilots');
      assert.ok(await railHidden());
      await action(page, 'pilots-back');
      assert.deepEqual(await fleetUpgradeIds(page), expected);
      assert.deepEqual(
        await page
          .locator('[data-fleet-state="unlocked"]')
          .evaluateAll((items) =>
            items.map((item) => item.dataset.fleetUpgrade),
          ),
        ['speed-2', 'acceleration-1', 'boost-1'],
      );
      assert.equal(
        await page.locator('[data-fleet-state="locked"]').count(),
        3,
      );
      assert.deepEqual(
        await page.locator('[data-fleet-state="locked"]').allTextContents(),
        ['', '', ''],
      );
      assert.match(
        await page.locator('.garage-upgrades').innerText(),
        /All ships/,
      );
      assert.match(
        await page.locator('.garage-legend').innerText(),
        /Fleet upgrades/,
      );
      assert.equal(await page.locator('.stat-notch').count(), 4);
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.garage-upgrade img')].every(
          (image) => image.complete && image.naturalWidth === 128,
        ),
      );
      const speed = page.locator('[data-fleet-upgrade="speed-2"]');
      assert.match(await speed.getAttribute('aria-label'), /Top speed II/i);
      assert.match(await speed.getAttribute('aria-label'), /unlocked/i);
      await speed.hover();
      assert.match(await detail.innerText(), /Top speed II/);
      assert.match(await detail.innerText(), /\+10%/);
      assert.match(await detail.innerText(), /every ship|all ships|fleet/i);
      await page.mouse.move(10, 10);
      assert.equal(await detail.count(), 0);

      for (const controller of [false, true]) {
        await page.locator('.garage-fleet [aria-pressed="true"]').focus();
        if (controller) await pad(page, 13);
        else await key(page, 'ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.section),
          'equipment',
        );
        if (controller) await pad(page, 14);
        else await key(page, 'ArrowLeft');
        assert.equal(
          await page.evaluate(
            () => document.activeElement.dataset.fleetUpgrade,
          ),
          'speed-2',
        );
        if (controller) await pad(page, 0);
        else await key(page, 'Enter');
        assert.equal(await detail.count(), 1);
        if (controller) await pad(page, 1);
        else await key(page, 'Escape');
        assert.equal(await detail.count(), 0);
        assert.equal(
          await page.locator('.dedicated-garage:visible').count(),
          1,
        );
        assert.equal(
          await page.evaluate(
            () => document.activeElement.dataset.fleetUpgrade,
          ),
          'speed-2',
        );
        if (controller) await pad(page, 15);
        else await key(page, 'ArrowRight');
        assert.equal(
          await page.evaluate(
            () => document.activeElement.dataset.fleetUpgrade,
          ),
          'acceleration-1',
        );
        if (controller) await pad(page, 15);
        else await key(page, 'ArrowRight');
        assert.equal(
          await page.evaluate(
            () => document.activeElement.dataset.fleetUpgrade,
          ),
          'handling-1',
        );
        assert.match(
          await page
            .locator('[data-fleet-upgrade="handling-1"]')
            .getAttribute('aria-label'),
          /\blocked\b/i,
        );
        if (controller) await pad(page, 0);
        else await key(page, 'Enter');
        assert.match(await detail.innerText(), /Handling I/);
        assert.match(await detail.innerText(), /Earn 20 race progress/i);
        if (controller) await pad(page, 1);
        else await key(page, 'Escape');
        assert.equal(await detail.count(), 0);
        assert.equal(
          await page.evaluate(
            () => document.activeElement.dataset.fleetUpgrade,
          ),
          'handling-1',
          'dismissing a locked upgrade keeps focus in its category',
        );
        await reachFirstSlot(page, controller);
        if (controller) await pad(page, 0);
        else await key(page, 'Enter');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.equip),
          'jump',
        );
      }

      await speed.focus();
      await key(page, 'End');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.fleetUpgrade),
        'toughness-1',
      );
      await key(page, 'ArrowRight');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.section),
        'equipment',
      );
      await key(page, 'ArrowLeft');
      await key(page, 'ArrowLeft');
      assert.equal(await page.locator('.ship-preview canvas:focus').count(), 1);
      await speed.focus();
      await key(page, 'End');
      await key(page, 'Home');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.fleetUpgrade),
        'speed-2',
      );
      await key(page, 'ArrowUp');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.ship),
        'shrike',
      );

      await page.locator('.garage-fleet [data-ship="bastion"]').click();
      assert.deepEqual(await fleetUpgradeIds(page), expected);
      assert.equal(await page.locator('.stat-notch').count(), 4);
      assert.deepEqual((await state(page)).career.state, profile);
      const editableEquipment = await page
        .locator('.garage-equipment-card:enabled')
        .count();
      assert.ok(editableEquipment > 0);

      await action(page, 'race-tab');
      await action(page, 'time-trial');
      await action(page, 'garage-tab');
      await page.waitForFunction(
        () =>
          document.querySelector('.ship-preview')?.dataset.state === 'ready',
      );
      assert.deepEqual(await fleetUpgradeIds(page), expected);
      assert.match(
        await page.locator('.garage-upgrades').innerText(),
        /All ships/,
      );
      assert.equal(await page.locator('.stat-notch').count(), 4);
      await speed.focus();
      assert.match(await speed.getAttribute('aria-label'), /unlocked/i);
      await reachFirstSlot(page);
      await key(page, 'Enter');
      assert.equal(
        await page.locator('.garage-equipment-card:enabled').count(),
        editableEquipment,
      );
      assert.equal(
        await page
          .locator('[data-equip="jump"]')
          .evaluate((button) => button === document.activeElement),
        true,
      );
      assert.deepEqual((await state(page)).career.state, profile);
    },
  );

  for (const [width, height] of [
    [390, 844],
    [320, 700],
    [844, 390],
  ])
    for (const full of [false, true])
      await check(
        `responsive fleet upgrades stay compact and touch accessible ${width}x${height} ${full ? 'complete' : 'partial'}`,
        async (page) => {
          await page.setViewportSize({ width, height });
          const profile = await seedFleetUpgrades(page, full);
          await open(page, '');
          await action(page, 'garage-tab');
          const expected = full
            ? [
                'speed-3',
                'acceleration-3',
                'handling-3',
                'braking-3',
                'boost-3',
                'toughness-3',
              ]
            : [
                'speed-2',
                'acceleration-1',
                'handling-1',
                'braking-1',
                'boost-1',
                'toughness-1',
              ];
          assert.deepEqual(await fleetUpgradeIds(page), expected);
          assert.equal(
            await page.locator('[data-fleet-state="locked"]').count(),
            full ? 0 : 3,
          );
          assert.equal(
            await page.locator('.stat-notch').count(),
            full ? 18 : 4,
          );
          assert.ok(
            await page
              .locator('.garage-upgrade-list')
              .evaluate((strip) => strip.scrollWidth <= strip.clientWidth + 1),
          );
          for (const id of [expected[0], expected.at(-1)]) {
            const chip = page.locator(`[data-fleet-upgrade="${id}"]`);
            await chip.tap();
            const tooltip = page.locator(
              '.garage-upgrades .reward-tooltip:not([hidden])',
            );
            assert.equal(await tooltip.count(), 1);
            if (!full && id === expected.at(-1)) {
              assert.match(await tooltip.innerText(), /Toughness I/);
              assert.match(await tooltip.innerText(), /Earn 20 race progress/i);
              assert.equal(await chip.innerText(), '');
            }
            const tooltipBox = await tooltip.boundingBox();
            assert.ok(
              await tooltip.evaluate((element) => {
                const box = element.getBoundingClientRect();
                return (
                  box.left >= 0 &&
                  box.right <= innerWidth &&
                  box.top >= 0 &&
                  box.bottom <= innerHeight
                );
              }),
              `${id} tooltip must fit ${width}x${height}: ${JSON.stringify(tooltipBox)}`,
            );
            await key(page, 'Escape');
            assert.equal(await tooltip.count(), 0);
            assert.equal(
              await page.locator('.dedicated-garage:visible').count(),
              1,
            );
          }
          await action(page, 'race-tab');
          await action(page, 'time-trial');
          await action(page, 'garage-tab');
          assert.deepEqual(await fleetUpgradeIds(page), expected);
          assert.match(
            await page.locator('.garage-upgrades').innerText(),
            /All ships/,
          );
          assert.equal(
            await page.locator('.stat-notch').count(),
            full ? 18 : 4,
          );
          assert.deepEqual((await state(page)).career.state, profile);
          assert.ok(
            await page
              .locator('#front-shell')
              .evaluate((shell) => shell.scrollWidth <= innerWidth),
          );
        },
      );

  await check(
    'developer inspector shortcut restores AI racers and sound/effect auditions in both modes',
    async (page) => {
      await page.addInitScript(() => {
        const settings = JSON.parse(
          localStorage.getItem('vertical-nova.settings'),
        );
        localStorage.setItem(
          'vertical-nova.settings',
          JSON.stringify({ ...settings, volume: 0.35 }),
        );
      });
      for (const query of ['', 'dev=0', 'dev=true']) {
        await open(page, query);
        assert.equal(await page.locator('[data-action="inspect"]').count(), 0);
      }
      for (const mode of ['1', '2']) {
        await open(page, `dev=${mode}`);
        assert.equal(
          await page
            .locator('.menu-extras [data-action="inspect"]')
            .innerText(),
          'Ship inspector',
        );
        await page.locator('[data-action="records"]').focus();
        if (mode === '1') await key(page, 'ArrowDown');
        else await pad(page, 13);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'inspect',
        );
        if (mode === '1') await key(page, 'Enter');
        else await pad(page, 0);
        await page.waitForFunction(() => window.__VN_INSPECTOR?.ready, null, {
          timeout: 90000,
        });
        assert.equal(await page.locator('#inspector-equipment').count(), 0);
        assert.equal(
          await page.locator('.inspection-pickups:visible').count(),
          1,
        );
        assert.equal(
          await page.locator('#inspection-pickup option').count(),
          DEVICE_PREVIEWS.length,
        );
        await page.locator('#inspection-fleet-tab').focus();
        await key(page, 'ArrowRight');
        await page.waitForFunction(
          () =>
            window.__VN_INSPECTOR.getSnapshot().inspection.tab === 'rivals' &&
            !window.__VN_INSPECTOR.getSnapshot().inspection.rivalLoading,
        );
        assert.equal(await page.locator('[data-rival]').count(), 9);
        await page.locator('[data-rival="rook"]').focus();
        await key(page, 'End');
        await page.waitForFunction(
          () =>
            window.__VN_INSPECTOR.getSnapshot().inspection.rivalId ===
              'gannet' &&
            !window.__VN_INSPECTOR.getSnapshot().inspection.rivalLoading,
        );
        await page.locator('#inspection-rivals-tab').focus();
        await pad(page, 14);
        assert.equal(
          await page.evaluate(
            () => window.__VN_INSPECTOR.getSnapshot().inspection.tab,
          ),
          'fleet',
        );
        await page.locator('input[data-engine]').check();
        await page.locator('[data-preview="boost"]').focus();
        await key(page, 'Enter');
        assert.equal(
          await page.evaluate(
            () => window.__VN_INSPECTOR.getSnapshot().inspection.preview.boost,
          ),
          true,
        );
        const status = page.locator('.inspection-pickups [role="status"]');
        for (const { id: kind } of DEVICE_PREVIEWS) {
          await page.locator('#inspection-pickup').selectOption(kind);
          if (kind === 'fire-contact') {
            await page.locator('[data-trigger]').focus();
            if (mode === '1') await key(page, 'Enter');
            else await pad(page, 0);
          } else await page.locator('[data-trigger]').click();
          // Landing previews label the current flight stage directly.
          await page.waitForFunction((kind) => {
            const demo =
              window.__VN_INSPECTOR?.getSnapshot().inspection.demonstration;
            const status = document.querySelector(
              '.inspection-pickups [role="status"]',
            )?.textContent;
            return (
              demo?.kind === kind &&
              status === demo.stage &&
              (!!demo.landing || /^(Playing|Demo)/.test(status))
            );
          }, kind);
          await page.waitForTimeout(
            kind === 'arc' || kind === 'repulsor' ? 1800 : 300,
          );
          const demonstration = await page.evaluate(
            () => window.__VN_INSPECTOR.getSnapshot().inspection.demonstration,
          );
          if (kind === 'thrusters')
            assert.ok(
              demonstration.position[0] < 0,
              'thrusters shift the hull sideways',
            );
          if (kind === 'jump')
            assert.ok(demonstration.position[1] > 2, `${kind} lifts the hull`);
          if (kind === 'slipstream')
            assert.ok(demonstration.target[2] < 27.5, 'the gap visibly closes');
          if (kind === 'injector') {
            await page.waitForFunction(
              () => document.querySelector('[data-reserve] meter').value === 70,
            );
            assert.equal(
              await page.locator('[data-reserve]:visible').count(),
              1,
            );
          }
          if (kind === 'fire-contact') {
            const thermal = demonstration.thermal;
            assert.equal(thermal.contact, 1);
            assert.equal(thermal.outlineVisible, true);
            assert.equal(thermal.smokeVisible, true);
            assert.equal(thermal.flameVisible, true);
            assert.equal(thermal.audio.loaded, true);
            assert.equal(thermal.audio.activeVoices, 1);
            const inspectionSettings = await page.evaluate(() =>
              JSON.parse(localStorage.getItem('vertical-nova.settings')),
            );
            for (const [quality, reducedMotion, expected] of [
              ['high', false, true],
              ['high', true, false],
              ['low', false, false],
            ]) {
              await page.evaluate(
                async ({ settings, quality, reducedMotion }) => {
                  window.__VN_INSPECTOR.configure({
                    ...settings,
                    quality,
                    reducedMotion,
                  });
                  await window.__VN_INSPECTOR.audition('fire-contact', {
                    time: 0.3,
                    paused: true,
                  });
                },
                { settings: inspectionSettings, quality, reducedMotion },
              );
              assert.equal(
                await page.evaluate(
                  () =>
                    window.__VN_INSPECTOR.getSnapshot().inspection.demonstration
                      .thermal.heatwaveEnabled,
                ),
                expected,
              );
            }
            await page.evaluate(
              (settings) => window.__VN_INSPECTOR.configure(settings),
              inspectionSettings,
            );
            await page.evaluate(() =>
              window.__VN_INSPECTOR.audition('fire-contact', {
                time: 4.3,
              }),
            );
            const burning = await page.evaluate(
              () =>
                window.__VN_INSPECTOR.getSnapshot().inspection.demonstration
                  .thermal,
            );
            assert.equal(burning.contact, 0);
            assert.equal(burning.outlineVisible, true);
            assert.equal(burning.audio.activeVoices, 1);
            await page.evaluate(() =>
              window.__VN_INSPECTOR.audition('fire-contact', {
                time: 4.3,
                paused: true,
              }),
            );
            const cooling = await page.evaluate(
              () =>
                window.__VN_INSPECTOR.getSnapshot().inspection.demonstration
                  .thermal,
            );
            assert.equal(cooling.contact, 0);
            assert.equal(cooling.outlineVisible, true);
            assert.equal(cooling.smokeVisible, true);
            assert.equal(cooling.audio.activeVoices, 0);
            await page.evaluate(() =>
              window.__VN_INSPECTOR.audition('fire-contact', {
                time: 9,
                paused: true,
              }),
            );
            const recovered = await page.evaluate(
              () =>
                window.__VN_INSPECTOR.getSnapshot().inspection.demonstration
                  .thermal,
            );
            assert.equal(recovered.envelope, 0);
            assert.equal(recovered.outlineVisible, false);
            assert.equal(recovered.smokeVisible, false);
            assert.equal(recovered.audio.activeVoices, 0);
          }
          await page.locator('[data-stop]').click();
          assert.equal(await status.innerText(), 'Ready');
          if (kind === 'fire-contact')
            assert.equal(
              await page.evaluate(
                () =>
                  window.__VN_INSPECTOR.getSnapshot().inspection.demonstration
                    .thermal.active,
              ),
              false,
            );
          assert.deepEqual(
            await page.evaluate(
              () =>
                window.__VN_INSPECTOR.getSnapshot().inspection.demonstration
                  .position,
            ),
            [0, 0, 0],
          );
        }
        await page.locator('#inspection-pickup').selectOption('arc');
        await page.locator('[data-shield]').check();
        await page.locator('[data-trigger]').focus();
        await key(page, 'Enter');
        await page.waitForFunction(() =>
          document
            .querySelector('.inspection-pickups [role="status"]')
            .textContent.includes('shielded'),
        );
        await page.locator('[data-stop]').focus();
        await pad(page, 0);
        assert.equal(await status.innerText(), 'Ready');
        await page.locator('#inspection-pickup').selectOption('lance');
        await page.locator('[data-trigger]').focus();
        await pad(page, 0);
        await page.waitForFunction(() =>
          document
            .querySelector('.inspection-pickups [role="status"]')
            .textContent.includes('shielded'),
        );
        await page.locator('[data-stop]').focus();
        await key(page, 'Enter');
        const sounds = page.locator('[data-sound-panel]');
        assert.equal(
          await page
            .locator('#inspection-auditions [data-sound-panel]')
            .count(),
          1,
        );
        assert.equal(
          await sounds.count(),
          1,
          'Sounds is available in both developer modes',
        );
        for (const cue of [
          'jump-activate',
          'jump-land',
          'injector-activate',
          'slipstream-activate',
          'deflector-activate',
          'deflector-block',
          'deflector-expire',
          'thrusters-activate',
          'lance-fire',
          'lance-hit',
          'fire-contact',
        ]) {
          await page.locator('#sound-picker').selectOption(cue);
          await page.locator('#sound-picker').focus();
          await key(page, 'Tab');
          if (mode === '1') await key(page, 'Enter');
          else await pad(page, 0);
          await page.waitForFunction(
            () =>
              document.querySelector('[data-sound-panel] [role="status"]')
                .textContent === 'Playing',
          );
        }
        await page.locator('#sound-picker').focus();
        const selectedSound = await page.locator('#sound-picker').inputValue();
        await pad(page, 14);
        assert.notEqual(
          await page.locator('#sound-picker').inputValue(),
          selectedSound,
        );
        assert.equal(
          await sounds.locator('[role="status"]').innerText(),
          'Ready',
        );
        await page.locator('input[data-engine]').uncheck();
        assert.equal(
          await page.evaluate(() => !!window.__VN),
          false,
          'the inspector never starts a race',
        );
        if (mode === '1') {
          await page.locator('#sound-picker').focus();
          await key(page, 'Escape');
        } else await pad(page, 1);
        assert.equal((await state(page)).screen, 'home');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'inspect',
        );
        assert.equal(await page.locator('#inspector-host').count(), 0);
        await page.locator('[data-action="garage-tab"]').focus();
        if (mode === '1') await key(page, 'Enter');
        else await pad(page, 0);
        assert.equal(
          await page.locator('.dedicated-garage:visible').count(),
          1,
        );
        await page.locator('[data-action="race-tab"]').focus();
        if (mode === '1') await key(page, 'Enter');
        else await pad(page, 0);
        assert.equal((await state(page)).screen, 'home');
      }
    },
  );
  await check(
    'mode and records navigation preserve the original menu frame',
    async (page) => {
      await open(page, 'dev=2');
      const bounds = () => page.locator('.mode-picker').boundingBox();
      const original = await bounds();
      const tabs = page.locator('.menu-top-tabs');
      const race = tabs.locator('[data-action="race-tab"]');
      const cups = tabs.locator('[data-action="cup-hub"]');
      await race.focus();
      await key(page, 'ArrowRight');
      assert.ok(await cups.evaluate((el) => document.activeElement === el));
      await key(page, 'Enter');
      assert.equal(await cups.getAttribute('aria-pressed'), 'true');
      assert.equal(
        await page.locator('.mode-picker, [data-action="records"]').count(),
        0,
      );
      assert.ok(await page.locator('[data-action="cup-start"]').isVisible());
      await cups.focus();
      await pad(page, 14);
      assert.ok(await race.evaluate((el) => document.activeElement === el));
      await pad(page, 0);
      assert.equal(await race.getAttribute('aria-pressed'), 'true');
      assert.deepEqual(await bounds(), original);
      for (const mode of ['time-trial', 'practice', 'quick-race', 'records']) {
        await action(page, mode);
        const current = await bounds();
        assert.deepEqual(
          current,
          original,
          `${mode} keeps mode navigation fixed`,
        );
        assert.ok(await page.locator('.menu-backdrop canvas:visible').count());
      }
    },
  );
  await check(
    'responsive loading and reward results keep actions reachable',
    async (page) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, 'dev=1&finish=1&place=4');
      await action(page, 'launch');
      await page.waitForSelector('.loading-rewards');
      assert.equal(
        await page.locator('.loading-rewards .reward-badge').count(),
        2,
      );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await page.waitForFunction(
        () => window.__VN_FRONTEND.getState().screen === 'results',
        null,
        { timeout: 90000 },
      );
      for (const [width, height] of [
        [390, 844],
        [844, 390],
        [320, 740],
      ]) {
        await page.setViewportSize({ width, height });
        const bounds = await page.evaluate(() => {
          const panel = document
            .querySelector('.result-panel')
            .getBoundingClientRect();
          const cards = [
            ...document.querySelectorAll(
              '.result-panel .reward-badge, .result-panel .earned-reward',
            ),
          ];
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            contained: cards.every((card) => {
              const b = card.getBoundingClientRect();
              return b.left >= panel.left && b.right <= panel.right;
            }),
          };
        });
        assert.equal(
          bounds.overflow,
          false,
          `${width}: results fit horizontally`,
        );
        assert.equal(
          bounds.contained,
          true,
          `${width}: reward cards remain inside results`,
        );
        await page.locator('[data-action="change"]').scrollIntoViewIfNeeded();
        const button = await page
          .locator('[data-action="change"]')
          .boundingBox();
        assert.ok(
          button.y >= 0 && button.y + button.height <= height,
          `${width}: race actions can be reached`,
        );
      }
      await action(page, 'change');
      assert.equal((await state(page)).career.state.points, 2);
    },
  );
  await check(
    'responsive reward badges fit the hero and keep navigation reachable',
    async (page) => {
      for (const [width, height] of [
        [390, 844],
        [844, 390],
        [320, 740],
      ]) {
        await page.setViewportSize({ width, height });
        for (const mode of ['quick-race', 'cup-hub', 'time-trial']) {
          await open(page, 'dev=1');
          await action(page, mode);
          await action(page, 'circuits');
          const geometry = await page.evaluate(() => {
            const hero = document.querySelector('.cup-art-hero, .detail-image');
            const image = hero.getBoundingClientRect();
            const badges = hero
              .querySelector('.reward-badges')
              .getBoundingClientRect();
            const title = hero.querySelector('h2').getBoundingClientRect();
            const cards = [...hero.querySelectorAll('.reward-badge')];
            return {
              contained:
                badges.left >= image.left &&
                badges.right <= image.right &&
                (badges.bottom < title.top - 6 ||
                  badges.top > title.bottom + 6) &&
                badges.top >= image.top &&
                badges.bottom <= image.bottom,
              overflow: document.documentElement.scrollWidth > innerWidth,
              textClipped: cards.some((c) => c.scrollWidth > c.clientWidth + 1),
            };
          });
          assert.equal(
            geometry.contained,
            true,
            `${width} ${mode}: badges remain inside the artwork without covering its title`,
          );
          assert.equal(geometry.overflow, false);
          assert.equal(geometry.textClipped, false);
          await key(page, 'Escape');
          assert.ok(
            await page.locator('[data-action="garage-tab"]').isVisible(),
          );
        }
      }
    },
  );
  await check(
    'compact reward icons expose details through keyboard and controller',
    async (page) => {
      await open(page, 'dev=1');
      assert.equal(
        await page.locator('.reward-tooltip:not([hidden])').count(),
        0,
      );
      const chips = page.locator('.detail-image .reward-chip');
      assert.ok(
        await chips.evaluateAll((items) =>
          items.every(
            (item) => item.clientHeight <= 40 && item.clientWidth < 190,
          ),
        ),
      );
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.reward-chip img')].every(
          (img) => img.complete && img.naturalWidth === 128,
        ),
      );
      for (const controller of [false, true]) {
        const up = () => (controller ? pad(page, 12) : key(page, 'ArrowUp'));
        const down = () =>
          controller ? pad(page, 13) : key(page, 'ArrowDown');
        const challenge = page.locator('[data-track-challenge="Easy"]:focus');
        await page.locator('[data-level="orbital"]').focus();
        await up();
        assert.ok(await challenge.isVisible());
        await up();
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.rewardInfo),
          'speed-1',
        );
        if (controller) await pad(page, 0);
        else await key(page, 'Enter');
        assert.match(
          await page.locator('.reward-tooltip:not([hidden])').innerText(),
          /Top speed I · \+5% total/,
        );
        const screen = (await state(page)).screen;
        if (controller) await pad(page, 1);
        else await key(page, 'Escape');
        assert.equal(
          await page.locator('.reward-tooltip:not([hidden])').count(),
          0,
        );
        assert.equal((await state(page)).screen, screen);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.rewardInfo),
          'speed-1',
        );
        if (controller) await pad(page, 15);
        else await key(page, 'ArrowRight');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.rewardInfo),
          'speed-2',
        );
        await down();
        assert.ok(await challenge.isVisible());
        await down();
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.level),
          'orbital',
        );
      }
      await chips.first().hover();
      assert.equal(
        await page.locator('.reward-tooltip:not([hidden])').count(),
        1,
      );
      await page.mouse.move(10, 10);
      assert.equal(
        await page.locator('.reward-tooltip:not([hidden])').count(),
        0,
      );
      await action(page, 'cup-hub');
      await page.evaluate(() => document.fonts.ready);
      const cupPreviewLayout = () =>
        page.locator('.cup-menu-panel').evaluate((panel) => {
          const hero = panel.querySelector('.cup-hero');
          const { x, y, width, height } = hero.getBoundingClientRect();
          return {
            width,
            height,
            anchors: Array.from(
              panel.querySelectorAll(
                '.cup-hero-trophy, .cup-hero .kicker, .cup-title, .cup-title + p, .cup-picker, .cup-route',
              ),
              (element) => {
                const bounds = element.getBoundingClientRect();
                return [bounds.x - x, bounds.y - y];
              },
            ),
          };
        });
      const foundersLayout = await cupPreviewLayout();
      for (const [id, name, label, icon] of [
        ['frontier', 'Frontier Cup', /Cup: Equipment/, 'equipment-thrusters'],
        ['horizon', 'Horizon Cup', /Fleet: Speed I/, 'speed-1'],
        ['apex', 'Apex Cup', /Weapon: Lance/, 'equipment-lance'],
      ]) {
        await page.locator(`[data-cup="${id}"]`).hover();
        assert.equal(
          await page.locator('.cup-hero .cup-title').textContent(),
          name,
        );
        assert.deepEqual(await cupPreviewLayout(), foundersLayout, name);
        assert.equal(
          await page
            .locator('.cup-hero .reward-chip')
            .first()
            .getAttribute('data-reward-info'),
          id === 'horizon' ? icon : `cup-${id}`,
        );
        assert.match(
          await page.locator('.cup-hero .reward-badges').innerText(),
          label,
        );
        assert.ok(
          (
            await page
              .locator('.cup-hero .reward-chip img')
              .first()
              .getAttribute('src')
          ).endsWith(`/${icon}.png`),
          `${id}: preview the matching reward icon`,
        );
        assert.equal((await state(page)).selectedCup, 'founders');
        assert.equal(
          await page
            .locator('[data-cup="founders"]')
            .getAttribute('aria-pressed'),
          'true',
        );
      }
      await page.mouse.move(10, 10);
      assert.equal(
        await page
          .locator('.cup-hero .reward-chip')
          .first()
          .getAttribute('data-reward-info'),
        'cup-founders',
      );
      for (const controller of [false, true]) {
        await page.locator('[data-cup="frontier"]').focus();
        if (controller) await pad(page, 12);
        else await key(page, 'ArrowUp');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.rewardInfo),
          'cup-frontier',
        );
        assert.equal((await state(page)).selectedCup, 'founders');
        if (controller) await pad(page, 13);
        else await key(page, 'ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.cup),
          'founders',
        );
        assert.equal(
          await page
            .locator('.cup-hero .reward-chip')
            .first()
            .getAttribute('data-reward-info'),
          'cup-founders',
        );
      }
      const art = await page.evaluate(async () => {
        const { REWARDS } = await import('/src/progression/catalog.js');
        const { rewardIcon } = await import('/src/progression/view.js');
        return Promise.all(
          REWARDS.map(async (reward) => {
            const box = document.createElement('div');
            box.innerHTML = rewardIcon(reward.id);
            const img = box.firstChild;
            try {
              await img.decode();
              return { id: reward.id, width: img.naturalWidth, src: img.src };
            } catch {
              return { id: reward.id, width: 0 };
            }
          }),
        );
      });
      assert.equal(art.length, 28);
      assert.equal(new Set(art.map((item) => item.src)).size, 28);
      assert.ok(
        art.every((item) => item.width === 128),
        JSON.stringify(art.filter((item) => item.width !== 128)),
      );
      await open(page, 'dev=2');
      await action(page, 'garage-tab');
      await page.waitForFunction(() =>
        [...document.querySelectorAll('.garage-equipment-card img')].every(
          (img) => img.complete && img.naturalWidth === 128,
        ),
      );
      assert.equal(await page.locator('.garage-equipment-card img').count(), 6);
      await action(page, 'race-tab');
      await action(page, 'cup-hub');
      for (const controller of [false, true]) {
        await page.locator('[data-cup="founders"]').focus();
        if (controller) await pad(page, 12);
        else await key(page, 'ArrowUp');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'cup-hub',
        );
      }
    },
  );
  await check(
    'reward hero badges follow mode and fourth-place finishes advance rewards',
    async (page) => {
      await open(page, 'dev=1&finish=1&place=4');
      assert.equal(
        await page.locator('.detail-image .reward-badge').count(),
        2,
      );
      assert.match(
        await page.locator('.detail-image .reward-badges').innerText(),
        /Fleet: Speed I/,
      );
      await page.locator('[data-action="cup-hub"]').focus();
      await key(page, 'Enter');
      assert.match(
        await page.locator('.cup-hero .reward-badges').innerText(),
        /Cup: Equipment/,
      );
      assert.ok(
        !/Bastion|Deflector/.test(
          await page.locator('.cup-hero .reward-badges').innerText(),
        ),
      );
      await action(page, 'race-tab');
      await page.locator('[data-action="time-trial"]').focus();
      await pad(page, 0);
      await page.locator('.detail-image .reward-chip').first().focus();
      assert.match(
        await page
          .locator('.detail-image .reward-tooltip:not([hidden])')
          .innerText(),
        /Boost duration II · \+12% total/,
      );
      await action(page, 'practice');
      assert.equal(
        await page.locator('.detail-image .reward-badges').count(),
        0,
      );
      await action(page, 'quick-race');
      await page.locator('[data-action="launch"]').focus();
      await pad(page, 0);
      await page.waitForFunction(
        () => window.__VN_FRONTEND.getState().screen === 'loading',
      );
      assert.match(
        await page.locator('.loading-rewards').textContent(),
        /Fleet:\s*Speed I/,
      );
      await page.waitForFunction(
        () => window.__VN_FRONTEND.getState().screen === 'results',
        null,
        { timeout: 90000 },
      );
      let career = (await state(page)).career.state;
      assert.equal(career.points, 2);
      assert.equal(career.wins, 0);
      assert.equal(career.finishes, 1);
      assert.deepEqual(career.claims, ['speed-1']);
      assert.match(
        await page.locator('.race-reward-progress').innerText(),
        /\+2 race progress/,
      );
      await page.evaluate(() => window.__VN.showResults());
      assert.equal((await state(page)).career.state.points, 2);
      for (let i = 2; i <= 4; i++) {
        await action(page, 'retry-race');
        await page.waitForFunction(
          (finishes) =>
            window.__VN_FRONTEND.getState().career.state.finishes === finishes,
          i,
          { timeout: 15000 },
        );
      }
      career = (await state(page)).career.state;
      assert.equal(career.points, 8);
      assert.ok(career.claims.includes('equipment-jump'));
      // Move the pointer off Retry before handing control to the gamepad.
      await page.mouse.move(10, 10);
      await page.waitForFunction(
        () =>
          window.__VN_FRONTEND.getState().screen === 'results' &&
          !window.__VN.rewardsPending,
      );
      await page.locator('[data-action="change"]').focus();
      await pad(page, 0);
      await page.locator('[data-action="garage-tab"]').focus();
      await key(page, 'Enter');
      assert.equal(await page.locator('[data-equip="jump"]').count(), 1);
      await page.locator('[data-equip="jump"]').focus();
      await pad(page, 0);
      assert.equal((await state(page)).career.state.loadouts.shrike[0], 'jump');
      await page.locator('[data-action="race-tab"]').focus();
      await key(page, 'Enter');
      assert.equal(
        await page.locator('.detail-image .reward-badge').count(),
        2,
      );
      assert.equal(
        await page.evaluate(() =>
          localStorage.getItem('vertical-nova.career.v1'),
        ),
        null,
      );
    },
  );
  await check(
    'Shatterline leaves sprint actions hidden until Continue driving',
    async (page) => {
      await open(page, 'dev=1&level=shatterline&finish=1');
      await action(page, 'quick-race');
      await launch(page);
      await page.locator('#race-finish').waitFor();
      assert.equal(
        await page.locator('#sprint-finish-actions').isVisible(),
        false,
      );
      await page.locator('.result-panel [data-action="change"]').waitFor();
      await action(page, 'continue');
      await page.locator('#sprint-home:focus').waitFor();
      await key(page, 'Enter');
      assert.equal((await state(page)).screen, 'home');
    },
  );
  await check(
    'early Continue reveals a queued win reward once',
    async (page) => {
      // Keep the mixer running inside muted Chrome. Open results at the flag so
      // the check doesn't depend on input fitting into the last 600 ms.
      await page.addInitScript(() => {
        localStorage.setItem(
          'vertical-nova.settings',
          JSON.stringify({ quality: 'low', volume: 0.35, reducedMotion: true }),
        );
      });
      await open(page, 'dev=1&finish=1&music=0');
      await launch(page);
      await page.locator('#race-finish').waitFor();
      await page.evaluate(() => window.__VN.showResults());
      const batch = page.locator('.race-reward-toasts');
      const earned = page.locator('.result-rewards .earned-rewards');
      assert.equal(await batch.getAttribute('aria-busy'), 'true');
      assert.equal(await batch.isVisible(), false);
      assert.equal(await earned.isVisible(), false);
      await page.locator('[data-action="continue"]').focus();
      await pad(page, 0);
      assert.equal(await earned.isVisible(), true, 'backdrop first');
      const card = earned.locator('.earned-reward');
      assert.equal(await card.isVisible(), false, 'hidden during the pickup');
      await card.waitFor({ state: 'visible' });
      assert.equal(await batch.getAttribute('aria-busy'), 'false');
      assert.equal(await card.count(), 1);
      assert.equal((await state(page)).screen, 'results');
      await pad(page, 0);
      assert.equal((await state(page)).screen, 'race');
      assert.equal(await batch.isVisible(), false);
      assert.equal((await state(page)).career.state.wins, 1);
    },
  );
  await check('quick win and retry rewards stay idempotent', async (page) => {
    await open(page, 'dev=1&finish=1');
    await launch(page);
    await page.keyboard.down('ArrowUp');
    await page
      .locator('.fleet-upgrade-toast[data-reward-id="speed-1"]:visible')
      .waitFor();
    assert.equal(
      (await state(page)).screen,
      'race',
      'the unlock appears before standings',
    );
    await page.waitForFunction(
      () => window.__VN_FRONTEND.getState().screen === 'results',
      null,
      { timeout: 15000 },
    );
    await page.keyboard.up('ArrowUp');
    assert.deepEqual((await state(page)).career.state.claims, ['speed-1']);
    await page.evaluate(() => window.__VN.showResults());
    assert.equal((await state(page)).career.state.wins, 1);
    await action(page, 'retry-race');
    await page.evaluate(() => window.__VN.devSetup({ distance: 20, speed: 0 }));
    await key(page, 'Escape');
    await page.locator('#home').click();
    assert.equal(
      await page.locator('[data-action="resume-session"]').count(),
      1,
      'an unfinished retry remains resumable after completed standings',
    );
    await action(page, 'resume-session');
    assert.equal(
      await page.evaluate(() => window.__VN.getSnapshot().mode),
      'paused',
    );
    await page.evaluate(() => window.__VN.devSetup({ finish: true }));
    await page.waitForFunction(
      () => window.__VN_FRONTEND.getState().career.state.wins === 2,
      null,
      { timeout: 15000 },
    );
    assert.deepEqual((await state(page)).career.state.claims, [
      'speed-1',
      'speed-2',
      'acceleration-1',
      'boost-1',
      'equipment-jump',
    ]);
    assert.equal(
      await page.evaluate(() =>
        localStorage.getItem('vertical-nova.career.v1'),
      ),
      null,
      'developer wins stay isolated',
    );
    await action(page, 'change');
    assert.equal((await state(page)).screen, 'home');
    assert.equal(
      await page.locator('[data-action="resume-session"]').count(),
      0,
      'Back to setup does not offer a completed Quick Race',
    );
  });
  await check(
    'final cup event awards equipment and a trophy while Bastion stays locked',
    async (page) => {
      await open(page, 'dev=1&cup=founders&event=final&finish=1');
      await action(page, 'cup-hub');
      await page.locator('.race-actions .primary').click();
      const trophy = page.locator(
        '.fleet-upgrade-toast[data-reward-id="trophy-founders"]:visible',
      );
      await trophy.waitFor({ timeout: 90000 });
      assert.match(await trophy.innerText(), /Founders Cup/i);
      assert.equal(
        (await state(page)).screen,
        'race',
        'the cup trophy appears before standings',
      );
      await key(page, 'Escape');
      await page.locator('#pause-results').click();
      await page.locator('.cup-waiting').waitFor();
      await trophy.waitFor();
      assert.equal(
        await page.locator('.cup-victory, .cup-result-actions').count(),
        0,
        'opening results during the toast keeps the provisional view',
      );
      await page.locator('.cup-victory').waitFor({ timeout: 90000 });
      const saved = (await state(page)).career.state;
      assert.ok(!saved.claims.includes('ship-bastion'));
      assert.ok(saved.claims.includes('equipment-deflector'));
      assert.equal(saved.cups.length, 1);
      assert.ok((await state(page)).cupCollection.cups.founders);
      assert.equal(await page.locator('.cup-victory').count(), 1);
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'cup-standings',
      );
      await pad(page, 0);
      assert.equal(await page.locator('.cup-victory').count(), 0);
      assert.ok(await page.locator('.earned-rewards').count());
      const rewards = page.locator('.result-rewards');
      const placement = await rewards.evaluate((node) => {
        const main = document
          .querySelector('.results-main')
          .getBoundingClientRect();
        const bounds = node.getBoundingClientRect();
        const cards = [
          ...node.querySelectorAll('.reward-badge, .earned-reward'),
        ];
        return {
          beside: bounds.left >= main.right,
          visible: cards.every((card) => {
            const r = card.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight;
          }),
          explanation:
            node.querySelector(
              '.race-reward-progress:not(.course-result-progress) > p',
            ) !== null,
        };
      });
      assert.equal(
        placement.beside && placement.visible,
        true,
        'cup rewards are visible at the upper-right',
      );
      assert.equal(placement.explanation, false);
      await page.locator('.cup-race-details > summary').click();
      await page.locator('#front-shell').evaluate((node) => {
        node.scrollTop = 300;
      });
      assert.equal(
        await rewards.evaluate((node) => {
          const r = node.getBoundingClientRect();
          return r.top >= 0 && r.bottom <= innerHeight;
        }),
        true,
        'cup rewards stay visible while scrolling the standings',
      );
      await page
        .locator('.cup-result-actions [data-action="race-tab"]')
        .focus();
      await pad(page, 0);
      assert.equal(
        (await state(page)).screen,
        'home',
        'controller returns from completed-cup standings to Quick Race',
      );
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'race-tab',
      );
      await page.locator('[data-action="garage-tab"]').focus();
      await pad(page, 0);
      await page.locator('[data-equip="deflector"]').focus();
      await pad(page, 0);
      assert.equal(
        (await state(page)).career.state.loadouts.shrike[0],
        'deflector',
      );
    },
  );
  await check(
    'stock Time Trial record grants a distinct-map milestone',
    async (page) => {
      await open(page, 'dev=1&ship=shrike&upgrades=1&finish=1');
      await action(page, 'time-trial');
      await launch(page);
      assert.equal(
        await page.evaluate(
          () => window.__VN.getSnapshot().vehicle.enhancements,
        ),
        undefined,
      );
      assert.equal(await page.locator('.equipment-hud:visible').count(), 0);
      await page
        .locator('.fleet-upgrade-toast[data-reward-id="boost-2"]:visible')
        .waitFor();
      assert.equal(
        (await state(page)).screen,
        'race',
        'the unlock appears on the qualifying lap',
      );
      await page.waitForFunction(
        () =>
          window.__VN_FRONTEND.getState().career.state.trialTracks.length === 1,
        null,
        { timeout: 15000 },
      );
      assert.ok((await state(page)).career.state.claims.includes('boost-2'));
      await key(page, 'Escape');
      await page.locator('#home').click();
      await action(page, 'circuits');
      await page.locator('[data-level="nacre"]').click();
      await launch(page);
      await page.waitForFunction(
        () =>
          window.__VN_FRONTEND.getState().career.state.trialTracks.length === 2,
        null,
        { timeout: 15000 },
      );
      assert.ok((await state(page)).career.state.claims.includes('boost-3'));
      await key(page, 'Escape');
      await page.locator('#home').click();
      await action(page, 'records');
      assert.equal(await page.locator('.records-list > li').count(), 2);
    },
  );
  await check(
    'finished sprint Time Trials leave setup without Resume and fresh trials remain resumable',
    async (page) => {
      await open(page, 'dev=1&level=nightweir&upgrades=1&finish=1');
      await action(page, 'time-trial');
      await launch(page);
      await page
        .locator('.fleet-upgrade-toast[data-reward-id="boost-2"]:visible')
        .waitFor();
      assert.equal(
        (await state(page)).screen,
        'race',
        'the sprint award is visible before results',
      );
      assert.equal(
        await page.locator('#sprint-finish-actions').isVisible(),
        false,
      );
      await page.waitForFunction(
        () => window.__VN_FRONTEND.getState().screen === 'results',
        null,
        { timeout: 15000 },
      );
      assert.ok(
        await page.evaluate(() => window.__VN.getSnapshot().timeTrial.result),
        'the sprint Time Trial actually finished',
      );
      await action(page, 'change');
      assert.equal((await state(page)).screen, 'home');
      assert.equal(
        await page.locator('[data-action="resume-session"]').count(),
        0,
        'Back to setup does not offer a completed sprint Time Trial',
      );
      await launch(page);
      await page.evaluate(() =>
        window.__VN.devSetup({ distance: 20, speed: 0 }),
      );
      assert.equal(
        await page.evaluate(() => window.__VN.getSnapshot().timeTrial.result),
        null,
        'a fresh Time Trial clears the previous terminal result',
      );
      await key(page, 'Escape');
      await page.locator('#home').click();
      assert.equal(
        await page.locator('[data-action="resume-session"]').count(),
        1,
      );
      await action(page, 'resume-session');
      assert.equal(
        await page.evaluate(() => window.__VN.getSnapshot().mode),
        'paused',
      );
    },
  );
  await check(
    'all six abilities use real controls and keep road devices active',
    async (page) => {
      await open(page, 'dev=2&ship=shrike&equipment=jump,injector');
      await launch(page);
      await page.evaluate(() =>
        window.__VN.devSetup({ distance: 20, speed: 80, energy: 20 }),
      );
      await key(page, 'q');
      assert.equal(
        await page.evaluate(() => window.__VN.getSnapshot().runtime.state.mode),
        'flight',
      );
      await pad(page, 3);
      assert.ok(
        await page.evaluate(
          () =>
            window.__VN.getSnapshot().runtime.state.equipment.slots[1]
              .remaining > 0,
        ),
      );
      await page.waitForFunction(
        () => window.__VN.getSnapshot().runtime.state.mode === 'magnetic',
        null,
        { timeout: 7000 },
      );
      assert.ok(
        await page.evaluate(() =>
          window.__VN
            .getSnapshot()
            .events.some(
              (e) =>
                e.type === 'jump-transfer' && e.payload.outcome === 'landed',
            ),
        ),
      );
      for (const [pair, names] of [
        ['slipstream,lance', ['Slipstream', 'Lance']],
        ['deflector,thrusters', ['Deflector', 'Thrusters']],
      ]) {
        await open(page, `dev=2&ship=shrike&equipment=${pair}`);
        await launch(page);
        await page.evaluate(() =>
          window.__VN.devSetup({ distance: 20, speed: 80, rivalAhead: true }),
        );
        await checkEquipmentCards(page, names);
        await page.waitForTimeout(150);
        await pad(page, 2);
        if (pair.includes('thrusters')) {
          // A full dodge clears the opening Vector gate. Use both charges
          // to step out and back onto the pickup line before crossing it.
          const burst = async (direction) => {
            await page.keyboard.down(direction);
            await page.keyboard.press('e');
            await page.keyboard.up(direction);
          };
          await burst('ArrowRight');
          await page.waitForFunction(
            () => window.__VN.getSnapshot().vehicle.lateral < -8,
          );
          await burst('ArrowLeft');
          await page.waitForFunction(() => {
            const { vehicle, runtime } = window.__VN.getSnapshot();
            return (
              runtime.state.equipment.slots[1].remaining > 0 &&
              Math.abs(vehicle.lateral) < 4
            );
          });
        } else await key(page, 'e');
        assert.ok(
          await page.evaluate(() =>
            window.__VN
              .getSnapshot()
              .runtime.state.equipment.slots.filter(Boolean)
              .every((slot) => (slot.secondRemaining ?? slot.remaining) > 0),
          ),
          pair,
        );
        await page.waitForFunction(
          () =>
            window.__VN
              .getSnapshot()
              .events.some((e) => e.type === 'pickup-activate'),
          null,
          { timeout: 6000 },
        );
      }
    },
  );
  await check(
    'Jump and Thrusters activate during an authored transfer',
    async (page) => {
      await open(
        page,
        'dev=2&ship=shrike&level=saffron&equipment=jump,thrusters',
      );
      await action(page, 'practice');
      await launch(page);
      await page.evaluate(() => {
        const jump = window.__VN
          .getTrack()
          .jumps.find((entry) => !entry.optional);
        window.__VN.devSetup({ distance: jump.takeoff - 15, speed: 140 });
      });
      await page.keyboard.down('ArrowUp');
      await page.waitForFunction(
        () => window.__VN.getSnapshot().runtime.state.mode === 'flight',
        null,
        { timeout: 10000 },
      );
      await key(page, 'q');
      await page.keyboard.down('ArrowRight');
      await key(page, 'e');
      await page.keyboard.up('ArrowRight');
      assert.ok(
        await page.evaluate(() =>
          window.__VN
            .getSnapshot()
            .runtime.state.equipment.slots.filter(Boolean)
            .every((slot) => (slot.secondRemaining ?? slot.remaining) > 0),
        ),
      );
      assert.ok(
        await page.evaluate(
          () =>
            window.__VN.getSnapshot().runtime.state.flight.equipmentGraceUntil >
            0,
        ),
      );
      await page.waitForTimeout(800);
      assert.equal(
        await page.evaluate(() => window.__VN.getSnapshot().runtime.state.mode),
        'flight',
      );
    },
  );
  await check(
    'Race/Garage tabs, inline equipment, keyboard/controller and save round trip',
    async (page) => {
      await open(page, 'dev=2&ship=kestrel');
      const before = await state(page);
      const tabs = await page.locator('.menu-top-tabs').boundingBox();
      await action(page, 'ship-step');
      assert.deepEqual(
        await page.locator('.menu-top-tabs').boundingBox(),
        tabs,
      );
      assert.equal(
        await page
          .locator('[data-action="garage-back"], [data-action="use-ship"]')
          .count(),
        0,
      );
      await page.waitForFunction(
        () =>
          document.querySelector('.ship-preview')?.dataset.state === 'ready',
      );
      assert.equal(await page.locator('.garage-fleet img').count(), 4);
      assert.equal(
        await page.locator('.garage-equipment-card:visible').count(),
        6,
      );
      assert.equal(await page.locator('dialog[open]').count(), 0);
      await key(page, 'ArrowLeft');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.ship),
        'needle',
      );
      assert.equal(
        (await state(page)).shipId,
        'kestrel',
        'browsing does not commit a hull',
      );
      assert.equal(
        (await state(page)).loadedId,
        before.loadedId,
        'browsing does not construct a level',
      );
      assert.equal((await state(page)).preview.selected, 'kestrel');
      await pad(page, 0);
      assert.equal((await state(page)).shipId, 'needle');
      assert.equal((await fleetUpgradeIds(page))[0], 'speed-3');
      // Enter the inventory without targeting a slot to check the capacity warning.
      await reachFirstSlot(page, true);
      assert.equal(await page.locator('.garage-equipment-card').count(), 6);
      await pad(page, 13);
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.equip),
        'jump',
      );
      await page.locator('[data-equip="lance"]').focus();
      await pad(page, 0);
      assert.deepEqual((await state(page)).career.state.loadouts.needle, [
        'jump',
        'injector',
        null,
        null,
      ]);
      assert.match(
        await page.locator('.garage-notice').innerText(),
        /2 equipped/,
      );
      await page.locator('[data-equip="injector"]').focus();
      await key(page, 'Enter');
      await page.locator('[data-equip="lance"]').focus();
      await pad(page, 0);
      assert.deepEqual((await state(page)).career.state.loadouts.needle, [
        'jump',
        'lance',
        null,
        null,
      ]);
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.equip),
        'lance',
      );
      await pad(page, 1);
      assert.equal((await state(page)).screen, 'home');
      assert.equal((await state(page)).shipId, 'needle');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'ship-step',
      );
      await key(page, 'Enter');
      await page.locator('button[data-ship="kestrel"]').focus();
      await page.locator('[data-action="race-tab"]').focus();
      await pad(page, 0);
      assert.equal((await state(page)).shipId, 'needle');
      await page.locator('[data-action="race-tab"]').focus();
      await key(page, 'ArrowRight');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'cup-hub',
      );
      await key(page, 'ArrowRight');
      await key(page, 'Enter');
      assert.equal((await state(page)).screen, 'setup');
      await pad(page, 14);
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'cup-hub',
      );
      await pad(page, 14);
      await pad(page, 0);
      assert.equal((await state(page)).screen, 'home');
      await action(page, 'career');
      await action(page, 'saga-collection');
      const download = page.waitForEvent('download');
      await page.locator('[data-export]').focus();
      await pad(page, 0);
      const stream = await (await download).createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const bytes = Buffer.concat(chunks),
        saved = JSON.parse(bytes);
      assert.equal(saved.profile.version, CAREER_VERSION);
      assert.deepEqual(saved.trophies.cups, before.cupCollection.cups);
      assert.ok('cup' in saved && Array.isArray(saved.trials));
      await page.locator('[data-save-file]').setInputFiles({
        name: 'save.json',
        mimeType: 'application/json',
        buffer: bytes,
      });
      await page.locator('[data-cancel]').waitFor({ state: 'visible' });
      assert.equal(
        await page.evaluate(() =>
          document.activeElement.hasAttribute('data-cancel'),
        ),
        true,
      );
      await pad(page, 15);
      assert.equal(
        await page.evaluate(() =>
          document.activeElement.hasAttribute('data-confirm-import'),
        ),
        true,
      );
      await pad(page, 0);
      assert.deepEqual((await state(page)).career.state.loadouts.needle, [
        'jump',
        'lance',
        null,
        null,
      ]);
      await key(page, 'Escape');
      await action(page, 'inspect');
      await page.waitForFunction(() => window.__VN_INSPECTOR?.ready, null, {
        timeout: 90000,
      });
      assert.equal(
        await page
          .locator('#inspection-panel .performance-stat:visible')
          .count(),
        6,
      );
      assert.equal(
        await page.locator('#inspection-panel .stat-notch:visible').count(),
        18,
      );
      await page.locator('#inspect-back').focus();
      await key(page, 'Enter');
      await action(page, 'garage-tab');
      assert.equal(await page.locator('.dedicated-garage:visible').count(), 1);
    },
  );
  await check(
    'Quad Core transfers, removes and reapplies with keyboard and controller',
    async (page) => {
      // Use earned ship claims for the save round trip. Developer loan ships
      // are invalid in a normal career without their matching campaign heats.
      const fixture = fleetUpgrades(true, (profile) => {
        profile.removeExotic();
        for (const ship of ['shrike', 'kestrel']) {
          profile.equip(ship, 0, 'jump');
          profile.equip(ship, 1, 'injector');
        }
      });
      await open(page, '');
      await page.evaluate(writeFleet, fixture.entries);
      await open(page, 'ship=shrike');
      await action(page, 'garage-tab');
      const expected = structuredClone(fixture.state);
      const matchesProfile = async () =>
        assert.deepEqual((await state(page)).career.state, expected);
      const focusedAction = () =>
        page.evaluate(() => document.activeElement.dataset.action);
      const core = page.locator('[data-action="toggle-exotic"]');
      const coreState = async (pressed) => {
        assert.equal(await core.count(), 1);
        assert.equal(await core.getAttribute('aria-pressed'), String(pressed));
        assert.match(
          await core.innerText(),
          pressed ? /Equipped on this ship/ : /Equip on this ship/,
        );
        assert.equal(await core.locator('.reward-icon').count(), 1);
        assert.equal(
          await page.locator('#garage-core-hint').innerText(),
          'Four equipment slots',
        );
        assert.equal(await page.locator('dialog[open]').count(), 0);
      };
      assert.equal(
        await core.evaluate((button) => {
          const panel = button.closest('.garage-pane');
          const inventory = panel?.querySelector('.garage-equipment-grid');
          return (
            !!inventory &&
            !!(
              inventory.compareDocumentPosition(button) &
              Node.DOCUMENT_POSITION_FOLLOWING
            ) &&
            button.getBoundingClientRect().top >=
              inventory.getBoundingClientRect().bottom
          );
        }),
        true,
        'the Quad Core toggle follows the inventory in Equipment',
      );
      for (const controller of [false, true]) {
        const activate = async (selector) => {
          await page.locator(selector).focus();
          if (controller) await pad(page, 0);
          else await key(page, 'Enter');
        };
        const fit = async (ship) => {
          await activate('[data-action="toggle-exotic"]');
          expected.exoticShip = ship;
          assert.equal(await focusedAction(), 'toggle-exotic');
          await coreState(true);
          await matchesProfile();
        };
        await activate('button[data-ship="shrike"]');
        await coreState(false);
        const move = async (up) => {
          if (controller) await pad(page, up ? 12 : 13);
          else await key(page, up ? 'ArrowUp' : 'ArrowDown');
        };
        await reachFirstSlot(page, controller);
        await move(false);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.equip),
          'jump',
        );
        await move(true);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.slot),
          '0',
        );
        await move(true);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.section),
          'equipment',
        );
        await page.locator('.garage-equipment-card:enabled').last().focus();
        await move(false);
        assert.equal(await focusedAction(), 'toggle-exotic');
        await matchesProfile();
        await fit('shrike');
        await page.locator('[data-slot="0"]').focus();
        await move(false);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.slot),
          '2',
        );
        await move(false);
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.equip),
          'jump',
        );
        assert.match(
          await core.getAttribute('title'),
          /Slots 3–4 will be unequipped/,
        );
        for (const id of ['deflector', 'lance'])
          await activate(`[data-equip="${id}"]`);
        expected.loadouts.shrike = ['jump', 'injector', 'deflector', 'lance'];
        await matchesProfile();
        await activate('[data-equip="thrusters"]');
        assert.match(
          await page.locator('.garage-notice').innerText(),
          /4 equipped/,
        );
        await matchesProfile();

        const activeTone = await core.evaluate((button) => {
          const style = getComputedStyle(button);
          return [
            style.color,
            style.backgroundColor,
            style.borderColor,
            style.opacity,
          ];
        });
        await page.locator('button[data-ship="kestrel"]').hover();
        await coreState(true);
        assert.equal((await state(page)).shipId, 'shrike');
        await matchesProfile();
        await page.mouse.move(10, 10);
        await activate('button[data-ship="kestrel"]');
        await coreState(false);
        assert.match(
          await core.getAttribute('title'),
          /Shrike.*slots 3–4 will be unequipped/,
        );
        assert.equal((await state(page)).shipId, 'kestrel');
        await matchesProfile();
        const inactiveTone = await core.evaluate((button) => {
          const style = getComputedStyle(button);
          return [
            style.color,
            style.backgroundColor,
            style.borderColor,
            style.opacity,
          ];
        });
        assert.notDeepEqual(
          activeTone,
          inactiveTone,
          'the fitted hull has a brighter toggle',
        );
        await page.locator('button[data-ship="shrike"]').hover();
        await coreState(false);
        await matchesProfile();
        await page.mouse.move(10, 10);
        assert.match(
          await page.locator('.garage-equipment-count').innerText(),
          /2 \/ 2 equipped/,
        );
        // Transfer gives the new owner capacity, without copying old extras.
        expected.loadouts.shrike[2] = expected.loadouts.shrike[3] = null;
        await fit('kestrel');
        assert.match(
          await page.locator('.garage-equipment-count').innerText(),
          /2 \/ 4 equipped/,
        );
        for (const id of ['deflector', 'lance'])
          await activate(`[data-equip="${id}"]`);
        expected.loadouts.kestrel = ['jump', 'injector', 'deflector', 'lance'];
        await matchesProfile();
        await activate('[data-action="toggle-exotic"]');
        expected.exoticShip = null;
        expected.loadouts.kestrel[2] = expected.loadouts.kestrel[3] = null;
        await coreState(false);
        assert.equal(await focusedAction(), 'toggle-exotic');
        assert.match(
          await page.locator('.garage-equipment-count').innerText(),
          /2 \/ 2 equipped/,
        );
        await matchesProfile();
        await fit('kestrel');
        assert.match(
          await page.locator('.garage-equipment-count').innerText(),
          /2 \/ 4 equipped/,
        );
        await activate('[data-action="toggle-exotic"]');
        expected.exoticShip = null;
        await coreState(false);
        await matchesProfile();
      }

      await core.focus();
      await key(page, 'Enter');
      expected.exoticShip = 'kestrel';
      for (const id of ['deflector', 'lance']) {
        await page.locator(`[data-equip="${id}"]`).focus();
        await key(page, 'Enter');
      }
      expected.loadouts.kestrel = ['jump', 'injector', 'deflector', 'lance'];
      await page.reload();
      await page.waitForFunction(() => window.__VN_FRONTEND);
      await matchesProfile();
      await action(page, 'career');
      await action(page, 'saga-collection');
      const download = page.waitForEvent('download');
      await page.locator('[data-export]').focus();
      await key(page, 'Enter');
      const stream = await (await download).createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      assert.deepEqual(JSON.parse(bytes).profile, expected);
      await action(page, 'garage-tab');
      await core.focus();
      await key(page, 'Enter');
      assert.equal((await state(page)).career.state.exoticShip, null);
      await action(page, 'career');
      await action(page, 'saga-collection');
      await page.locator('[data-save-file]').setInputFiles({
        name: 'quad-core-save.json',
        mimeType: 'application/json',
        buffer: bytes,
      });
      await page.locator('[data-cancel]').waitFor({ state: 'visible' });
      assert.equal(
        await page.evaluate(() =>
          document.activeElement.hasAttribute('data-cancel'),
        ),
        true,
      );
      await pad(page, 15);
      assert.equal(
        await page.evaluate(() =>
          document.activeElement.hasAttribute('data-confirm-import'),
        ),
        true,
      );
      await pad(page, 0);
      await matchesProfile();
      await page.reload();
      await page.waitForFunction(() => window.__VN_FRONTEND);
      await matchesProfile();
    },
  );
  await check(
    'four equipped abilities activate through both keyboard layouts and standard controller in a race',
    async (page) => {
      for (const [input, keys] of [
        ['primary keyboard', ['4', '1', 'e', 'q']],
        ['alternate keyboard', [';', 'l', 'k', 'j']],
        ['controller', null],
      ]) {
        await open(
          page,
          'dev=2&ship=kestrel&equipment=jump,injector,deflector,lance',
        );
        await launch(page);
        await page.evaluate(() =>
          window.__VN.devSetup({
            distance: 20,
            speed: 80,
            energy: 20,
            rivalAhead: true,
          }),
        );
        await checkEquipmentCards(page, [
          'Jump',
          'Injector',
          'Deflector',
          'Lance',
        ]);
        assert.equal(
          await page.locator('#legend').getByText('Equipment').count(),
          0,
        );
        if (keys) for (const code of keys) await key(page, code);
        else for (const button of [5, 1, 3, 2]) await pad(page, button);
        assert.deepEqual(
          await page.locator('.equipment-hud-slot kbd').allTextContents(),
          keys ? ['Q', 'E', '1', '4'] : ['X', 'Y', 'B', 'RB'],
        );
        assert.deepEqual(
          await page
            .locator('.equipment-hud-slot kbd')
            .evaluateAll((keys) => keys.map((key) => key.dataset.shape)),
          keys ? ['key', 'key', 'key', 'key'] : ['face', 'face', 'face', 'pad'],
        );
        assert.match(
          await page
            .locator('.equipment-hud-slot[data-state="cooldown"] em')
            .first()
            .innerText(),
          /s$/i,
        );
        assert.ok(
          await page.evaluate(() =>
            window.__VN
              .getSnapshot()
              .runtime.state.equipment.slots.filter(Boolean)
              .every((slot) => (slot.secondRemaining ?? slot.remaining) > 0),
          ),
          input,
        );
        assert.ok(
          await page.evaluate(() =>
            ['jump', 'injector', 'deflector', 'lance'].every((kind) =>
              window.__VN
                .getSnapshot()
                .events.some(
                  (event) =>
                    event.type === 'equipment-activate' &&
                    event.payload.kind === kind,
                ),
            ),
          ),
        );
        const equipment = page.locator('.equipment-hud');
        await equipment.waitFor({ state: 'visible' });
        const togglePause = () => (keys ? key(page, 'Escape') : pad(page, 9));
        await togglePause();
        await page.locator('#pause-panel').waitFor({ state: 'visible' });
        await equipment.waitFor({ state: 'hidden', timeout: 5000 });
        assert.equal(
          await page
            .locator('#resume')
            .evaluate((button) => button.matches(':focus')),
          true,
        );
        await page
          .locator('#pause-tunes')
          .click({ trial: true, timeout: 5000 });
        await togglePause();
        await page.locator('#pause-panel').waitFor({ state: 'hidden' });
        await equipment.waitFor({ state: 'visible' });
      }
    },
  );
  await check(
    'Time Trial setup keeps Garage editable and a between-event garage preserves the championship hull',
    async (page) => {
      await open(page, 'dev=2&ship=shrike');
      await action(page, 'time-trial');
      await action(page, 'ship-step');
      const stockProfile = (await state(page)).career.state;
      assert.equal(
        await page.locator('[data-action="toggle-exotic"]:disabled').count(),
        0,
      );
      assert.equal(
        await page.locator('[data-action="toggle-exotic"]:enabled').count(),
        1,
      );
      assert.ok(await page.locator('.stat-notch').count());
      assert.equal(
        await page.locator('.garage-equipment-card:enabled').count(),
        6,
      );
      assert.deepEqual((await state(page)).career.state, stockProfile);
      await key(page, 'Escape');
      await action(page, 'quick-race');
      await action(page, 'ship-step');
      assert.equal(
        await page.locator('.garage-equipment-card:enabled').count(),
        6,
      );
      await open(page, 'dev=2&ship=shrike&cup=founders&event=final');
      await action(page, 'cup-hub');
      await action(page, 'ship-step');
      const needle = page.locator('button[data-ship="needle"]');
      assert.ok(await needle.isDisabled());
      await needle.hover();
      await needle.evaluate((button) => button.click());
      assert.equal((await state(page)).shipId, 'shrike');
      assert.equal(
        await page
          .locator('.garage-fleet [aria-pressed="true"]')
          .getAttribute('data-ship'),
        'shrike',
      );
      assert.equal(
        await page.locator('.garage-equipment-card:enabled').count(),
        6,
      );
      assert.equal(
        await page.locator('[data-action="toggle-exotic"]:enabled').count(),
        1,
      );
      await page.locator('[data-equip="lance"]').click();
      await page.locator('[data-equip="thrusters"]').click();
      await action(page, 'cup-hub');
      assert.equal((await state(page)).shipId, 'shrike');
      await page.locator('.race-actions .primary').click();
      await page.waitForFunction(
        () =>
          window.__VN?.ready &&
          window.__VN_FRONTEND.getState().screen === 'race',
        null,
        { timeout: 90000 },
      );
      assert.deepEqual(
        await page.evaluate(() =>
          window.__VN
            .getSnapshot()
            .runtime.state.equipment.slots.map((slot) => slot?.id),
        ),
        ['jump', 'injector', 'deflector', 'thrusters'],
      );
    },
  );
  await check(
    'desktop picker stays composed at compact and large desktop sizes',
    async (page) => {
      for (const [width, height] of [
        [1280, 720],
        [1440, 1000],
      ]) {
        await page.setViewportSize({ width, height });
        await open(page, 'dev=2&ship=kestrel');
        await action(page, 'ship-step');
        await page.waitForFunction(
          () =>
            document.querySelector('.ship-preview')?.dataset.state === 'ready',
        );
        assert.equal(
          await page.evaluate(
            () =>
              document.querySelector('#front-shell').scrollWidth > innerWidth,
          ),
          false,
        );
        assert.equal(
          await page.evaluate(
            () =>
              getComputedStyle(
                document.querySelector('.garage-fleet'),
              ).gridTemplateColumns.split(' ').length,
          ),
          4,
        );
        assert.equal(
          await page.locator('.garage-fleet button small').count(),
          0,
        );
        assert.ok((await page.locator('.garage-role').textContent()).trim());
        for (const selector of [
          '.garage-fleet',
          '.garage-upgrade-list',
          '.garage-equipment-grid',
          '.garage-footer',
        ]) {
          assert.ok(
            await page
              .locator(selector)
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          );
        }
        await page.locator('[data-action="race-tab"]').focus();
        assert.ok(
          await page.locator('[data-action="race-tab"]').evaluate((el) => {
            const r = el.getBoundingClientRect();
            return r.top >= 0 && r.bottom <= innerHeight;
          }),
        );
      }
    },
  );
  await check(
    'undiscovered ships and equipment stay out of the garage and inspector',
    async (page) => {
      await open(page, '');
      await action(page, 'garage-tab');
      assert.deepEqual(
        await page
          .locator('.garage-fleet [data-ship]')
          .evaluateAll((items) => items.map((item) => item.dataset.ship)),
        ['shrike'],
      );
      assert.equal(await page.locator('.garage-equipment-card').count(), 0);
      assert.equal(
        await page.locator('.garage-equipment-empty:visible').count(),
        1,
      );
      assert.equal(
        await page
          .locator(
            '.garage-ship-status:visible, .garage-equipment-hint:visible, .garage-footer:visible',
          )
          .count(),
        0,
      );
      await page.locator('.garage-fleet [data-ship="shrike"]').focus();
      await key(page, 'ArrowUp');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'garage-tab',
      );
      await key(page, 'ArrowLeft');
      await key(page, 'ArrowLeft');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'race-tab',
      );
      await key(page, 'ArrowDown');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.ship),
        'shrike',
      );
      await pad(page, 12);
      await pad(page, 14);
      await pad(page, 14);
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'race-tab',
      );
      await pad(page, 0);
      assert.equal((await state(page)).screen, 'home');
      assert.equal(await page.locator('.menu-picker .picker-tabs').count(), 0);
      await page.locator('[data-level="orbital"]').focus();
      await key(page, 'ArrowUp');
      assert.ok(
        await page.locator('[data-track-challenge="Easy"]:focus').isVisible(),
      );
      await key(page, 'ArrowUp');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.rewardInfo),
        'speed-1',
      );
      await open(page, 'inspect=1');
      await page.waitForFunction(() => window.__VN_INSPECTOR?.ready, null, {
        timeout: 90000,
      });
      assert.deepEqual(
        await page
          .locator('#inspection-panel [data-ship]')
          .evaluateAll((items) => items.map((item) => item.dataset.ship)),
        ['shrike'],
      );
      await page.locator('#inspection-panel [data-ship="shrike"]').focus();
      await key(page, 'ArrowRight');
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.ship),
        'shrike',
      );
      assert.equal(await page.locator('#inspector-equipment').count(), 0);
      await page.locator('#inspect-back').focus();
      await pad(page, 0);
      assert.equal((await state(page)).screen, 'home');
      await page.locator('[data-action="garage-tab"]').focus();
      await pad(page, 0);
      assert.equal(await page.locator('.garage-fleet [data-ship]').count(), 1);
      await open(page, 'dev=1&ship=bastion&equipment=deflector');
      await action(page, 'garage-tab');
      assert.deepEqual(
        await page
          .locator('.garage-fleet [data-ship]')
          .evaluateAll((items) => items.map((item) => item.dataset.ship)),
        ['shrike', 'bastion'],
      );
      await page.locator('.garage-fleet [data-ship="bastion"]').focus();
      assert.equal((await fleetUpgradeIds(page))[0], 'speed-1');
      await reachFirstSlot(page, true);
      await pad(page, 0);
      assert.deepEqual(
        await page
          .locator('.garage-equipment-card')
          .evaluateAll((items) => items.map((item) => item.dataset.equip)),
        ['deflector'],
      );
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.equip),
        'deflector',
      );
      await pad(page, 0);
      assert.equal((await state(page)).career.state.loadouts.bastion[0], null);
      assert.equal(await page.locator('.garage-footer:visible').count(), 0);
      await key(page, 'Enter');
      assert.equal(
        (await state(page)).career.state.loadouts.bastion[0],
        'deflector',
      );
      assert.match(
        await page.locator('.garage-equipment-count').innerText(),
        /1 \/ 2 equipped/,
      );
    },
  );
  await check('retained races keep their original loadout', async (page) => {
    await open(page, 'dev=2&level=alpine');
    assert.equal((await state(page)).shipId, 'kestrel');
    assert.equal((await state(page)).career.state.exoticShip, 'kestrel');
    const restart = page.locator('[data-action="restart-loadout"]');
    const tune = page.locator('[data-tune="power"]');
    const reachRestart = async (down) => {
      await down();
      assert.equal(
        await page.evaluate(() => document.activeElement.dataset.action),
        'toggle-exotic',
      );
      await down();
      assert.ok(await restart.evaluate((el) => el === document.activeElement));
    };
    await launch(page);
    await page.evaluate(() =>
      window.__VN.devSetup({ distance: 20, speed: 60 }),
    );
    await key(page, 'Escape');
    await page.locator('#home').click();
    await action(page, 'garage-tab');
    assert.equal(await restart.count(), 0);
    assert.ok(
      await page.locator('#front-shell').evaluate((shell) => {
        const canvas = shell.querySelector('.menu-backdrop canvas');
        const cover = canvas.getBoundingClientRect();
        return (
          cover.top === 0 &&
          cover.width === innerWidth &&
          cover.bottom >= shell.getBoundingClientRect().top &&
          canvas.getContext('2d').getContextAttributes().alpha === false
        );
      }),
      'The opaque wave canvas covers the paused race behind the Garage header',
    );
    await page.locator('button[data-section="tuning"]').click();
    const speed = page.locator('.garage-performance [data-stat="speed"]');
    const total = speed.locator('.stat-total');
    const delta = speed.locator('.tune-value');
    const neutral = await total.textContent();
    await tune.press('ArrowRight');
    assert.ok(Number(await total.textContent()) > Number(neutral));
    assert.match(await delta.textContent(), /↑\s*\d/);
    assert.equal(
      await speed.locator('[role="meter"]').getAttribute('aria-valuenow'),
      await total.textContent(),
    );
    assert.ok(await restart.isVisible());
    await page.locator('[data-reset-tuning]').click();
    assert.equal(await total.textContent(), neutral);
    assert.equal(await delta.textContent(), '');
    assert.equal(await restart.count(), 0);
    await tune.press('ArrowLeft');
    await openEquipment(page);
    assert.ok(Number(await total.textContent()) < Number(neutral));
    assert.match(await delta.textContent(), /↓\s*\d/);
    await page.locator('[data-equip="lance"]').click();
    await page.locator('[data-equip="thrusters"]').click();
    await reachRestart(() => key(page, 'ArrowDown'));
    await action(page, 'race-tab');
    await action(page, 'resume-session');
    assert.equal(
      await page.evaluate(() => window.__VN.getSnapshot().vehicle.tuning),
      undefined,
    );
    assert.deepEqual(
      await page.evaluate(() =>
        window.__VN
          .getSnapshot()
          .runtime.state.equipment.slots.map((slot) => slot?.id),
      ),
      ['jump', 'injector', 'deflector', 'lance'],
    );
    assert.deepEqual((await state(page)).career.state.loadouts.kestrel, [
      'jump',
      'injector',
      'deflector',
      'thrusters',
    ]);
    await page.locator('#home').click();
    await action(page, 'garage-tab');
    await page.locator('[data-equip="thrusters"]').focus();
    await reachRestart(() => pad(page, 13));
    await pad(page, 0);
    await page.waitForFunction(
      () => window.__VN_FRONTEND.getState().screen === 'race',
    );
    assert.deepEqual(
      await page.evaluate(() => window.__VN.getSnapshot().vehicle.tuning),
      { power: -1 },
    );
    assert.deepEqual(
      await page.evaluate(() =>
        window.__VN
          .getSnapshot()
          .runtime.state.equipment.slots.map((slot) => slot?.id),
      ),
      ['jump', 'injector', 'deflector', 'thrusters'],
    );
    await page.evaluate(() =>
      window.__VN.devSetup({ distance: 25, speed: 60 }),
    );
    await key(page, 'Escape');
    await page.locator('#home').click();
    await action(page, 'garage-tab');
    assert.equal(await restart.count(), 0);
    await action(page, 'toggle-exotic');
    await page.locator('[data-equip="injector"]').focus();
    await key(page, 'ArrowDown');
    await key(page, 'ArrowDown');
    await reachRestart(() => key(page, 'ArrowDown'));
    await key(page, 'Enter');
    await page.waitForFunction(
      () => window.__VN_FRONTEND.getState().screen === 'race',
    );
    assert.deepEqual(
      await page.evaluate(() =>
        window.__VN
          .getSnapshot()
          .runtime.state.equipment.slots.map((slot) => slot?.id),
      ),
      ['jump', 'injector'],
    );
  });
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ]) {
    await check(
      `responsive Quad Core controls ${width}x${height}`,
      async (page) => {
        await page.setViewportSize({ width, height });
        await seedFleetUpgrades(page, true);
        await open(page, '');
        await action(page, 'garage-tab');
        await page.locator('button[data-ship="kestrel"]').tap();
        const core = page.locator('[data-action="toggle-exotic"]');
        const fitsScreen = async () => {
          assert.equal(
            await page.evaluate(
              () =>
                document.querySelector('#front-shell').scrollWidth <=
                innerWidth,
            ),
            true,
          );
          await core.scrollIntoViewIfNeeded();
          assert.equal(
            await core.evaluate((element) => {
              const r = element.getBoundingClientRect();
              return (
                r.left >= 0 &&
                r.right <= innerWidth &&
                r.top >= 0 &&
                r.bottom <= innerHeight
              );
            }),
            true,
          );
        };
        await fitsScreen();
        assert.equal(await core.getAttribute('aria-pressed'), 'true');
        await page.locator('button[data-ship="shrike"]').tap();
        await fitsScreen();
        assert.equal(await core.getAttribute('aria-pressed'), 'false');
        await core.tap();
        assert.equal(await page.locator('dialog[open]').count(), 0);
        assert.equal((await state(page)).career.state.exoticShip, 'shrike');
        assert.equal(await core.getAttribute('aria-pressed'), 'true');
        await fitsScreen();
        await core.tap();
        assert.equal((await state(page)).career.state.exoticShip, null);
        assert.equal(await core.getAttribute('aria-pressed'), 'false');
        await fitsScreen();
        await core.tap();
        assert.equal((await state(page)).career.state.exoticShip, 'shrike');
        assert.equal(await core.getAttribute('aria-pressed'), 'true');
        await fitsScreen();
      },
    );
    await check(
      `responsive garage and equipment HUD ${width}x${height}`,
      async (page) => {
        await page.setViewportSize({ width, height });
        await open(page, 'dev=2&ship=shrike');
        await action(page, 'ship-step');
        await page.locator('button[data-section="appearance"]').tap();
        await page.locator('[data-paint="channel"][data-value="panel"]').tap();
        await page.locator('[data-paint="color"][data-value="9"]').tap();
        await page.locator('[data-paint="channel"][data-value="wake"]').tap();
        await page.locator('[data-paint="color"][data-value="5"]').tap();
        await page.locator('[data-look="save"]').tap();
        await page.locator('[data-look="reset"]').tap();
        await page.locator('[data-look="load"]').tap();
        assert.equal(
          (await state(page)).career.state.appearances.shrike.panel,
          '#3156e4',
        );
        assert.equal(
          (await state(page)).career.state.appearances.shrike.wake,
          '#ffc234',
        );
        assert.ok(
          await page.evaluate(
            () =>
              document.querySelector('#front-shell').scrollWidth <= innerWidth,
          ),
        );
        await page.locator('button[data-section="equipment"]').tap();
        assert.equal(await page.locator('[data-equip]').count(), 6);
        const equipmentHeights = () =>
          page
            .locator('.garage-inventory, .garage-equipment')
            .evaluateAll((panels) =>
              panels.map((panel) => panel.getBoundingClientRect().height),
            );
        const heights = await equipmentHeights();
        assert.equal(heights.length, 2);
        for (const item of await page.locator('[data-equip]').all()) {
          await item.focus();
          assert.deepEqual(
            await equipmentHeights(),
            heights,
            'equipment descriptions keep a stable height as focus moves',
          );
        }
        await page.locator('[data-equip="lance"]').focus();
        assert.ok(
          await page.evaluate(() => {
            const r = document.activeElement.getBoundingClientRect();
            return (
              r.left >= 0 &&
              r.right <= innerWidth &&
              r.top >= 0 &&
              r.bottom <= innerHeight
            );
          }),
        );
        assert.equal(
          await page.evaluate(
            () =>
              document.querySelector('#front-shell').scrollWidth <= innerWidth,
          ),
          true,
        );
        await key(page, 'Escape');
        if (
          await page
            .locator('.picker-header [data-action="home"]:visible')
            .count()
        )
          await page
            .locator('.picker-header [data-action="home"]')
            .last()
            .click();
        await action(page, 'race-tab');
        await action(page, 'practice');
        await launch(page);
        await page.evaluate(() =>
          window.__VN.devSetup({ distance: 20, speed: 60 }),
        );
        const button = page.locator('[data-equipment-slot="0"]');
        await button.click();
        await page.waitForFunction(
          () =>
            window.__VN.getSnapshot().runtime.state.equipment.slots[0]
              .remaining > 0,
        );
        assert.ok(
          await page.evaluate(() => {
            const r = document
              .querySelector('.equipment-hud')
              .getBoundingClientRect();
            return (
              r.left >= 0 &&
              r.right <= innerWidth &&
              r.top >= 0 &&
              r.bottom <= innerHeight
            );
          }),
        );
      },
    );
  }
} finally {
  await browser.close();
}
