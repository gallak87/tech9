import assert from 'node:assert/strict';
import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import {
  createCareerSlots,
  CAREER_SLOTS_KEY,
} from '../src/progression/careers.js';
import { PROFILE_KEY } from '../src/progression/profile.js';
import {
  createVerificationProfile,
  earnFleet,
  seedTrophies,
} from './verification-career.mjs';
import { saveShipSelection } from '../src/ships/catalog.js';
import {
  COURSE_IDS,
  SPECIAL_MODES,
  filterAvailableLevels,
} from '../src/levels/access.js';
import createOrbitalLevel from '../src/levels/orbital/index.js';
import { createVehicleState } from '../src/physics/index.js';
import { RACE_GRID, getRacerControl } from '../src/race/racers.js';
import { RACE_FIELD_SIZE, RACE_OPPONENTS } from '../src/race/roster.js';
import { cupDefinition } from '../src/race/cup.js';
import {
  createSimulationWorld,
  createSimulationActors,
} from '../src/core/simulation.js';
import { createRace } from '../src/race/index.js';
import { advanceSession, captureInitial } from '../src/core/session-runtime.js';
import {
  TRACK_CHALLENGES,
  trackChallenge,
} from '../src/frontend/track-challenge.js';

// Maintained player-flow check. Requires an existing server; writes no artifacts.
const careerValues = new Map();
const seedStorage = {
  isolated: true,
  get length() {
    return careerValues.size;
  },
  key: (index) => [...careerValues.keys()][index] ?? null,
  getItem: (key) => careerValues.get(key) ?? null,
  setItem: (key, value) => careerValues.set(key, String(value)),
  removeItem: (key) => careerValues.delete(key),
};
const careers = createCareerSlots({ storage: () => seedStorage, now: () => 1 });
careers.create(1);
const careerStorage = careers.storageFor(1);
const fleetProfile = createVerificationProfile(careerStorage);
const careerSeed = [...careerValues];
// Keep the starter fixture separate from the fleet earned through Campaign.
earnFleet(fleetProfile);
for (const cup of ['founders', 'frontier', 'horizon']) {
  fleetProfile.recordCup(cup);
  seedTrophies(careerStorage, fleetProfile.snapshot().state);
}
saveShipSelection('kestrel', careerStorage);
const fleetSeed = [...careerValues];
const courseSeeds = new Map();
for (const id of COURSE_IDS) {
  assert.equal(fleetProfile.recordCourseFinish(id), true);
  courseSeeds.set(id, [...careerValues]);
}
const completedCourseSeed = [...careerValues];
// A distinct complete career exercises bonus courses and the credits.
for (let i = 0; i < 24; i++)
  fleetProfile.recordRace({ id: `endgame-fixture-${i}`, position: 1 });
fleetProfile.recordCup('apex');
fleetProfile.acknowledgeChampionship();
seedTrophies(careerStorage, fleetProfile.snapshot().state);
fleetProfile.recordTrial('orbital', true);
fleetProfile.recordTrial('nacre', true);
fleetProfile.queueCompletion('shrike');
const pendingEndgameSeed = [...careerValues];
fleetProfile.acknowledgeCompletion();
const endgameSeed = [...careerValues];
const careerPrefix = careerSeed
  .find(([key]) => key.endsWith(PROFILE_KEY))[0]
  .slice(0, -PROFILE_KEY.length);

const base = process.env.VN_URL;
if (!base) throw new Error('Set VN_URL to an existing dev/preview server.');
const flags = process.argv.slice(2);
assert.ok(
  flags.every((flag) =>
    ['--desktop', '--responsive', '--headed'].includes(flag),
  ) &&
    new Set(flags).size === flags.length &&
    !(flags.includes('--desktop') && flags.includes('--responsive')),
  'Use --desktop or --responsive, or neither for both; optionally add --headed.',
);
const headed = flags.includes('--headed');
const browser = await launchVerificationBrowser({ headless: !headed });
const url = (query = '') => {
  const target = new URL(`?${query}`, base);
  target.searchParams.set('intro', '0');
  return target.href;
};
const front = (page) => page.evaluate(() => window.__VN_FRONTEND.getState());
const availableTracks = async (page) =>
  filterAvailableLevels(
    await page.evaluate(() => window.__VN_FRONTEND.routes),
  ).filter(({ id }) => !COURSE_IDS.includes(id));
const trackFilter = (page, challenge) =>
  page.locator(`[data-track-challenge="${challenge}"]`);
const seedMenuPad = (page, name) =>
  page.addInitScript((name) => {
    window[name] = {
      id: 'Synthetic standard controller',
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
      value: () => [window[name]],
    });
  }, name);
const tapMenuPad = (page, name, index) =>
  page.evaluate(
    async ({ name, index }) => {
      const pad = window[name];
      // Release in the same frame as the poll that samples this press. Separate
      // browser round trips can accidentally hold a D-pad through key-repeat.
      pad.buttons[index] = { pressed: true, value: 1 };
      await new Promise((resolve) => requestAnimationFrame(resolve));
      pad.buttons[index] = { pressed: false, value: 0 };
      await new Promise((resolve) => requestAnimationFrame(resolve));
    },
    { name, index },
  );
const snapshot = (page) =>
  page.evaluate(() => (window.__VN_INSPECTOR ?? window.__VN).getSnapshot());
const inspectorReady = (page) =>
  page.waitForFunction(
    () =>
      window.__VN_INSPECTOR?.ready &&
      window.__VN_FRONTEND.getState().screen === 'inspection',
    null,
    { timeout: 60000 },
  );
const booted = (page) =>
  page.waitForFunction(
    () =>
      (window.__VN?.ready || window.__VN_INSPECTOR?.ready) &&
      window.__VN_FRONTEND.getState().screen !== 'loading',
    null,
    { timeout: 90000 },
  );
const fleetReady = (page) =>
  page.waitForFunction(
    () => {
      const preload = window.__VN_FRONTEND?.getState().preload;
      return preload && preload.ready === preload.total;
    },
    null,
    { timeout: 60000 },
  );
async function check(
  name,
  fn,
  viewport = { width: 1440, height: 900 },
  settings = {},
  deviceScaleFactor = 1,
  seed = careerSeed,
) {
  if (process.env.VN_CHECK && !new RegExp(process.env.VN_CHECK).test(name))
    return;
  const context = await browser.newContext({
    viewport,
    hasTouch: viewport.width < 760 || viewport.height < 500,
    deviceScaleFactor,
  });
  try {
    // Keep each flow on its loaded revision while other work edits the checkout.
    // Mock the Vite websocket instead of allowing HMR to reload a live session.
    await context.routeWebSocket('**/*', () => {});
    await context.addInitScript(
      ({ settings, careerSeed, registryKey }) => {
        if (localStorage.getItem(registryKey) === null)
          for (const [key, value] of careerSeed)
            localStorage.setItem(key, value);
        localStorage.setItem(
          'vector-nova.settings',
          JSON.stringify({
            quality: 'low',
            volume: 0,
            reducedMotion: true,
            difficulty: 'easy',
            ...settings,
          }),
        );
      },
      { settings, careerSeed: seed, registryKey: CAREER_SLOTS_KEY },
    );
    const page = await context.newPage();
    const faults = [];
    collectPageErrors(page, faults);
    await fn(page);
    assert.deepEqual(faults, [], 'uncaught browser errors');
    console.log(`PASS ${name}`);
  } catch (error) {
    throw new Error(`${name}: ${error.message}`, { cause: error });
  } finally {
    await context.close();
  }
}
const fleetCheck = (name, fn, viewport, settings, deviceScaleFactor) =>
  check(name, fn, viewport, settings, deviceScaleFactor, fleetSeed);
const endgameCheck = (name, fn, viewport, settings, deviceScaleFactor) =>
  check(name, fn, viewport, settings, deviceScaleFactor, endgameSeed);

async function assertLitViews(page, views) {
  const samples = await page.evaluate(async (views) => {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 100;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    // Invalid HDR samples can also zero alpha. Source-over would keep the
    // previous good frame visible underneath a transparent blackout.
    context.globalCompositeOperation = 'copy';
    const samples = [];
    for (const [position, target] of views) {
      window.__VN.setFlyView({ position, target, fov: 64 });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      context.drawImage(document.querySelector('#world'), 0, 0, 160, 100);
      const { data } = context.getImageData(0, 0, 160, 100);
      let lit = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] + data[i + 1] + data[i + 2] > 45) lit++;
      }
      samples.push(lit / (160 * 100));
    }
    return samples;
  }, views);
  samples.forEach((lit, i) =>
    assert.ok(lit > 0.8, `view ${i} lost the rendered scene (${lit})`),
  );
}

async function assertHeaderResume(page, name, { wrapped, tunes = false } = {}) {
  const resume = page.getByRole('button', { name });
  assert.equal(await page.locator('[data-action="resume-session"]').count(), 1);
  assert.equal(
    await resume.count(),
    1,
    'Resume names the retained mode and circuit',
  );
  const layout = await resume.evaluate((button) => {
    const bounds = (element) => element?.getBoundingClientRect().toJSON();
    const header = button.closest('.menu-topbar');
    return {
      button: bounds(button),
      logo: bounds(header?.querySelector('.menu-wordmark')),
      tabs: bounds(header?.querySelector('.menu-top-tabs')),
      tunes: bounds(document.querySelector('[data-music-player]')),
      width: innerWidth,
    };
  });
  const { button, logo, tabs, width } = layout;
  assert.ok(logo && tabs, 'Resume belongs to the shared menu header');
  assert.ok(
    button.left >= logo.right - 1 &&
      button.top < logo.bottom &&
      button.bottom > logo.top &&
      button.right <= width + 1,
    'Resume fits to the right of the logo in the same row',
  );
  const navBelow = tabs.top >= button.bottom - 1;
  assert.ok(
    navBelow || tabs.left >= button.right - 1,
    'Resume precedes the tabs',
  );
  if (wrapped !== undefined)
    assert.equal(navBelow, wrapped, 'only the tab strip moves to the next row');
  if (tunes) {
    const dock = layout.tunes;
    assert.ok(dock?.width > 0 && dock?.height > 0, 'the Tunes dock is visible');
    assert.ok(
      button.right <= dock.left + 1 || button.top >= dock.bottom - 1,
      'Resume clears the Tunes dock',
    );
  }
}

// Normal spacing may need outer scrolling; every control must remain reachable.
async function menuFits(page) {
  const layout = await page.evaluate(() => {
    const shell = document.querySelector('#front-shell');
    const visible = [
      ...shell.querySelectorAll('button, .performance-grid > div'),
    ].filter((el) => el.getBoundingClientRect().height > 0);
    return {
      vertical: shell.scrollHeight - shell.clientHeight,
      horizontal: shell.scrollWidth - shell.clientWidth,
      outside: visible
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const top = el.closest('.menu-topbar')
            ? 0
            : shell.getBoundingClientRect().top;
          return (
            r.top < top ||
            r.bottom > innerHeight + 1 ||
            r.left < 0 ||
            r.right > innerWidth + 1
          );
        })
        .map((el) => el.textContent),
    };
  });
  assert.ok(
    layout.horizontal <= 1,
    `menu overflows horizontally by ${layout.horizontal}px`,
  );
  if (layout.vertical <= 1) {
    assert.deepEqual(layout.outside, [], 'menu controls must remain in view');
    return;
  }
  assert.deepEqual(
    await page
      .locator('#front-shell *')
      .evaluateAll((elements) =>
        elements
          .filter(
            (element) =>
              /^(auto|scroll)$/.test(getComputedStyle(element).overflowY) &&
              element.scrollHeight > element.clientHeight + 1 &&
              element.getBoundingClientRect().height > 0,
          )
          .map((element) => element.className),
      ),
    [],
    'compact menus use the outer page without independently scrolling panes',
  );
  const controls = page.locator(
    '#front-shell button:visible, #front-shell .performance-grid > div',
  );
  for (const control of await controls.all()) {
    const outside = await control.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const top = element.closest('.menu-topbar')
        ? 0
        : document.querySelector('#front-shell').getBoundingClientRect().top;
      return rect.top < top || rect.bottom > innerHeight + 1;
    });
    if (!outside) continue;
    await control.scrollIntoViewIfNeeded();
    assert.ok(
      await control.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const top = element.closest('.menu-topbar')
          ? 0
          : document.querySelector('#front-shell').getBoundingClientRect().top;
        return rect.top >= top - 1 && rect.bottom <= innerHeight + 1;
      }),
      'every control remains reachable below the header through outer scrolling',
    );
  }
  await page.locator('#front-shell').evaluate((element) => {
    element.scrollTop = 0;
  });
}

const cupsTab = (page) =>
  page.locator('.menu-top-tabs [data-action="cup-hub"]');
const raceTab = (page) =>
  page.locator('.menu-top-tabs [data-action="race-tab"]');

async function assertTopTabs(page) {
  const cups = await cupsTab(page).textContent();
  assert.ok(cups.startsWith('Cups'));
  assert.deepEqual(
    (await page.locator('.menu-top-tabs button').allTextContents()).map(
      (text) => text.trim(),
    ),
    [
      'Campaign',
      'Quick Race',
      cups,
      'Garage',
      'Editor',
      'Settings',
      'Tunes',
      'Switch career',
    ],
  );
}

async function assertCupsSetup(page) {
  assert.equal((await front(page)).intent, 'cup');
  assert.equal(await cupsTab(page).getAttribute('aria-pressed'), 'true');
  const setup = page.locator('.race-menu.cups-setup');
  for (const selector of [
    '.menu-selection[data-action="circuits"]',
    '.menu-selection[data-action="ship-step"]',
    '.race-actions > .primary',
  ])
    assert.ok(await setup.locator(selector).isVisible(), selector);
  assert.equal(
    await page
      .locator(
        '.mode-picker, .saved-cup, .cup-cabinet, [data-action="records"], [data-action="quick-race"]',
      )
      .count(),
    0,
    'Cups has its own setup without Quick Race modes or records',
  );
}

const setupAnchors = (page, panel) =>
  page.evaluate((panel) => {
    function bounds(selector) {
      const { x, y, width, height } = document
        .querySelector(selector)
        .getBoundingClientRect();
      return { selector, x, y, width, height };
    }
    return {
      backdrop: !!document.querySelector('.menu-backdrop canvas'),
      header: ['.menu-wordmark', '.menu-top-tabs'].map(bounds),
      controls: [
        panel,
        '.menu-selection[data-action="circuits"]',
        '.menu-selection[data-action="ship-step"]',
        '.race-actions > .primary',
      ].map(bounds),
    };
  }, panel);

async function checkCupsLayout(page, quickRace) {
  await cupsTab(page).click();
  await assertCupsSetup(page);
  await menuFits(page);
  const anchors = () => setupAnchors(page, '.race-menu.cups-setup');
  const cups = await anchors();
  assert.deepEqual(cups.header, quickRace.header);
  assert.ok(cups.backdrop);
  await page.locator('[data-cup="apex"]').click();
  assert.deepEqual(await anchors(), cups, 'cup selection moved the Cups setup');
  assert.equal(
    await page.locator('.cup-route li').count(),
    cupDefinition('apex').tracks.length,
  );
  await menuFits(page);
  await page.locator('.race-menu [data-action="ship-step"]').click();
  await page.locator('button[data-ship="shrike"]').click();
  assert.equal((await front(page)).intent, 'cup');
  await cupsTab(page).click();
  await assertCupsSetup(page);
  assert.deepEqual(await anchors(), cups, 'changing ship moved the Cups setup');
  await page.locator('.menu-selection[data-action="circuits"]').click();
  assert.equal(
    await page.locator('[data-cup="apex"]').getAttribute('aria-pressed'),
    'true',
  );
  assert.equal((await front(page)).shipId, 'shrike');
  await raceTab(page).click();
  assert.equal((await front(page)).intent, 'race');
  assert.deepEqual(await setupAnchors(page, '.mode-picker'), quickRace);
  assert.equal((await front(page)).loadedId, null);
  assert.equal(await page.evaluate(() => !!window.__VN), false);
}

