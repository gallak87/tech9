import assert from 'node:assert/strict';
import {
  collectPageErrors,
  launchVerificationBrowser,
} from './verification-browser.mjs';

const base = process.env.VN_URL;
if (!base) throw new Error('Set VN_URL to the selected dev server.');
const browser = await launchVerificationBrowser();
const frame = (page) =>
  page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
const focused = (page, selector) =>
  page.waitForFunction(
    (selector) => document.activeElement.matches(selector),
    selector,
  );
const opening = (page, query) =>
  page.goto(new URL(`/?${query}&music=0`, base).href);
const mode = (page, value) =>
  page.waitForFunction(
    (value) => window.__VN?.getSnapshot().mode === value,
    value,
    {
      timeout: 60000,
    },
  );
const pressPad = (page, index) =>
  page.evaluate(async (index) => {
    const pad = window.__devToolPad;
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(resolve));
    pad.buttons[index] = { pressed: true, value: 1 };
    await frame();
    await frame();
    pad.buttons[index] = { pressed: false, value: 0 };
    await frame();
  }, index);
const setStick = (page, index, value) =>
  page.evaluate(
    ({ index, value }) => {
      window.__devToolPad.axes[index] = value;
    },
    { index, value },
  );
const screen = (page, value) =>
  page.waitForFunction(
    (value) => window.__VN_FRONTEND?.getState().screen === value,
    value,
  );
const button = {
  accept: 0,
  back: 1,
  start: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
};

async function check(name, checkPage, { volume = 0 } = {}) {
  if (process.env.VN_CHECK && !new RegExp(process.env.VN_CHECK).test(name))
    return;
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
  });
  try {
    await context.routeWebSocket('**/*', () => {});
    await context.addInitScript((volume) => {
      localStorage.setItem(
        'vector-nova.settings',
        JSON.stringify({
          quality: 'low',
          volume,
          reducedMotion: true,
        }),
      );
      window.__devToolPad = {
        id: 'Synthetic dev tool controller',
        index: 0,
        connected: true,
        mapping: 'standard',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({
          pressed: false,
          value: 0,
        })),
      };
      Object.defineProperty(navigator, 'getGamepads', {
        configurable: true,
        value: () => [window.__devToolPad],
      });
    }, volume);
    const page = await context.newPage();
    const errors = collectPageErrors(page);
    await checkPage(page);
    assert.deepEqual(errors, [], 'uncaught browser errors');
    console.log(`PASS ${name}`);
  } finally {
    await context.close();
  }
}

