import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import { createCareerSlots } from '../src/progression/careers.js';
import assert from 'node:assert/strict';

const base = process.env.VN_URL;
if (!base) throw Error('Set VN_URL to a Vite development server');
const seed = new Map();
const careers = createCareerSlots({
  storage: () => ({
    getItem: (k) => seed.get(k) ?? null,
    setItem: (k, v) => seed.set(k, String(v)),
    removeItem: (k) => seed.delete(k),
    get length() {
      return seed.size;
    },
    key: (i) => [...seed.keys()][i],
  }),
});
careers.create(1);
const browser = await launchVerificationBrowser({
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
const faults = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  await context.routeWebSocket('**/*', () => {});
  await context.addInitScript(
    (seed) => {
      for (const [k, v] of seed) localStorage.setItem(k, v);
      localStorage.setItem(
        'vector-nova.settings',
        JSON.stringify({ quality: 'low', volume: 0, reducedMotion: true }),
      );
      window.pad = {
        id: 'Standard controller',
        index: 0,
        mapping: 'standard',
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({
          pressed: false,
          value: 0,
        })),
      };
      Object.defineProperty(navigator, 'getGamepads', {
        value: () => [window.pad],
      });
    },
    [...seed],
  );
  const tap = (page, i) =>
    page.evaluate(async (i) => {
      for (const pressed of [true, false]) {
        window.pad.buttons[i] = { pressed, value: Number(pressed) };
        await new Promise((r) => requestAnimationFrame(r));
      }
    }, i);
  async function join(name) {
    const page = await context.newPage();
    collectPageErrors(page, faults, console.error);
    await page.goto(
      new URL(
        '?intro=0&level=jackpot&music=0&online=' +
          name +
          '&lag=60&loss=2&jitter=5',
        base,
      ).href,
    );
    await page.locator('[data-action=online]').waitFor({ timeout: 60000 });
    return page;
  }
  const [host, client] = await Promise.all(['Host', 'Guest'].map(join));
  const press = (p, key) =>
    p.locator('[data-room="' + key + '"]').press('Enter');
  await host.locator('[data-action=records]').press('Enter');
  await host.locator('[data-record-filter=scope]').selectOption('global');
  await host.locator('.vn-pilot').first().waitFor();
  await host.locator('[data-action=board-next]').press('Enter');
  await host.getByText('Page 2').waitFor();
  await host.locator('[data-action=records-back]').press('Enter');
  await host.locator('[data-action=online]').focus();
  await tap(host, 0);
  await host.locator('.vn-lobby[open]').waitFor({ timeout: 4000 });
  await tap(host, 1);
  await host
    .locator('.vn-lobby[open]')
    .waitFor({ state: 'hidden', timeout: 4000 });
  assert(
    await host
      .locator('[data-action=online]')
      .evaluate((el) => el === document.activeElement),
  );
  await host.locator('[data-action=online]').press('Enter');
  await press(host, 'host');
  await press(host, 'create');
  await host.locator('[data-room=start]').waitFor();
  await client.locator('[data-action=online]').press('Enter');
  await press(client, 'quick');
  await press(client, 'ready');
  const readyCount = (page, n) =>
    page.waitForFunction(
      (n) =>
        [...document.querySelectorAll('.vn-lobby li strong')].filter(
          (el) => el.textContent === 'READY',
        ).length === n,
      n,
      { timeout: 8000 },
    );
  await readyCount(host, 2);
  await readyCount(client, 2);
  await host.locator('[data-pick=laps]').selectOption('1');
  await readyCount(client, 1);
  await press(client, 'ready');
  await readyCount(host, 2);
  console.log(
    'PASS boards, controller enter/back, keyboard host/join, rules and ready check',
  );
  if (process.argv.includes('--race')) {
    const pages = [host, client];
    for (const p of pages)
      p.on('console', (msg) => {
        if (msg.type() === 'error' || msg.text().includes('Online race failed'))
          console.log(msg.text().slice(0, 450));
      });
    await press(host, 'start');
    try {
      await Promise.all(
        pages.map((p) =>
          p.waitForFunction(
            () =>
              window.__VN?.network?.().tick >= 5 ||
              document.querySelector('.vn-lobby[open] [role=status]')
                ?.textContent,
            null,
            { timeout: 120000 },
          ),
        ),
      );
      await Promise.all(pages.map((p) => p.keyboard.down('w')));
      await host.waitForFunction(
        () => window.__VN?.network?.().opponents[0] > 4,
        null,
        { timeout: 20000 },
      );
      const results = await Promise.all(
        pages.map((p) => p.evaluate(() => window.__VN.network())),
      );
      console.log('Race positions', results);
      assert(results[1].latest > 0);
      assert(results[0].distance > 0 && results[1].distance > 0);
      await client.keyboard.press('Escape');
      await client
        .locator('dialog[open] [data-net=leave]')
        .press('Enter', { timeout: 5000 });
      await host
        .locator('dialog[open] [data-room=quick]')
        .waitFor({ timeout: 5000 });
      console.log(
        'PASS live race, input replication, state return and disconnect',
      );
    } catch (error) {
      for (const p of pages)
        console.error(
          await p.evaluate(() => [
            window.__VN?.network?.(),
            document.body.innerText.slice(-420),
          ]),
        );
      throw error;
    }
  } else {
    await press(client, 'leave');
    await host.waitForFunction(
      () => document.querySelectorAll('.vn-lobby li').length === 1,
    );
  }
  assert.deepEqual(faults, []);
} finally {
  await browser.close();
}
