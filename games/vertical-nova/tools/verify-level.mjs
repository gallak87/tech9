import assert from 'node:assert/strict';
import { seedVerificationCareer } from './verification-career.mjs';
import { SHIPS } from '../src/ships/catalog.js';
import { levelAvailable } from '../src/levels/access.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import { loadLevel } from './level-checks/level-contract.mjs';

// An existing, coordinated preview is required. This harness never starts a
// server, records video, exposes a browser or drives a full lap.
const slug = process.argv[2];
const base = process.env.VN_URL;
if (!base || process.argv.length !== 3)
  throw new Error(
    'Usage: VN_URL=http://127.0.0.1:<port> npm run verify:level -- <slug>',
  );
const { metadata, createLevel } = await loadLevel(slug);
const output = process.env.VN_EVIDENCE
  ? resolve(process.env.VN_EVIDENCE)
  : null;
if (output) await mkdir(output, { recursive: true });
const report = {
  level: slug,
  base,
  headless: true,
  cases: [],
  failures: [],
  limitations: [
    'Short functional smoke check; no foreground pacing, art judgment, audio listening or physical input certification.',
    'Sampled route and authored scenery/jump clearance require their separate CPU checks.',
  ],
};
const browser = await launchVerificationBrowser({ defaultChannel: null });
function urlFor({ shape = false, id = slug } = {}) {
  const url = new URL(base);
  url.search = '';
  url.hash = '';
  url.searchParams.set('level', id);
  url.searchParams.set('intro', '0');
  url.searchParams.set('music', '0');
  if (!levelAvailable(id)) url.searchParams.set('dev', '1');
  if (shape) url.searchParams.set('tool', 'shape');
  return url.href;
}
const snapshot = (page) => page.evaluate(() => window.__VN.getSnapshot());
function finitePose(state) {
  for (const array of [
    state.ship.position,
    state.ship.quaternion,
    state.camera.position,
    state.camera.up,
    state.trackFrame.position,
    state.trackFrame.up,
    state.trackFrame.tangent,
  ])
    assert.ok(
      array.every(Number.isFinite),
      'non-finite ship, camera or route pose',
    );
  for (const key of ['distance', 'lateral', 'speed', 'heading', 'time'])
    assert.ok(Number.isFinite(state.vehicle[key]), `non-finite vehicle ${key}`);
  assert.deepEqual(state.errors, []);
  assert.equal(state.handling.steeringAssist, 0.3);
}
let shipAsset, nacreSky;
try {
  for (const shape of metadata.shape ? [false, true] : [false]) {
    const expected = await (await createLevel({ shape })).createTrack();
    for (const quality of ['high', 'low']) {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 720 },
        deviceScaleFactor: 1,
      });
      try {
        await seedVerificationCareer(context);
        await context.routeWebSocket('**/*', (socket) => socket.close());
        await context.addInitScript(
          (settings) =>
            localStorage.setItem(
              'vertical-nova.settings',
              JSON.stringify(settings),
            ),
          { quality, reducedMotion: quality === 'low', volume: 0 },
        );
        const page = await context.newPage();
        const faults = [],
          requests = [];
        const result = {
          shape,
          quality,
          reducedMotion: quality === 'low',
          requests,
          faults,
          status: 'running',
        };
        report.cases.push(result);
        collectPageErrors(page, faults);
        page.on('console', (message) => {
          // This harness deliberately closes the dev HMR socket to freeze the served case.
          if (
            message.type() === 'error' &&
            !/^(?:\[vite\] failed to connect to websocket|Failed to send error to Vite server:)/.test(
              message.text(),
            )
          )
            faults.push(message.text());
        });
        page.on('response', (response) => {
          if (response.status() >= 400)
            faults.push(`${response.status()} ${response.url()}`);
        });
        page.on('requestfailed', (request) =>
          faults.push(`${request.failure()?.errorText} ${request.url()}`),
        );
        page.on('request', (request) => requests.push(request.url()));
        await page.goto(urlFor({ shape }), { waitUntil: 'domcontentloaded' });
        await page.locator('[data-action="launch"]').click();
        await page.waitForFunction(
          () =>
            (window.__VN?.ready &&
              window.__VN_FRONTEND?.getState().screen === 'race') ||
            document.querySelector('.transfer-status.failed'),
          null,
          { timeout: 120000 },
        );
        assert.equal(
          await page.locator('.transfer-status.failed').count(),
          0,
          `level boot failed: ${await page.locator('.transfer-status.failed').allTextContents()}`,
        );
        const initial = await snapshot(page);
        finitePose(initial);
        assert.equal(
          initial.track.id,
          expected.id,
          'served circuit differs from the local module',
        );
        assert.ok(
          Math.abs(initial.track.length - expected.length) < 1e-5,
          'served route length differs from the local module',
        );
        assert.equal(initial.settings.quality, quality);
        assert.equal(initial.settings.reducedMotion, quality === 'low');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'racing',
        );
        await page.keyboard.down('w');
        await page.waitForFunction(() => window.__VN.getSnapshot().tick >= 20);
        await page.keyboard.up('w');
        await page.keyboard.press('Escape');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'paused',
        );
        const paused = await snapshot(page);
        finitePose(paused);
        assert.ok(paused.tick >= 20);
        assert.equal(paused.input.throttle, 0);
        await page.waitForTimeout(100);
        const still = await snapshot(page);
        assert.equal(still.tick, paused.tick, 'pause advanced ticks');
        assert.equal(
          still.vehicle.time,
          paused.vehicle.time,
          'pause advanced simulation time',
        );
        const metrics = await page.evaluate(() => window.__VN.getMetrics());
        assert.ok(
          metrics.frames > 0,
          'renderer did not record displayed frames',
        );
        assert.equal(
          metrics.pipeline.bloom,
          quality === 'high' && !shape,
          'only High production rendering should enable bloom',
        );
        if (slug === 'nacre') {
          const sky = requests.find((url) =>
            new URL(url).pathname.endsWith(
              '/assets/levels/nacre/nacre-storm-sky-v1.png',
            ),
          );
          assert.equal(
            Boolean(sky),
            !shape,
            'only production Nacre loads the storm panorama',
          );
          nacreSky ||= sky;
        }
        const replayed = await page.evaluate(() => {
          const replay = window.__VN.getReplay();
          return window.__VN.playReplay(replay);
        });
        assert.equal(replayed.tick, paused.tick);
        for (const key of [
          'distance',
          'lateral',
          'speed',
          'heading',
          'time',
          'energy',
        ])
          assert.ok(
            Math.abs(replayed.vehicle[key] - paused.vehicle[key]) < 1e-8,
            `replay differs: ${key}`,
          );
        if (metadata.review) {
          await page.evaluate(() => window.__VN.overview('top'));
          await page.waitForTimeout(75);
          finitePose(await snapshot(page));
        }
        const reset = await page.evaluate(() => {
          window.__VN.restart();
          window.__VN.pause();
          return window.__VN.getSnapshot();
        });
        assert.equal(reset.tick, 0);
        assert.equal(reset.vehicle.time, 0);
        finitePose(reset);
        const beforeDispose = reset.tick;
        await page.evaluate(() => {
          window.__VN.dispose();
          window.__VN.dispose();
        });
        await page.waitForTimeout(75);
        assert.equal(await page.evaluate(() => window.__VN.ready), false);
        assert.equal(await page.locator('canvas#world').count(), 0);
        assert.equal((await snapshot(page)).tick, beforeDispose);
        assert.deepEqual(faults, []);
        // The seeded career may launch a different chassis on this circuit.
        shipAsset ||= requests.find((url) => {
          const path = new URL(url).pathname;
          return SHIPS.some(({ asset }) => path.endsWith(`/${asset}`));
        });
        Object.assign(result, {
          shape,
          quality,
          reducedMotion: quality === 'low',
          ticks: paused.tick,
          trackId: initial.track.id,
          metrics,
          requests: [...new Set(requests)],
          status: 'pass',
        });
        console.log(
          `${slug}: ${shape ? 'shape' : 'production'} ${quality} passed`,
        );
      } finally {
        await context.close();
      }
    }
  }
  // A missing backdrop fails after the renderer has attached its canvas.
  assert.ok(
    shipAsset,
    'No owned ship asset observed for the failure-cleanup check',
  );
  const failures = [['unknown-level'], ['asset-load', shipAsset]];
  if (nacreSky) failures.push(['nacre-backdrop', nacreSky]);
  for (const [failure, asset] of failures) {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
    });
    try {
      await seedVerificationCareer(context);
      await context.routeWebSocket('**/*', (socket) => socket.close());
      const page = await context.newPage();
      let blocked = false;
      if (asset)
        await page.route(asset, (route) => {
          blocked = true;
          return route.abort('failed');
        });
      await page.goto(
        urlFor({
          id: failure === 'unknown-level' ? 'contract-missing-level' : slug,
        }),
        { waitUntil: 'domcontentloaded' },
      );
      if (asset) await page.locator('[data-action="launch"]').click();
      await page.waitForFunction(
        () => {
          const state = window.__VN_FRONTEND?.getState();
          return state?.screen === 'loading' && !state.loading;
        },
        null,
        { timeout: 120000 },
      );
      if (asset) assert.ok(blocked, `Expected to block ${asset}`);
      const error = await page.evaluate(
        () => window.__VN_FRONTEND.getState().error,
      );
      assert.ok(error, `${failure} left a stalled loading screen`);
      const status = page.locator('.transfer-status.failed');
      assert.ok(await status.isVisible(), `${failure} hid the failure status`);
      assert.ok((await status.textContent()).includes(error));
      assert.ok(await page.locator('[data-action="cancel"]').isVisible());
      const retry = page.locator('[data-action="retry"]');
      assert.equal(await retry.isVisible(), Boolean(asset));
      assert.equal(
        await page.locator('canvas#world').count(),
        0,
        'failed boot retained a renderer canvas',
      );
      assert.equal(await page.evaluate(() => !!window.__VN?.ready), false);
      if (failure === 'nacre-backdrop') {
        await page.unroute(asset);
        await retry.click();
        await page.waitForFunction(
          () =>
            window.__VN?.ready &&
            window.__VN_FRONTEND.getState().screen === 'race',
          null,
          { timeout: 120000 },
        );
        assert.equal(await page.locator('canvas#world').count(), 1);
      }
      report.failures.push({ case: failure, status: 'pass' });
    } finally {
      await context.close();
    }
  }
} catch (error) {
  report.error = error.stack;
  process.exitCode = 1;
  console.error(error.message);
} finally {
  await browser.close();
  if (output) {
    await writeFile(
      resolve(output, 'report.json'),
      JSON.stringify(report, null, 2) + '\n',
    );
    console.log(`Report: ${resolve(output, 'report.json')}`);
  }
  console.log(
    `${slug}: ${report.cases.filter((entry) => entry.status === 'pass').length}/${report.cases.length} runtime cases passed; ${report.failures.length} failure-recovery checks passed.`,
  );
}
