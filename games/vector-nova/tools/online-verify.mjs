import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import { createCareerSlots } from '../src/progression/careers.js';
import { GRID_SIZE } from '../src/online/grid.js';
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
  const count = process.argv.includes('--four') ? 4 : 2;
  const pages = [host];
  async function arrangeWindows() {
    const session = await browser.newBrowserCDPSession();
    const first = await context.newCDPSession(host);
    const { targetInfo } = await first.send('Target.getTargetInfo');
    const { width, height, left, top } = await host.evaluate(() => ({
      width: Math.floor(screen.availWidth / 2),
      height: screen.availHeight,
      left: screen.availLeft || 0,
      top: screen.availTop || 0,
    }));
    const ids = [targetInfo.targetId];
    while (pages.length < count) {
      const second = context.waitForEvent('page');
      const { targetId } = await session.send('Target.createTarget', {
        url: 'about:blank',
        newWindow: true,
        browserContextId: targetInfo.browserContextId,
      });
      ids.push(targetId);
      pages.push(await second);
    }
    const rowHeight = Math.floor(height / (count / 2));
    for (const [i, id] of ids.entries()) {
      const { windowId } = await session.send('Browser.getWindowForTarget', {
        targetId: id,
      });
      await session.send('Browser.setWindowBounds', {
        windowId,
        bounds: {
          width,
          height: rowHeight,
          left: left + width * (i % 2),
          top: top + rowHeight * Math.floor(i / 2),
        },
      });
    }
    await watch(450);
    for (const page of pages) {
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
  }
  if (headed) await arrangeWindows();
  else while (pages.length < count) pages.push(await context.newPage());
  const client = pages[1];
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
  await Promise.all(
    pages.map((page, i) => join(page, ['Host', 'Guest', 'Nova', 'Vega'][i])),
  );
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
  const hero = await host.locator('.circuit-hero').elementHandle();
  await host.locator('[data-room=find]').focus();
  await watch(1100);
  await tap(host, 0);
  await host.locator('[data-room=stop]').waitFor({ timeout: 3000 });
  await tap(host, 1);
  await host.locator('[data-room=find]').waitFor({ timeout: 3000 });
  assert.equal(await host.locator('[data-clock]').count(), 0);
  await press(host, 'find');
  assert(await hero.evaluate((el) => el.isConnected));
  assert.equal(
    await host.locator('.circuit-hero .detail-image > img').getAttribute('src'),
    image,
  );
  assert(await host.locator('.circuit-grid').isHidden());
  if (process.argv.includes('--race')) {
    await watch(1800);
    await press(host, 'create');
  }
  await host.locator('[data-room=start]').waitFor({ timeout: 19000 });
  assert(await host.locator('[data-room=start]').isDisabled());
  assert.equal(await host.locator(caption).textContent(), name);
  await watch(900);
  await press(host, 'ai');
  assert.equal(
    await host.locator('[data-room=ai]').getAttribute('aria-pressed'),
    'false',
  );
  if (!process.argv.includes('--duel')) await press(host, 'ai');
  for (const client of pages.slice(1)) {
    await client.locator('[data-action=online]').press('Enter');
    await client.locator('[data-action=ship-step]').press('Enter');
    await client
      .locator(
        '[data-room="ship-' +
          ['shrike', 'kestrel', 'bastion', 'needle'][pages.indexOf(client)] +
          '"]',
      )
      .press('Enter');
    await press(client, 'find');
    const row = client.locator('button.race-strip:enabled').first();
    await row.waitFor({ timeout: 8000 });
    assert((await row.textContent()).includes(name));
    assert.equal(await row.locator('img').getAttribute('src'), image);
    await watch(client === pages[1] ? 3300 : 450);
    await row.press('Enter');
    await client
      .locator('.online-grid li')
      .nth(pages.indexOf(client))
      .waitFor({ timeout: 8000 });
    assert.equal(await client.locator(caption).textContent(), name);
    assert.equal(await client.locator('[data-clock]').count(), 0);
    assert(
      (await client.locator('.online-label b').textContent()).includes(
        process.argv.includes('--combat') ? 'Combat' : 'Pure racing',
      ),
    );
  }
  await host
    .locator('.online-grid li')
    .nth(count - 1)
    .waitFor({ timeout: 8000 });
  await host.locator('[data-room=start]:enabled').waitFor({ timeout: 8000 });
  console.log(
    'PASS boards, shared picker, keyboard/controller search and stop, ' +
      (process.argv.includes('--race') ? 'manual' : 'timed') +
      ' host, race feed, join and ready grid',
  );
  if (process.argv.includes('--race')) {
    for (const p of pages)
      p.on('console', (msg) => {
        if (msg.type() === 'error' || msg.text().includes('Online race failed'))
          console.log(msg.text().slice(0, 450));
      });
    if (!process.argv.includes('--auto')) {
      await watch(count === 2 ? 2000 : 200);
      await press(host, 'start');
    }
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
        () => window.__VN?.network?.().opponents.every((x) => x > 4),
        null,
        { timeout: 20000 },
      );
      const results = await Promise.all(
        pages.map((p) => p.evaluate(() => window.__VN.network())),
      );
      console.log('Race positions', results);
      assert.equal(new Set(results.map((r) => r.me)).size, count);
      assert(results.slice(1).every((r) => r.latest > 0));
      assert(
        results.every(
          (r) =>
            r.distance > 0 &&
            r.opponents.length ===
              (process.argv.includes('--duel') ? count - 1 : GRID_SIZE - 1),
        ),
      );
      console.log(
        'PASS',
        count,
        'human pilots and',
        results[0].opponents.length + 1 - count,
        'AI',
      );
      await watch(12500);
      await client.keyboard.press('Escape');
      await watch(2200);
      await client
        .locator('.vn-race-bar:not([hidden]) [data-net=leave]')
        .press('Enter', { timeout: 5000 });
      await client
        .locator('.online-layout [data-room=find]')
        .waitFor({ timeout: 5000 });
      const bots =
        (process.argv.includes('--duel') ? 0 : GRID_SIZE - count) + 1;
      await host
        .locator('.vn-network')
        .filter({ hasText: '+ ' + bots + ' AI' })
        .waitFor({ timeout: 5000 });
      await host.keyboard.press('Escape');
      await host
        .locator('.vn-race-bar:not([hidden]) [data-net=leave]')
        .press('Enter');
      await Promise.all(
        pages.map((p) =>
          p
            .locator('.online-layout [data-room=find]')
            .waitFor({ timeout: 5000 }),
        ),
      );
      console.log(
        'PASS live race, input replication, guest AI takeover and host exit',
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
    for (const page of pages.slice(1)) await press(page, 'leave');
    await host.waitForFunction(
      () => document.querySelectorAll('.online-grid li').length === 1,
    );
  }
  await watch(2300);
  assert.deepEqual(faults, []);
} finally {
  await browser.close();
}