try {
  await check(
    'Ship Inspector, fleet, rivals, viewport and auditions',
    async (page) => {
      await opening(page, 'inspect=1&dev=2&ship=kestrel');
      await page.waitForFunction(
        () =>
          window.__VN_INSPECTOR?.ready &&
          document.body.dataset.screen === 'inspection',
        null,
        { timeout: 60000 },
      );
      await focused(page, '#inspect-back');
      await pressPad(page, button.down);
      await focused(page, '#inspector-host #world');
      // Controller right stick has vertical orbit, while A resets the viewport.
      const elevation = () =>
        window.__VN_INSPECTOR.getSnapshot().inspection.preview.elevation;
      const initial = await page.evaluate(elevation);
      await setStick(page, 3, -0.8);
      await page.waitForFunction(
        (initial) =>
          window.__VN_INSPECTOR.getSnapshot().inspection.preview.elevation >
          initial + 0.05,
        initial,
      );
      await setStick(page, 3, 0);
      await pressPad(page, button.accept);
      assert.equal(await page.evaluate(elevation), initial);
      await pressPad(page, button.down);
      await focused(page, '#inspector-host .wordmark');
      await page.keyboard.press('Tab');
      await focused(page, '#inspection-fleet-tab');
      await pressPad(page, button.down);
      await focused(page, '#inspection-fleet-picker [role="radio"]');
      await pressPad(page, button.down);
      await focused(page, '[data-preview="autoRotate"]');

      await page.locator('#inspection-fleet-tab').focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(
        () =>
          window.__VN_INSPECTOR.getSnapshot().inspection.tab === 'rivals' &&
          !window.__VN_INSPECTOR.getSnapshot().inspection.rivalLoading,
      );
      await page.locator('[data-rival][aria-checked="true"]').focus();
      const rival = await page.evaluate(
        () => document.activeElement.dataset.rival,
      );
      await pressPad(page, button.right);
      await page.waitForFunction((rival) => {
        const inspection = window.__VN_INSPECTOR.getSnapshot().inspection;
        return inspection.rivalId !== rival && !inspection.rivalLoading;
      }, rival);
      await pressPad(page, button.down);
      await focused(page, '#inspect-back');
      await page.locator('#inspection-rivals-tab').focus();
      await pressPad(page, button.left);
      await focused(page, '#inspection-fleet-tab');

      await page.locator('[data-preview="autoRotate"]').focus();
      await page.keyboard.press('Space');
      assert.equal(
        await page
          .locator('[data-preview="autoRotate"]')
          .getAttribute('aria-pressed'),
        'true',
      );
      await pressPad(page, button.down);
      await focused(page, '[data-preview="boost"]');
      await pressPad(page, button.accept);
      assert.equal(
        await page
          .locator('[data-preview="boost"]')
          .getAttribute('aria-pressed'),
        'true',
      );
      await page.keyboard.press('Tab');
      await focused(page, '[data-preview="driving"]');

      await pressPad(page, button.down);
      await focused(page, '[data-preview="cockpit"]');
      await pressPad(page, button.accept);
      await page.waitForFunction(
        () => window.__VN_INSPECTOR.getSnapshot().inspection.preview.cockpit,
      );
      await focused(page, '[data-preview="cockpit"]');
      await page.keyboard.press('Space');
      await focused(page, '[data-preview="cockpit"]');
      assert.equal(
        await page.evaluate(
          () => window.__VN_INSPECTOR.getSnapshot().inspection.preview.cockpit,
        ),
        false,
      );

      await pressPad(page, button.down);
      await focused(page, '#inspection-pickup');
      const device = await page.locator('#inspection-pickup').inputValue();
      await pressPad(page, button.right);
      assert.notEqual(
        await page.locator('#inspection-pickup').inputValue(),
        device,
      );
      await pressPad(page, button.down);
      await focused(page, '.inspection-pickups [data-trigger]');
      await pressPad(page, button.accept);
      await page.waitForFunction(
        () =>
          window.__VN_INSPECTOR.getSnapshot().inspection.demonstration.kind !==
          null,
      );
      await pressPad(page, button.down);
      await focused(page, '.inspection-pickups [data-stop]');
      await page.keyboard.press('Enter');
      assert.equal(
        await page.evaluate(
          () =>
            window.__VN_INSPECTOR.getSnapshot().inspection.demonstration.kind,
        ),
        null,
      );

      const engine = page.locator('input[data-engine]');
      await engine.focus();
      const engineWasEnabled = await engine.isChecked();
      await pressPad(page, button.accept);
      assert.equal(await engine.isChecked(), !engineWasEnabled);
      await page.locator('#inspection-pickup').selectOption('arc');
      const shield = page.locator('[data-shield]:visible');
      await shield.focus();
      const enabled = await shield.isChecked();
      await page.keyboard.press('Space');
      assert.equal(await shield.isChecked(), !enabled);

      await page.locator('#inspection-fleet-upgrade').focus();
      const upgrade = await page
        .locator('#inspection-fleet-upgrade')
        .inputValue();
      await pressPad(page, button.right);
      assert.notEqual(
        await page.locator('#inspection-fleet-upgrade').inputValue(),
        upgrade,
      );
      await page.keyboard.press('Tab');
      await focused(page, '[data-replay-fleet-upgrade]');
      await pressPad(page, button.down);
      await focused(page, '.unlock-count input[value="1"]');
      await pressPad(page, button.right);
      await focused(page, '.unlock-count input[value="2"]');
      await pressPad(page, button.accept);
      await pressPad(page, button.up);
      await pressPad(page, button.up);
      await focused(page, '[data-replay-fleet-upgrade]');
      await pressPad(page, button.accept);
      await focused(page, '.reward-preview [data-replay]');
      const cards = page.locator('.reward-preview .earned-reward');
      await cards.first().waitFor();
      assert.equal(await cards.count(), 2);
      await pressPad(page, button.accept);
      assert.equal(await cards.first().isVisible(), false);
      await cards.first().waitFor();
      await pressPad(page, button.back);
      await focused(page, '[data-replay-fleet-upgrade]');
      await screen(page, 'inspection');

      const sounds = page.locator('#sound-picker');
      await sounds.focus();
      const sound = await sounds.inputValue();
      await pressPad(page, button.right);
      assert.notEqual(await sounds.inputValue(), sound);
      await page.keyboard.press('Tab');
      await focused(page, '[data-sound-panel] button');
      await pressPad(page, button.accept);
      await page.waitForFunction(
        () =>
          document.querySelector('[data-sound-panel] [role="status"]')
            ?.textContent !== 'Ready',
      );
      await pressPad(page, button.back);
      await screen(page, 'home');
      assert.equal(await page.locator('[data-sound-panel]').count(), 0);
    },
  );

  await check('dev=2 keeps Sounds inside Ship Inspector', async (page) => {
    await page.goto(new URL('/?dev=2&tab=race', base).href);
    await screen(page, 'home');
    const panel = page.locator('[data-sound-panel]');
    const dock = page.locator('#inspection-auditions [data-sound-panel]');
    const inspect = page.locator('[data-action="inspect"]');
    await inspect.waitFor();
    assert.equal(await panel.count(), 0);
    await inspect.click();
    await dock.waitFor({ state: 'visible' });
    assert.equal(await panel.count(), 1);
    const search = dock.getByRole('searchbox');
    await search.fill('engine-idle');
    await page.locator('#inspect-back').click();
    await screen(page, 'home');
    assert.equal(await panel.count(), 0);
    await inspect.click();
    await dock.waitFor({ state: 'visible' });
    assert.equal(await panel.count(), 1);
    assert.equal(await search.inputValue(), 'engine-idle');
  });

  await check(
    'searchable sound auditions retain selection in Ship Inspector',
    async (page) => {
      await opening(page, 'dev=1&tab=race');
      const panel = page.locator('[data-sound-panel]');
      const picker = panel.locator('#sound-picker');
      const search = panel.getByRole('searchbox');
      const group = panel.getByRole('combobox', { name: 'Sound group' });
      const status = panel.getByRole('status');
      await picker.waitFor();
      const total = await picker.locator('option').count();

      await panel.getByRole('button', { name: 'Browse' }).focus();
      await pressPad(page, button.accept);
      await focused(page, '#sound-filters input');
      await pressPad(page, button.down);
      await focused(page, '#sound-filters select');
      await pressPad(page, button.right);
      assert.notEqual(await group.inputValue(), '');
      assert.ok((await picker.locator('option').count()) < total);

      await group.selectOption('Propulsion');
      await search.fill('sHiP engine-');
      assert.equal(await picker.inputValue(), 'engine-cruise');
      await page.keyboard.press('ArrowDown');
      assert.equal(await picker.inputValue(), 'engine-idle');
      await page.keyboard.press('Enter');
      await status.filter({ hasText: 'Playing' }).waitFor();
      await picker.focus();
      await pressPad(page, button.accept);
      await status.filter({ hasText: 'Playing' }).waitFor();
      await pressPad(page, button.down);
      await focused(page, '[data-play-sound]');
      await pressPad(page, button.down);
      await focused(page, '[data-stop-sound]');
      await pressPad(page, button.accept);
      assert.equal(await status.innerText(), 'Ready');
      await page.keyboard.press('Escape');
      await focused(page, '[data-browse-sounds]');

      await page.locator('[data-action="inspect"]').click();
      await page.waitForFunction(() => window.__VN_INSPECTOR?.ready);
      assert.equal(await picker.inputValue(), 'engine-idle');
      assert.equal(await group.inputValue(), 'Propulsion');
      await picker.press('/');
      await focused(page, '#sound-filters input');
      await search.fill('no such cue');
      assert.ok(await picker.isDisabled());
      assert.ok(await panel.locator('[data-play-sound]').isDisabled());
      await panel.getByRole('button', { name: 'Reset sound filters' }).focus();
      await pressPad(page, button.accept);
      await focused(page, '#sound-filters input');
      assert.equal(await search.inputValue(), '');
      assert.equal(await group.inputValue(), '');
      assert.equal(await picker.locator('option').count(), total);
      assert.equal(await picker.inputValue(), 'engine-idle');
    },
    { volume: 0.35 },
  );

  await check(
    'Art Pass, Dev Tools fields and controller camera',
    async (page) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            async writeText() {
              throw new Error('Clipboard unavailable');
            },
          },
        });
      });
      await opening(page, 'artPass=1&level=orbital');
      await mode(page, 'fly');
      await focused(page, '#fly-settings-close');
      await page.keyboard.press('Shift+Tab');
      await focused(page, '#fly-settings [data-setting="reducedMotion"]');
      await page.keyboard.press('Tab');
      await focused(page, '#fly-settings-close');
      await pressPad(page, button.down);
      await focused(page, '#copy-art-view');
      await page.keyboard.press('Enter');
      await focused(page, '#art-view-url');
      assert.match(
        await page.locator('#art-view-url').inputValue(),
        /artPass=1/,
      );
      await pressPad(page, button.down);
      await focused(page, '#fly-settings select[data-setting="quality"]');
      // Native typeahead avoids a platform select popup in headless Chrome.
      await page.keyboard.press('h');
      assert.equal(
        await page.locator('#fly-settings select').inputValue(),
        'high',
      );
      await pressPad(page, button.right);
      assert.equal(
        await page.locator('#fly-settings select').inputValue(),
        'low',
      );
      await pressPad(page, button.down);
      await focused(page, '#fly-settings [data-setting="reducedMotion"]');
      const reduced = page.locator(
        '#fly-settings [data-setting="reducedMotion"]',
      );
      await pressPad(page, button.accept);
      assert.equal(await reduced.isChecked(), false);

      const view = () => page.evaluate(() => window.__VN.getArtPassURL());
      const camera = await view();
      await setStick(page, 1, -1);
      await frame(page);
      await frame(page);
      assert.equal(await view(), camera);
      await pressPad(page, button.back);
      await focused(page, '#fly-settings-toggle');
      await frame(page);
      assert.equal(
        await view(),
        camera,
        'held stick remains blocked when closing Dev Tools',
      );
      await setStick(page, 1, 0);
      await frame(page);
      await setStick(page, 1, -1);
      await page.waitForFunction(
        (camera) => window.__VN.getArtPassURL() !== camera,
        camera,
      );
      await setStick(page, 1, 0);
      await pressPad(page, button.accept);
      await focused(page, '#fly-settings-close');
      await page.keyboard.press('Escape');
      await focused(page, '#fly-settings-toggle');
      await pressPad(page, button.back);
      await screen(page, 'review');
      await focused(page, '#game-host .masthead .wordmark');
      await pressPad(page, button.accept);
      await screen(page, 'home');
    },
  );

  await check('standalone route study', async (page) => {
    await opening(page, 'tool=shape&level=orbital');
    const route = page.locator('[data-action="tool-view"]');
    await route.focus();
    await page.keyboard.press('Enter');
    await mode(page, 'overview');
    await screen(page, 'review');
    await focused(page, '#game-host .masthead .wordmark');
    await pressPad(page, button.back);
    await screen(page, 'home');
    await route.focus();
    await pressPad(page, button.accept);
    await mode(page, 'overview');
    await page.keyboard.press('Escape');
    await screen(page, 'home');
  });

  await check(
    'standalone contact test and paused case selector',
    async (page) => {
      await opening(page, 'tool=jump&level=saffron&case=approach');
      await page.locator('[data-action="launch"]').focus();
      await pressPad(page, button.accept);
      await mode(page, 'racing');
      await pressPad(page, button.start);
      await mode(page, 'paused');
      await focused(page, '#resume');
      await pressPad(page, button.up);
      await focused(page, '#playtest-case');
      const picker = page.locator('#playtest-case');
      assert.equal(await picker.inputValue(), 'approach');
      await pressPad(page, button.right);
      await focused(page, '#playtest-case');
      assert.equal(await picker.inputValue(), 'short-fall');
      await page.keyboard.press('f');
      await focused(page, '#playtest-case');
      assert.equal(await picker.inputValue(), 'clean-first');
      assert.equal(
        await page.evaluate(() => window.__VN.test.getState().case),
        'clean-first',
      );
      await page.keyboard.press('Escape');
      await mode(page, 'racing');
      await pressPad(page, button.start);
      await mode(page, 'paused');
      await page.locator('#home').focus();
      await pressPad(page, button.accept);
      await screen(page, 'home');
    },
  );
  await check('floating sound auditions during pause', async (page) => {
    await opening(page, 'dev=1&level=orbital');
    await page.locator('[data-action="launch"]').focus();
    await page.keyboard.press('Enter');
    await mode(page, 'racing');
    await page.keyboard.press('Escape');
    await mode(page, 'paused');
    const picker = page.locator('#sound-picker');
    await page.locator('#restart').focus();
    await page.keyboard.press('Tab');
    await focused(page, '#sound-picker');
    const prior = await picker.inputValue();
    await pressPad(page, button.right);
    assert.notEqual(await picker.inputValue(), prior);
    await pressPad(page, button.down);
    await focused(page, '[data-sound-panel] button');
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      () =>
        document.querySelector('[data-sound-panel] [role="status"]')
          ?.textContent !== 'Ready',
    );
    await pressPad(page, button.back);
    await mode(page, 'racing');
  });
} finally {
  await browser.close();
}
