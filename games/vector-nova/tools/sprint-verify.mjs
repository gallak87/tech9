import assert from 'node:assert/strict';
import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import { seedVerificationCareer } from './verification-career.mjs';

const base = process.env.VN_URL;
if (!base) throw Error('Set VN_URL to the current dev server');
const selected = new RegExp(process.env.VN_CHECK ?? '.');
const browser = await launchVerificationBrowser();
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  await seedVerificationCareer(context);
  await context.routeWebSocket('**/*', (socket) => socket.close());
  await context.addInitScript(() =>
    localStorage.setItem(
      'vector-nova.settings',
      JSON.stringify({ quality: 'low', masterVolume: 0 }),
    ),
  );
  const page = await context.newPage();
  const faults = collectPageErrors(page);
  async function practice(level) {
    console.log('Checking', level);
    await page.goto(new URL(`?intro=0&music=0&level=${level}`, base).href);
    await page.locator('[data-action="practice"]').first().click();
    await page.locator('[data-action="launch"]').click();
    await page.waitForFunction(
      () => {
        if (!window.__VN_FRONTEND) return false;
        const { error, screen } = window.__VN_FRONTEND.getState();
        if (error) throw new Error(error);
        return window.__VN?.ready && screen === 'race';
      },
      null,
      { timeout: 120000 },
    );
  }

  // A short replay exercises actual driving physics. Let the HUD consume the
  // resulting pose before reading it and the racing lens in the same frame.
  const replay = (scenario, ticks, throttle = 0, steer = 0) =>
    page.evaluate(
      async ({ scenario, ticks, throttle, steer }) => {
        const api = window.__VN;
        const before = api.loadScenario(scenario);
        const replay = api.getReplay();
        replay.inputs = Array.from({ length: ticks }, (_, tick) => ({
          tick,
          input: {
            throttle,
            brake: 0,
            boost: false,
            steer: tick < ticks - 28 ? 0 : steer,
            airbrake: false,
          },
        }));
        api.playReplay(replay);
        api.resume();
        await new Promise(requestAnimationFrame);
        return {
          checkpoint: before.lap.checkpoint,
          state: api.getSnapshot(),
          pipeline: api.getMetrics().pipeline,
          percent: document.querySelector('#lap').textContent,
          remaining: document.querySelector('#last').textContent,
          status: document.querySelector('#best').textContent,
        };
      },
      { scenario, ticks, throttle, steer },
    );

  if (selected.test('shatterline')) {
    await practice('shatterline');
    const flight = await replay('severance-launch', 300);
    const { track, vehicle, lap, runtime } = flight.state;
    assert.equal(track.closed, false);
    assert.equal(runtime.state.mode, 'flight');
    assert.equal(lap.checkpoint, flight.checkpoint);
    assert.equal(lap.complete, false);
    const grounded = vehicle.distance / track.finishDistance;
    const displayed = Number.parseInt(flight.percent, 10);
    const remaining = Number.parseFloat(flight.remaining);
    assert.ok(
      displayed > Math.floor(100 * grounded),
      'airborne HUD progress advances before landing',
    );
    const progress = 100 * (1 - (remaining * 1000) / track.finishDistance);
    assert.ok(
      Math.abs(displayed - progress) < 1.05,
      'remaining kilometres match airborne course progress',
    );

    const finish = await replay('finish-approach', 240, 1);
    assert.equal(finish.state.lap.complete, true);
    assert.equal(finish.state.lap.history.length, 1);
    assert.equal(finish.percent, '100%');
    assert.equal(finish.status, 'UNTIMED RESULT');
    // The partial practice descent is untimed. Its finish still counts.
    assert.equal(finish.state.lap.valid, false);
    const result = finish.state.competition.results;
    assert.equal(result.playerValid, true);
    assert.equal(result.playerLapTimes.length, 1);
    assert.ok(result.playerTotalTime > 0);
    assert.equal(result.playerTotalTime, result.playerLapTimes[0]);
    await page.evaluate(() => window.__VN.showResults());
    const retryAction = page.locator('[data-action="retry-race"]');
    await retryAction.waitFor();
    await retryAction.focus();
    await page.keyboard.down('w');
    await page.keyboard.down('Shift');
    await retryAction.press('Enter');
    const retry = await page.evaluate(() => window.__VN.getSnapshot());
    assert.equal(retry.mode, 'countdown');
    assert.equal(retry.lap.complete, false);
    assert.equal(retry.lap.history.length, 0);
    await page.waitForFunction(() => {
      const snapshot = window.__VN.getSnapshot();
      return snapshot.mode === 'racing' && snapshot.tick >= 3;
    });
    const green = await page.evaluate(() => ({
      inputs: window.__VN.getReplay().inputs,
      distance: window.__VN.getSnapshot().vehicle.distance,
    }));
    await page.keyboard.up('w');
    await page.keyboard.up('Shift');
    assert.ok(Math.abs(green.distance) < 1e-6, 'retry holds on the grid');
    assert.ok(
      green.inputs.length > 0 &&
        green.inputs.every(({ input }) => !input.throttle && !input.boost),
    );
    console.log(
      'PASS Shatterline airborne HUD, untimed finish and neutral retry',
    );
  }

  if (selected.test('halcyon')) {
    await practice('halcyon');
    for (const [quality, reducedMotion] of [
      ['high', false],
      ['low', false],
      ['high', true],
    ]) {
      await page.evaluate((settings) => window.__VN.configure(settings), {
        quality,
        reducedMotion,
      });
      const { state, pipeline } = await replay('vector-launch', 84, 1);
      assert.ok(
        state.runtime.state.vectorActive,
        'the craft is over the launch strip',
      );
      const enabled = quality === 'high' && !reducedMotion;
      assert.equal(pipeline.racingBlur, enabled);
      assert.equal(pipeline.racingBlurStrength > 0, enabled);
      await page.evaluate(async () => {
        window.__VN.pause();
        await new Promise(requestAnimationFrame);
      });
      assert.equal(
        await page.evaluate(() => window.__VN.getMetrics().pipeline.racingBlur),
        false,
      );
    }
    console.log(
      'PASS Vector launch racing blur, quality, reduced motion and pause',
    );
  }

  if (selected.test('orbital')) {
    await practice('orbital');
    const wall = 'wallride-showcase';
    const rest = await replay(wall, 60);
    assert.ok(
      Math.abs(rest.state.vehicle.speed) < 1e-6,
      'wall ride holds position',
    );
    const offset = ({ state: { camera } }) =>
      camera.playerScreenX - camera.roadScreenX;
    const straight = offset(await replay(wall, 170, 1));
    for (const sign of [-1, 1]) {
      const turn = await replay(wall, 170, 1, sign);
      const movement = offset(turn) - straight;
      assert.ok(
        movement * sign > 0.002,
        `screen movement ${movement} should follow steering ${sign}`,
      );
      assert.ok(!turn.state.events.some((event) => event.type === 'impact'));
    }
    console.log(
      'PASS Asterion wall ride holds at rest and steers correctly on screen',
    );
  }

  assert.deepEqual(faults, []);
} finally {
  await browser.close();
}
