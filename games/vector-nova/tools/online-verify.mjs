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
const headed = process.argv.includes('--headed');
const watch = async (ms = 1300) => {
  if (headed) await new Promise((r) => setTimeout(r, ms));
};
const browser = await launchVerificationBrowser({
  headless: !headed,
  args: [
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ],
});
const faults = [];
try {
  const context = await browser.newContext({
    viewport: headed ? null : { width: 1280, height: 800 },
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
  const host = await context.newPage();
  async function secondWindow() {
    const session = await browser.newBrowserCDPSession();
    const first = await context.newCDPSession(host);
    const { targetInfo } = await first.send('Target.getTargetInfo');
    const { width, height, left, top } = await host.evaluate(() => ({
      width: Math.floor(screen.availWidth / 2),
      height: screen.availHeight,
      left: screen.availLeft || 0,
      top: screen.availTop || 0,
    }));
    const second = context.waitForEvent('page');
    const { targetId } = await session.send('Target.createTarget', {
      url: 'about:blank',
      newWindow: true,
      browserContextId: targetInfo.browserContextId,
    });
    const client = await second;
    for (const [i, id] of [targetInfo.targetId, targetId].entries()) {
      const { windowId } = await session.send('Browser.getWindowForTarget', {
        targetId: id,
      });
      await session.send('Browser.setWindowBounds', {
        windowId,
        bounds: { width, height, left: left + width * i, top },
      });
    }
    await watch(450);
    for (const page of [host, client]) {
      const size = await page.evaluate(() => [innerWidth, innerHeight]);
      const scale = Math.min(1, size[0] / 1080, size[1] / 770);
      if (scale < 1) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: Math.floor(size[0] / scale),
          height: Math.floor(size[1] / scale),
          scale,
          deviceScaleFactor: 1,
          mobile: false,
        });
      }
    }
    console.log('Host left, guest right', width, height);
    await first.detach();
    await session.detach();
    return client;
  }
  const client = headed ? await secondWindow() : await context.newPage();
  async function join(page, name) {
    collectPageErrors(page, faults, console.error);
    await page.goto(
      new URL(
        '?intro=0&level=jackpot&music=0&online=' +
          name +
          '&channel=vn-automated-test&lag=60&loss=2&jitter=5',
        base,
      ).href,
    );
    await page.locator('[data-action=online]').waitFor({ timeout: 60000 });
    if (headed)
      await page.evaluate((name) => {
        document.title = name + ' · Vector Nova';
      }, name);
  }
  await Promise.all([join(host, 'Host'), join(client, 'Guest')]);
  const press = async (p, key) => {
    await watch();
    await p.locator('[data-room="' + key + '"]').press('Enter');
  };
  await watch();
  await host.locator('[data-action=records]').press('Enter');
  await host.locator('[data-record-filter=scope]').selectOption('global');
  await host.locator('.vn-pilot').first().waitFor();
  await host.locator('[data-action=board-next]').press('Enter');
  await host.getByText('Page 2').waitFor();
  await watch(1300);
  await host.locator('[data-action=records-back]').press('Enter');
  await host.locator('[data-action=online]').focus();
  await tap(host, 0);
  const online = '.online-layout .circuit-picker-panel';
  await host.locator(online).waitFor({ timeout: 4000 });
  assert.equal(await host.locator('dialog[open]').count(), 0);
  await watch(1050);
  await tap(host, 1);
  await host.locator(online).waitFor({ state: 'hidden', timeout: 4000 });
  assert(
    await host
      .locator('[data-action=online]')
      .evaluate((el) => el === document.activeElement),
  );
  const sprint =
    process.argv.includes('--sprint') || !process.argv.includes('--race');
  const course = sprint ? 'alpine' : 'jackpot';
  const name = sprint ? 'Alpine Rush' : 'Jackpot Boulevard';
  const caption = '.circuit-hero .track-caption h2';
  const chosen = '.circuit-grid [aria-pressed=true]';
  await host.locator('[data-level="' + course + '"]').press('Enter');
  const image = await host
    .locator('.circuit-hero .detail-image > img')
    .getAttribute('src');
  const card = await host.locator(chosen).innerHTML();
  await watch(1500);
  await host.locator('[data-action=online]').press('Enter');
  assert.equal(
    await host.locator('.circuit-hero .detail-image > img').getAttribute('src'),
    image,
  );
  assert.equal(await host.locator(chosen).innerHTML(), card);
  assert.equal(await host.locator('.track-group-label').count(), 3);
  assert.equal(
    await host.locator('.circuit-hero .track-type-badge').textContent(),
    sprint ? 'Sprint' : 'Circuit',
  );
  await press(host, 'random');
  assert.notEqual(
    await host.locator(chosen).getAttribute('data-level'),
    course,
  );
  await press(host, 'find');
  await host.locator('[data-clock]').waitFor();
  await press(host, 'maps');
  assert.equal(await host.locator('[data-clock]').count(), 0);
  await host.locator('[data-level="' + course + '"]').press('Enter');
  await watch(950);
  await host.locator('[data-level=nacre]').focus();
  assert.notEqual(await host.locator(caption).textContent(), name);
  await host.locator('[data-room=find]').focus();
  assert.equal(await host.locator(caption).textContent(), name);
  if (!process.argv.includes('--combat')) await press(host, 'pure');
  const hero = await host
    .locator('.circuit-hero .detail-image > img')
    .elementHandle();
  await host.locator('[data-room=find]').focus();
  await watch(1100);
  await tap(host, 0);
  await host.locator('[data-room=stop]').waitFor({ timeout: 3000 });
  await tap(host, 1);
  await host.locator('[data-room=find]').waitFor({ timeout: 3000 });
  assert.equal(await host.locator('[data-clock]').count(), 0);
  await press(host, 'find');
  assert(await hero.evaluate((el) => el.isConnected));
  assert(await host.locator('.circuit-grid').isHidden());
  if (process.argv.includes('--race')) {
    await watch(1800);
    await press(host, 'create');
  }
  await host.locator('[data-room=start]').waitFor({ timeout: 19000 });
  assert(await host.locator('[data-room=start]').isDisabled());
  assert.equal(await host.locator(caption).textContent(), name);
  await watch(2000);
  await client.locator('[data-action=online]').press('Enter');
  await press(client, 'find');
  const row = client.locator('button.race-strip:enabled').first();
  await row.waitFor({ timeout: 8000 });
  assert((await row.textContent()).includes(name));
  assert.equal(await row.locator('img').getAttribute('src'), image);
  await watch(3800);
  await row.press('Enter');
  await host.locator('[data-room=start]:enabled').waitFor({ timeout: 8000 });
  await client.locator('.online-grid li').nth(1).waitFor({ timeout: 8000 });
  assert.equal(await client.locator(caption).textContent(), name);
  assert.equal(await client.locator('[data-clock]').count(), 0);
  assert(
    (await client.locator('.online-label b').textContent()).includes(
      process.argv.includes('--combat') ? 'Combat' : 'Pure racing',
    ),
  );
  console.log(
    'PASS boards, shared picker, keyboard/controller search and stop, ' +
      (process.argv.includes('--race') ? 'manual' : 'timed') +
      ' host, race feed, join and ready grid',
  );
  if (process.argv.includes('--race')) {
    const pages = [host, client];
    for (const p of pages)
      p.on('console', (msg) => {
        if (msg.type() === 'error' || msg.text().includes('Online race failed'))
          console.log(msg.text().slice(0, 450));
      });
    await watch(2000);
    await press(host, 'start');
    try {
      await Promise.all(
        pages.map((p) =>
          p.waitForFunction(
            () =>
              window.__VN?.network?.().tick >= 5 ||
              document.querySelector('.online-layout .online-note')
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
      await watch(12500);
      await client.keyboard.press('Escape');
      await watch(2200);
      await client
        .locator('.vn-race-bar:not([hidden]) [data-net=leave]')
        .press('Enter', { timeout: 5000 });
      await host
        .locator('.online-layout [data-room=find]')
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
      () => document.querySelectorAll('.online-grid li').length === 1,
    );
  }
  await watch(2300);
  assert.deepEqual(faults, []);
} finally {
  await browser.close();
}