async function finishInputs(difficulty, initial, fieldBuild) {
  const definition = createOrbitalLevel({ shape: false });
  const track = definition.createTrack();
  // V8's platform math differs below a nanometre in the sampled route length.
  // Use the browser's recorded scalar for identities, after checking the route.
  const recordedLength = JSON.parse(initial.runtime.layoutKey)[0];
  assert.ok(Math.abs(track.length - recordedLength) < 1e-7);
  track.length = recordedLength;
  const world = await createSimulationWorld(definition, { track });
  const { dynamics } = world;
  const actors = createSimulationActors(world);
  try {
    // Match the live race's motion options and actor acquisition order.
    const { runtime } = await actors.createPlayer({ equipment: true });
    const { devices } = actors.prepareRacing();
    const racers = await actors.createField();
    const vehicle = {
      ...createVehicleState(initial.vehicle.shipId),
      ...RACE_GRID.player,
    };
    const race = createRace(track, { rulesId: runtime.rulesId });
    const inputs = [];
    // Production binds every chassis before its fresh-session world rebuild.
    // Replacing a default player box after that rebuild changes collider
    // allocation order and therefore crowded-field contact resolution.
    runtime.reset({
      reason: 'initialize',
      state: vehicle,
      seed: initial.runtime.seed,
    });
    dynamics.reset();
    racers.reset({ enabled: true, difficulty, fieldBuild });
    runtime.reset({
      reason: 'fresh-lap',
      state: vehicle,
      seed: initial.runtime.seed,
    });
    const actualInitial = captureInitial(vehicle, runtime, dynamics);
    const differences = [];
    const compareInitial = (actual, expected, path = 'initial') => {
      if (Object.is(actual, expected)) return;
      // Node and browser trig can differ by a few ULPs in an otherwise
      // identical pose. Keep identity/allocation checks exact, allowing only
      // sub-picometre numeric roundoff in this cross-engine fixture check.
      if (
        typeof actual === 'number' &&
        typeof expected === 'number' &&
        Math.abs(actual - expected) <= 1e-12
      )
        return;
      if (
        actual &&
        expected &&
        typeof actual === 'object' &&
        typeof expected === 'object'
      ) {
        for (const key of new Set([
          ...Object.keys(actual),
          ...Object.keys(expected),
        ]))
          compareInitial(actual[key], expected[key], `${path}.${key}`);
      } else {
        const brief = (value) =>
          typeof value === 'string' && value.length > 1000
            ? `${value.length} characters`
            : value;
        differences.push({
          path,
          actual: brief(actual),
          expected: brief(expected),
        });
      }
    };
    compareInitial(actualInitial, initial);
    assert.equal(
      differences.length,
      0,
      `physical input fixture must match browser body state within numeric roundoff: ${JSON.stringify(differences.slice(0, 12))}`,
    );
    // Generate real inputs against the same ten dynamic bodies as the browser.
    // Legacy ghost-racer trajectories no longer predict contact or finish time.
    // Allow a short runout for platform math to change crowded contact timing;
    // the browser must still prove that all ten finish with valid laps.
    let fieldFinishedAt = Infinity;
    while (vehicle.time < Math.min(180, fieldFinishedAt + 5)) {
      const input = getRacerControl(vehicle, track, {
        difficulty,
        devices,
        runtime,
        nearby: racers.opponents.map((opponent) => opponent.state),
      });
      advanceSession({
        state: vehicle,
        input,
        dt: 1 / 120,
        runtime,
        race,
        racers,
        dynamics,
        emit() {},
      });
      runtime.update({});
      inputs.push({ tick: inputs.length, input });
      if (
        fieldFinishedAt === Infinity &&
        race.history.length >= 2 &&
        racers.opponents.every((opponent) => opponent.finish)
      )
        fieldFinishedAt = vehicle.time;
    }
    assert.ok(
      race.history.length >= 2 &&
        racers.opponents.every((opponent) => opponent.finish),
      'physical input fixture must finish the full field within three minutes',
    );
    return inputs;
  } finally {
    actors.dispose();
    world.dispose();
  }
}
try {
  if (!flags.includes('--responsive'))
    await endgameCheck(
      'finish screens lead forward with primary actions',
      async (page) => {
        // Presentation fixtures exercise real menu handlers, not race mechanics.
        // The private probe exists only in this intercepted development response.
        await page.route('**/src/frontend/index.js*', async (route) => {
          const response = await route.fetch();
          const source = await response.text();
          const anchor = 'window.__VN_FRONTEND = {';
          assert.ok(
            source.includes(anchor),
            'result fixture diagnostics anchor exists',
          );
          await route.fulfill({
            response,
            body: source.replace(
              anchor,
              `${anchor}
          resultFixtureAudit: { returned: 0, retried: 0 },
          presentResultFixture(mode, id, result) {
            const audit = this.resultFixtureAudit;
            loadedId = selected = id; intent = sessionIntent = mode;
            lastResults = { ...result, mode }; sessionCup = false;
            rewardStart = profile(); earnedRewards = [];
            rewardContext = { mode, trackId: id }; resultsKey = '';
            game = {
              getSnapshot: () => ({ ship: { id: 'kestrel' } }),
              returnToSetup: () => { audit.returned++; },
              restartRace: () => { audit.retried++; },
              setSuspended() {}, clearInput() {}, hasSession: () => false, dispose() {},
            };
            setScreen('results');
          },
        `,
            ),
          });
        });
        await seedMenuPad(page, '__finishMenuPad');
        await page.goto(url('level=orbital&music=0'));
        await page.waitForFunction(
          () => !!window.__VN_FRONTEND?.presentResultFixture,
        );
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const careerBefore = (await front(page)).career;
        let returned = 0;
        for (const [mode, id, won] of [
          ['freestyle', 'zephyr-skywell', true],
          ['race', 'orbital', true],
          ['race', 'shatterline', true],
          ['time-trial', 'shatterline', true],
          ['eliminator', 'eliminator-glasswake', true],
          ['eliminator', 'eliminator-glasswake', false],
          ['interceptor', 'interceptor', true],
          ['interceptor', 'interceptor', false],
        ])
          for (const input of ['Enter', 'controller A']) {
            await page.setViewportSize({
              width: 1440,
              height: input === 'Enter' ? (mode === 'race' ? 760 : 900) : 600,
            });
            await page.evaluate(
              ({ mode, id, won, rivals }) =>
                window.__VN_FRONTEND.presentResultFixture(mode, id, {
                  won,
                  playerValid: true,
                  playerPosition: won ? 1 : 10,
                  elapsed: 65,
                  playerTotalTime: 65,
                  playerLapTimes: [65],
                  laps: 1,
                  shipId: 'kestrel',
                  standings: [
                    {
                      id: 'player',
                      name: 'You',
                      position: won ? 1 : 10,
                      finished: true,
                      valid: true,
                      totalTime: 65,
                    },
                    {
                      id: 'rook',
                      name: 'Rook',
                      position: won ? 2 : 1,
                      finished: true,
                      valid: true,
                      totalTime: won ? 66 : 64,
                    },
                    ...rivals.map(({ id, name }, index) => ({
                      id,
                      name,
                      position: index + 3,
                      finished: true,
                      valid: true,
                      totalTime: 67 + index,
                    })),
                  ],
                  score: 12500,
                  medal: 'Bronze',
                  improved: false,
                  bestChain: 1,
                  landed: 5,
                  clean: 5,
                  legs: Array.from({ length: 5 }, () => ({
                    reason: 'Clean catch',
                    tricks: [],
                    bank: 900,
                    clean: true,
                    landed: true,
                  })),
                  splits: [20, 40, 65],
                  splitDeltas: [null, null, null],
                  bestTime: 65,
                  health: won ? 0 : 193,
                  maxHealth: 700,
                  playerDamage: 400,
                  alliedDamage: 107,
                  hits: 100,
                }),
              {
                mode,
                id,
                won,
                rivals: mode === 'race' ? RACE_OPPONENTS.slice(1) : [],
              },
            );
            const label = `${mode} ${id} ${won ? 'win' : 'loss'} via ${input}`;
            const panel = page.locator('.result-panel');
            const actions = panel.locator('.results-actions');
            const appearance = await panel.evaluate((element) => {
              const { left, right } = element.getBoundingClientRect();
              return {
                centered: Math.abs((left + right) / 2 - innerWidth / 2) < 1,
                bevel: getComputedStyle(element, '::before').clipPath,
                headingFont: getComputedStyle(element.querySelector('h1'))
                  .fontFamily,
              };
            });
            assert.ok(appearance.centered, label);
            assert.match(appearance.bevel, /^polygon\(/, label);
            assert.match(appearance.headingFont, /Barlow Condensed/, label);
            if (mode === 'race' || mode === 'eliminator') {
              const colors = await panel
                .locator('li[data-racer]')
                .evaluateAll((rows) =>
                  rows.map((row) => getComputedStyle(row).backgroundColor),
                );
              assert.equal(
                new Set(colors).size,
                mode === 'race' ? RACE_FIELD_SIZE : 2,
                label,
              );
              for (const color of colors) assert.match(color, /\/ 0\.12\)$/u);
            }
            const primary = page.locator('.front-content .primary');
            assert.equal(await primary.count(), 1, label);
            assert.equal(
              await primary.getAttribute('data-action'),
              'change',
              label,
            );
            assert.equal(await primary.textContent(), 'Race setup →', label);
            assert.equal(
              await actions
                .locator('button')
                .first()
                .getAttribute('data-action'),
              'change',
              label,
            );
            assert.equal(
              await page.evaluate(() => document.activeElement.dataset.action),
              'change',
              label,
            );
            const visibility = await primary.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              const hit = document.elementFromPoint(
                (rect.left + rect.right) / 2,
                (rect.top + rect.bottom) / 2,
              );
              return {
                inside:
                  rect.top >= 0 &&
                  rect.left >= 0 &&
                  rect.bottom <= innerHeight &&
                  rect.right <= innerWidth,
                hittable: element === hit || element.contains(hit),
                rect: rect.toJSON(),
              };
            });
            assert.ok(
              visibility.inside && visibility.hittable,
              `${label}: primary is visible and clickable ${JSON.stringify(visibility)}`,
            );
            const retry = actions.locator('[data-action="retry-race"]');
            assert.equal(
              await retry.evaluate((el) => el.classList.contains('primary')),
              false,
              label,
            );
            assert.doesNotMatch(await retry.textContent(), /→/, label);
            if (mode === 'race') {
              const list = panel.locator('.results-list');
              await list.focus();
              if (input === 'Enter') await page.keyboard.press('ArrowDown');
              else await tapMenuPad(page, '__finishMenuPad', 13);
              assert.ok(
                await list.evaluate(
                  (el) => el === document.activeElement && el.scrollTop > 0,
                ),
                `${label}: arrow scrolls the standings while retaining focus`,
              );
              if (input === 'Enter') await page.keyboard.press('ArrowUp');
              else {
                await tapMenuPad(page, '__finishMenuPad', 12);
                await tapMenuPad(page, '__finishMenuPad', 12);
                assert.ok(
                  await page.evaluate(() =>
                    document.activeElement.matches('#front-shell button'),
                  ),
                  `${label}: controller can leave the top of the standings`,
                );
              }
              await primary.focus();
            }
            if (input === 'Enter') await page.keyboard.press('Enter');
            else await tapMenuPad(page, '__finishMenuPad', 0);
            const state = await front(page);
            assert.deepEqual(
              [state.screen, state.intent, state.selected, state.loadedId],
              ['home', mode, id, id],
              label,
            );
            assert.deepEqual(
              await page.evaluate(
                () => window.__VN_FRONTEND.resultFixtureAudit,
              ),
              { returned: ++returned, retried: 0 },
              label,
            );
          }
        assert.deepEqual(
          (await front(page)).career,
          careerBefore,
          'presentation fixtures never award progress',
        );
        assert.equal(
          await page.evaluate(() => !!window.__VN),
          false,
          'result actions never construct a world',
        );
      },
    );
  if (!flags.includes('--responsive'))
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1100, height: 620 },
    ])
      await check(
        `transparent menu headers clip scrolling content desktop ${viewport.width}×${viewport.height}`,
        async (page) => {
          const frame = () =>
            page.evaluate(
              () =>
                new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                ),
            );
          const exercise = async (label) => {
            await frame();
            const measure = () =>
              page.evaluate(() => {
                const shell = document.querySelector('#front-shell');
                const header = shell.querySelector('.menu-topbar');
                const content = shell.querySelector(
                  '.front-content, .entry-page',
                );
                const h = header.getBoundingClientRect(),
                  s = shell.getBoundingClientRect();
                const backdrop = shell
                  .querySelector('.menu-backdrop canvas')
                  .getBoundingClientRect();
                const bay = shell.querySelector('.garage-bay');
                const model = shell
                  .querySelector('.garage-model')
                  ?.getBoundingClientRect();
                const wheelTarget = document.elementFromPoint(
                  innerWidth / 2,
                  (s.top + innerHeight) / 2,
                );
                const leaks = [s.top - 1, h.bottom - 1].some((y) =>
                  [0.25, 0.5, 0.75].some((x) =>
                    content.contains(
                      document.elementFromPoint(innerWidth * x, y),
                    ),
                  ),
                );
                return {
                  shellTop: s.top,
                  header: [h.left, h.top, h.right, h.bottom],
                  headerBackground: getComputedStyle(header).backgroundColor,
                  backdrop: [
                    backdrop.left,
                    backdrop.top,
                    backdrop.right,
                    backdrop.bottom,
                  ],
                  bay: bay?.getBoundingClientRect().toJSON(),
                  model: model?.toJSON(),
                  viewport: [0, 0, innerWidth, innerHeight],
                  leaks,
                  scrollTop: shell.scrollTop,
                  scrollable: shell.scrollHeight > shell.clientHeight + 1,
                  wheelTarget: [wheelTarget?.tagName, wheelTarget?.className],
                  overflow: getComputedStyle(shell).overflowY,
                  scrollHeight: shell.scrollHeight,
                  clientHeight: shell.clientHeight,
                };
              });
            const before = await measure();
            assert.ok(
              before.shellTop >= before.header[3] + 4,
              `${label}: content clip clears the header`,
            );
            assert.equal(
              before.headerBackground,
              'rgba(0, 0, 0, 0)',
              `${label}: header stays transparent`,
            );
            assert.ok(
              before.backdrop.every(
                (value, i) => Math.abs(value - before.viewport[i]) <= 1,
              ),
              `${label}: fixed backdrop still covers the full viewport`,
            );
            if (before.bay) {
              const { bay, model } = before;
              const middle = model.top + model.height / 2;
              assert.ok(
                bay.left <= model.left &&
                  bay.right >= model.right &&
                  bay.top <= middle &&
                  bay.bottom >= middle,
                'Hangar spans the ship preview',
              );
            }
            await page.mouse.move(
              viewport.width / 2,
              (before.shellTop + viewport.height) / 2,
            );
            // End the previous page's wheel gesture before targeting this one.
            await page.waitForTimeout(150);
            // A fresh tab can reach layout before Chrome commits its compositor
            // scroll node. Retry real wheel input rather than assigning scrollTop.
            for (let attempt = 0; attempt < 3; attempt++) {
              await page.mouse.wheel(0, viewport.height * 2);
              if (!before.scrollable) break;
              const moved = await page
                .waitForFunction(
                  () => document.querySelector('#front-shell').scrollTop > 0,
                  null,
                  { timeout: 500 },
                )
                .then(
                  () => true,
                  () => false,
                );
              if (moved) break;
              assert.ok(
                attempt < 2,
                `${label}: wheel did not move the scrollable page (${JSON.stringify(before)})`,
              );
            }
            await frame();
            const after = await measure();
            assert.ok(
              after.header.every(
                (value, i) => Math.abs(value - before.header[i]) <= 1,
              ),
              `${label}: scrolling never moves the fixed header`,
            );
            assert.equal(
              after.leaks,
              false,
              `${label}: scrolled page content cannot hit-test above its clip`,
            );
            const first = page
              .locator(
                ':is(.front-content, .entry-page) :is(button, input, select, summary):not(:disabled):visible',
              )
              .first();
            await first.focus();
            await page.keyboard.press('Tab');
            await page.keyboard.press('Shift+Tab');
            await first.evaluate((element) =>
              element.scrollIntoView({ block: 'nearest', inline: 'nearest' }),
            );
            await frame();
            assert.ok(
              await first.evaluate((element) => {
                const shell = document
                  .querySelector('#front-shell')
                  .getBoundingClientRect();
                const box = element.getBoundingClientRect(),
                  style = getComputedStyle(element);
                const ring = Math.max(
                  0,
                  parseFloat(style.outlineWidth) +
                    parseFloat(style.outlineOffset),
                );
                return (
                  element === document.activeElement &&
                  box.top - ring >= shell.top - 1 &&
                  box.bottom + ring <= shell.bottom + 1 &&
                  element.contains(
                    document.elementFromPoint(
                      box.left + box.width / 2,
                      box.top + box.height / 2,
                    ),
                  )
                );
              }),
              `${label}: keyboard focus and its ring remain fully visible after scrolling upward`,
            );
          };
          await page.goto(url('level=orbital&music=0'));
          await fleetReady(page);
          await exercise('Race');
          await page.locator('[data-action="records"]').click();
          await exercise('Records');
          for (const [action, label] of [
            ['career', 'Career'],
            ['settings', 'Settings'],
            ['garage-tab', 'Garage'],
          ]) {
            await page
              .locator(`.menu-top-tabs [data-action="${action}"]`)
              .click();
            if (action === 'garage-tab')
              await page.locator('.ship-preview[data-state="ready"]').waitFor();
            await exercise(label);
          }
          await page
            .locator('.menu-top-tabs [data-action="switch-career"]')
            .click();
          await page.locator('[data-entry-stage="profiles"]').waitFor();
          await exercise('Startup Careers');
          await page
            .locator('.entry-topbar [data-entry-action="settings"]')
            .click();
          await page.locator('[data-entry-stage="settings"]').waitFor();
          await exercise('Startup Settings');
        },
        viewport,
      );
  if (!flags.includes('--responsive')) {
    await check(
      'Trophy Room cards keep their height after a win',
      async (page) => {
        const heights = async (stage) => {
          await page.goto(url(`campaign=${stage}&music=0`));
          await page.locator('[data-action="saga-trophies"]').press('Enter');
          const room = page.locator('.saga-cups');
          await room.waitFor();
          assert.equal(await room.locator('.won').count(), stage === 9 ? 1 : 0);
          assert.doesNotMatch(await room.innerText(), /\bwon\b/i);
          return room.evaluate(async (grid) => {
            await Promise.all(
              [...grid.querySelectorAll('img')].map((img) => img.decode()),
            );
            await document.fonts.ready;
            return [...grid.children].map(
              (card) => card.getBoundingClientRect().height,
            );
          });
        };
        assert.deepEqual(await heights(6), await heights(9));
      },
    );
    for (const width of [1440, 1100])
      await check(
        `menu spacing stays stable across desktop heights ${width}`,
        async (page) => {
          await page.goto(url('level=orbital'));
          await fleetReady(page);
          const previewWidths = await page.evaluate(async () => {
            const hero = document.querySelector('.circuit-hero img');
            const card = document.querySelector('.circuit-card.selected img');
            await Promise.all([hero.decode(), card.decode()]);
            return [hero.naturalWidth, card.naturalWidth];
          });
          assert.deepEqual(
            previewWidths,
            [2048, 640],
            'high-resolution hero and lightweight track card',
          );
          assert.equal(
            await page.locator('.race-menu img[src$="-trophy.webp"]').count(),
            0,
            'Quick Race setup leaves trophies in the campaign Trophy Room',
          );
          await trackFilter(page, 'Hard').click();
          let tallHero;
          for (const height of [900, 720, 600]) {
            await page.setViewportSize({ width, height });
            const layout = await page.evaluate(async () => {
              await document.fonts.ready;
              await new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              );
              const rect = (selector) =>
                document.querySelector(selector).getBoundingClientRect();
              const shell = document.querySelector('#front-shell');
              const modes = rect('.mode-picker');
              const picker = rect(
                '.menu-picker > .course-sources, .circuit-picker-panel',
              );
              return {
                inset: picker.left - modes.right,
                offset: picker.top - modes.top,
                filterOffset: rect('[data-track-challenge]').left - picker.left,
                hero: rect('.circuit-hero').height,
                overflow: shell.scrollHeight - shell.clientHeight,
              };
            });
            tallHero ??= layout.hero;
            const size = `${width}×${height}`;
            assert.ok(
              layout.inset > 0 && layout.inset <= 48,
              `${size}: setup gap`,
            );
            assert.ok(Math.abs(layout.offset) <= 1, `${size}: aligned columns`);
            assert.ok(
              Math.abs(layout.filterOffset) <= 1,
              `${size}: difficulty buttons begin at the left edge of the picker`,
            );
            assert.ok(layout.hero >= 180, `${size}: usable preview`);
            if (height === 600)
              assert.ok(
                layout.hero < tallHero,
                `${size}: preview adapts to height`,
              );
            assert.ok(
              layout.overflow <= 1,
              `${size}: all tracks fit without scrolling`,
            );
            await menuFits(page);
          }
        },
        { width, height: 900 },
      );
    await check(
      'menu spacing stays stable across desktop heights header width fallback',
      async (page) => {
        await page.goto(url('level=orbital'));
        await fleetReady(page);
        await page.locator('[data-music-player]').waitFor();
        let titleTop;
        // Resize one desktop context: the narrow sample checks CSS, not touch input.
        for (const width of [820, 760, 640, 540, 390]) {
          await page.setViewportSize({ width, height: 900 });
          const layout = await page.evaluate(async () => {
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
            const rect = (selector) => {
              const { top, right, bottom, left } = document
                .querySelector(selector)
                .getBoundingClientRect();
              return { top, right, bottom, left };
            };
            const tabs = document.querySelector('.menu-top-tabs');
            return {
              title: rect('.menu-topbar > .menu-wordmark'),
              tunes: rect('[data-music-player]'),
              tabs: rect('.menu-top-tabs'),
              rows: new Set(
                [...tabs.children].map(
                  (tab) => tab.getBoundingClientRect().top,
                ),
              ).size,
              overflow: getComputedStyle(tabs).overflowX,
            };
          });
          titleTop ??= layout.title.top;
          if (width >= 540)
            assert.ok(
              Math.abs(layout.title.top - titleTop) <= 1,
              `${width}px: the title stays on the original top row while Tunes fits`,
            );
          for (const [label, box] of Object.entries(layout).filter(
            ([, box]) => typeof box === 'object',
          ))
            assert.ok(
              box.left >= 0 &&
                box.right <= width + 1 &&
                box.top >= 0 &&
                box.bottom <= 900,
              `${width}px: ${label} stays inside the viewport`,
            );
          assert.ok(
            layout.title.right <= layout.tunes.left ||
              layout.title.bottom <= layout.tunes.top ||
              layout.tunes.bottom <= layout.title.top,
            `${width}px: title and Tunes never overlap`,
          );
          assert.ok(
            layout.tabs.top >= layout.title.bottom - 1,
            `${width}px: tabs stay below the title`,
          );
          assert.equal(
            layout.rows,
            1,
            `${width}px: tabs stay on a single reachable row`,
          );
          assert.equal(
            layout.overflow,
            'auto',
            `${width}px: narrow navigation retains native scrolling`,
          );
        }
      },
      { width: 820, height: 900 },
    );
  }
  if (!flags.includes('--responsive')) {
    await fleetCheck(
      'Garage paint, ship history and controller round trip',
      async (page) => {
        await seedMenuPad(page, 'garagePad');
        const tap = (index) => tapMenuPad(page, 'garagePad', index);
        const career = async () => (await front(page)).career.state;
        const openGarage = async () => {
          await page.goto(url('level=orbital&tab=race&music=0'));
          await page.locator('.race-menu [data-action="ship-step"]').click();
          await page.locator('.ship-preview[data-state="ready"]').waitFor();
        };
        await openGarage();
        const section = (name) =>
          page.locator(`button[data-section="${name}"]`);
        const paint = (key, value) =>
          page.locator(`[data-paint="${key}"][data-value="${value}"]`);
        const kestrel = page.locator('button[data-ship="kestrel"]');
        const needle = page.locator('button[data-ship="needle"]');
        const previewCanvas = page.locator('.ship-preview canvas');
        const rotorAngles = () =>
          page.locator('.garage-rotor').evaluateAll((rings) =>
            rings.map((ring) => {
              const m = new DOMMatrix(getComputedStyle(ring).transform);
              // The depth components share the lens tilt and ignore screen offsets.
              return Number(Math.atan2(m.m13, m.m23).toFixed(3));
            }),
          );
        const homeAngles = await rotorAngles();
        assert.equal(homeAngles.length, 3);
        assert.ok(homeAngles.every((angle) => angle === 0));
        assert.equal(
          await page
            .locator('.garage-rotor circle')
            .first()
            .evaluate((el) => getComputedStyle(el).fill),
          'none',
          'Track map styles must not fill in the turntable',
        );
        const frame = await previewCanvas.boundingBox();
        const cx = frame.x + frame.width / 2;
        const cy = frame.y + frame.height / 2;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.move(cx + 100, cy, { steps: 6 });
        await page.mouse.up();
        const turned = await rotorAngles();
        assert.ok(turned[0] < -0.1 && turned.every((a) => a === turned[0]));
        // Inspect the seated pilot from a turned hull. Preserve both the
        // renderer and the driver's view when applying a different helmet.
        const originalCanvas = await previewCanvas.elementHandle();
        const pilots = page.locator('.garage-pilots');
        await pilots.press('Enter');
        await page.locator('.garage-helmets [data-finish]:focus').waitFor();
        await tap(13);
        const focused = page.locator('[data-finish]:focus');
        const helmet = await focused.getAttribute('data-finish');
        await tap(0);
        assert.equal((await career()).pilotStyle, helmet);
        assert.ok(await originalCanvas.evaluate((el) => el.isConnected));
        await previewCanvas.press('ArrowUp');
        await tap(1);
        await page.locator('.garage-pilots:focus').waitFor();
        await page.waitForFunction((yaw) => {
          const rotor = document.querySelector('.garage-rotor');
          const m = new DOMMatrix(getComputedStyle(rotor).transform);
          return Math.abs(Math.atan2(m.m13, m.m23) - yaw) < 0.001;
        }, turned[0]);
        assert.ok(await originalCanvas.evaluate((el) => el.isConnected));
        await originalCanvas.dispose();
        await section('statistics').click();
        assert.deepEqual(
          await rotorAngles(),
          turned,
          'Tabs keep the deck angle',
        );
        await previewCanvas.press('Home');
        await section('equipment').click();
        const resetAngles = await rotorAngles();
        assert.ok(
          resetAngles.length === 3 && resetAngles.every((a) => a === 0),
          'Home resets all rings',
        );
        const expectKestrel = async () => {
          const { shipId, preview } = await front(page);
          assert.equal(shipId, 'kestrel');
          assert.equal(preview.selected, 'kestrel');
          assert.equal(await kestrel.getAttribute('aria-pressed'), 'true');
          assert.equal(await needle.getAttribute('aria-pressed'), 'false');
          assert.equal(
            await page.locator('.ship-details h1').textContent(),
            'Kestrel',
          );
          assert.equal(await page.locator('.garage-entry').count(), 0);
        };
        // Cross another hull and the gap on the way to Appearance. Every edit
        // must still go to the confirmed race entry.
        await kestrel.click();
        await page.waitForFunction(
          () => window.__VN_FRONTEND.getState().preview?.selected === 'kestrel',
        );
        await needle.hover();
        await expectKestrel();
        const left = await needle.boundingBox();
        const right = await kestrel.boundingBox();
        const tab = await section('appearance').boundingBox();
        await page.mouse.move(
          (left.x + left.width + right.x) / 2,
          left.y + left.height / 2,
        );
        await expectKestrel();
        await needle.hover();
        await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2, {
          steps: 12,
        });
        await section('appearance').click();
        const leftEdges = await page
          .locator(
            '.menu-topbar .menu-wordmark, .ship-details h1, .garage-liveries',
          )
          .evaluateAll((elements) =>
            elements.map((el) => el.getBoundingClientRect().left),
          );
        assert.equal(leftEdges.length, 3);
        assert.ok(Math.max(...leftEdges) - Math.min(...leftEdges) < 1);
        await paint('livery', 'tidal').click();
        await expectKestrel();
        assert.equal((await career()).appearances.kestrel.livery, 'tidal');
        assert.equal((await career()).appearances.needle, undefined);
        await section('equipment').click();
        await page.mouse.move(0, 0);
        await kestrel.focus();
        for (const key of [13, 15, 0, 13, 13, 15, 13, 14]) await tap(key);
        assert.deepEqual((await career()).tuning.kestrel, {
          power: 1,
          grip: -1,
        });
        await page.locator('[data-tune="grip"]').press('ArrowLeft');
        const knob = page.locator('[data-spoke="power"] circle');
        assert.equal(
          await page.locator('.tune-dial [stroke-dasharray]').count(),
          0,
        );
        const point = await knob.evaluate((el) => {
          const m = el.getScreenCTM();
          return [m.e, m.f + m.d * el.cy.baseVal.value, m.d];
        });
        await page.mouse.move(point[0], point[1]);
        await page.mouse.down();
        await page.mouse.move(point[0] + 10, point[1] - 50 * point[2], {
          steps: 5,
        });
        await page.mouse.up();
        assert.deepEqual((await career()).tuning.kestrel, {
          power: 3,
          grip: -2,
        });
        assert.deepEqual(
          await page
            .locator('.performance-stat.is-tuning')
            .evaluateAll((rows) => rows.map((row) => row.dataset.stat)),
          ['speed', 'acceleration'],
        );
        const delta = (stat) =>
          page.locator(`[data-stat="${stat}"] .tune-value`).textContent();
        assert.match(await delta('speed'), /↑/);
        assert.match(await delta('acceleration'), /↓/);
        const speedTotal = page.locator('[data-stat="speed"] .stat-total');
        const tunedSpeed = await speedTotal.textContent();
        assert.equal(
          await page.locator('.tune-readout, .tune-summary').count(),
          0,
        );
        const bay = page.locator('.garage-bay');
        const framing = await bay.boundingBox();
        await section('equipment').click();
        assert.equal(await speedTotal.textContent(), tunedSpeed);
        assert.deepEqual(await bay.boundingBox(), framing);
        assert.equal(
          await page.locator('[data-stat="speed"] .stat-tuning.gain').count(),
          1,
        );
        assert.equal(
          await page
            .locator('[data-stat="acceleration"] .stat-tuning.loss')
            .count(),
          1,
        );
        await section('tuning').click();
        await needle.press('Enter');
        assert.equal(
          await page.locator('[data-tune="power"]').inputValue(),
          '0',
        );
        await kestrel.press('Enter');
        assert.equal(
          await page.locator('[data-tune="power"]').inputValue(),
          '3',
        );
        await page.locator('[data-reset-tuning]').press('Enter');
        assert.deepEqual((await career()).tuning, {});
        assert.equal(await delta('speed'), '');
        assert.ok(Number(await speedTotal.textContent()) < Number(tunedSpeed));
        await section('tuning').focus();
        // Enter Appearance, move left from Primary to the applied livery,
        // then up from Tidal to Ember.
        for (const key of [15, 0, 13, 14, 12, 0]) await tap(key);
        assert.equal(
          await section('appearance').getAttribute('aria-pressed'),
          'true',
        );
        assert.equal((await career()).appearances.kestrel.livery, 'ember');
        await tap(15);
        assert.equal(
          await paint('channel', 'primary').evaluate(
            (button) => button === document.activeElement,
          ),
          true,
        );
        await paint('livery', 'aureus').press('Enter');
        assert.match(
          await page.locator('.paint-status').textContent(),
          /World Champion/,
        );
        assert.equal((await career()).appearances.kestrel.livery, 'ember');
        await paint('color', 9).press('Enter');
        await paint('channel', 'secondary').press('Enter');
        await paint('color', 5).press('Enter');
        await paint('channel', 'secondary').focus();
        await tap(15);
        await tap(0);
        assert.equal(
          await paint('channel', 'panel').getAttribute('aria-pressed'),
          'true',
        );
        await paint('color', 2).press('Enter');
        await paint('channel', 'exhaust').click();
        await paint('color', 8).click();
        assert.equal((await career()).appearances.kestrel.wake, '#ff7929');
        await paint('channel', 'wake').press('Enter');
        await paint('color', 6).press('Enter');
        await paint('channel', 'gloves').press('Enter');
        await page
          .locator('.ship-preview[data-pilot][data-state="ready"]')
          .waitFor();
        await paint('color', 7).press('Enter');
        await paint('channel', 'jacket').press('Enter');
        await paint('color', 10).press('Enter');
        await paint('finish', 'metallic').press('Enter');
        await page
          .locator('.ship-preview:not([data-pilot])[data-state="ready"]')
          .waitFor();
        await paint('stripe', 'twin').press('Enter');
        await paint('decal', 'star').press('Enter');
        await tap(13);
        await page.locator('select[data-number]:focus').waitFor();
        await tap(15);
        const look = {
          primary: '#3156e4',
          secondary: '#ffc234',
          panel: '#252b36',
          exhaust: '#4bd3ff',
          wake: '#a5ee45',
          gloves: '#05ceac',
          jacket: '#9650e8',
          finish: 'metallic',
          stripe: 'twin',
          decal: 'star',
          number: 0,
          livery: 'custom',
        };
        assert.deepEqual((await career()).appearances.kestrel, look);
        await page.locator('select[data-number]').press('ArrowRight');
        look.number = 1;
        const control = (name) => page.locator('[data-look="' + name + '"]');
        for (const key of [13, 13, 15, 0, 15, 15, 0]) await tap(key);
        assert.deepEqual((await career()).savedLooks.kestrel[1], look);
        await control('reset').press('Enter');
        assert.equal((await career()).appearances.kestrel, undefined);
        await control('load').press('Enter');
        assert.deepEqual((await career()).appearances.kestrel, look);
        await kestrel.focus();
        await page.keyboard.press('ArrowLeft');
        assert.equal(
          await needle.evaluate((el) => document.activeElement === el),
          true,
        );
        await expectKestrel();
        assert.equal(await control('load').isEnabled(), true);
        await paint('color', 2).press('Enter');
        assert.equal((await career()).appearances.kestrel.primary, '#252b36');
        assert.equal((await career()).appearances.needle, undefined);
        await control('load').press('Enter');
        await needle.press('Enter');
        assert.equal(await control('load').isDisabled(), true);
        await paint('livery', 'tidal').press('Enter');
        assert.equal((await front(page)).shipId, 'needle');
        await kestrel.press('Enter');
        await openGarage();
        const saved = await career();
        assert.deepEqual(saved.appearances.kestrel, look);
        assert.equal(saved.appearances.needle.livery, 'tidal');
        assert.deepEqual(saved.savedLooks.kestrel, [null, look, null]);
        await section('appearance').press('Enter');
        assert.equal(
          await page.locator('select[data-number]').inputValue(),
          '1',
        );
        await paint('livery', 'factory').press('Enter');
        assert.equal((await career()).appearances.kestrel, undefined);
        await paint('livery', 'tidal').press('Enter');
        await section('appearance').focus();
        await tap(15);
        await tap(0);
        await page.locator('.garage-stats-empty').waitFor();
        await tap(1);
        await page.locator('[data-action="ship-step"]:focus').waitFor();
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.keyboard.down('w');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().vehicle.speed > 8,
        );
        await page.keyboard.up('w');
        await page.evaluate(() => window.__VN.pause());
        const run = (await career()).shipStats.kestrel;
        assert.equal(run.entries, 1);
        assert.ok(run.distanceM > 0 && run.peakKmh > 0);
        assert.equal(run.wins, 0);
        await openGarage();
        await section('statistics').press('Enter');
        assert.equal(
          await page.locator('.garage-stats dd').first().textContent(),
          '1',
        );
        assert.deepEqual((await career()).shipStats.kestrel, run);
        await needle.focus();
        assert.equal(
          await page.locator('.garage-stats dd').first().textContent(),
          '1',
        );
        await tap(0);
        assert.equal(
          await page.locator('.garage-stats dd').first().textContent(),
          '0',
        );
        await kestrel.click();
        // Populate a second page through the real profile reader, without driving five laps.
        await page.evaluate((key) => {
          const profile = JSON.parse(localStorage.getItem(key));
          profile.shipStats.kestrel.bests = {
            orbital: 45,
            nacre: 52,
            worldspire: 61,
            zephyr: 72,
            shatterline: 41,
          };
          localStorage.setItem(key, JSON.stringify(profile));
        }, careerPrefix + PROFILE_KEY);
        await openGarage();
        await section('statistics').press('Enter');
        const records = page.locator('.garage-stats li');
        assert.equal(await records.count(), 4);
        for (const key of [13, 15, 0]) await tap(key);
        assert.equal(await records.count(), 1);
        assert.equal(await page.locator('[data-dir=next]:focus').count(), 1);
        await page.keyboard.press('ArrowLeft');
        await page.keyboard.press('Enter');
        assert.equal(await records.count(), 4);
      },
    );
  }

  const summaryViewports = [
    ...(!flags.includes('--responsive')
      ? [
          { width: 1440, height: 900 },
          { width: 1100, height: 700 },
        ]
      : []),
    ...(!flags.includes('--desktop')
      ? [
          { width: 390, height: 844 },
          { width: 320, height: 700 },
          { width: 844, height: 390 },
        ]
      : []),
  ];
  for (const viewport of summaryViewports)
    await check(
      `summary button accents and compact Garage entry ${viewport.width}×${viewport.height}`,
      async (page) => {
        await page.addInitScript(() => {
          window.__summaryPad = {
            id: 'Synthetic summary controller',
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
            value: () => [window.__summaryPad],
          });
        });
        const frame = () =>
          page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(resolve)),
          );
        const tap = async (index) => {
          for (const pressed of [true, false]) {
            await page.evaluate(
              ({ index, pressed }) => {
                window.__summaryPad.buttons[index] = {
                  pressed,
                  value: Number(pressed),
                };
              },
              { index, pressed },
            );
            await frame();
            await frame();
          }
        };
        const layout = async () => {
          const result = await page.evaluate(() => {
            const shell = document.querySelector('#front-shell');
            return {
              horizontal: shell.scrollWidth - shell.clientWidth,
              document: document.documentElement.scrollWidth - innerWidth,
              tabRows: new Set(
                [...shell.querySelectorAll('.menu-top-tabs button')].map(
                  (tab) => tab.getBoundingClientRect().top,
                ),
              ).size,
            };
          });
          assert.ok(
            result.horizontal <= 1 && result.document <= 1,
            'summary and Garage layouts do not overflow horizontally',
          );
          assert.equal(
            result.tabRows,
            1,
            'top-level navigation stays on one row',
          );
        };
        const garage = async () => {
          await page.locator('.ship-preview[data-state="ready"]').waitFor();
          assert.ok(
            (await page.locator('.garage-bay').boundingBox()).height > 100,
            'The turntable has a visible area behind the hull',
          );
          assert.deepEqual(
            await page.locator('.garage-sections button').allTextContents(),
            ['Equipment', 'Tuning', 'Appearance', 'Statistics'],
          );
          assert.equal(
            await page
              .locator('.dedicated-garage')
              .getByText(/^Choose (?:your )?ship$/)
              .count(),
            0,
          );
          const gap = await page
            .locator('.dedicated-garage')
            .evaluate((main) => {
              const content = main.querySelector('.garage-layout');
              return (
                content.getBoundingClientRect().top -
                main.getBoundingClientRect().top -
                Number.parseFloat(getComputedStyle(main).paddingTop)
              );
            });
          assert.ok(
            gap >= -1 && gap <= 8,
            `Garage begins directly below its normal header clearance (${gap}px extra)`,
          );
          assert.ok(
            (await page.locator('.ship-details h1').textContent()).trim()
              .length > 0,
            'the selected ship name remains visible',
          );
          await layout();
        };
        await page.goto(url('level=orbital&music=0'));
        await page.locator('.mode-picker').waitFor();
        for (const action of ['circuits', 'ship-step']) {
          const summarySelector = `.menu-selection[data-action="${action}"]`;
          const summary = page.locator(summarySelector);
          const accent = 'rgb(239, 57, 57)';
          const accentSettled = () =>
            page.waitForFunction(
              ({ selector, color }) =>
                getComputedStyle(document.querySelector(selector), '::before')
                  .borderLeftColor === color,
              { selector: summarySelector, color: accent },
            );
          await page.mouse.move(0, 0);
          await page.evaluate(() => document.activeElement?.blur());
          const before = await summary.evaluate((button) => {
            const style = getComputedStyle(button),
              edge = getComputedStyle(button, '::before'),
              rect = button.getBoundingClientRect();
            return {
              left: rect.left,
              right: rect.right,
              width: rect.width,
              padding: Number.parseFloat(style.paddingLeft),
              border: Number.parseFloat(edge.borderLeftWidth),
            };
          });
          assert.equal(
            before.padding,
            viewport.width <= 760 ? 12 : 14,
            'summary uses the career row left padding',
          );
          assert.equal(
            before.border,
            2,
            'summary reserves its left accent width',
          );
          assert.ok(
            before.left >= 0 && before.right <= viewport.width + 1,
            'padded summary remains inside the viewport',
          );
          await summary.hover();
          await accentSettled();
          assert.equal(
            await summary.evaluate(
              (button) => getComputedStyle(button, '::before').borderLeftColor,
            ),
            accent,
            'hover lights the red left accent',
          );
          await page.mouse.move(0, 0);
          await page.keyboard.press('Tab');
          await summary.focus();
          await accentSettled();
          const focused = await summary.evaluate((button) => ({
            color: getComputedStyle(button, '::before').borderLeftColor,
            width: button.getBoundingClientRect().width,
          }));
          assert.equal(
            focused.color,
            accent,
            'keyboard focus lights the same accent',
          );
          assert.equal(
            focused.width,
            before.width,
            'hover/focus do not shift the summary',
          );
          if (viewport.width < 760 || viewport.height < 500)
            await summary.tap();
          else await page.keyboard.press('Enter');
          assert.equal(
            (await front(page)).screen,
            action === 'ship-step' ? 'setup' : 'circuits',
          );
          if (action === 'ship-step') {
            await garage();
            for (const name of [
              'equipment',
              'tuning',
              'appearance',
              'statistics',
            ]) {
              const button = page.locator(`button[data-section="${name}"]`);
              if (viewport.width < 760 || viewport.height < 500)
                await button.tap();
              else await button.press('Enter');
              assert.equal(await button.getAttribute('aria-pressed'), 'true');
              await layout();
            }
          }
          await layout();
          await page.keyboard.press('Escape');
          assert.equal((await front(page)).screen, 'home');
          assert.equal(
            await summary.evaluate(
              (button) => button === document.activeElement,
            ),
            true,
            'keyboard Back restores the summary launcher',
          );
          await tap(0);
          assert.equal(
            (await front(page)).screen,
            action === 'ship-step' ? 'setup' : 'circuits',
          );
          if (action === 'ship-step') {
            await garage();
            if (viewport.width === 1440) {
              await tap(13);
              await page
                .locator('button[data-section="equipment"]:focus')
                .waitFor();
              await tap(14);
              await page.locator('.garage-upgrade:focus').waitFor();
              await tap(14);
              const preview = page.locator('.ship-preview canvas');
              await page.locator('.ship-preview canvas:focus').waitFor();
              await preview.evaluate((canvas) => {
                canvas.dataset.handledKeys = '';
                canvas.addEventListener('keydown', (event) => {
                  if (event.defaultPrevented)
                    canvas.dataset.handledKeys += `${event.code} `;
                });
              });
              await tap(14);
              await tap(0);
              assert.equal(
                await preview.getAttribute('data-handled-keys'),
                'ArrowLeft Enter ',
                'controller rotates and resets the focused preview',
              );
              await tap(13);
              await page
                .locator('button[data-section="equipment"]:focus')
                .waitFor();
              await tap(14);
              await page.locator('.garage-upgrade:focus').waitFor();
              await tap(1);
              assert.equal(
                await page
                  .locator('.garage-upgrade:focus')
                  .getAttribute('aria-expanded'),
                'false',
                'controller Back closes Garage upgrade details before leaving',
              );
            }
          }
          await tap(1);
          assert.equal((await front(page)).screen, 'home');
          assert.equal(
            await summary.evaluate(
              (button) => button === document.activeElement,
            ),
            true,
            'controller Back restores the summary launcher',
          );
          assert.equal(await page.locator('canvas#world').count(), 0);
          assert.equal(
            await page.evaluate(() => !!window.__VN),
            false,
            'summary selection never constructs a level',
          );
          await layout();
        }
      },
      viewport,
    );
  const loadingViewports = [
    ...(!flags.includes('--responsive') ? [{ width: 1440, height: 900 }] : []),
    ...(!flags.includes('--desktop')
      ? [
          { width: 390, height: 844 },
          { width: 844, height: 390 },
        ]
      : []),
  ];
  for (const viewport of loadingViewports)
    await check(
      `loading holds the menu backdrop and restores cancellation focus ${viewport.width}×${viewport.height}`,
      async (page) => {
        await page.goto(url('level=orbital&music=0'));
        await page.locator('.menu-backdrop canvas').waitFor();
        await page.evaluate(() => {
          window.loadingBackdropCanvas = document.querySelector(
            '.menu-backdrop canvas',
          );
        });
        let release;
        const gate = new Promise((resolve) => {
          release = resolve;
        });
        await page.route(
          /\/(?:src\/core\/game\.js|assets\/game-[^/]+\.js)(?:\?|$)/,
          async (route) => {
            await gate;
            await route.continue().catch(() => {});
          },
        );
        try {
          const launch = page.locator('[data-action="launch"]');
          await launch.focus();
          if (viewport.width < 760 || viewport.height < 500) await launch.tap();
          else await page.keyboard.press('Enter');
          assert.equal((await front(page)).screen, 'loading');
          const presentation = await page.evaluate(() => {
            const shell = document.querySelector('#front-shell');
            const canvas = shell.querySelector('.menu-backdrop canvas');
            const backdrop = canvas?.parentElement;
            const box = canvas?.getBoundingClientRect();
            return {
              retained: canvas === window.loadingBackdropCanvas,
              isolation: getComputedStyle(shell).isolation,
              layout: getComputedStyle(shell).display,
              depth: getComputedStyle(backdrop).zIndex,
              box: box?.toJSON(),
            };
          });
          assert.equal(
            presentation.retained,
            true,
            'loading reuses the exact menu canvas',
          );
          assert.equal(
            presentation.isolation,
            'isolate',
            'negative backdrop stays inside its shell',
          );
          assert.equal(
            presentation.layout,
            'flex',
            'loading keeps its existing flex layout',
          );
          assert.equal(
            presentation.depth,
            '-1',
            'backdrop stays behind loading controls',
          );
          assert.equal(presentation.box.x, 0);
          assert.equal(presentation.box.y, 0);
          assert.equal(presentation.box.width, viewport.width);
          assert.equal(presentation.box.height, viewport.height);
          assert.ok(await page.locator('.menu-backdrop canvas').isVisible());
          const frame = () =>
            page.evaluate(() => window.loadingBackdropCanvas.toDataURL());
          const first = await frame();
          const card = page.locator('.loading-card');
          const opacity = () =>
            card.evaluate((element) => getComputedStyle(element).opacity);
          const initialOpacity = await opacity();
          await page.waitForTimeout(250);
          assert.equal(
            await frame(),
            first,
            'loading holds the last menu wave frame while its import waits',
          );
          assert.equal(
            await opacity(),
            initialOpacity,
            'the preview keeps a steady brightness',
          );
          await page.emulateMedia({ reducedMotion: 'reduce' });
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
          const still = await frame();
          await page.waitForTimeout(180);
          assert.ok(
            (await frame()) === still,
            'loading continues to respect reduced motion',
          );
          if (viewport.width < 760 || viewport.height < 500)
            await page.locator('[data-action="cancel"]').tap();
          else await page.keyboard.press('Escape');
          assert.equal((await front(page)).screen, 'home');
          assert.equal(
            await launch.evaluate(
              (control) => control === document.activeElement,
            ),
            true,
            'cancel restores the launching control',
          );
          assert.equal(
            await page.evaluate(
              () =>
                document.querySelector('.menu-backdrop canvas') ===
                window.loadingBackdropCanvas,
            ),
            true,
          );
          assert.equal(await frame(), still, 'reduced motion stays still');
          await page.emulateMedia({ reducedMotion: 'no-preference' });
          await page.waitForFunction(
            (heldFrame) =>
              window.loadingBackdropCanvas.toDataURL() !== heldFrame,
            still,
          );
        } finally {
          release();
          await page.unrouteAll({ behavior: 'wait' });
        }
        await page.waitForFunction(
          () => !window.__VN_FRONTEND.getState().loading,
        );
        assert.equal(
          await page.locator('canvas#world').count(),
          0,
          'cancelled loading never constructs a race',
        );
      },
      viewport,
      { reducedMotion: false },
    );
  if (!flags.includes('--responsive')) {
    await check(
      'Specials keyboard and controller navigation after an Apex loss',
      async (page) => {
        await seedMenuPad(page, '__specialPad');
        const press = (index) => tapMenuPad(page, '__specialPad', index);
        const card = (id) =>
          page.locator(`.gallery-heat[data-special="${id}"]`);
        const chapter = page.locator('[data-chapter="specials"]');
        const cta = page.locator('.saga-specials .saga-cta .primary');
        const focused = (locator) =>
          locator.evaluate((el) => el === document.activeElement);
        await page.goto(url('campaign=7&music=0'));
        await page.locator('[data-chapter="apex"]').waitFor();
        assert.equal(await chapter.count(), 0);
        await page.goto(url('campaign=10&music=0'));
        await chapter.press('Enter');
        assert.equal(
          await page.locator('.gallery-heat[data-special]').count(),
          9,
        );
        await page.keyboard.press('ArrowDown');
        assert.ok(await focused(card('zephyr-skywell')));
        await press(15);
        assert.ok(await focused(card('freestyle-oriel')));
        await press(0);
        assert.ok(await focused(cta));
        assert.equal(await cta.getAttribute('data-special'), 'zephyr-skywell');
        assert.equal(await cta.getAttribute('data-action'), null);
        await press(0);
        assert.ok(await focused(cta));
        assert.equal(await cta.getAttribute('data-action'), 'saga-special');
        await press(1);
        assert.ok(await focused(card('zephyr-skywell')));
        for (const id of COURSE_IDS.slice(1)) {
          await page.keyboard.press('ArrowRight');
          assert.ok(await focused(card(id)), id);
        }
        await page.keyboard.press('Enter');
        assert.equal(await cta.getAttribute('data-special'), 'interceptor');
        await page.keyboard.press('Enter');
        assert.match(await cta.innerText(), /Start Interceptor/i);
        assert.equal((await front(page)).loadedId, null);
        await page.goto(url('campaign=11&music=0'));
        await page.locator('[data-action="saga-license"]').press('Enter');
        await page.locator('.pilot-license').waitFor();
        assert.equal(
          await page
            .locator('.pilot-license [data-specialist][data-earned="true"]')
            .count(),
          3,
        );
        await page.keyboard.press('Escape');
        await page.locator('[data-action="saga-pilot"]').press('Enter');
        await page.locator('[data-finish="crown"]').press('Enter');
        assert.equal((await front(page)).career.state.pilotStyle, 'crown');
      },
    );
    await check(
      'Specials launch, pause and resume keep Quick Race selection',
      async (page) => {
        await page.goto(url('campaign=10&music=0'));
        await page.locator('[data-chapter="specials"]').press('Enter');
        const before = await front(page);
        const cta = page.locator('[data-action="saga-special"]');
        await cta.press('Enter');
        await page.waitForFunction(
          () =>
            window.__VN?.ready &&
            window.__VN_FRONTEND.getState().screen === 'race',
          null,
          { timeout: 90000 },
        );
        assert.equal((await front(page)).loadedId, 'zephyr-skywell');
        await page.locator('.freestyle-hud').waitFor();
        await page.keyboard.press('Escape');
        const back = page.locator('#home');
        await back.waitFor();
        assert.equal(
          await back.innerText().then((text) => text.toLowerCase()),
          'back to campaign',
        );
        await back.click();
        assert.match(await cta.innerText(), /resume/i);
        await cta.press('Enter');
        // Retained runs return paused, ready for an explicit Resume.
        await page.locator('#resume:focus').waitFor();
        assert.equal((await snapshot(page)).mode, 'paused');
        await back.click();
        await cta.waitFor();
        await raceTab(page).click();
        const after = await front(page);
        assert.equal(after.selected, before.selected);
        assert.equal(after.intent, before.intent);
        assert.equal(after.shipId, before.shipId);
        assert.deepEqual(after.career.state.specials, []);
      },
    );
  }
  if (!flags.includes('--responsive')) {
    await check(
      'specialist modes and every course are playable before any cup win',
      async (page) => {
        const ready = () => page.waitForFunction(() => !!window.__VN_FRONTEND);
        const expectCourseBadge = async (mode, count) => {
          const button = page.locator(`[data-action="${mode}"]`);
          const badge = button.locator('.mode-unlock-badge');
          assert.equal(await badge.count(), count ? 1 : 0);
          if (count) {
            const text = `${count} course${count === 1 ? '' : 's'} left to collect`;
            assert.equal(await badge.textContent(), String(count));
            assert.equal(await button.getAttribute('title'), text);
            assert.match(
              await button.getAttribute('aria-label'),
              new RegExp(text),
            );
          } else {
            assert.equal(await button.getAttribute('title'), null);
            assert.doesNotMatch(
              await button.getAttribute('aria-label'),
              /left to collect/,
            );
          }
        };
        const expectModes = async () => {
          const picker = page.locator('.mode-picker');
          assert.deepEqual(
            await picker
              .locator('button')
              .evaluateAll((buttons) =>
                buttons.map((button) => button.dataset.action),
              ),
            [
              'quick-race',
              'time-trial',
              'practice',
              ...SPECIAL_MODES.map(({ mode }) => mode),
            ],
          );
          assert.equal(await cupsTab(page).textContent(), 'Cups');
          assert.equal(
            await page.locator('.saved-cup, .cup-cabinet').count(),
            0,
          );
          for (const { mode, label } of SPECIAL_MODES) {
            const control = picker.locator(`[data-action="${mode}"]`);
            assert.equal(await control.count(), 1, label);
            assert.equal(await control.isVisible(), true);
            assert.equal(await control.isEnabled(), true);
            assert.equal(await control.getAttribute('aria-disabled'), null);
            assert.match(await control.textContent(), new RegExp(label));
          }
        };
        const expectCourse = async (id, mode) => {
          const state = await front(page);
          assert.equal(state.screen, 'home');
          assert.equal(state.selected, id);
          assert.equal(state.intent, mode);
          assert.equal(state.loadedId, null);
          assert.equal(state.error, '');
          assert.ok(await page.locator('[data-action="launch"]').isEnabled());
          assert.equal(
            await page.locator('#course-start-requirement').count(),
            0,
          );
          assert.equal(await page.locator('.circuit-card').count(), 3);
          assert.deepEqual(
            await page.locator('.track-group-label').allTextContents(),
            ['Easy', 'Medium', 'Hard'],
          );
          assert.equal(await page.locator('.mode-build-status').count(), 1);
          assert.equal(
            await page
              .locator(
                '.circuit-picker-panel aside > .mode-build-status:last-child',
              )
              .textContent(),
            {
              freestyle: 'Stock ship · equipment disabled',
              eliminator: 'Equipped build · track weapons',
              interceptor: 'Stock ship · issued Lance + Injector',
            }[mode],
            'build and equipment status belongs beneath each mode’s controls',
          );
          const trackSummary = await page
            .locator('[data-action="circuits"] small')
            .textContent();
          assert.doesNotMatch(
            trackSummary,
            /stock|equipment|weapons|Lance|Injector/i,
          );
          assert.ok(
            trackSummary.endsWith(
              ` · ${SPECIAL_MODES.find((entry) => entry.mode === mode).label}`,
            ),
          );
          assert.equal(
            await page.locator('.event-guide h3, .freestyle-guide h3').count(),
            mode === 'interceptor' ? 1 : 0,
            'only Interceptor needs a boss heading above its instructions',
          );
          if (mode === 'interceptor') {
            const boss = {
              interceptor: 'Goliath',
              'interceptor-helion': 'Wraith',
              'interceptor-nightweir': 'Bulwark',
            }[id];
            assert.equal(
              await page.locator('.event-boss').textContent(),
              `Boss: ${boss}`,
            );
            assert.match(
              await page.locator('.event-guide').textContent(),
              /Stop the boss within 2 laps/,
            );
            assert.match(
              await page
                .locator('.event-guide p:has([data-hint="equipment2"])')
                .textContent(),
              /Hold .+ Lance · .+ Injector · .+ Boost/,
            );
            assert.doesNotMatch(
              await page.locator('.track-caption p').textContent(),
              /Goliath|Wraith|Bulwark/,
            );
          }
          if (mode === 'eliminator')
            assert.equal(
              (
                await page.locator('.eliminator-finish-rule').textContent()
              ).trim(),
              id === 'eliminator-nomad'
                ? 'First to the lead deck also wins.'
                : '',
            );
          assert.equal(await page.evaluate(() => !!window.__VN), false);
        };
        await page.goto(url('level=orbital&music=0'));
        await ready();
        await expectModes();
        for (const { mode } of SPECIAL_MODES) await expectCourseBadge(mode, 3);
        await page.locator('[data-action="quick-race"]').focus();
        await page.keyboard.press('ArrowRight');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'time-trial',
        );
        await page.keyboard.press('ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'freestyle',
        );
        for (const { mode, levelIds } of SPECIAL_MODES) {
          for (const id of levelIds) {
            await page.goto(url(`level=${id}&music=0`));
            await ready();
            await expectCourse(id, mode);
            await page.locator('[data-action="race-tab"]').focus();
            await page.keyboard.press('ArrowDown');
            assert.equal(
              await page.evaluate(() => document.activeElement.dataset.action),
              mode,
              'a direct preview keeps the active mode',
            );
            await page.locator(`[data-level="${id}"]`).focus();
            await page.keyboard.press('Enter');
            assert.equal((await front(page)).selected, id);
          }
        }
        await page.locator('[data-level="interceptor"]').hover();
        assert.equal(
          await page.locator('.event-boss-name').textContent(),
          'Goliath',
        );
        assert.equal((await front(page)).selected, 'interceptor-nightweir');
        await page.locator('[data-level="interceptor-helion"]').focus();
        assert.equal(
          await page.locator('.event-boss-name').textContent(),
          'Wraith',
        );
        assert.equal((await front(page)).selected, 'interceptor-nightweir');
        for (const { mode, levelIds, label } of SPECIAL_MODES) {
          for (const [index, id] of levelIds.entries()) {
            await page.evaluate((entries) => {
              for (const [key, value] of entries)
                localStorage.setItem(key, value);
            }, courseSeeds.get(id));
            await page.goto(url(`level=${id}&music=0`));
            await ready();
            await expectModes();
            await expectCourseBadge(mode, 2 - index);
            assert.deepEqual(
              await page
                .locator('.circuit-card .track-type-badge')
                .allTextContents(),
              levelIds.map(() => label),
            );
            assert.equal(
              await page.locator('.course-card-status').count(),
              index + 1,
            );
            await page.locator(`[data-level="${levelIds[2]}"]`).click();
            await expectCourse(levelIds[2], mode);
          }
          assert.ok(
            Number(
              await page
                .locator('[data-action="quick-race"] .mode-unlock-badge')
                .textContent(),
            ) > 0,
            'unclaimed gear remains on the ordinary reward badge',
          );
        }
        await page.goto(url('level=oriel&music=0'));
        await ready();
        assert.match((await front(page)).error, /37 career unlocks/);
      },
      { width: 1440, height: 900 },
      { reducedMotion: false },
    );
    await check(
      'one 37-item career collection includes gear and course completions',
      async (page) => {
        await page.goto(url('level=orbital&music=0'));
        await page.locator('.race-menu').waitFor();
        assert.equal(await page.locator('.career-progress-bar').count(), 0);
        await page.locator('[data-action="career"]').click();
        await page.locator('[data-action="saga-collection"]').click();

        assert.equal(await page.locator('.career-progress-notch').count(), 37);
        assert.equal(await page.locator('.career-progress-bar').count(), 1);
        assert.equal(
          await page
            .locator('.career-progress-bar')
            .getAttribute('aria-valuemax'),
          '37',
        );
        assert.equal(
          await page
            .locator('.career-progress-bar')
            .getAttribute('aria-valuenow'),
          '0',
        );
        assert.equal(await page.locator('.course-progress-bar').count(), 0);
        assert.equal(await page.locator('.career-course-card').count(), 9);
        assert.equal(
          await page.locator('.career-course-card.is-available').count(),
          9,
        );
        assert.equal(await page.locator('.reward-milestone').count(), 28);
        assert.match(
          await page.locator('.career-summary').textContent(),
          /0 \/ 37 unlocks/,
        );
        assert.match(
          await page.locator('.career-courses').textContent(),
          /Play in Quick Race or Campaign Specials/,
        );
        await page.locator('[data-collection-item="freestyle-ravel"]').click();
        assert.equal((await front(page)).selected, 'freestyle-ravel');
        assert.ok(await page.locator('[data-action="launch"]').isEnabled());
        await page.locator('[data-action="career"]').click();
        await page.locator('.career-courses').waitFor();
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'home');
        await page.evaluate((entries) => {
          for (const [key, value] of entries) localStorage.setItem(key, value);
        }, completedCourseSeed);
        await page.reload();
        await page.locator('.race-menu').waitFor();
        assert.equal(await page.locator('.career-progress-bar').count(), 0);
        await page.locator('[data-action="career"]').click();
        await page.locator('[data-action="saga-collection"]').click();

        assert.equal(
          await page
            .locator('.career-progress-bar')
            .getAttribute('aria-valuenow'),
          '19',
        );
        assert.equal(
          await page.locator('.career-progress-notch.is-earned').count(),
          19,
        );
        assert.deepEqual(
          await page
            .locator('.career-progress-notch')
            .evaluateAll((notches) =>
              notches.map((notch) => notch.classList.contains('is-earned')),
            ),
          [...Array(19).fill(true), ...Array(18).fill(false)],
          'the collected total fills continuously from the left',
        );
        assert.equal(
          await page.locator('.career-course-card.is-completed').count(),
          9,
        );
        assert.match(
          await page.locator('.career-courses').textContent(),
          /9 \/ 9 collected/,
        );
        await page.keyboard.press('Escape');
        for (const { mode, levelIds } of SPECIAL_MODES) {
          await page.locator(`[data-action="${mode}"]`).click();
          for (const id of levelIds) {
            await page.locator(`[data-level="${id}"]`).click();
            assert.equal(
              await page.locator('[data-action="launch"]').isEnabled(),
              true,
            );
            assert.equal(
              await page.locator('#course-start-requirement').count(),
              0,
            );
          }
        }
        assert.equal((await front(page)).loadedId, null);
        assert.equal(await page.evaluate(() => !!window.__VN), false);
      },
    );
    await check(
      'completion credits celebrate bonus courses independently of Specials',
      async (page) => {
        await seedMenuPad(page, '__creditsPad');
        await page.goto(url('level=orbital&music=0'));
        await page.waitForFunction(() => !!window.__VN_FRONTEND);
        await page.evaluate((entries) => {
          for (const [key, value] of entries) localStorage.setItem(key, value);
        }, pendingEndgameSeed);
        await page.goto(url('level=orbital&music=0'));
        await page.waitForFunction(() => !!window.__VN_FRONTEND);
        await page.locator('[data-completion-skip]').waitFor();
        const pending = await front(page);
        assert.equal(pending.career.state.claims.length, 28);
        assert.equal(pending.career.state.finishedCourses.length, 9);
        assert.match(
          await page
            .getByRole('dialog', { name: 'Career collection complete' })
            .getByRole('status')
            .textContent(),
          /37 \/ 37 · COLLECTION COMPLETE/,
        );
        assert.deepEqual(pending.career.state.completion, {
          shipId: 'shrike',
          acknowledged: false,
        });
        assert.equal(pending.developer, false);
        for (const { mode } of SPECIAL_MODES)
          assert.equal(
            await page
              .locator(`[data-action="${mode}"]`)
              .getAttribute('aria-disabled'),
            null,
          );
        await page.locator('[data-completion-skip]:focus').waitFor();
        await tapMenuPad(page, '__creditsPad', 0);
        await page.locator('.completion-credits').waitFor();
        assert.equal((await front(page)).completion.phase, 'credits');
        assert.equal(
          (await front(page)).career.state.completion.acknowledged,
          false,
        );
        assert.match(
          await page.locator('.completion-credits').textContent(),
          /Oriel.*Ravel.*Nomad/s,
        );
        assert.doesNotMatch(
          await page.locator('.completion-credits').textContent(),
          /Freestyle|Eliminator|Interceptor|Pilot/,
        );
        await page.locator('[data-completion-close]:focus').waitFor();
        await page.keyboard.press('Tab');
        await page.locator('[data-completion-close]:focus').waitFor();
        await page.keyboard.press('Enter');
        await page
          .locator('.completion-cinematic')
          .waitFor({ state: 'detached' });
        assert.equal(
          (await front(page)).career.state.completion.acknowledged,
          true,
        );
        await assertCupsSetup(page);
        assert.ok(await page.locator('[data-cup="encore"]:focus').isVisible());
        await raceTab(page).click();
        for (const { mode: action } of SPECIAL_MODES)
          assert.equal(
            await page.locator(`[data-action="${action}"]`).isVisible(),
            true,
            `${action} remains available after closing the credits`,
          );
        await page.reload();
        await page.waitForFunction(() => !!window.__VN_FRONTEND);
        assert.equal(
          (await front(page)).career.state.completion.acknowledged,
          true,
        );
        assert.equal(await page.locator('.completion-cinematic').count(), 0);
        assert.equal(await page.locator('.mode-picker button').count(), 6);
        for (const { mode: action } of SPECIAL_MODES)
          assert.equal(
            await page.locator(`[data-action="${action}"]`).isVisible(),
            true,
          );
      },
      { width: 1440, height: 900 },
      { reducedMotion: false },
    );
    for (const [id, mode, racers] of [
      ['orbital', 'race', 10],
      ['zephyr-skywell', 'freestyle', 0],
      ['freestyle-oriel', 'freestyle', 0],
      ['freestyle-ravel', 'freestyle', 0],
      ['eliminator-glasswake', 'eliminator', 10],
      ['eliminator-saffron', 'eliminator', 10],
      ['eliminator-nomad', 'eliminator', 10],
      ['interceptor', 'interceptor', 5],
      ['interceptor-helion', 'interceptor', 5],
      ['interceptor-nightweir', 'interceptor', 5],
    ]) {
      await check(
        `fresh career launch smoke ${id}`,
        async (page) => {
          await page.goto(url(`level=${id}&music=0`));
          await page.locator('[data-action="launch"]').click();
          await page.waitForFunction(
            () =>
              window.__VN_FRONTEND?.getState().error ||
              (window.__VN?.ready &&
                window.__VN.getSnapshot().mode === 'racing'),
            null,
            { timeout: 90000 },
          );
          assert.equal(
            (await front(page)).error,
            '',
            `${id} starts without a load error`,
          );
          const before = await snapshot(page);
          assert.equal((await front(page)).loadedId, id);
          assert.ok(before.track.length > 0);
          assert.equal((await front(page)).intent, mode);
          if (racers) assert.equal(before.competition.standings.length, racers);
          const hud = mode === 'race' ? '.top-telemetry' : `.${mode}-hud`;
          const [map, telemetry] = await Promise.all([
            page.locator('#minimap').boundingBox(),
            page.locator(hud).boundingBox(),
          ]);
          assert.ok(map && telemetry, `${id} shows the map and mode HUD`);
          assert.equal(map.y, telemetry.y, `${id} aligns the two HUD corners`);
          assert.ok(telemetry.x + telemetry.width < map.x);
          if (id === 'eliminator-nomad') {
            assert.equal(
              await page.locator('.elim-identity').innerText(),
              'ELIMINATOR / MOVING CONVOY',
            );
            assert.equal(
              await page.locator('.elim-last').innerText(),
              'Survive the cuts or finish first.',
            );
          }
          if (mode === 'freestyle') {
            assert.equal(
              await page.locator('.freestyle-hud').isVisible(),
              true,
            );
            assert.equal(
              await page.locator('#interface .top-telemetry').isVisible(),
              false,
            );
          }
          await page.keyboard.down('KeyW');
          await page.waitForTimeout(400);
          await page.keyboard.up('KeyW');
          if (mode === 'interceptor') {
            assert.ok((await snapshot(page)).interceptor.health > 0);
            await page.keyboard.down('KeyQ');
            await page.waitForTimeout(400);
            await page.keyboard.up('KeyQ');
          }
          assert.ok((await snapshot(page)).tick > before.tick);
          await page.keyboard.press('Escape');
          await page.locator('#home').click();
          assert.equal((await front(page)).screen, 'home');
          assert.equal((await front(page)).intent, mode);
        },
        { width: 1440, height: 900 },
        {},
        1,
        careerSeed,
      );
    }
    await check(
      'mode courses stay out of Time Trial record filters',
      async (page) => {
        await page.goto(url('level=freestyle-oriel&music=0'));
        await page.locator('[data-action="records"]').click();
        const options = await page
          .locator('[data-record-filter="track"] option')
          .evaluateAll((nodes) => nodes.map((node) => node.value));
        assert.ok(options.includes('orbital'));
        assert.ok(COURSE_IDS.every((id) => !options.includes(id)));
      },
      { width: 1440, height: 900 },
      {},
      1,
      completedCourseSeed,
    );
    await check(
      'menu waves animate independently of tracks and respect reduced motion',
      async (page) => {
        await page.goto(url('level=orbital&music=0'));
        const canvas = page.locator('.menu-backdrop canvas');
        await canvas.waitFor();
        await page.evaluate(() => {
          window.menuBackdropCanvas = document.querySelector(
            '.menu-backdrop canvas',
          );
        });
        const frame = () =>
          page.evaluate(() => window.menuBackdropCanvas.toDataURL());
        const first = await frame();
        await page.waitForTimeout(250);
        assert.notEqual(await frame(), first, 'waves move slowly');
        assert.equal(await page.locator('.menu-backdrop img').count(), 0);
        const originalPreview = await page
          .locator('.detail-image > img')
          .getAttribute('src');
        await page.locator('[data-level="nacre"]').focus();
        await page.keyboard.press('Enter');
        assert.equal((await front(page)).selected, 'nacre');
        assert.notEqual(
          await page.locator('.detail-image > img').getAttribute('src'),
          originalPreview,
          'the selected track still updates its preview',
        );
        for (const action of [
          'cup-hub',
          'race-tab',
          'records',
          'garage-tab',
          'race-tab',
        ]) {
          await page.locator(`[data-action="${action}"]`).click();
          assert.ok(
            await page.evaluate(
              () =>
                document.querySelector('.menu-backdrop canvas') ===
                window.menuBackdropCanvas,
            ),
            'menu renders retain the same background',
          );
          if (action === 'garage-tab') {
            await page.locator('.garage-bay').waitFor();
            assert.ok(
              await canvas.isVisible(),
              'The Garage header retains the wave canvas',
            );
            const garageFrame = await frame();
            await page.waitForTimeout(250);
            assert.notEqual(
              await frame(),
              garageFrame,
              'The waves keep moving above the hangar',
            );
          }
        }
        await page.locator('[data-action="settings"]').click();
        const settingsFrame = await frame();
        await page.waitForTimeout(150);
        assert.notEqual(
          await frame(),
          settingsFrame,
          'Settings retains the animated menu background',
        );
        await page.locator('[data-tab="gameplay"]').click();
        await page.locator('[data-setting="reducedMotion"]').check();
        await page.keyboard.press('Escape');
        const still = await frame();
        await page.waitForTimeout(200);
        assert.equal(
          await frame(),
          still,
          'the game reduced-motion setting freezes waves',
        );
        await page.locator('[data-action="settings"]').click();
        await page.locator('[data-tab="gameplay"]').click();
        await page.locator('[data-setting="reducedMotion"]').uncheck();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.keyboard.press('Escape');
        const systemStill = await frame();
        await page.waitForTimeout(200);
        assert.equal(
          await frame(),
          systemStill,
          'system reduced motion also freezes waves',
        );
        assert.equal(
          await page.evaluate(() => !!window.__VN),
          false,
          'menus never load a race',
        );
      },
      { width: 1440, height: 900 },
      { reducedMotion: false },
    );
    await endgameCheck(
      'specialist event modes, records and setup without loading worlds',
      async (page) => {
        await page.addInitScript(() => {
          window.__modeTestPad = {
            id: 'Synthetic standard controller',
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
            value: () => [window.__modeTestPad],
          });
        });
        await page.goto(url('level=orbital&music=0'));
        const focusedAction = () =>
          page.evaluate(() => document.activeElement.dataset.action);
        const key = async (code, expected) => {
          await page.keyboard.press(code);
          assert.equal(await focusedAction(), expected, `${code} focus`);
        };
        const tap = async (index, expected) => {
          await tapMenuPad(page, '__modeTestPad', index);
          if (expected)
            assert.equal(await focusedAction(), expected, `Pad ${index} focus`);
        };
        await page.locator('[data-action="quick-race"]').focus();
        await key('ArrowDown', 'practice');
        await key('ArrowDown', 'eliminator');
        await key('ArrowRight', 'interceptor');
        await key('ArrowUp', 'freestyle');
        await key('ArrowUp', 'time-trial');
        await key('ArrowUp', 'race-tab');
        await key('ArrowDown', 'quick-race');
        await key('End', 'interceptor');
        await key('ArrowDown', 'circuits');

        await page.locator('[data-action="quick-race"]').focus();
        await tap(13, 'practice');
        await tap(13, 'eliminator');
        await tap(15, 'interceptor');
        await tap(0, 'interceptor');
        assert.equal((await front(page)).intent, 'interceptor');
        assert.equal(await page.locator('.circuit-card').count(), 3);
        assert.match(
          await page.locator('.event-guide').textContent(),
          /Stock ship · issued Lance \+ Injector/,
        );
        await tap(13, 'circuits');
        await tap(0);
        assert.equal((await front(page)).screen, 'circuits');
        await tap(1, 'circuits');
        assert.equal((await front(page)).screen, 'home');
        await tap(12, 'interceptor');
        await tap(12, 'freestyle');
        await tap(12, 'time-trial');
        await tap(12, 'race-tab');

        await page.locator('[data-action="time-trial"]').click();
        assert.equal((await front(page)).intent, 'time-trial');
        assert.equal(await page.locator('[data-difficulty]').count(), 0);
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /Time Trial/,
        );
        await page.locator('[data-action="records"]').click();
        assert.match(
          await page.locator('.records-empty').textContent(),
          /No personal bests yet/,
        );
        await page
          .locator('[data-record-filter="ship"]')
          .selectOption('shrike');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).intent, 'time-trial');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'records',
        );
        await page.locator('[data-action="records"]').click();
        await page
          .locator('[data-record-filter="track"]')
          .selectOption('nacre');
        await page.locator('[data-action="record-trial"]').click();
        assert.equal((await front(page)).selected, 'nacre');
        assert.equal((await front(page)).shipId, 'shrike');
        assert.equal((await front(page)).intent, 'time-trial');
        await page.locator('[data-action="practice"]').click();
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /Practice/,
        );
        assert.equal(await page.locator('[data-difficulty]').count(), 0);
        await page.locator('[data-action="freestyle"]').click();
        assert.equal((await front(page)).intent, 'freestyle');
        assert.equal((await front(page)).selected, 'zephyr-skywell');
        assert.equal(await page.locator('.circuit-card').count(), 3);
        assert.equal(await page.locator('[data-difficulty]').count(), 0);
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /Start Freestyle/,
        );
        await page.locator('[data-action="practice"]').click();
        assert.equal((await front(page)).selected, 'nacre');
        await raceTab(page).focus();
        await key('ArrowRight', 'cup-hub');
        await tap(0);
        await assertCupsSetup(page);
        assert.equal(await page.locator('[data-cup]').count(), 7);
        assert.equal(await page.locator('.cups-heading small').count(), 0);
        const cupFocus = page.locator(
          '.menu-selection[data-action="circuits"]:focus',
        );
        await cupsTab(page).focus();
        await tap(13, 'circuits');
        assert.ok(await cupFocus.isVisible());
        await cupsTab(page).focus();
        await key('ArrowDown', 'circuits');
        assert.ok(await cupFocus.isVisible());
        await page.keyboard.press('ArrowRight');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.cup),
          'founders',
        );
        await raceTab(page).click();
        assert.equal((await front(page)).intent, 'race');
        assert.equal(await page.locator('[data-difficulty]').count(), 3);
        assert.equal((await front(page)).loadedId, null);
        assert.equal(await page.evaluate(() => !!window.__VN), false);
      },
    );

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ]) {
      await endgameCheck(
        `post-credits mode switches preserve the cinematic menu at ${viewport.width}×${viewport.height}`,
        async (page) => {
          await page.goto(url('level=orbital&music=0'));
          await page.locator('.race-actions > .primary').waitFor();
          await page.evaluate(() => document.fonts.ready);
          const anchors = () => setupAnchors(page, '.mode-picker');
          const original = await anchors();
          for (const action of [
            'time-trial',
            'practice',
            'freestyle',
            'eliminator',
            'interceptor',
            'quick-race',
          ]) {
            await page.locator(`[data-action="${action}"]`).click();
            assert.deepEqual(
              await anchors(),
              original,
              `${action} moved the shared menu`,
            );
            await menuFits(page);
            const { screen: origin, intent: originMode } = await front(page);
            await page.locator('[data-action="records"]').click();
            assert.deepEqual(
              await anchors(),
              original,
              'records moved the shared menu',
            );
            await menuFits(page);
            // Reopening the active view must not overwrite its Back destination.
            await page.locator('[data-action="records"]').click();
            await page
              .locator('[data-record-filter="ship"]')
              .selectOption('needle');
            await page.locator('[data-action="settings"]').click();
            await page.keyboard.press('Escape');
            assert.equal((await front(page)).screen, 'records');
            await page.locator('[data-action="records-back"]').click();
            assert.equal((await front(page)).screen, origin);
            assert.equal((await front(page)).intent, originMode);
            assert.deepEqual(
              await anchors(),
              original,
              'returning from records moved the menu',
            );
          }
          await checkCupsLayout(page, original);
        },
        viewport,
      );
    }

    await fleetCheck(
      'explicit modes, records and setup without loading worlds',
      async (page) => {
        await page.goto(url('level=orbital&music=0'));
        await page.locator('.mode-picker').waitFor();
        assert.equal(await page.locator('.mode-picker button').count(), 6);
        for (const action of ['freestyle', 'eliminator', 'interceptor'])
          assert.equal(
            await page
              .locator(`[data-action="${action}"]`)
              .getAttribute('aria-disabled'),
            null,
            `${action} opens from a cup win before the completion credits`,
          );
        await page.locator('[data-action="quick-race"]').focus();
        await page.keyboard.press('ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'practice',
        );
        await page.keyboard.press('ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'eliminator',
        );
        await page.keyboard.press('ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'circuits',
        );
        await page.locator('[data-action="time-trial"]').click();
        assert.equal((await front(page)).intent, 'time-trial');
        assert.equal(await page.locator('[data-difficulty]').count(), 0);
        assert.equal(await page.locator('.rival-difficulty-note').count(), 0);
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /Time Trial/,
        );
        await page.locator('[data-action="records"]').click();
        assert.match(
          await page.locator('.records-empty').textContent(),
          /No personal bests yet/,
        );
        await page
          .locator('[data-record-filter="ship"]')
          .selectOption('needle');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).intent, 'time-trial');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'records',
        );
        await page.locator('[data-action="records"]').click();
        await page
          .locator('[data-record-filter="track"]')
          .selectOption('nacre');
        await page.locator('[data-action="record-trial"]').click();
        assert.equal((await front(page)).selected, 'nacre');
        assert.equal((await front(page)).shipId, 'needle');
        assert.equal((await front(page)).intent, 'time-trial');
        await page.locator('[data-action="practice"]').click();
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /Practice/,
        );
        assert.equal(await page.locator('[data-difficulty]').count(), 0);
        assert.equal(await page.locator('.rival-difficulty-note').count(), 0);
        await cupsTab(page).click();
        await assertCupsSetup(page);
        assert.equal(await page.locator('.rival-difficulty-note').count(), 1);
        assert.equal(await page.locator('[data-cup]').count(), 6);
        await cupsTab(page).focus();
        await page.keyboard.press('ArrowDown');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.action),
          'circuits',
        );
        await page.keyboard.press('ArrowRight');
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.cup),
          'founders',
        );
        await raceTab(page).click();
        assert.equal((await front(page)).intent, 'race');
        assert.equal(await page.locator('[data-difficulty]').count(), 3);
        assert.equal((await front(page)).loadedId, null);
        assert.equal(await page.evaluate(() => !!window.__VN), false);
      },
    );

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ]) {
      await check(
        `mode switches preserve the cinematic menu at ${viewport.width}×${viewport.height}`,
        async (page) => {
          await page.goto(url('level=orbital&music=0'));
          await page.locator('.race-actions > .primary').waitFor();
          await page.evaluate(() => document.fonts.ready);
          const anchors = () => setupAnchors(page, '.mode-picker');
          const original = await anchors();
          for (const action of ['time-trial', 'practice', 'quick-race']) {
            await page.locator(`[data-action="${action}"]`).click();
            assert.deepEqual(
              await anchors(),
              original,
              `${action} moved the shared menu`,
            );
            await menuFits(page);
            const origin = (await front(page)).screen;
            await page.locator('[data-action="records"]').click();
            assert.deepEqual(
              await anchors(),
              original,
              'records moved the shared menu',
            );
            await menuFits(page);
            // Reopening the active view must not overwrite its Back destination.
            await page.locator('[data-action="records"]').click();
            await page
              .locator('[data-record-filter="ship"]')
              .selectOption('needle');
            await page.locator('[data-action="settings"]').click();
            await page.keyboard.press('Escape');
            assert.equal((await front(page)).screen, 'records');
            await page.locator('[data-action="records-back"]').click();
            assert.equal((await front(page)).screen, origin);
            assert.deepEqual(
              await anchors(),
              original,
              'returning from records moved the menu',
            );
          }
          await checkCupsLayout(page, original);
        },
        viewport,
      );
    }

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ])
      await check(
        `course previews and collection fit desktop ${viewport.width}×${viewport.height}`,
        async (page) => {
          for (const { levelIds } of SPECIAL_MODES) {
            await page.goto(url('level=' + levelIds[0] + '&music=0'));
            await page.locator('.circuit-card').first().waitFor();
            assert.equal(await page.locator('.circuit-card').count(), 3);
            for (const id of levelIds) {
              await page.locator(`[data-level="${id}"]`).press('Enter');
              assert.ok(
                await page.locator('[data-action="launch"]').isEnabled(),
              );
              assert.equal(
                await page.locator('#course-start-requirement').count(),
                0,
              );
              await menuFits(page);
            }
          }
          assert.equal(await page.locator('.career-progress-bar').count(), 0);
          await page.locator('[data-action="career"]').press('Enter');
          await page.locator('[data-action="saga-collection"]').click();
          assert.equal(await page.locator('.career-course-card').count(), 9);
          assert.match(
            await page.locator('.career-summary').textContent(),
            /0 \/ 37 unlocks/,
          );
          assert.ok(
            await page
              .locator('.career-course-card')
              .last()
              .evaluate((el) => {
                el.scrollIntoView({ block: 'center' });
                const box = el.getBoundingClientRect();
                return (
                  box.left >= 0 &&
                  box.right <= innerWidth + 1 &&
                  box.top >= 0 &&
                  box.bottom <= innerHeight + 1
                );
              }),
          );
          await page.keyboard.press('Escape');
          assert.equal((await front(page)).screen, 'home');
          assert.equal(await page.evaluate(() => !!window.__VN), false);
        },
        viewport,
      );

    await fleetCheck(
      'keyboard-only menu navigation and focus return',
      async (page) => {
        const focused = async (selector) => {
          const matches = await page
            .locator(selector)
            .evaluate((element) => element === document.activeElement);
          assert.equal(
            matches,
            true,
            `focus should be on ${selector}${matches ? '' : `; actual ${await page.evaluate(() => document.activeElement.outerHTML.slice(0, 300))}`}`,
          );
        };
        const press = async (key, selector) => {
          await page.keyboard.press(key);
          if (selector) await focused(selector);
        };
        await page.goto(url('level=orbital'));
        await fleetReady(page);
        await focused('[data-action="launch"]');
        await press('ArrowUp', '.menu-selection[data-action="ship-step"]');
        await press('ArrowUp', '.menu-selection[data-action="circuits"]');
        await press('Enter', '[data-level="orbital"]');
        await press('ArrowRight', '[data-level="nacre"]');
        assert.equal((await front(page)).selected, 'orbital');
        assert.match(
          await page.locator('.circuit-hero h2').textContent(),
          /Nacre/,
        );
        await press('Space', '[data-level="nacre"]');
        assert.equal((await front(page)).selected, 'nacre');
        await press('ArrowUp', '[data-track-challenge="Easy"]');
        await press('ArrowRight', '[data-track-challenge="Medium"]');
        assert.equal(await page.locator('[data-level="costa"]').count(), 1);
        await press('ArrowRight', '[data-track-challenge="Hard"]');
        assert.equal(await page.locator('[data-level="costa"]').count(), 0);
        assert.equal(await page.locator('[data-level="momiji"]').count(), 1);
        await press('ArrowDown', '[data-level="helion"]');
        await press('End', '[data-level="narrows"]');
        await press('Home', '[data-level="helion"]');
        assert.equal((await front(page)).selected, 'nacre');
        await press('Escape', '.menu-selection[data-action="circuits"]');
        await press('ArrowDown', '.menu-selection[data-action="ship-step"]');
        await press('Enter', 'button[data-ship="kestrel"]');
        await press('Home', 'button[data-ship="shrike"]');
        assert.equal((await front(page)).shipId, 'kestrel');
        await press('Space', 'button[data-ship="shrike"]');
        assert.equal((await front(page)).shipId, 'shrike');
        await page.waitForFunction(
          () => window.__VN_FRONTEND.getState().preview?.selected === 'shrike',
        );
        await press('End', 'button[data-ship="kestrel"]');
        for (const upgrade of await page
          .locator('.garage-upgrade:visible')
          .all()) {
          await press('Tab');
          assert.ok(
            await upgrade.evaluate((node) => node === document.activeElement),
          );
        }
        await press('Tab', '.ship-preview canvas');
        await press('ArrowLeft', '.ship-preview canvas');
        await press('Escape', '.menu-selection[data-action="ship-step"]');
        await press('ArrowDown', '[data-action="launch"]');
        await press('ArrowDown', '[data-difficulty="easy"]');
        assert.match(
          await page.locator('[data-rival-bonus-description]').textContent(),
          /Rivals receive 50% of your stat upgrade bonuses\./,
        );
        assert.equal(
          await page
            .locator('.race-difficulty')
            .getAttribute('aria-describedby'),
          'race-difficulty-description',
        );
        await press('ArrowRight', '[data-difficulty="medium"]');
        assert.match(
          await page.locator('[data-rival-bonus-description]').textContent(),
          /Rivals receive 75% of your stat upgrade bonuses\./,
        );
        await press('ArrowRight', '[data-difficulty="hard"]');
        assert.equal(
          await page.locator('[data-rival-bonus-description]').textContent(),
          'Rivals match your stat upgrade bonuses.',
        );
        await press('ArrowLeft', '[data-difficulty="medium"]');
        assert.equal(
          await page
            .locator('[data-difficulty="medium"]')
            .getAttribute('aria-pressed'),
          'true',
        );
        for (const align of await page
          .locator('[data-difficulty]')
          .evaluateAll((items) =>
            items.map((item) => getComputedStyle(item).textAlign),
          ))
          assert.equal(align, 'center');
        await press('ArrowDown', '[data-action="records"]');
        await press('Home', '[data-action="quick-race"]');
        await press('ArrowUp', '[data-action="race-tab"]');
        await press('ArrowRight', '[data-action="cup-hub"]');
        await press('ArrowRight', '[data-action="garage-tab"]');
        await press('ArrowRight', '[data-action="track-editor"]');
        await press('ArrowRight', '[data-action="settings"]');
        await press('Enter', '[data-action="settings-back"]');
        await press('Tab', '[data-tab="controls"]');
        await press('ArrowRight', '[data-tab="audio"]');
        await press('Enter');
        await press('ArrowDown', '[data-tab="gameplay"]');
        await press('ArrowDown', '[data-setting="quality"]');
        await press('ArrowLeft', '[data-setting="quality"]');
        assert.equal(
          await page
            .locator('[data-setting="quality"]')
            .getAttribute('data-value'),
          'high',
        );
        await press('Tab', '[data-setting="masterVolume"]');
        await press('ArrowLeft');
        assert.equal(
          await page.locator('[data-setting="masterVolume"]').inputValue(),
          '0.99',
        );
        await press('Tab', '[data-setting="volume"]');
        await press('ArrowRight');
        assert.equal(
          await page.locator('[data-setting="volume"]').inputValue(),
          '0.01',
        );
        await press('Tab', '[data-setting="musicVolume"]');
        await press('ArrowLeft');
        assert.equal(
          await page.locator('[data-setting="musicVolume"]').inputValue(),
          '0.39',
        );
        await press('Escape', '[data-action="settings"]');
        await press('Enter', '[data-setting="musicVolume"]');
        await press('ArrowUp');
        await press('ArrowUp');
        await press('ArrowUp');
        await press('ArrowUp', '[data-tab="gameplay"]');
        await press('Enter');
        await press('Tab', '[data-setting="cameraMode"]');
        await press('Tab', '[data-setting="reducedMotion"]');
        await press('Space');
        assert.equal(
          await page.locator('[data-setting="reducedMotion"]').isChecked(),
          false,
        );
        await press('Escape', '[data-action="settings"]');
        await page.locator('.menu-selection[data-action="circuits"]').focus();
        await press('ArrowRight', '[data-level="nacre"]');
        await press('End', '[data-level="shatterline"]');
        // Reopening Settings retains the last edited control.
        await press('s', '[data-setting="reducedMotion"]');
        await press('Escape', '[data-level="shatterline"]');
        assert.equal((await front(page)).selected, 'nacre');
        await press('Tab', '.music-previous');
        await press('Tab', '.music-play');
        await press('Shift+Tab', '.music-previous');
        await press('Shift+Tab', '[data-level="shatterline"]');
        await press('/', '.music-play');
        await press('Escape', '[data-level="shatterline"]');
        await press('Escape', '.menu-selection[data-action="circuits"]');
        await press('ArrowDown', '.menu-selection[data-action="ship-step"]');
        await press('ArrowDown', '[data-action="launch"]');
        assert.equal(await page.evaluate(() => !!window.__VN), false);
        let release;
        const gate = new Promise((resolve) => {
          release = resolve;
        });
        await page.route(
          /\/(?:src\/core\/game\.js|assets\/game-[^/]+\.js)(?:\?|$)/,
          async (route) => {
            await gate;
            await route.continue().catch(() => {});
          },
        );
        try {
          await press('Enter', '[data-action="cancel"]');
          assert.equal((await front(page)).screen, 'loading');
          await press('Enter', '[data-action="launch"]');
          await page.locator('[data-action="practice"]').click();
          await page.locator('[data-action="launch"]').focus();
          await press('Enter', '[data-action="cancel"]');
          await press('Escape', '[data-action="launch"]');
        } finally {
          release();
          await page.unrouteAll({ behavior: 'wait' });
        }
      },
    );
    await fleetCheck(
      'Quick Race controller browses track difficulties without changing the race',
      async (page) => {
        await seedMenuPad(page, '__trackPad');
        await page.goto(url('level=nacre'));
        await fleetReady(page);
        const tap = async (index, selector) => {
          await tapMenuPad(page, '__trackPad', index);
          assert.ok(
            await page.locator(`${selector}:focus`).isVisible(),
            selector,
          );
        };
        await page.locator('[data-level="nacre"]').focus();
        await tap(5, '[data-level="cindercoil"]');
        await tap(4, '[data-level="nacre"]');
        await tap(12, '[data-track-challenge="Easy"]');
        await tap(15, '[data-track-challenge="Medium"]');
        await tap(5, '[data-track-challenge="Hard"]');
        await tap(13, '[data-level="helion"]');
        await tap(15, '[data-level="umbra"]');
        assert.equal((await front(page)).selected, 'nacre');
        assert.equal(
          await page.locator('.track-caption strong').textContent(),
          'Preview',
        );
        await tap(0, '[data-level="umbra"]');
        assert.equal((await front(page)).selected, 'umbra');
        assert.equal(await page.locator('.track-caption strong').count(), 0);
        await tap(1, '.menu-selection[data-action="circuits"]');
        await tap(0, '[data-level="umbra"]');
      },
    );
    await fleetCheck(
      'setup, hover/keyboard selection, settings and fleet cache',
      async (page) => {
        await page.goto(url('level=orbital'));
        await fleetReady(page);
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /9 rivals/,
        );
        assert.equal(
          await page.evaluate(() => !!window.__VN),
          false,
          'landing loaded a world',
        );
        assert.equal(
          (await front(page)).preview,
          null,
          'Tracks does not create the ship studio',
        );
        await page.evaluate(() => {
          window.retainedPlayer = document.querySelector('[data-music-player]');
        });
        const circuits = await availableTracks(page);
        let sprints = 0;
        for (const challenge of TRACK_CHALLENGES) {
          const filter = trackFilter(page, challenge);
          await filter.click();
          assert.equal(await filter.getAttribute('aria-pressed'), 'true');
          const tracks = circuits.filter(
            ({ id }) => trackChallenge(id) === challenge,
          );
          assert.equal(await page.locator('.track-group').count(), 1);
          const cards = await page
            .locator('.circuit-card')
            .evaluateAll((items) =>
              items.map((card) => ({
                id: card.dataset.level,
                type: card.querySelector('[data-type]').dataset.type,
                distance: card.querySelector('.track-facts > :last-child')
                  .textContent,
              })),
            );
          assert.deepEqual(
            cards.map(({ id }) => id).sort(),
            tracks.map(({ id }) => id).sort(),
          );
          for (const card of cards) {
            const route = tracks.find(({ id }) => id === card.id);
            assert.equal(
              card.type,
              route.closed === false ? 'sprint' : 'circuit',
            );
            assert.equal(
              card.distance,
              `${(route.length / 1000).toFixed(2)} km`,
            );
            if (card.type === 'sprint') sprints++;
          }
          await page.waitForFunction(() =>
            [...document.querySelectorAll('.circuit-card img')].every(
              (image) => image.complete && image.naturalWidth === 640,
            ),
          );
          assert.equal(
            await page.locator('.circuit-card img').count(),
            tracks.filter((route) => route.preview).length,
          );
        }
        assert.equal(sprints, 4);
        await page.locator('[data-difficulty="medium"]').click();
        assert.equal(
          await trackFilter(page, 'Hard').getAttribute('aria-pressed'),
          'true',
        );
        assert.equal((await front(page)).selected, 'orbital');
        assert.match(
          await page
            .locator('[data-level="worldspire"]')
            .getAttribute('aria-label'),
          /Hard, downhill sprint/,
        );
        for (const [from, key, to] of [
          ['worldspire', 'ArrowDown', 'jackpot'],
          ['jackpot', 'ArrowDown', 'narrows'],
          ['zephyr', 'ArrowDown', 'alpine'],
          ['alpine', 'ArrowUp', 'zephyr'],
          ['alpine', 'ArrowDown', 'alpine'],
          ['glasswake', 'ArrowUp', 'orbital'],
        ]) {
          await trackFilter(page, trackChallenge(from)).click();
          await page.locator(`[data-level="${from}"]`).focus();
          await page.keyboard.press(key);
          assert.equal(
            await page.evaluate(() => document.activeElement.dataset.level),
            to,
          );
        }
        await page.locator('[data-level="vesper-forest"]').hover();
        assert.equal((await front(page)).selected, 'orbital');
        assert.equal(
          await page.locator('.circuit-hero h2').textContent(),
          'Vesper Forest',
        );
        await page.locator('[data-level="vesper-forest"]').focus();
        await page.keyboard.press('Enter');
        assert.equal((await front(page)).screen, 'home');
        assert.equal((await front(page)).selected, 'vesper-forest');
        assert.equal(
          await page
            .locator('[data-level="vesper-forest"]')
            .getAttribute('aria-pressed'),
          'true',
        );
        assert.match(
          await page
            .locator('.menu-selection[data-action="circuits"]')
            .textContent(),
          /Vesper Forest/,
        );
        await page.locator('.menu-top-tabs [data-action="garage-tab"]').click();
        assert.equal(await page.locator('.performance-grid > div').count(), 10);
        const speedRow = page.locator('.performance-stat[data-stat="speed"]');
        // Earning the fleet also earns the first speed upgrade.
        assert.match(await speedRow.textContent(), /Speed\s*7\.8\s*\/10/);
        assert.equal(await speedRow.locator('.stat-notch').count(), 1);
        assert.equal(
          await speedRow.getByRole('meter').getAttribute('aria-valuemax'),
          '10.3',
        );
        assert.equal(
          await page.evaluate(() => !!window.__VN),
          false,
          'track selection must not construct a world',
        );
        await page.waitForFunction(
          () => window.__VN_FRONTEND.getState().preview?.selected === 'kestrel',
        );
        await page.locator('button[data-ship="shrike"]').hover();
        assert.equal((await front(page)).preview.selected, 'kestrel');
        assert.equal((await front(page)).shipId, 'kestrel');
        await page.locator('button[data-ship="bastion"]').focus();
        assert.equal((await front(page)).preview.selected, 'kestrel');
        await page.keyboard.press('Enter');
        assert.equal((await front(page)).shipId, 'bastion');
        await page.locator('[data-action="race-tab"]').click();
        await page.locator('[data-difficulty="hard"]').click();
        assert.equal(
          await page.locator('[data-rival-bonus-description]').textContent(),
          'Rivals match your stat upgrade bonuses.',
        );
        assert.equal(
          await page
            .locator('.race-difficulty [aria-pressed="true"]')
            .textContent(),
          'hard',
        );
        await page.locator('[data-action="garage-tab"]').click();
        await page.locator('[data-action="settings"]').click();
        assert.equal(await page.locator('.front-heading').count(), 0);
        const headerGroup = await page
          .locator('.utility-heading')
          .evaluate((el) => {
            const label = el.querySelector('h1').getBoundingClientRect();
            const back = el
              .querySelector('[data-action="settings-back"]')
              .getBoundingClientRect();
            return back.left - label.right;
          });
        assert.ok(headerGroup >= 0);
        assert.match(
          await page.locator('.front-content').textContent(),
          /Keyboard/,
        );
        assert.equal(await page.locator('[data-action="settings"]').count(), 1);
        const back = page.locator('[data-action="settings-back"]');
        const backBounds = await back.boundingBox();
        assert.ok(backBounds.y >= 0 && backBounds.y + backBounds.height <= 900);
        await back.click();
        assert.equal((await front(page)).screen, 'setup');
        await page.locator('[data-action="settings"]').click();
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'setup');
        assert.equal((await front(page)).shipId, 'bastion');
        assert.equal(await page.locator('[data-music-player]').count(), 1);
        assert.equal(
          await page.evaluate(
            () =>
              window.retainedPlayer ===
              document.querySelector('[data-music-player]'),
          ),
          true,
        );
        await page.locator('.menu-top-tabs [data-action="race-tab"]').click();
        assert.equal(
          await trackFilter(page, 'Easy').getAttribute('aria-pressed'),
          'true',
        );
        assert.equal(await page.locator('.card-challenge').count(), 0);
        assert.match(
          await page
            .locator('[data-level="orbital"]')
            .getAttribute('aria-label'),
          /Easy, circuit/,
        );
        await page.locator('[data-level="shatterline"]').hover();
        assert.equal((await front(page)).selected, 'vesper-forest');
        assert.equal(
          await page.locator('.circuit-hero .track-type-badge').textContent(),
          'Sprint',
        );
        await page.locator('[data-level="shatterline"]').click();
        assert.equal((await front(page)).screen, 'home');
        assert.equal(
          await page
            .locator('[data-level="shatterline"]')
            .getAttribute('aria-pressed'),
          'true',
        );
        assert.match(
          await page.locator('[data-action="launch"]').textContent(),
          /Sprint/,
        );
        assert.match(
          await page.locator('[data-action="practice"]').textContent(),
          /Practice/,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
      },
    );
    for (const viewport of [
      { width: 1035, height: 730 },
      { width: 900, height: 700 },
      { width: 1100, height: 575 },
    ]) {
      await fleetCheck(
        `compact desktop menu ${viewport.width}×${viewport.height}`,
        async (page) => {
          await page.goto(url('level=zephyr'));
          await fleetReady(page);
          assert.equal(
            await trackFilter(page, 'Medium').getAttribute('aria-pressed'),
            'true',
          );
          assert.ok(
            await page.locator('[data-level="zephyr"].selected').isVisible(),
          );
          assert.ok(
            await page
              .locator('.circuit-hero')
              .evaluate((el) => el.clientHeight >= 180),
          );
          assert.equal(
            await page
              .locator('.menu-wordmark')
              .evaluate((el) => getComputedStyle(el).fontSize),
            '26px',
          );
          await trackFilter(page, 'Hard').click();
          await menuFits(page);
          await page.locator('[data-level="worldspire"]').click();
          assert.equal((await front(page)).screen, 'home');
          await page
            .locator('.menu-top-tabs [data-action="garage-tab"]')
            .click();
          await page.waitForFunction(
            () =>
              window.__VN_FRONTEND.getState().preview?.selected === 'kestrel',
          );
          assert.equal(
            await page.locator('.performance-grid > div').count(),
            10,
          );
          await menuFits(page);
          await page.locator('[data-action="race-tab"]').click();
          await page.locator('[data-difficulty="hard"]').click();
          assert.equal(
            await page.locator('[data-rival-bonus-description]').textContent(),
            'Rivals match your stat upgrade bonuses.',
          );
          assert.match(
            await page
              .locator('[data-action="launch"]')
              .getAttribute('aria-label'),
            /hard opponents/,
          );
          await menuFits(page);
        },
        viewport,
      );
    }
    await fleetCheck(
      'menu race/practice launch, retained session and music transport',
      async (page) => {
        const assertArrow = async (choice) => {
          const arrow = page
            .locator(
              `.choice-switcher:has(${choice}) [data-choice-step]:enabled`,
            )
            .first();
          await arrow.hover();
          assert.deepEqual(
            await arrow.evaluate((button) => {
              const glyph = getComputedStyle(button, '::before');
              return [
                glyph.borderTopWidth,
                glyph.filter.includes('drop-shadow'),
                glyph.transitionDuration,
                getComputedStyle(button).transitionDuration,
                getComputedStyle(button).backgroundColor,
              ];
            }),
            ['3px', true, '0s', '0s', 'rgba(0, 0, 0, 0)'],
          );
        };
        const assertTabBlocked = async () => {
          for (const key of ['Tab', 'Shift+Tab']) {
            await page.evaluate(() => {
              window.raceTab = { focus: document.activeElement };
              const captureTab = (event) => {
                if (event.key !== 'Tab') return;
                window.raceTab.event = event;
                window.removeEventListener('keydown', captureTab, true);
              };
              window.addEventListener('keydown', captureTab, true);
            });
            await page.keyboard.press(key);
            assert.deepEqual(
              await page.evaluate(() => [
                window.raceTab.event?.key,
                window.raceTab.event?.defaultPrevented,
                document.activeElement === window.raceTab.focus,
              ]),
              ['Tab', true, true],
              `${key} must leave race focus in place`,
            );
          }
        };
        await page.goto(url('level=orbital'));
        await fleetReady(page);
        await page.locator('.menu-top-tabs [data-action="garage-tab"]').click();
        await page.locator('button[data-ship="needle"]').click();
        await page.locator('[data-action="race-tab"]').click();
        await page.evaluate(() => {
          window.retainedAudio = document.querySelector('audio');
          window.retainedPlayer = document.querySelector('[data-music-player]');
        });
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'racing',
          null,
          { timeout: 20000 },
        );
        assert.equal(await page.locator('#front-shell').isVisible(), false);
        assert.equal((await snapshot(page)).ship.id, 'needle');
        assert.equal(
          (await snapshot(page)).competition.standings.length,
          RACE_FIELD_SIZE,
        );
        await assertTabBlocked();
        await page.keyboard.press('Escape');
        const paused = await snapshot(page);
        await assertArrow('#quality');
        await assertArrow('#pause-camera');
        await assertArrow('#pause-difficulty');
        assert.equal(
          await page
            .locator('#pause-panel > :last-child button')
            .getAttribute('id'),
          'restart',
        );
        assert.equal(
          await page
            .locator('.pause-restart')
            .evaluate((element) => getComputedStyle(element).borderTopWidth),
          '1px',
        );
        await page.keyboard.press('Tab');
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'quality',
        );
        await page.keyboard.press('Shift+Tab');
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'resume',
        );
        await page
          .locator('.choice-switcher:has(#quality) [data-choice-step="-1"]')
          .click();
        await page.locator('#volume').evaluate((el) => {
          el.value = '0.3';
          el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.locator('#motion').uncheck();
        await page.locator('#pause-difficulty').press('End');
        const adjusted = await snapshot(page);
        assert.equal(adjusted.mode, 'paused');
        assert.equal(
          adjusted.tick,
          paused.tick,
          'adjusting settings must not advance the race',
        );
        assert.equal(adjusted.settings.quality, 'high');
        assert.equal(adjusted.settings.volume, 0.3);
        assert.equal(adjusted.settings.reducedMotion, false);
        assert.equal(adjusted.settings.difficulty, 'hard');
        assert.equal(
          await page.evaluate(() => window.__VN.getReplay().difficulty),
          'easy',
        );
        await page.locator('#resume').click();
        assert.equal((await snapshot(page)).mode, 'racing');
        await page.keyboard.press('Escape');
        assert.equal(
          await page.evaluate(() => window.__VN.getReplay().difficulty),
          'easy',
        );
        const restart = page.locator('#restart');
        const confirmation = page.getByRole('dialog', {
          name: 'Restart this run?',
        });
        const beforeRestart = await snapshot(page);
        await restart.click();
        await confirmation.waitFor();
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'cancel-restart',
        );
        await page.keyboard.press('Shift+Tab');
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'confirm-restart',
        );
        await page.keyboard.press('Tab');
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'cancel-restart',
        );
        await page.keyboard.press('r');
        await page.keyboard.press('Escape');
        await confirmation.waitFor({ state: 'hidden' });
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'restart',
        );
        assert.equal((await snapshot(page)).tick, beforeRestart.tick);
        await page.keyboard.press('Enter');
        await confirmation.waitFor();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'countdown',
        );
        await assertTabBlocked();
        assert.equal(
          await page.evaluate(() => window.__VN.getReplay().difficulty),
          'hard',
        );
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        assert.equal((await front(page)).screen, 'home');
        const nav = page.locator('#front-shell .menu-top-tabs');
        const navHeight = (await nav.boundingBox()).height;
        const resume = page.locator('[data-action="resume-session"]');
        const resumeHeight = (await resume.boundingBox()).height;
        await page.locator('[data-action="settings"]').click();
        await page.locator('[data-tab="audio"]').click();
        await assertArrow('[data-setting="quality"]');
        await page.locator('[data-tab="gameplay"]').click();
        await assertArrow('[data-setting="cameraMode"]');
        await page.locator('[data-tab="audio"]').click();
        assert.equal((await nav.boundingBox()).height, navHeight);
        assert.equal((await resume.boundingBox()).height, resumeHeight);
        assert.equal(
          await page
            .locator('#front-shell [data-setting="quality"]')
            .getAttribute('data-value'),
          'high',
        );
        assert.equal(
          await page
            .locator('#front-shell [data-setting="volume"]')
            .inputValue(),
          '0.3',
        );
        assert.equal(
          await page
            .locator('#front-shell [data-setting="reducedMotion"]')
            .isChecked(),
          false,
        );
        await page
          .locator('#front-shell [data-setting="quality"]')
          .press('ArrowRight');
        await page.locator('[data-tab="gameplay"]').click();
        await page
          .locator('#front-shell [data-setting="reducedMotion"]')
          .check();
        await page.locator('[data-action="settings-back"]').click();
        await page.evaluate(() => {
          window.retainedRuntime = window.__VN;
        });
        await page.locator('[data-action="resume-session"]').click();
        assert.equal(
          await page.evaluate(() => window.retainedRuntime === window.__VN),
          true,
        );
        assert.equal(
          await page.locator('#quality').getAttribute('data-value'),
          'low',
        );
        assert.equal(await page.locator('#motion').isChecked(), true);
        await page.locator('#home').click();
        await page.locator('[data-action="practice"]').click();
        await page.locator('[data-action="launch"]').click();
        await page.waitForFunction(
          () => window.__VN_FRONTEND.getState().screen === 'race',
        );
        assert.equal((await front(page)).intent, 'practice');
        assert.equal((await snapshot(page)).ship.id, 'needle');
        assert.equal(
          await page.evaluate(
            () =>
              window.retainedAudio === document.querySelector('audio') &&
              window.retainedPlayer ===
                document.querySelector('[data-music-player]'),
          ),
          true,
        );
        await page.keyboard.press('Escape');
      },
    );
    await check(
      'cold start retains every light, runs Nightweir water and warms driving shaders',
      async (page) => {
        await page.addInitScript(() => {
          const nativeFrame = window.requestAnimationFrame;
          window.__countdownCheck = { stalled: false, lights: [] };
          window.requestAnimationFrame = (callback) =>
            nativeFrame((time) => {
              const check = window.__countdownCheck;
              if (
                !check.stalled &&
                window.__VN?.getSnapshot().mode === 'countdown'
              ) {
                check.stalled = true;
                // Reproduce a driver/upload stall longer than the old timer.
                const until = performance.now() + 3500;
                while (performance.now() < until) {
                  // Deliberate main-thread stall.
                }
              }
              callback(time);
            });
          let previous = null;
          function observe() {
            const light = document.querySelector('#start-lights');
            const step =
              light && !light.classList.contains('hidden')
                ? Number(light.dataset.step)
                : null;
            if (step !== null && step !== previous) {
              window.__countdownCheck.lights.push({
                step,
                at: performance.now(),
                raceTime: window.__VN.getSnapshot().vehicle.time,
                flowTime: window.__VN
                  .getScene()
                  .scene.getObjectByName('Nightweir / the floodgates').userData
                  .flowTime,
              });
            }
            previous = step;
            nativeFrame(observe);
          }
          nativeFrame(observe);
        });
        await page.goto(url('level=nightweir&music=0'));
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.evaluate(() =>
          window.__VN.configure({ reducedMotion: false }),
        );
        await page.waitForFunction(
          () => window.__countdownCheck.lights.some(({ step }) => step === 0),
          null,
          { timeout: 20000 },
        );
        const { stalled, lights } = await page.evaluate(
          () => window.__countdownCheck,
        );
        assert.equal(stalled, true);
        assert.deepEqual(
          lights.map(({ step }) => step),
          [3, 2, 1, 0],
        );
        for (let i = 0; i < 3; i++) {
          assert.equal(lights[i].raceTime, 0, 'race must wait for green');
          assert.ok(
            lights[i + 1].at - lights[i].at >= 950,
            'each light gets its full beat',
          );
        }
        assert.ok(lights[1].flowTime > 0, 'water runs before green');
        for (let i = 1; i < 3; i++)
          assert.ok(
            lights[i + 1].flowTime >= lights[i].flowTime,
            'water keeps flowing through countdown and green',
          );
        const drivingPrograms = () =>
          page.evaluate(() =>
            window.__VN
              .getScene()
              .renderer.info.programs.map(({ cacheKey }) => cacheKey),
          );
        const warmed = new Set(await drivingPrograms());
        await page.keyboard.down('w');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().vehicle.distance >= 500,
          null,
          { timeout: 20000 },
        );
        await page.keyboard.up('w');
        await page.evaluate(() => window.__VN.pause());
        assert.ok(
          (await drivingPrograms()).every((key) => warmed.has(key)),
          'the opening district must reuse warmed geometry and postprocess shaders',
        );
        await page.evaluate(() =>
          window.__VN.loadScenario('turbine-leap-launch', 7),
        );
        await page.keyboard.down('w');
        await page.waitForFunction(() => window.__VN.getSnapshot().tick >= 480);
        await page.keyboard.up('w');
        await page.evaluate(() => window.__VN.pause());
        assert.ok(
          (await drivingPrograms()).every((key) => warmed.has(key)),
          'Turbine Leap must reuse warmed geometry and postprocess shaders',
        );
      },
      undefined,
      { quality: 'high', reducedMotion: false },
    );
    await check(
      'held countdown controls survive green and release normally',
      async (page) => {
        // Stock Shrike with Orbital's 1.8× and Nacre's 1.6× boost scales.
        for (const [level, boostKey, dialLimit] of [
          ['orbital', 'ShiftLeft', 1300],
          ['nacre', 'ShiftRight', 1100],
        ]) {
          await page.goto(url(`level=${level}&music=0`));
          await page.locator('[data-action="launch"]').click();
          await booted(page);
          await page.waitForFunction(
            () => window.__VN.getSnapshot().mode === 'countdown',
          );
          await page.keyboard.down('w');
          await page.keyboard.down(boostKey);
          await page.keyboard.press('q');
          await page.keyboard.down('e');
          const waiting = await snapshot(page);
          assert.equal(waiting.input.throttle, 1);
          assert.equal(waiting.input.boost, true);
          assert.equal(
            waiting.vehicle.time,
            0,
            'countdown must not advance driving',
          );
          assert.equal(
            waiting.vehicle.energy,
            100,
            'countdown must not spend reserve',
          );
          await page.waitForFunction(
            () => window.__VN.getSnapshot().mode === 'racing',
          );
          const green = await snapshot(page);
          assert.equal(
            green.input.throttle,
            1,
            `${level}: held throttle lost at green`,
          );
          assert.equal(
            green.input.boost,
            true,
            `${level}: held Shift lost at green`,
          );
          await page.waitForFunction(
            () => window.__VN.getSnapshot().vehicle.boosting,
            null,
            { timeout: 4000 },
          );
          const start = await page.evaluate(
            () => window.__VN.getInputLog()[0].input,
          );
          assert.equal(
            start.equipment1,
            false,
            'countdown tap carried into GO',
          );
          assert.equal(start.equipment2, true, 'held equipment lost at GO');
          await page.keyboard.up('e');
          assert.equal((await snapshot(page)).input.equipment2, false);
          const hud = await page.evaluate(() => {
            const { vehicle } = window.__VN.getSnapshot();
            const gauge = document.querySelector('.telemetry .speed');
            return {
              kmh: Math.round(vehicle.speed * 3.6),
              digits: Number(gauge.querySelector('#speed').textContent),
              progress: Number(
                gauge.style.getPropertyValue('--speed-progress'),
              ),
              reserve: vehicle.energy,
            };
          });
          assert.ok(hud.reserve < 100);
          assert.ok(hud.kmh > 0);
          assert.equal(hud.digits, hud.kmh);
          assert.equal(hud.progress, hud.kmh / dialLimit);
          await page.keyboard.up(boostKey);
          await page.waitForFunction(
            () => !window.__VN.getSnapshot().vehicle.boosting,
          );
          assert.equal((await snapshot(page)).input.boost, false);
          await page.keyboard.down(boostKey);
          await page.keyboard.press('Escape');
          const paused = await snapshot(page);
          assert.equal(paused.mode, 'paused');
          assert.equal(paused.input.throttle, 0);
          assert.equal(paused.input.boost, false);
          await page.keyboard.up(boostKey);
          await page.keyboard.up('w');
          await page.locator('#resume').click();
          await page.keyboard.down('w');
          await page.keyboard.down(boostKey);
          await page.evaluate(() => window.dispatchEvent(new Event('blur')));
          const blurred = await snapshot(page);
          assert.equal(blurred.mode, 'paused');
          assert.equal(blurred.input.throttle, 0);
          assert.equal(blurred.input.boost, false);
          await page.keyboard.up(boostKey);
          await page.keyboard.up('w');
        }
      },
    );
    await check(
      'race lights, retained session, inspection, finish and continue/pause',
      async (page) => {
        await page.goto(url('level=orbital&music=0'));
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.waitForFunction(
          () =>
            document.querySelector(
              '.start-lights.go, #start-lights.go, #countdown.go, .go i.lit',
            ),
          null,
          { timeout: 15000 },
        );
        const lights = await page.locator('.go i').evaluateAll((nodes) =>
          nodes.map((node) => ({
            lit: node.classList.contains('lit'),
            color: getComputedStyle(node).backgroundColor,
          })),
        );
        assert.equal(lights.length, 3);
        assert.ok(
          lights.every(
            (light) => light.lit && light.color === 'rgb(59, 191, 105)',
          ),
        );
        assert.equal(
          (await snapshot(page)).competition.standings.length,
          RACE_FIELD_SIZE,
        );
        assert.equal(
          await page.locator('#race-roster li').count(),
          RACE_FIELD_SIZE,
        );
        for (const cue of ['#last-lap', '#race-finish']) {
          const flag = page.locator(`${cue} .finish-flag`);
          assert.equal(await flag.isVisible(), false);
          assert.ok(
            await flag.evaluate((canvas) => {
              const ctx = canvas.getContext('2d');
              const { data } = ctx.getImageData(
                canvas.width / 2,
                canvas.height / 2,
                1,
                1,
              );
              return data[3] > 0;
            }),
            `${cue} has a raster before the first lap ends`,
          );
        }
        await page.keyboard.press('Escape');
        assert.equal((await snapshot(page)).mode, 'paused');
        await page.evaluate(() => {
          window.retainedRuntime = window.__VN;
        });
        await page.locator('#home').click();
        assert.equal((await front(page)).screen, 'home');
        await assertHeaderResume(page, /^Resume Quick Race.*Asterion Orbital/);
        await page.locator('[data-action="resume-session"]').click();
        assert.ok(
          await page.evaluate(() => window.__VN === window.retainedRuntime),
        );
        assert.equal((await snapshot(page)).mode, 'paused');
        await page.locator('#resume').click();
        await page.keyboard.press('i');
        assert.equal((await snapshot(page)).mode, 'racing');
        assert.equal(
          await page.evaluate(() => typeof window.__VN.inspect),
          'undefined',
          'inspection is owned by the independent frontend studio',
        );
        const nativeStart = (await snapshot(page)).tick;
        await page.keyboard.down('w');
        await page.waitForFunction(
          (tick) => window.__VN.getSnapshot().tick >= tick + 24,
          nativeStart,
        );
        await page.keyboard.up('w');
        const replay = await page.evaluate(() => {
          window.__VN.pause();
          return window.__VN.getReplay();
        });
        assert.equal(replay.field.opponents.length, RACE_OPPONENTS.length);
        for (const legacy of [
          { ...replay, field: undefined },
          {
            ...replay,
            field: {
              ...replay.field,
              opponents: replay.field.opponents.slice(0, 3),
            },
          },
        ]) {
          const rejection = await page.evaluate((recording) => {
            const before = window.__VN.getSnapshot();
            let message;
            try {
              window.__VN.playReplay(recording);
            } catch (error) {
              message = error.message;
            }
            return {
              message,
              unchanged:
                JSON.stringify(before) ===
                JSON.stringify(window.__VN.getSnapshot()),
            };
          }, legacy);
          assert.match(rejection.message, /Replay version mismatch/);
          assert.equal(rejection.unchanged, true);
        }
        const invalidBuild = structuredClone(replay);
        invalidBuild.field.rivalBuild.opponents[0].equipment = ['lance'];
        const buildRejection = await page.evaluate((recording) => {
          const retained = () => ({
            snapshot: window.__VN.getSnapshot(),
            field: window.__VN.getReplay().field,
          });
          const before = retained();
          let message;
          try {
            window.__VN.playReplay(recording);
          } catch (error) {
            message = error.message;
          }
          return { message, before, after: retained() };
        }, invalidBuild);
        assert.match(
          buildRejection.message,
          /rival.*mismatch|Replay version mismatch/i,
        );
        assert.deepEqual(
          buildRejection.after,
          buildRejection.before,
          'an invalid rival loadout is rejected before mutating the retained run',
        );

        const rerolled = await page.evaluate((previousSeed) => {
          for (let attempt = 0; attempt < 4; attempt++) {
            window.__VN.restart();
            window.__VN.pause();
            const field = window.__VN.getReplay().field;
            if (field.rivalBuild.seed !== previousSeed) return field;
          }
          throw new Error('Fresh races did not reroll the rival seed');
        }, replay.field.rivalBuild.seed);
        assert.notEqual(rerolled.rivalBuild.seed, replay.field.rivalBuild.seed);
        const restoredField = await page.evaluate((recording) => {
          window.__VN.playReplay(recording);
          return window.__VN.getReplay().field;
        }, replay);
        assert.deepEqual(
          restoredField,
          replay.field,
          'replaying after a different race restores the exact recorded rival seed and loadouts',
        );
        const invalidInitial = structuredClone(replay);
        invalidInitial.initial.vehicle.distance += 1;
        const rollback = await page.evaluate((recording) => {
          const retained = () => {
            const { mode, tick, vehicle, runtime, competition, lap } =
              window.__VN.getSnapshot();
            return { mode, tick, vehicle, runtime, competition, lap };
          };
          const before = retained();
          let message;
          try {
            window.__VN.playReplay(recording);
          } catch (error) {
            message = error.message;
          }
          return { message, before, after: retained() };
        }, invalidInitial);
        assert.match(rollback.message, /Replay initial state mismatch/);
        assert.deepEqual(
          rollback.after,
          rollback.before,
          'rejection after replay reset restores the retained simulation',
        );
        await page.evaluate(() => window.__VN.resume());
        await page.keyboard.down('w');
        await page.waitForFunction(
          (tick) => window.__VN.getSnapshot().tick >= tick + 12,
          rollback.after.tick,
        );
        await page.keyboard.up('w');
        await page.evaluate(() => window.__VN.pause());
        assert.ok(
          (await snapshot(page)).vehicle.time > rollback.after.vehicle.time,
          'the restored simulation continues ordinary native ticks',
        );
        const finished = await page.evaluate(
          (recording) => window.__VN.playReplay(recording),
          {
            ...replay,
            inputs: await finishInputs(
              replay.difficulty,
              replay.initial,
              replay.field.rivalBuild,
            ),
          },
        );
        assert.ok(finished.competition.playerFinished);
        await page.evaluate(() => window.__VN.resume());
        await page.waitForFunction(
          () => window.__VN_FRONTEND.getState().screen === 'results',
          null,
          { timeout: 15000 },
        );
        assert.equal(
          await page.locator('.results-list li').count(),
          RACE_FIELD_SIZE,
        );
        assert.ok(
          finished.competition.results.standings.every(
            (racer) => racer.finished && racer.valid,
          ),
          JSON.stringify(finished.competition.results.standings),
        );
        assert.equal(await page.locator('canvas#world').isVisible(), true);
        await page.locator('[data-action="continue"]').click();
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'race');
        assert.equal((await snapshot(page)).mode, 'paused');
        await page.locator('#home').click();
        assert.equal((await front(page)).screen, 'home');
        assert.equal(
          await page.locator('[data-action="resume-session"]').count(),
          0,
          'a finished race stays complete after Continue driving and returning to setup',
        );
        await page.locator('[data-action="launch"]').focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(
          () =>
            window.__VN_FRONTEND.getState().screen === 'race' &&
            ['countdown', 'racing'].includes(window.__VN.getSnapshot().mode),
        );
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        assert.equal(
          await page.locator('[data-action="resume-session"]').count(),
          1,
          'a fresh unfinished race remains resumable after a previous finish',
        );
        await page.locator('[data-action="resume-session"]').focus();
        await page.keyboard.press('Enter');
        assert.equal((await snapshot(page)).mode, 'paused');
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'resume',
        );
      },
    );
    await fleetCheck(
      'ten-pilot HUD and full AI inspector stay clear on desktop',
      async (page) => {
        await page.goto(url('level=orbital&music=0'));
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        const lights = page.locator('#start-lights');
        for (const beat of [3, 2, 1]) {
          await page.locator(`#start-lights[data-step="${beat}"]`).waitFor();
          assert.equal(await lights.locator('i.lit').count(), 4 - beat);
          assert.equal((await snapshot(page)).competition.elapsed, 0);
          if (beat === 2) {
            await page.keyboard.press('Escape');
            const paused = await snapshot(page);
            assert.equal(paused.mode, 'paused');
            assert.equal(paused.countdown.step, 2);
            await page.waitForTimeout(1100); // More than one full red light.
            const frozen = await snapshot(page);
            assert.deepEqual(frozen.countdown, paused.countdown);
            assert.equal(frozen.competition.elapsed, 0);
            await page.locator('#resume').click();
          }
        }
        // Pull ahead, then brake so the timing board must reorder and show both signs.
        await page.keyboard.down('w');
        await page.keyboard.down('ShiftLeft');
        await page.locator('#start-lights.go').waitFor();
        assert.equal(await lights.locator('b').textContent(), 'GO');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().competition.elapsed >= 3,
        );
        await page.keyboard.up('ShiftLeft');
        await page.keyboard.up('w');
        const readLayout = () =>
          page.evaluate(() => {
            const rect = (selector) =>
              document.querySelector(selector).getBoundingClientRect().toJSON();
            return {
              field: window.__VN.getSnapshot().competition.relative.field,
              position: document.querySelector('#position').textContent,
              roster: rect('#race-roster'),
              map: rect('#minimap'),
              telemetry: rect('.top-telemetry'),
              speed: rect('.telemetry .speed'),
              shipAccent: getComputedStyle(document.querySelector('.speed'))
                .getPropertyValue('--speed-gauge-color')
                .trim(),
              rows: [...document.querySelectorAll('#race-roster li')].map(
                (row) => ({
                  id: row.dataset.racer,
                  place: row.querySelector('b').textContent,
                  gap: row.querySelector('small').textContent,
                  color:
                    getComputedStyle(row).getPropertyValue('--racer-color'),
                  background: getComputedStyle(row).backgroundColor,
                }),
              ),
            };
          });
        function checkTiming({ rows, field, position }, direction) {
          assert.deepEqual(
            rows.map((row) => row.id),
            field.map((entry) => entry.id),
          );
          assert.equal(
            position,
            `${field.find((entry) => entry.id === 'player').position} / ${RACE_FIELD_SIZE}`,
          );
          assert.ok(
            field.some(
              (entry) => entry.direction === direction && entry.seconds > 0.05,
            ),
            direction,
          );
          field.forEach((entry, i) => {
            assert.equal(
              rows[i].place,
              String(entry.position).padStart(2, '0'),
            );
            assert.ok(Number.isFinite(entry.seconds), entry.id);
            const seconds = entry.seconds.toFixed(1);
            const sign =
              seconds === '0.0' ? '' : entry.direction === 'ahead' ? '−' : '+';
            assert.equal(rows[i].gap, sign + seconds + 's');
          });
        }
        // Markers can overlap. Sample the visible solid colours on the actual map.
        const markers = (rows) =>
          page.locator('#minimap').evaluate((map, rows) => {
            const { data } = map
              .getContext('2d')
              .getImageData(0, 0, map.width, map.height);
            const colors = new Set();
            for (let i = 0; i < data.length; i += 4)
              if (data[i + 3] === 255)
                colors.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
            return rows
              .filter(({ color }) => colors.has(parseInt(color.slice(1), 16)))
              .map(({ id }) => id);
          }, rows);
        const layout = await readLayout();
        assert.equal(layout.rows.length, RACE_FIELD_SIZE);
        assert.equal(
          new Set(layout.rows.map(({ color }) => color)).size,
          RACE_FIELD_SIZE,
        );
        assert.equal(
          new Set(layout.rows.map(({ background }) => background)).size,
          RACE_FIELD_SIZE,
        );
        for (const { background } of layout.rows)
          assert.match(background, /\/ 0\.12\)$/u);
        assert.equal(
          layout.rows.find(({ id }) => id === 'player').color,
          layout.shipAccent,
        );
        function assertAlignedHud({ map, roster, speed, telemetry }, width) {
          const center = ({ left, width }) => left + width / 2;
          assert.ok(Math.abs(center(map) - center(roster)) < 0.5);
          assert.ok(Math.abs(center(map) - center(speed)) < 0.5);
          assert.equal(map.top, telemetry.top);
          assert.ok(map.bottom < roster.top);
          assert.ok(roster.bottom < speed.top);
          assert.ok(
            roster.left > width * 0.7,
            'field stays away from the chase craft',
          );
        }
        assertAlignedHud(layout, 1280);
        checkTiming(layout, 'behind');
        assert.ok(await page.locator('#position').isVisible());
        assert.equal(
          await page.locator('.timing > span').textContent(),
          'LAP TIME',
        );
        assert.equal(await page.locator('#last').textContent(), 'LAST —');
        assert.equal(
          await page.locator('.roster-heading b').textContent(),
          'GAP TO YOU',
        );
        const visible = await markers(layout.rows);
        assert.ok(visible.includes('player') && visible.length > 1);
        await page.keyboard.down('s');
        await page.waitForFunction(
          () =>
            window.__VN.getSnapshot().competition.relative.ahead?.seconds > 0.1,
        );
        await page.keyboard.up('s');
        checkTiming(await readLayout(), 'ahead');
        await page.setViewportSize({ width: 1440, height: 900 });
        assertAlignedHud(await readLayout(), 1440);
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        await page.locator('[data-action="practice"]').click();
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.waitForFunction(
          () => window.__VN.getSnapshot().vehicle.time > 0,
        );
        assert.equal(await page.locator('#race-roster').isVisible(), false);
        assert.equal(await page.locator('#hud .position').isVisible(), false);
        assert.deepEqual(await markers(layout.rows), ['player']);
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        await page.goto(url('inspect=1&ship=kestrel&level=orbital&dev=1'));
        await booted(page);
        await page.getByRole('tab', { name: 'AI racers' }).click();
        assert.equal(
          await page.locator('[data-rival]').count(),
          RACE_OPPONENTS.length,
        );
        const last = RACE_OPPONENTS.at(-1).id;
        await page.locator('[data-rival="rook"]').focus();
        await page.keyboard.press('End');
        await page.waitForFunction(
          (id) => window.__VN_INSPECTOR.getSnapshot().inspection.rivalId === id,
          last,
        );
        assert.equal(
          await page
            .locator(`[data-rival="${last}"]`)
            .getAttribute('aria-checked'),
          'true',
        );
        const picker = await page
          .locator('#inspection-rivals-picker')
          .boundingBox();
        const back = await page.locator('#inspect-back').boundingBox();
        assert.ok(picker.y + picker.height < back.y);
        assert.ok(back.y + back.height <= 720);
        assert.equal((await snapshot(page)).ship.id, 'kestrel');
      },
      { width: 1280, height: 720 },
    );
    await check(
      'AI and reward inspector tools require dev=1 or dev=2',
      async (page) => {
        for (const query of ['', '&dev=0', '&dev=true', '&dev=1', '&dev=2']) {
          await page.goto(url(`inspect=1&ship=kestrel${query}`));
          await inspectorReady(page);
          const enabled = ['&dev=1', '&dev=2'].includes(query);
          assert.equal(
            await page.getByRole('tab', { name: 'AI racers' }).count(),
            enabled ? 1 : 0,
          );
          await page.getByRole('tab', { name: 'Your ships' }).focus();
          for (const key of ['End', 'Home', 'ArrowLeft', 'ArrowRight']) {
            await page.keyboard.press(key);
            const expected =
              enabled && ['End', 'ArrowLeft'].includes(key)
                ? 'rivals'
                : 'fleet';
            assert.equal((await snapshot(page)).inspection.tab, expected);
            assert.equal(
              await page.locator('#inspection-rivals-picker').isVisible(),
              expected === 'rivals',
            );
          }
          const upgrade = page.getByLabel('Reward unlock', { exact: true });
          assert.equal(await upgrade.count(), enabled ? 1 : 0);
          if (enabled) {
            assert.equal(await upgrade.inputValue(), 'boost-2');
            await upgrade.focus();
            await page.keyboard.press('Tab');
            assert.equal(
              await page
                .getByRole('button', { name: 'Replay unlock' })
                .evaluate((button) => button === document.activeElement),
              true,
            );
            await page.keyboard.press('Enter');
            const preview = page.locator('dialog.reward-preview:modal');
            const panel = preview.locator('.result-panel.results-with-rewards');
            const cards = panel.locator('.earned-reward');
            const rewardIds = () =>
              cards.evaluateAll((rows) =>
                rows.map((row) => row.dataset.rewardId),
              );
            await panel.locator('.earned-rewards').waitFor();
            assert.equal(await panel.locator('.results-list li').count(), 10);
            assert.equal(await cards.first().isVisible(), false);
            await cards.first().waitFor();
            assert.equal(await cards.count(), 1);
            assert.match(
              await cards.first().textContent(),
              /Boost duration II/i,
            );
            await page.keyboard.press('Escape');
            await page.locator('[data-replay-fleet-upgrade]:focus').waitFor();
            await upgrade.selectOption('exotic-slot');
            await page
              .getByRole('radio', { name: 'More', exact: true })
              .check();
            await page.locator('[data-replay-fleet-upgrade]').press('Enter');
            await cards.first().waitFor();
            const quadBatch = await rewardIds();
            assert.equal(quadBatch.length, 4);
            assert.equal(quadBatch[0], 'exotic-slot');
            assert.match(
              await cards.first().textContent(),
              /Exotic.*Quad Core.*Equip four items instead of two on one ship/i,
            );
            await preview.locator('[data-replay]').press('Enter');
            assert.equal(await cards.first().isVisible(), false);
            await cards.first().waitFor();
            assert.deepEqual(await rewardIds(), quadBatch);
            await preview.locator('[data-close]').click();
            await page.locator('[data-replay-fleet-upgrade]:focus').waitFor();
            await upgrade.selectOption('equipment-lance');
            await page.getByRole('radio', { name: '2', exact: true }).check();
            await page.locator('[data-replay-fleet-upgrade]').click();
            await cards.first().waitFor();
            const pair = await rewardIds();
            assert.equal(pair.length, 2);
            assert.equal(pair[0], 'equipment-lance');
            assert.notEqual(pair[1], pair[0]);
            assert.ok(!quadBatch.includes(pair[1]));
            await page.keyboard.press('Escape');
            const count = await upgrade.locator('option').count();
            await page
              .getByLabel('Larger batch size')
              .selectOption(String(count));
            await page.locator('[data-replay-fleet-upgrade]').click();
            await cards.first().waitFor();
            const ids = await rewardIds();
            assert.equal(new Set(ids).size, count);
            assert.deepEqual(ids.slice(0, 2), [
              'exotic-slot',
              'equipment-lance',
            ]);
            const list = preview.locator('.earned-rewards > div');
            await list.press('ArrowDown');
            assert.ok(await list.evaluate((el) => el.scrollTop > 0));
            await page.keyboard.press('Escape');
            await page.locator('[data-replay-fleet-upgrade]:focus').waitFor();
            const dock = page.locator('#inspection-auditions');
            const [powerups, fleetUpgrade, sounds, controls, back] =
              await Promise.all([
                dock.locator('.inspection-pickups').boundingBox(),
                dock.locator('.inspection-fleet-upgrades').boundingBox(),
                dock.locator('[data-sound-panel]').boundingBox(),
                page.locator('#inspection-tools').boundingBox(),
                page.locator('#inspect-back').boundingBox(),
              ]);
            assert.ok(powerups.y + powerups.height < fleetUpgrade.y);
            assert.ok(fleetUpgrade.y + fleetUpgrade.height < sounds.y);
            assert.equal(powerups.x, fleetUpgrade.x);
            assert.equal(fleetUpgrade.x, sounds.x);
            assert.ok(back.x + back.width < controls.x);
            assert.ok(controls.x + controls.width < powerups.x);
          }
          assert.equal(await page.evaluate(() => !!window.__VN), false);
        }
      },
    );
    await check(
      'reward replay stays pixel-stable when the announcement clears',
      async (page) => {
        await page.goto(url('inspect=1&ship=kestrel&dev=1'));
        await inspectorReady(page);
        await page
          .locator('#inspection-fleet-upgrade')
          .selectOption('braking-3');
        await page.locator('[data-replay-fleet-upgrade]').click();
        const preview = page.locator('dialog.reward-preview:modal');
        const card = preview.locator('.earned-reward');
        await card.waitFor();
        await preview.locator('[data-replay]').click();
        await card.waitFor({ state: 'hidden' });
        await card.waitFor();
        await card.evaluate((el) =>
          Promise.all(
            el.getAnimations().map((animation) => animation.finished),
          ),
        );
        // The line and border can move a pixel without a DOMRect change.
        const clip = await preview.locator('.earned-rewards').boundingBox();
        const settled = await page.screenshot({ clip });
        await preview
          .locator('.race-reward-toasts')
          .waitFor({ state: 'hidden' });
        assert.ok(settled.equals(await page.screenshot({ clip })));
      },
      { width: 1440, height: 740 },
      { reducedMotion: false },
    );
    await fleetCheck(
      'AI inspector preserves selection through failed and cancelled rival replacements',
      async (page) => {
        await page.goto(url('inspect=1&ship=kestrel&level=shatterline&dev=1'));
        await inspectorReady(page);
        await page.getByRole('tab', { name: 'AI racers' }).click();
        const selected = (id) =>
          page.waitForFunction((id) => {
            const state = window.__VN_INSPECTOR.getSnapshot();
            return (
              !state.inspection.rivalLoading && state.inspection.rivalId === id
            );
          }, id);
        await selected('rook');
        const replacement = '**/assets/ships/rivals/latch/latch.glb';
        await page.route(replacement, (route) => route.abort());
        await page.locator('[data-rival="latch"]').click();
        await page
          .locator('.ship-load-status')
          .filter({ hasText: 'Could not load Latch' })
          .waitFor();
        await selected('rook');
        assert.equal(
          await page
            .locator('[data-rival="rook"]')
            .getAttribute('aria-checked'),
          'true',
        );
        assert.equal((await snapshot(page)).ship.id, 'kestrel');
        await page.unroute(replacement);
        await page.locator('[data-rival="latch"]').click();
        await selected('latch');
        assert.equal(await page.locator('.ship-load-status').textContent(), '');

        const pending = '**/assets/ships/rivals/pike/pike.glb';
        let release;
        const held = new Promise((resolve) => {
          release = resolve;
        });
        await page.route(pending, async (route) => {
          await held;
          await route.continue();
        });
        try {
          const requested = page.waitForRequest(pending);
          await page.locator('[data-rival="pike"]').click();
          await requested;
          await page.waitForFunction(
            () => window.__VN_INSPECTOR.getSnapshot().inspection.rivalLoading,
          );
          await page.evaluate(() => {
            window.retiredInspector = window.__VN_INSPECTOR;
          });
          await page.locator('#inspect-back').click();
          assert.equal((await front(page)).screen, 'home');
          assert.equal(
            await page.evaluate(() => window.retiredInspector.ready),
            false,
          );
          const response = page.waitForResponse(pending);
          release();
          await (await response).finished();
          await page.waitForLoadState('networkidle');
          assert.equal((await front(page)).screen, 'home');
          assert.equal((await front(page)).shipId, 'kestrel');
          assert.equal((await front(page)).selected, 'shatterline');
          assert.equal(
            await page.evaluate(() => !!window.__VN_INSPECTOR || !!window.__VN),
            false,
          );
          assert.equal(await page.locator('canvas#world').count(), 0);
          assert.equal(
            await page.evaluate(
              () => window.retiredInspector.getSnapshot().inspection.rivalId,
            ),
            'latch',
          );
          await page.locator('[data-action="inspect"]').click();
          await inspectorReady(page);
          assert.equal((await snapshot(page)).inspection.tab, 'fleet');
          assert.equal((await snapshot(page)).ship.id, 'kestrel');
        } finally {
          release();
          await page.unroute(pending);
        }
      },
    );
    await check(
      'ship selectors after track selection never launch a session',
      async (page) => {
        await page.goto(url('level=orbital'));
        for (const selector of [
          '.menu-selection[data-action="ship-step"]',
          '.menu-top-tabs [data-action="garage-tab"]',
        ]) {
          await page.locator('[data-level="vesper-forest"]').click();
          await page.locator(selector).click();
          assert.equal((await front(page)).screen, 'setup');
          assert.equal((await front(page)).selected, 'vesper-forest');
          await page.waitForFunction(
            () => window.__VN_FRONTEND.getState().preview?.selected,
          );
          assert.equal(await page.evaluate(() => !!window.__VN), false);
          await page.locator('.menu-top-tabs [data-action="race-tab"]').click();
        }
        await page.locator('[data-level="orbital"]').click();
        await page.locator('[data-action="practice"]').click();
        await page.locator('[data-action="launch"]').click();
        await page.waitForFunction(
          () => window.__VN?.getSnapshot().mode === 'racing',
          null,
          { timeout: 90000 },
        );
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        const paused = await snapshot(page);
        await trackFilter(page, 'Hard').click();
        for (const selector of [
          '.menu-selection[data-action="ship-step"]',
          '.menu-top-tabs [data-action="garage-tab"]',
        ]) {
          await page.locator('[data-level="worldspire"]').click();
          await page.locator(selector).focus();
          await page.keyboard.press('Enter');
          await page.waitForFunction(
            () => window.__VN_FRONTEND.getState().preview?.selected,
          );
          assert.equal((await front(page)).screen, 'setup');
          assert.equal((await front(page)).selected, 'worldspire');
          const after = await snapshot(page);
          assert.equal(after.mode, 'paused');
          assert.equal(after.tick, paused.tick);
          assert.deepEqual(after.vehicle, paused.vehicle);
          await page.locator('.menu-top-tabs [data-action="race-tab"]').click();
        }
      },
    );
    await check(
      'ship inspector loads no track resources and opens a selected sprint',
      async (page) => {
        const trackRequests = [];
        const auditionRequests = [];
        page.on('request', (request) => {
          const path = new URL(request.url()).pathname;
          if (
            /\/src\/ships\/(?:pickup-|engine-preview|inspection-framing|fleet-upgrade-inspector)|\/src\/audio\/(?:sound-panel|sound-preview|sounds)\.|\/assets\/(?:pickup-inspector|sound-panel|fleet-upgrade)-|\/audio\/sfx\/|\/(?:aegis-(?:activate|hit|expire)|arc-(?:activate|fire|hit)|repulsor-charge|repulsor-fire|repulsor-hit|deflector-(?:activate|block|expire)|stabilizer-(?:activate|expire)|ship-impact)-[^/]+\.wav$/.test(
              path,
            )
          )
            auditionRequests.push(path);
          if (
            /\/src\/core\/game\.js|\/src\/physics\/|\/src\/levels\/[^/]+\/(?!metadata\.js)|\/assets\/game-[^/]+\.js|\/assets\/levels\//.test(
              path,
            )
          )
            trackRequests.push(path);
        });
        await page.goto(url('level=orbital'));
        await trackFilter(page, 'Hard').click();
        await page.locator('[data-level="worldspire"]').click();
        assert.equal((await front(page)).selected, 'worldspire');
        // The normal menu no longer exposes the developer inspector button.
        // Direct inspection remains available without loading audition tools.
        await page.goto(url('level=worldspire&inspect=1'));
        await page.waitForFunction(
          () =>
            window.__VN_INSPECTOR?.ready &&
            window.__VN_FRONTEND.getState().screen === 'inspection',
          null,
          { timeout: 90000 },
        );
        await page.evaluate(() => {
          window.enteredScreens = [];
          new MutationObserver(() => {
            window.enteredScreens.push(document.body.dataset.screen);
          }).observe(document.body, {
            attributes: true,
            attributeFilter: ['data-screen'],
          });
        });
        assert.equal((await front(page)).selected, 'worldspire');
        assert.equal(await page.locator('#inspection-panel').isVisible(), true);
        assert.equal(await page.locator('#hud').isVisible(), false);
        for (const [name, pressed] of [
          ['driving', 'true'],
          ['autoRotate', 'false'],
        ])
          assert.equal(
            await page
              .locator(`[data-preview="${name}"]`)
              .getAttribute('aria-pressed'),
            pressed,
          );
        await page.locator('[data-preview="boost"]').click();
        await page.locator('canvas#world').focus();
        await page.keyboard.press('Enter');
        const inspected = await snapshot(page);
        assert.equal(inspected.mode, 'inspection');
        assert.deepEqual(
          auditionRequests,
          [],
          'normal inspection loads no developer audition code or SFX',
        );
        assert.equal(
          await page.locator('.inspection-pickups, [data-sound-panel]').count(),
          0,
        );
        assert.deepEqual(
          trackRequests,
          [],
          'no track implementation, physics, or level assets loaded',
        );
        assert.equal(
          await page.evaluate(() => !!window.__VN),
          false,
          'inspector never creates a race runtime',
        );
        assert.equal((await front(page)).loadedId, null);
        assert.equal(
          await page.evaluate(() => window.enteredScreens.includes('race')),
          false,
        );
        await page.locator('#inspect-back').click();
        assert.equal((await front(page)).screen, 'home');
        assert.equal((await front(page)).selected, 'worldspire');
      },
      { width: 1440, height: 900 },
      { quality: 'high', reducedMotion: false },
    );
    await fleetCheck(
      'menu inspector preserves selections, music and a paused session',
      async (page) => {
        await page.goto(url('level=vesper-forest&dev=1'));
        await page.locator('[data-level="orbital"]').click();
        await page.evaluate(() => {
          window.retainedPlayer = document.querySelector('[data-music-player]');
        });
        await page.locator('[data-action="inspect"]').click();
        await page.waitForFunction(
          () =>
            window.__VN_INSPECTOR?.ready &&
            window.__VN_FRONTEND.getState().screen === 'inspection',
          null,
          { timeout: 90000 },
        );
        assert.equal(await page.evaluate(() => !!window.__VN), false);
        assert.equal((await front(page)).loadedId, null);
        assert.equal(await page.locator('[data-preview="heat"]').count(), 0);
        assert.equal(await page.locator('#inspect-start').isVisible(), false);
        assert.match(
          await page.locator('#inspect-back').textContent(),
          /Back to race setup/,
        );
        assert.equal(
          await page.evaluate(
            () =>
              window.retainedPlayer ===
              document.querySelector('[data-music-player]'),
          ),
          true,
        );
        await page
          .locator('#inspection-fleet-picker [data-ship="shrike"]')
          .click();
        await page.waitForFunction(
          () => window.__VN_INSPECTOR.getSnapshot().ship.id === 'shrike',
        );
        await page.locator('#inspect-back').click();
        assert.equal((await front(page)).screen, 'home');
        assert.equal((await front(page)).shipId, 'shrike');
        assert.equal(
          await page.locator('#inspector-host').count(),
          0,
          'Back detaches inspector controls from native keyboard navigation',
        );
        assert.equal(
          await page.locator('[data-sound-panel]').count(),
          0,
          'Sounds closes with Ship Inspector',
        );
        assert.equal(
          await page
            .locator('[data-action="inspect"]')
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await page.locator('[data-action="practice"]').click();
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'racing',
        );
        await page.keyboard.press('i');
        assert.equal((await snapshot(page)).mode, 'racing');
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        const paused = await snapshot(page);
        await page.evaluate(() => {
          window.retainedRuntime = window.__VN;
        });
        await trackFilter(page, 'Hard').click();
        await page.locator('[data-level="worldspire"]').click();
        await page.locator('[data-action="inspect"]').click();
        await inspectorReady(page);
        assert.equal((await snapshot(page)).mode, 'inspection');
        assert.equal(
          await page.evaluate(() => window.retainedRuntime === window.__VN),
          true,
        );
        await page
          .locator('#inspection-fleet-picker [data-ship="needle"]')
          .click();
        await page.waitForFunction(
          () => window.__VN_INSPECTOR.getSnapshot().ship.id === 'needle',
        );
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).shipId, 'needle');
        assert.equal((await front(page)).screen, 'home');
        assert.equal((await front(page)).selected, 'worldspire');
        assert.equal((await front(page)).loadedId, 'orbital');
        const restored = await snapshot(page);
        assert.equal(restored.mode, 'paused');
        assert.equal(restored.tick, paused.tick);
        assert.deepEqual(restored.vehicle, paused.vehicle);
        await page.locator('[data-action="resume-session"]').click();
        assert.equal((await snapshot(page)).mode, 'paused');
        assert.equal((await snapshot(page)).tick, paused.tick);
        await page.locator('#resume').click();
        assert.equal((await snapshot(page)).mode, 'racing');
      },
    );
    await check(
      'developer inspector reload restores the Tunes transport',
      async (page) => {
        await page.addInitScript(() => {
          localStorage.setItem('startUpMusicOn', 'false');
        });
        await page.goto(url('dev=2&tab=race'));
        await page.locator('[data-action="inspect"]').click();
        await inspectorReady(page);
        assert.equal(new URL(page.url()).searchParams.get('inspect'), '1');
        const play = page.getByRole('button', { name: 'Play music' });
        assert.ok(await play.isVisible());

        await page.reload();
        await inspectorReady(page);
        assert.ok(await play.isVisible());
        assert.equal(
          await page
            .locator('[data-music-player] audio')
            .evaluate((audio) => audio.paused),
          true,
        );

        await page.goto(url('inspect=1&dev=2&music=0'));
        await inspectorReady(page);
        assert.equal(await page.locator('[data-music-player]').count(), 0);
      },
    );
    await fleetCheck(
      'standalone inspector retries failed ship loading',
      async (page) => {
        await page.route('**/assets/ships/needle/needle.glb', (route) =>
          route.abort(),
        );
        await page.goto(url('inspect=1&ship=needle'));
        await page.locator('.transfer-status.failed').waitFor();
        assert.equal(await page.evaluate(() => !!window.__VN), false);
        assert.equal(await page.locator('canvas#world').count(), 0);
        assert.equal(await page.locator('.loading-card').count(), 0);
        assert.doesNotMatch(
          await page.locator('.transfer-status').textContent(),
          /Asterion|circuit|road/i,
        );
        await page.unrouteAll({ behavior: 'wait' });
        await page.locator('[data-action="retry"]').click();
        await inspectorReady(page);
        assert.equal((await snapshot(page)).ship.id, 'needle');
        await page.locator('#inspect-back').click();
        assert.equal((await front(page)).screen, 'home');
        assert.equal(await page.locator('canvas#world').count(), 0);
      },
    );
    await check(
      'direct inspector, retired launcher links and current jump-test contract',
      async (page) => {
        await page.goto(url('inspect=1&ship=shrike&level=orbital'));
        await page.waitForFunction(
          () =>
            window.__VN_INSPECTOR?.ready &&
            window.__VN_FRONTEND.getState().screen === 'inspection',
          null,
          { timeout: 90000 },
        );
        assert.equal((await snapshot(page)).ship.id, 'shrike');
        assert.equal(await page.locator('#title-panel').isVisible(), false);
        await page.locator('#inspect-back').click();
        assert.equal((await front(page)).screen, 'home');
        assert.equal(new URL(page.url()).searchParams.has('inspect'), false);
        await page.goto(url('level=orbital&capture=1&music=0'));
        await page.locator('[data-action="launch"]').waitFor();
        assert.equal((await front(page)).screen, 'home');
        assert.equal(
          await page.locator('#title-panel, .developer-note').count(),
          0,
        );
        assert.equal(await page.locator('canvas#world').count(), 0);
        await page.goto(url('level=saffron&tool=jump&case=approach&music=0'));
        await page.locator('[data-action="practice"]').click();
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        const result = await page.evaluate(() => {
          window.__VN.test.reset('approach');
          return window.__VN.test.step(2);
        });
        assert.equal(result.tick, 2);
        assert.equal(result.case, 'approach');
        assert.deepEqual(result.errors, []);
      },
    );
    await check(
      'active cup race stays suspended across menus and resumes through the shared action',
      async (page) => {
        await page.goto(url('level=orbital'));
        await cupsTab(page).click();
        await page.locator('[data-cup="founders"]').click();
        await page.locator('[data-action="cup-start"]').click();
        await page.waitForFunction(
          () =>
            window.__VN?.ready &&
            window.__VN_FRONTEND.getState().screen === 'race',
          null,
          { timeout: 90000 },
        );
        await page.keyboard.press('Escape');
        await page.locator('#home').click();
        const paused = await snapshot(page);
        assert.equal(paused.mode, 'paused');
        assert.equal((await front(page)).intent, 'cup');
        await page.evaluate(async () => {
          window.retainedRuntime = window.__VN;
          window.__cupNavigationPad = {
            id: 'Synthetic standard controller',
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
            value: () => [window.__cupNavigationPad],
          });
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
        });
        await page.locator('[data-action="settings"]').click();
        await page.locator('[data-tab="audio"]').click();
        await page.locator('[data-setting="volume"]').focus();
        const settingsScroll = await page
          .locator('#front-shell')
          .evaluate((el) => {
            el.scrollTop = Math.min(140, el.scrollHeight - el.clientHeight);
            return el.scrollTop;
          });
        await page.locator('[data-action="career"]').click();
        await page.locator('[data-action="settings"]').click();
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.setting),
          'volume',
        );
        assert.ok(
          Math.abs(
            (await page
              .locator('#front-shell')
              .evaluate((el) => el.scrollTop)) - settingsScroll,
          ) <= 1,
          'Settings retains its scroll position through another top-level tab',
        );
        const retained = async (wrapped) => {
          await assertHeaderResume(page, /^Resume Cup Race.*Asterion Orbital/, {
            wrapped,
            tunes: true,
          });
          assert.equal(
            await page
              .locator('#front-shell')
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
            true,
            'menu has no horizontal overflow',
          );
          const tab = page.locator('.menu-top-tabs [aria-pressed="true"]');
          const action = () =>
            page.evaluate(() => document.activeElement.dataset.action);
          await tab.focus();
          await page.keyboard.press('ArrowDown');
          assert.equal(await action(), 'resume-session');
          await page.keyboard.press('ArrowDown');
          assert.notEqual(await action(), 'resume-session');
          await tab.focus();
          await tapMenuPad(page, '__cupNavigationPad', 13);
          assert.equal(await action(), 'resume-session');
          await tapMenuPad(page, '__cupNavigationPad', 13);
          assert.notEqual(await action(), 'resume-session');
          await tab.focus();
          await tapMenuPad(page, '__cupNavigationPad', 13);
          await tapMenuPad(page, '__cupNavigationPad', 12);
          assert.equal(
            await tab.evaluate((el) => el === document.activeElement),
            true,
          );
          const current = await snapshot(page);
          assert.equal(current.tick, paused.tick);
          assert.deepEqual(current.vehicle, paused.vehicle);
          assert.equal(
            await page.evaluate(() => window.retainedRuntime === window.__VN),
            true,
          );
        };
        for (const viewport of [
          { width: 1024, height: 768 },
          { width: 1440, height: 900 },
          { width: 2560, height: 1080 },
        ]) {
          await page.setViewportSize(viewport);
          const wrapped =
            viewport.width === 1440 ? undefined : viewport.width === 1024;
          await retained(wrapped);
          for (const action of ['settings', 'career', 'garage-tab']) {
            await page.locator(`[data-action="${action}"]`).click();
            await retained(wrapped);
          }
          await page.locator('[data-action="race-tab"]').click();
          await page.locator('[data-action="records"]').click();
          await retained(wrapped);
          await page.locator('[data-action="race-tab"]').click();
          await page.locator('[data-action="track-editor"]').click();
          const exitEditor = page.locator('[data-editor-action="exit"]');
          await exitEditor.waitFor({ timeout: 90000 });
          assert.equal((await front(page)).screen, 'editor');
          assert.equal(
            await page
              .locator('[data-action="resume-session"]:visible')
              .count(),
            0,
            'the Editor omits the retained race action',
          );
          await exitEditor.focus();
          await page.keyboard.press('Enter');
          assert.equal((await front(page)).screen, 'home');
          await retained();
        }
        const fullscreenEnabled = await page.evaluate(
          () => document.fullscreenEnabled,
        );
        if (headed)
          assert.ok(
            fullscreenEnabled,
            'headed browser must support fullscreen',
          );
        if (fullscreenEnabled) {
          if (headed) {
            await page.bringToFront();
            await page.waitForFunction(() => document.hasFocus());
          }
          await page.evaluate(() => {
            const button = document.createElement('button');
            button.id = 'verification-fullscreen';
            button.textContent = 'Fullscreen verification';
            button.style.cssText = 'position:fixed;top:0;left:0;z-index:999999';
            button.addEventListener(
              'click',
              () => {
                document.documentElement.requestFullscreen().catch((error) => {
                  window.__fullscreenFailure = error.message;
                });
              },
              { once: true },
            );
            document.body.append(button);
          });
          await page.locator('#verification-fullscreen').click();
          await page.waitForFunction(
            () => document.fullscreenElement || window.__fullscreenFailure,
          );
          await page
            .locator('#verification-fullscreen')
            .evaluate((el) => el.remove());
          const failure = await page.evaluate(() => window.__fullscreenFailure);
          if (failure) {
            if (headed)
              assert.fail(`Browser fullscreen was denied: ${failure}`);
            console.log(`SKIP browser fullscreen: headless Chrome ${failure}`);
          } else {
            assert.equal(
              await page.evaluate(
                () => document.fullscreenElement === document.documentElement,
              ),
              true,
              'the real document enters fullscreen',
            );
            await retained();
            await page.evaluate(() => document.exitFullscreen());
            await page.waitForFunction(() => !document.fullscreenElement);
          }
          await retained();
        }
        await raceTab(page).click();
        assert.equal((await front(page)).intent, 'race');
        assert.equal(await page.locator('.saved-cup, .cup-cabinet').count(), 0);
        assert.equal((await front(page)).cup.state.cupId, 'founders');
        await cupsTab(page).click();
        await assertCupsSetup(page);
        assert.equal((await front(page)).cup.state.cupId, 'founders');
        await retained();
        await page.locator('[data-action="resume-session"]').focus();
        await page.keyboard.press('Enter');
        assert.equal((await front(page)).screen, 'race');
        assert.equal((await snapshot(page)).mode, 'paused');
        assert.equal((await snapshot(page)).tick, paused.tick);
        assert.equal(
          await page.evaluate(() => document.activeElement.id),
          'resume',
        );
        await page.locator('#home').click();
        await page.locator('.menu-top-tabs [aria-pressed="true"]').focus();
        await tapMenuPad(page, '__cupNavigationPad', 13);
        await tapMenuPad(page, '__cupNavigationPad', 0);
        assert.equal((await front(page)).screen, 'race');
        assert.equal((await snapshot(page)).mode, 'paused');
        assert.equal((await snapshot(page)).tick, paused.tick);
        await tapMenuPad(page, '__cupNavigationPad', 0);
        await page.waitForFunction(() =>
          ['countdown', 'racing'].includes(window.__VN.getSnapshot().mode),
        );
      },
    );
    await check(
      'Vesper Forest Up-only race keeps ordinary bumps on the road',
      async (page) => {
        await page.goto(url('level=vesper-forest&music=0'));
        await page.locator('[data-action="launch"]').click();
        await booted(page);
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'racing',
          null,
          { timeout: 15000 },
        );
        await page.keyboard.down('ArrowUp');
        await page.waitForFunction(
          () => window.__VN.getSnapshot().vehicle.time >= 8,
          null,
          { timeout: 30000 },
        );
        await page.keyboard.up('ArrowUp');
        await page.evaluate(() => window.__VN.pause());
        const driven = await snapshot(page);
        assert.equal(driven.competition.standings.length, RACE_FIELD_SIZE);
        assert.equal(driven.runtime.state.motion.magnetic.roadRecovery, null);
        assert.equal(
          driven.events.some(
            ({ type }) => type === 'road-departure' || type === 'road-recovery',
          ),
          false,
        );
        assert.ok(
          driven.vehicle.distance > 300,
          'ordinary contact preserves forward progress',
        );
        assert.ok(Math.abs(driven.vehicle.lateral) < 14);
        assert.deepEqual(driven.errors, []);
      },
    );
    await check(
      'Vesper Forest art-pass and return from free camera',
      async (page) => {
        await page.goto(url('artPass=1&level=vesper-forest'));
        await booted(page);
        await page.waitForFunction(
          () => window.__VN.getSnapshot().mode === 'fly',
        );
        assert.equal(await page.locator('[data-music-player]').count(), 0);
        assert.ok(await page.locator('#fly-settings').isVisible());
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'review');
        assert.equal(
          await page.locator('#title-panel, .developer-note').count(),
          0,
        );
        assert.match(
          await page.evaluate(() => window.__VN.getArtPassURL()),
          /artPass=1/,
        );
      },
    );
    await check(
      'Orbital downward views stay visible through HDR bloom',
      async (page) => {
        await page.goto(url('artPass=1&level=orbital&music=0'));
        await booted(page);
        const views = [
          [
            [512.0843, 177.6554, 328.0377],
            [509.2743, 79.5723, 308.7551],
          ],
          [
            [511.6117, 161.1578, 324.7944],
            [508.8017, 63.0747, 305.5118],
          ],
          [
            [509.7307, 95.501, 311.8866],
            [501.221, 6.2661, 267.5614],
          ],
          [
            [510.8642, 107.3871, 317.7907],
            [502.3545, 18.1522, 273.4655],
          ],
        ];
        const [position, target] = views.at(-1);
        for (let i = 0; i < 24; i++) {
          views.push([
            position.map((v, axis) => v + (axis === 1 ? Math.sin(i) * 8 : 0)),
            target.map((v, axis) => v + (axis === 0 ? Math.cos(i) * 4 : 0)),
          ]);
        }
        await assertLitViews(page, views);
      },
      // A one-pixel change can miss the near-parallel normal/view alignment.
      { width: 1529, height: 906 },
      { quality: 'high', reducedMotion: false },
      2,
    );
    await check(
      'Saffron fossil edges stay visible through HDR bloom',
      async (page) => {
        await page.goto(url('artPass=1&level=saffron&music=0'));
        await booted(page);
        // At 537 m one subpixel rib bevel produced a zero surface gradient.
        // Preserve the exact eye offset and framebuffer size of the failure.
        const views = await page.evaluate(() => {
          const track = window.__VN.getTrack();
          return [375, 438.6, 461, 492, 536, 537, 538].map((distance) => {
            const frame = track.sample(distance);
            const eye = frame.position
              .clone()
              .addScaledVector(frame.right, 10)
              .addScaledVector(frame.up, 10.71);
            const target = eye.clone().addScaledVector(frame.tangent, 100);
            return [eye.toArray(), target.toArray()];
          });
        });
        await assertLitViews(page, views);
      },
      { width: 1280, height: 720 },
      { quality: 'high', reducedMotion: false },
    );
    await check(
      'race loader can cancel at a simulation checkpoint',
      async (page) => {
        await page.addInitScript(() => {
          const observer = new MutationObserver(() => {
            const status = document.querySelector(
              '#front-shell.loading-page .transfer-status [role="status"]',
            );
            if (!status?.textContent.includes('Preparing track boundaries'))
              return;
            observer.disconnect();
            requestAnimationFrame(() => {
              const cancel = document.querySelector(
                '#front-shell.loading-page [data-action="cancel"]',
              );
              window.observedPhysicsStage = cancel?.getClientRects().length > 0;
              cancel?.click();
            });
          });
          observer.observe(document, { childList: true, subtree: true });
        });
        await page.goto(url('level=orbital&music=0'));
        const launch = page.locator('[data-action="launch"]');
        await launch.focus();
        await page.keyboard.press('Enter');
        await page.waitForFunction(
          () =>
            window.observedPhysicsStage &&
            window.__VN_FRONTEND.getState().screen === 'home' &&
            !window.__VN_FRONTEND.getState().loading,
        );
        assert.equal(await page.locator('canvas#world').count(), 0);
        assert.equal(
          await launch.evaluate(
            (control) => control === document.activeElement,
          ),
          true,
        );
      },
    );
    await check('unknown circuit recovery and cancelled load', async (page) => {
      await page.goto(url('level=does-not-exist&dev=1'));
      await page.locator('.transfer-status.failed').waitFor();
      await page.locator('[data-action="cancel"]').click();
      assert.equal((await front(page)).screen, 'home');
      await page.locator('[data-level="orbital"]').click();
      // Hold the lazy runtime import in dev or built output, then release it after cancel.
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      await page.route(
        /\/(?:src\/(?:core\/game|ships\/inspector)\.js|assets\/(?:game|inspector)-[^/]+\.js)(?:\?|$)/,
        async (route) => {
          await gate;
          await route.continue().catch(() => {});
        },
      );
      try {
        for (const [view, action, escape] of [
          ['home', 'launch', false],
          ['circuits', 'launch', true],
          ['home', 'practice', false],
          ['circuits', 'practice', true],
          ['circuits', 'inspect', false],
          ['home', 'inspect', true],
        ]) {
          await page.locator('[data-action="race-tab"]').click();
          await page
            .locator(
              `[data-action="${action === 'practice' ? 'practice' : 'quick-race'}"]`,
            )
            .click();
          if (view !== 'home')
            await page
              .locator('.menu-selection[data-action="circuits"]')
              .click();
          await page
            .locator(
              `[data-action="${action === 'practice' ? 'launch' : action}"]`,
            )
            .click();
          assert.equal((await front(page)).screen, 'loading');
          if (escape) await page.keyboard.press('Escape');
          else await page.locator('[data-action="cancel"]').click();
          assert.equal((await front(page)).screen, view);
          assert.equal((await front(page)).selected, 'orbital');
          assert.equal(
            await page
              .locator('.menu-top-tabs [data-action="race-tab"]')
              .getAttribute('aria-pressed'),
            'true',
          );
        }
      } finally {
        release();
        await page.unrouteAll({ behavior: 'wait' });
      }
      await page.waitForFunction(
        () => !window.__VN_FRONTEND.getState().loading,
      );
      assert.equal(await page.locator('canvas#world').count(), 0);
    });
    await check(
      'failed fleet decode retries without poisoning cache',
      async (page) => {
        await page.route(
          '**/assets/ships/decoder/basis_transcoder.wasm',
          (route) => route.abort(),
        );
        await page.goto(url('level=orbital&music=0'));
        await page.waitForFunction(
          () => {
            const preload = window.__VN_FRONTEND?.getState().preload;
            return preload && preload.failed?.length === preload.total;
          },
          null,
          { timeout: 60000 },
        );
        await page.unrouteAll({ behavior: 'wait' });
        await page.locator('.retry-fleet').click();
        await fleetReady(page);
        await page.locator('[data-action="ship-step"]').first().click();
        const retry = page.locator('.ship-preview-status button');
        if (await retry.isVisible()) await retry.click();
        await page.waitForFunction(() => {
          const state = window.__VN_FRONTEND.getState();
          return state.preview?.selected === state.shipId;
        });
      },
    );
  }
  const recordsViewports = [
    ...(!flags.includes('--responsive') ? [{ width: 1024, height: 768 }] : []),
    ...(!flags.includes('--desktop')
      ? [
          { width: 390, height: 844 },
          { width: 320, height: 700 },
        ]
      : []),
  ];
  for (const viewport of recordsViewports) {
    await check(
      `record rows filter and set up trials without loading worlds ${viewport.width}×${viewport.height}`,
      async (page) => {
        const desktop = viewport.width >= 900;
        if (desktop) await seedMenuPad(page, '__recordsPad');
        await page.goto(url('level=orbital&music=0'));
        // Valid saved-record fixtures exercise a long list without running twelve races.
        await page.evaluate(
          ({ trackId, careerPrefix }) => {
            for (let i = 0; i < 12; i++) {
              const identity = {
                track: trackId,
                ship: { id: i % 2 ? 'shrike' : 'needle', version: 'fixture' },
                version: `fixture-${i}`,
                physics: 3,
                rules: 'menu fixture',
                format: 'circuit',
                laps: 3,
              };
              let hash = 2166136261;
              for (const c of JSON.stringify(identity))
                hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
              const duration = 180 + i;
              localStorage.setItem(
                `${careerPrefix}vector-nova.trial.v1.${(hash >>> 0).toString(16)}`,
                JSON.stringify({
                  version: 1,
                  identity,
                  duration,
                  laps: Array(3).fill(duration / 3),
                  splits: Array.from(
                    { length: 9 },
                    (_, n) => (duration * (n + 1)) / 9,
                  ),
                }),
              );
            }
          },
          {
            trackId: createOrbitalLevel({ shape: false }).createTrack().id,
            careerPrefix,
          },
        );
        await page.locator('[data-action="records"]').click();
        assert.equal(await page.locator('.records-list li').count(), 12);
        assert.equal(await page.locator('.record-course img').count(), 12);
        assert.equal(
          await page.evaluate(
            () =>
              document.querySelector('.records-panel').scrollHeight >
              document.querySelector('.records-panel').clientHeight + 1,
          ),
          false,
          'records must use outer-page scrolling',
        );
        assert.equal(
          await page.evaluate(
            () =>
              document.querySelector('#front-shell').scrollWidth > innerWidth,
          ),
          false,
        );
        const shipFilter = page.locator('[data-record-filter="ship"]');
        const trackFilter = page.locator('[data-record-filter="track"]');
        if (desktop) await shipFilter.press('End');
        else await shipFilter.selectOption('needle');
        assert.equal(await shipFilter.inputValue(), 'needle');
        assert.equal(await page.locator('.records-list li').count(), 6);
        if (desktop) {
          await trackFilter.focus();
          await tapMenuPad(page, '__recordsPad', 15);
          assert.equal(await trackFilter.inputValue(), 'orbital');
          await tapMenuPad(page, '__recordsPad', 15);
          assert.equal(await trackFilter.inputValue(), 'nacre');
        } else await trackFilter.selectOption('nacre');
        assert.match(
          await page.locator('.records-empty').textContent(),
          /No records match/,
        );
        if (desktop) {
          await tapMenuPad(page, '__recordsPad', 14);
          await tapMenuPad(page, '__recordsPad', 13);
          await page.locator('[data-record-filter="ship"]:focus').waitFor();
          await tapMenuPad(page, '__recordsPad', 13);
          await page.locator('[data-record-key]:focus').waitFor();
          await tapMenuPad(page, '__recordsPad', 0);
        } else {
          await trackFilter.selectOption('orbital');
          await page.locator('[data-record-key]').last().click();
        }
        assert.equal((await front(page)).intent, 'time-trial');
        assert.equal((await front(page)).selected, 'orbital');
        assert.equal(
          (await front(page)).shipId,
          'shrike',
          'a fresh career must not equip the locked hull from an imported record',
        );
        assert.equal((await front(page)).loadedId, null);
        assert.equal(await page.evaluate(() => !!window.__VN), false);
      },
      viewport,
    );
  }
  if (!flags.includes('--desktop')) {
    const compactWidthFits = async (page) => {
      assert.equal(
        await page.evaluate(() => {
          const shell = document.querySelector('#front-shell');
          return (
            document.documentElement.scrollWidth <= innerWidth &&
            shell.scrollWidth <= shell.clientWidth + 1
          );
        }),
        true,
        'the menu must fit the viewport width',
      );
    };
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 320, height: 700 },
    ]) {
      await check(
        `Specials touch controls and rewards ${viewport.width}×${viewport.height}`,
        async (page) => {
          await page.goto(url('campaign=10&music=0'));
          await page.locator('[data-chapter="specials"]').tap();
          const card = (id) =>
            page.locator(`.gallery-heat[data-special="${id}"]`);
          const cta = page.locator('.saga-specials .saga-cta .primary');
          await card('interceptor-helion').tap();
          assert.equal(await cta.getAttribute('data-special'), 'interceptor');
          await cta.tap();
          assert.equal(
            await card('interceptor').getAttribute('aria-pressed'),
            'true',
          );
          assert.equal(await cta.getAttribute('data-action'), 'saga-special');
          await compactWidthFits(page);
          await page.goto(url('campaign=11&music=0'));
          await page.locator('[data-action="saga-license"]').tap();
          assert.equal(
            await page
              .locator('.pilot-license [data-specialist][data-earned="true"]')
              .count(),
            3,
          );
          await compactWidthFits(page);
          await page.keyboard.press('Escape');
          await page.locator('[data-action="saga-pilot"]').tap();
          await page.locator('[data-finish="crown"]').tap();
          assert.equal((await front(page)).career.state.pilotStyle, 'crown');
          await compactWidthFits(page);
          await page.locator('[data-action="race-tab"]').tap();
          await page.locator('.mode-picker [data-action="interceptor"]').tap();
          await page.locator('.menu-selection[data-action="circuits"]').tap();
          await page
            .locator('.circuit-card[data-level="interceptor-nightweir"]')
            .tap();
          assert.equal((await front(page)).selected, 'interceptor-nightweir');
          await compactWidthFits(page);
        },
        viewport,
      );
      await check(
        `championship uses the compact Cups tab ${viewport.width}×${viewport.height}`,
        async (page) => {
          await page.goto(url('level=orbital&music=0'));
          await page.locator('.mode-picker').waitFor();
          const navigation = () => page.locator('.mode-picker').boundingBox();
          const original = await navigation();
          for (const action of ['time-trial', 'practice', 'quick-race']) {
            await page.locator(`[data-action="${action}"]`).click();
            assert.equal((await front(page)).screen, 'home');
            assert.deepEqual(await navigation(), original);
          }
          await cupsTab(page).tap();
          await assertCupsSetup(page);
          assert.equal(await page.locator('[data-cup]').count(), 0);
          await compactWidthFits(page);
          await page.locator('.menu-selection[data-action="circuits"]').tap();
          const apex = page.locator('[data-cup="apex"]');
          if (viewport.width < 760) await apex.tap();
          else await apex.click();
          assert.equal((await front(page)).selectedCup, 'apex');
          assert.equal(
            await page.locator('.cup-route li').count(),
            cupDefinition('apex').tracks.length,
          );
          await page.locator('[data-cup="frontier"]').focus();
          assert.equal(
            await page.locator('.cup-hero .cup-title').textContent(),
            'Frontier Cup',
          );
          assert.equal((await front(page)).selectedCup, 'apex');
          await page.locator('[data-action="cup-start"]').focus();
          assert.equal(
            await page.locator('.cup-hero .cup-title').textContent(),
            'Apex Cup',
          );
          await compactWidthFits(page);
          await page.locator('.picker-header [data-action="home"]').click();
          await assertCupsSetup(page);
          assert.match(
            await page
              .locator('.menu-selection[data-action="circuits"]')
              .textContent(),
            /Apex Cup/,
          );
          await page.locator('[data-action="garage-tab"]').click();
          await page.locator('.ship-preview[data-state="ready"]').waitFor();
          assert.equal((await front(page)).shipId, 'shrike');
          await compactWidthFits(page);
          await cupsTab(page).tap();
          await assertCupsSetup(page);
          assert.equal((await front(page)).selectedCup, 'apex');
          assert.equal(
            await page.locator('[data-action="cup-start"]').count(),
            1,
          );
          assert.equal(
            (await front(page)).cup.state,
            null,
            'browsing must not start a cup',
          );
          await raceTab(page).tap();
          assert.equal((await front(page)).intent, 'race');
          assert.deepEqual(await navigation(), original);
          assert.equal(await page.evaluate(() => !!window.__VN), false);
        },
        viewport,
      );
    }
    for (const viewport of [
      { width: 800, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await check(
        `compact keyboard menu ${viewport.width}×${viewport.height}`,
        async (page) => {
          const press = async (key, selector) => {
            await page.keyboard.press(key);
            if (selector)
              assert.equal(
                await page
                  .locator(selector)
                  .evaluate((el) => el === document.activeElement),
                true,
                `focus after ${key} should be on ${selector}`,
              );
          };
          await page.goto(url('level=orbital'));
          await fleetReady(page);
          await page.locator('.menu-selection[data-action="circuits"]').focus();
          await press('Enter', '[data-level="orbital"]');
          await press('ArrowUp', '[data-track-challenge="Easy"]');
          await press('ArrowRight', '[data-track-challenge="Medium"]');
          await press('ArrowRight', '[data-track-challenge="Hard"]');
          await press('ArrowDown', '[data-level="helion"]');
          await press('End', '[data-level="narrows"]');
          await press('Space', '[data-level="narrows"]');
          assert.equal((await front(page)).selected, 'narrows');
          await press('Escape', '.menu-selection[data-action="circuits"]');
          await page
            .locator('.menu-selection[data-action="ship-step"]')
            .focus();
          await press('Enter', 'button[data-ship="shrike"]');
          await page.locator('.ship-preview[data-state="ready"]').waitFor();
          assert.equal(await page.locator('.garage-fleet button').count(), 1);
          await press('Enter', 'button[data-ship="shrike"]');
          assert.equal((await front(page)).shipId, 'shrike');
          await press('Escape', '.menu-selection[data-action="ship-step"]');
          await page.locator('[data-action="records"]').focus();
          await press('Enter', '[data-record-filter="track"]');
          await page
            .locator('[data-record-filter="ship"]')
            .selectOption('shrike');
          await press('Escape', '[data-action="records"]');
          await page.locator('.menu-top-tabs [data-action="settings"]').focus();
          await page.waitForFunction(() => {
            const focused = document.activeElement;
            const { outlineColor, outlineStyle, outlineWidth } =
              getComputedStyle(focused);
            return (
              focused.matches('[data-action="settings"]:focus-visible') &&
              outlineColor === 'rgb(255, 119, 113)' &&
              outlineStyle === 'solid' &&
              Number.parseFloat(outlineWidth) >= 2
            );
          });
          await press('Space', '[data-action="settings-back"]');
          await press('Tab', '[data-tab="controls"]');
          await press('ArrowRight', '[data-tab="audio"]');
          await press('Enter');
          await press('ArrowDown', '[data-tab="gameplay"]');
          await press('ArrowDown', '[data-setting="quality"]');
          await press('Escape', '[data-action="settings"]');
          await compactWidthFits(page);
          assert.equal(
            await page.locator('[data-action="inspect"]').count(),
            0,
          );
          assert.equal(await page.evaluate(() => !!window.__VN), false);
        },
        viewport,
      );
    }
    for (const viewport of [
      { width: 768, height: 768 },
      { width: 390, height: 844 },
      { width: 320, height: 700 },
      { width: 844, height: 390 },
    ]) {
      await check(
        `separate pickers and persistent Tunes ${viewport.width}×${viewport.height}`,
        async (page) => {
          await page.goto(url('level=orbital'));
          await fleetReady(page);
          assert.equal((await front(page)).preview, null);
          assert.equal((await front(page)).screen, 'home');
          assert.equal(await page.locator('.menu-picker').count(), 0);
          assert.equal(await page.locator('[data-music-player]').count(), 1);
          await page.evaluate(() => {
            window.retainedMusic = document.querySelector(
              '[data-music-player]',
            );
          });
          await assertTopTabs(page);
          assert.equal(
            await page
              .locator(
                '.menu-links [data-action="settings"], .menu-links [data-action="career"], .menu-links [data-action="tunes"]',
              )
              .count(),
            0,
            'top-level pages must not remain in the old footer',
          );
          await compactWidthFits(page);
          await page.locator('[data-action="garage-tab"]').click();
          await page.locator('.ship-preview[data-state="ready"]').waitFor();
          assert.equal((await front(page)).preview.selected, 'shrike');
          const preview = await page
            .locator('.ship-preview-slot')
            .boundingBox();
          assert.ok(preview.height >= 70 && preview.height < viewport.height);
          assert.equal(await page.locator('.garage-performance').count(), 1);
          await compactWidthFits(page);
          assert.equal(
            await page.evaluate(() =>
              [...document.querySelectorAll('#front-shell *')].some(
                (element) =>
                  element.clientHeight > 0 &&
                  ['auto', 'scroll'].includes(
                    getComputedStyle(element).overflowY,
                  ) &&
                  element.scrollHeight > element.clientHeight + 1,
              ),
            ),
            false,
            'only the page scrolls; the garage must not add a nested scroller',
          );
          if (viewport.width <= 760) {
            await page.locator('button[data-section="tuning"]').tap();
            const slider = page.locator('[data-tune="boost"]');
            await slider.focus();
            await slider.press('ArrowRight');
            const active = page.locator(
              '.garage-performance .is-tuning:visible',
            );
            assert.deepEqual(
              await active.evaluateAll((rows) =>
                rows.map((row) => row.dataset.stat),
              ),
              ['boost', 'intensity'],
            );
            await slider.evaluate((el) =>
              el.scrollIntoView({ block: 'center' }),
            );
            const bars = await active.first().boundingBox();
            const dial = await page.locator('.tune-dial').boundingBox();
            assert.ok(
              bars.y >= 0 && bars.y + bars.height <= dial.y,
              'the pinned meters should leave the dial clear',
            );
          }
          await page.locator('[data-action="race-tab"]').click();
          assert.equal(await page.locator('.ship-preview canvas').count(), 0);
          await page.locator('.menu-selection[data-action="circuits"]').click();
          if (viewport.width < 760) {
            await trackFilter(page, 'Hard').tap();
            assert.ok(
              await page.locator('[data-level="worldspire"]').isVisible(),
            );
            assert.equal((await front(page)).selected, 'orbital');
            await trackFilter(page, 'Easy').tap();
          }
          assert.equal(
            await page.locator('.circuit-card').count(),
            (await availableTracks(page)).filter(
              ({ id }) => trackChallenge(id) === 'Easy',
            ).length,
          );
          assert.equal(
            await page.locator('[data-level="vesper-forest"]').count(),
            1,
          );
          const glasswake = page.locator('[data-level="glasswake"]');
          if (viewport.width < 760) await glasswake.tap();
          else await glasswake.click();
          assert.equal((await front(page)).screen, 'circuits');
          assert.equal((await front(page)).selected, 'glasswake');
          assert.equal(await glasswake.getAttribute('aria-pressed'), 'true');
          await page.mouse.move(0, 0);
          assert.ok(
            await glasswake.evaluate((card) => {
              const accent = getComputedStyle(card, '::after');
              return (
                accent.backgroundColor === 'rgb(239, 57, 57)' &&
                parseFloat(accent.width) >= 2
              );
            }),
            'the selected circuit keeps its red left accent after the pointer leaves',
          );
          await compactWidthFits(page);
          await page.locator('.picker-header [data-action="home"]').click();
          assert.equal((await front(page)).screen, 'home');
          assert.match(
            await page
              .locator('.menu-selection[data-action="circuits"]')
              .textContent(),
            /Glasswake Comet/,
          );
          assert.equal(
            await page.evaluate(
              () =>
                window.retainedMusic ===
                document.querySelector('[data-music-player]'),
            ),
            true,
            'menu navigation retains the same Tunes player',
          );
          assert.equal(await page.evaluate(() => !!window.__VN), false);
        },
        viewport,
      );
    }
  }
  for (const viewport of [
    ...(!flags.includes('--responsive') ? [{ width: 1440, height: 1000 }] : []),
    ...(!flags.includes('--desktop')
      ? [
          { width: 390, height: 844 },
          { width: 844, height: 390 },
          { width: 320, height: 700 },
        ]
      : []),
  ]) {
    await check(
      `top-level utility pages ${viewport.width}×${viewport.height}`,
      async (page) => {
        await page.goto(url('level=orbital'));
        await fleetReady(page);
        const tab = (action) =>
          page.locator(`.menu-top-tabs [data-action="${action}"]`);
        const activate = async (action) => {
          const previous = await page
            .locator('.menu-top-tabs [aria-pressed="true"]')
            .getAttribute('data-action');
          if (viewport.width < 760 || viewport.height < 500)
            await tab(action).tap();
          else await tab(action).click();
          assert.equal(
            await page
              .locator('.menu-top-tabs [aria-pressed="true"]')
              .getAttribute('data-action'),
            action === 'tunes' ? previous : action,
          );
        };
        const floatingTunes = async (screen) => {
          assert.equal((await front(page)).screen, screen);
          assert.equal(
            await page.locator('[data-music-player][data-menu-active]').count(),
            1,
          );
          assert.ok(await page.locator('#music-controls').isVisible());
          for (const selector of [
            '.music-play',
            '.music-song',
            '[aria-label="Music volume"]',
            '.music-expand',
          ]) {
            const box = await page.locator(selector).boundingBox();
            assert.ok(
              box &&
                box.x >= 0 &&
                box.x + box.width <= viewport.width + 1 &&
                box.y >= 0 &&
                box.y + box.height <= viewport.height + 1,
              `${selector} fits the floating player`,
            );
          }
        };
        const fits = async () => {
          assert.equal(
            await page.evaluate(() => {
              const shell = document.querySelector('#front-shell');
              const tabs = [
                ...document.querySelectorAll('.menu-top-tabs button'),
              ];
              const nav = document
                .querySelector('.menu-top-tabs')
                .getBoundingClientRect();
              return (
                document.documentElement.scrollWidth <= innerWidth &&
                shell.scrollWidth <= shell.clientWidth + 1 &&
                nav.left >= 0 &&
                nav.right <= innerWidth + 1 &&
                tabs.every((tab) => {
                  const r = tab.getBoundingClientRect();
                  return (
                    Math.abs(r.top - nav.top) < 1 &&
                    r.bottom <= nav.bottom + 1 &&
                    r.top >= 0 &&
                    r.bottom <= innerHeight
                  );
                })
              );
            }),
            true,
            'top-level tabs stay on one row inside a viewport-width strip',
          );
        };
        const samePlayer = async () => {
          assert.equal(
            await page.evaluate(
              () =>
                window.retainedMusic ===
                  document.querySelector('[data-music-player]') &&
                window.retainedAudio ===
                  document.querySelector('[data-music-player] audio'),
            ),
            true,
            'tabs must retain the same Tunes player and audio element',
          );
        };
        await assertTopTabs(page);
        await page.evaluate(() => {
          window.retainedMusic = document.querySelector('[data-music-player]');
          window.retainedAudio = window.retainedMusic.querySelector('audio');
        });
        await fits();
        await activate('settings');
        assert.equal((await front(page)).screen, 'settings');
        await page.locator('[data-tab="audio"]').click();
        await page.locator('[data-setting="quality"]').press('End');
        await fits();
        await activate('cup-hub');
        await assertCupsSetup(page);
        await fits();
        await samePlayer();
        await activate('race-tab');
        await activate('career');
        assert.equal((await front(page)).screen, 'career');
        assert.equal(await page.locator('[data-beat]').count(), 7);
        await page.locator('[data-action="saga-collection"]').click();
        assert.equal(
          await page
            .locator('.utility-content [data-progression-career]')
            .count(),
          1,
        );
        assert.equal(
          await page.locator('[data-progression-dialog][open]').count(),
          0,
          'Career is page content, not an open dialog',
        );
        assert.equal(await page.locator('.career-transfer button').count(), 3);
        assert.equal(
          await page.locator('[data-backup]').textContent(),
          'Export backup',
        );
        assert.equal(
          await page.locator('[data-backup]').getAttribute('aria-label'),
          'Export previous backup',
        );
        assert.equal((await front(page)).careerSlot.id, 1);
        const groups = page.locator('.career-reward-group');
        assert.deepEqual(await groups.locator('header h2').allTextContents(), [
          'Fleet upgrades',
          'Ships',
          'Equipment',
        ]);
        assert.deepEqual(
          await groups.evaluateAll((sections) =>
            sections.map(
              (section) => section.querySelectorAll('.reward-milestone').length,
            ),
          ),
          [18, 3, 7],
        );
        const rewardNames = await page
          .locator('.career-page .reward-milestone strong')
          .allTextContents();
        assert.equal(rewardNames.length, 28);
        assert.equal(new Set(rewardNames).size, rewardNames.length);
        assert.ok(
          await page
            .locator('.career-page .reward-milestone')
            .evaluateAll((rewards) =>
              rewards.every((reward) => {
                const box = reward.getBoundingClientRect();
                return (
                  box.left >= 0 &&
                  box.right <= innerWidth + 1 &&
                  reward.scrollWidth <= reward.clientWidth + 1
                );
              }),
            ),
          'all reward rows wrap within the visible page width',
        );
        const rules = page.locator('details.career-rules');
        const explanation = rules.locator('.career-intro');
        const rulesAction = rules.locator('summary');
        assert.equal(await rules.getAttribute('open'), null);
        assert.equal(await explanation.isVisible(), false);
        if (
          await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
        ) {
          assert.ok(
            (await rulesAction.boundingBox()).height >= 44,
            'reward explanation keeps a 44px touch target',
          );
          assert.ok(
            await page
              .locator('.career-page button:visible')
              .evaluateAll((buttons) =>
                buttons.every(
                  (button) => button.getBoundingClientRect().height >= 44,
                ),
              ),
            'Career actions keep 44px touch targets',
          );
        }
        await rulesAction.focus();
        await page.keyboard.press('Enter');
        assert.ok(await explanation.isVisible());
        await page.keyboard.press('Space');
        assert.equal(await explanation.isVisible(), false);
        assert.ok(
          await rulesAction.evaluate(
            (element) => element === document.activeElement,
          ),
          'native reward explanation retains keyboard focus',
        );
        await page.keyboard.press('Enter');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'home');
        assert.ok(
          await tab('career').evaluate(
            (element) => element === document.activeElement,
          ),
          'Back from the reward explanation restores the Career tab',
        );
        await activate('career');
        await page.locator('[data-action="saga-collection"]').click();
        assert.equal(await rules.getAttribute('open'), null);
        assert.equal(
          await page.evaluate(() => {
            const actions = document.querySelector('.career-transfer');
            const summary = document.querySelector('.career-summary');
            return (
              !!(
                actions.compareDocumentPosition(summary) &
                Node.DOCUMENT_POSITION_FOLLOWING
              ) &&
              actions.getBoundingClientRect().bottom <=
                summary.getBoundingClientRect().top
            );
          }),
          true,
          'save controls must appear above career progress',
        );
        if (viewport.width >= 390 && viewport.height >= 700)
          assert.ok(
            await page
              .locator('.career-page .reward-milestone')
              .first()
              .evaluate(
                (element) => element.getBoundingClientRect().top < innerHeight,
              ),
            'compact career content reveals rewards without introductory scrolling',
          );
        await fits();
        await activate('tunes');
        await floatingTunes('career');
        const song = page.locator('.music-song');
        const selectedSong = await song.inputValue();
        await song.focus();
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'career');
        assert.ok(
          await tab('tunes').evaluate((el) => el === document.activeElement),
          'Escape restores the Tunes opener over the same Career page',
        );
        await samePlayer();
        await activate('garage-tab');
        await page.locator('.ship-preview[data-state="ready"]').waitFor();
        await activate('tunes');
        await floatingTunes('setup');
        assert.equal(await song.inputValue(), selectedSong);
        await samePlayer();
        if (viewport.width < 760 || viewport.height < 500)
          await page.locator('.music-expand').tap();
        else await page.locator('.music-expand').click();
        assert.equal((await front(page)).screen, 'setup');
        assert.equal(
          await page.locator('[data-music-player][data-menu-active]').count(),
          0,
        );
        await activate('race-tab');
        await activate('career');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'home');
        assert.equal(
          await tab('career').evaluate((el) => el === document.activeElement),
          true,
          'Escape from Career restores its top-level tab focus',
        );
        await tab('race-tab').focus();
        await page.keyboard.press('End');
        assert.equal(
          await tab('switch-career').evaluate(
            (el) => el === document.activeElement,
          ),
          true,
        );
        await page.keyboard.press('ArrowLeft');
        assert.equal(
          await tab('tunes').evaluate((el) => el === document.activeElement),
          true,
        );
        await page.keyboard.press('Enter');
        await floatingTunes('home');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'home');
        assert.ok(
          await tab('tunes').evaluate((el) => el === document.activeElement),
        );
        await page.keyboard.press('Home');
        assert.ok(
          await tab('career').evaluate((el) => el === document.activeElement),
        );
        await page.keyboard.press('ArrowRight');
        assert.ok(
          await tab('race-tab').evaluate((el) => el === document.activeElement),
        );
        await page.keyboard.press('ArrowRight');
        assert.ok(
          await tab('cup-hub').evaluate((el) => el === document.activeElement),
        );
        await page.keyboard.press('ArrowRight');
        assert.equal(
          await tab('garage-tab').evaluate(
            (el) => el === document.activeElement,
          ),
          true,
        );
        await page.keyboard.press('ArrowRight');
        assert.equal(
          await tab('track-editor').evaluate(
            (el) => el === document.activeElement,
          ),
          true,
        );
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('Enter');
        assert.equal((await front(page)).screen, 'settings');
        await page.keyboard.press('Escape');
        assert.equal((await front(page)).screen, 'home');
        await fits();
        await samePlayer();
        assert.equal(await page.evaluate(() => !!window.__VN), false);
      },
      viewport,
    );
  }
} finally {
  await browser.close();
}
