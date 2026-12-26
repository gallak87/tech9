import assert from 'node:assert/strict';
import {
  launchVerificationBrowser,
  collectPageErrors,
} from './verification-browser.mjs';
import { routeRuntimeProbe } from './runtime-probe.mjs';
import {
  createCupStore,
  CUP_POINTS,
  CUP_STORAGE_KEY,
  cupDefinition,
  cupStandings,
} from '../src/race/cup.js';
import { RACE_OPPONENTS } from '../src/race/roster.js';
import { CAREER_SLOTS_KEY } from '../src/progression/careers.js';
import { CUP_COLLECTION_KEY } from '../src/progression/cup-collection.js';
import { licenseMark } from '../src/progression/saga.js';
import { careerKey, seedVerificationCareer } from './verification-career.mjs';

const base = process.env.VN_URL;
if (!base) throw Error('Set VN_URL to this checkout’s dev server');
const [width, height] = (process.env.VN_CUP_VIEWPORT ?? '1440x900')
  .split('x')
  .map(Number);
const founders = cupDefinition('founders');
const perfectScore = founders.tracks.length * CUP_POINTS[0];
const result = (position = 1) => {
  const ids = RACE_OPPONENTS.map((row) => row.id);
  ids.splice(position - 1, 0, 'player');
  return {
    mode: 'cup',
    final: true,
    remaining: 0,
    playerValid: true,
    playerTotalTime: 100 + position,
    courseFormat: 'circuit',
    laps: 2,
    playerLapTimes: [50, 50 + position],
    difficulty: 'easy',
    standings: ids.map((id, i) => ({
      id,
      name: id,
      position: i + 1,
      finished: true,
      valid: true,
      totalTime: 100 + i,
    })),
  };
};
function savedFinal(position = 1, complete = false) {
  const values = new Map();
  const store = createCupStore(() => ({
    getItem: (k) => values.get(k),
    setItem: (k, v) => values.set(k, v),
  }));
  store.start(founders.id, 'shrike', 'easy');
  for (let event = 1; event < founders.tracks.length; event++) {
    store.finish(result(position));
    store.next();
  }
  if (complete) store.finish(result(position));
  return store.snapshot().state;
}
const browser = await launchVerificationBrowser();
const context = await browser.newContext({
  viewport: { width, height },
  hasTouch: width < 900,
});
try {
  // Keep live editing on the dev server from resetting a multi-race run.
  await context.routeWebSocket('**/*', () => {});
  await seedVerificationCareer(context);
  await context.addInitScript(() => {
    if (!localStorage.getItem('vertical-nova.settings'))
      localStorage.setItem(
        'vertical-nova.settings',
        JSON.stringify({ quality: 'low', volume: 0, reducedMotion: false }),
      );
    window.__cupPad = {
      id: 'Cup verification standard controller',
      index: 0,
      connected: true,
      mapping: 'standard',
      axes: [0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [window.__cupPad],
    });
  });
  // Inject at the browser boundary; production code has no result-writing hook.
  await routeRuntimeProbe(
    context,
    '      verifyCupResults(data) { mode = "results"; onResults?.(data); },',
  );
  const page = await context.newPage();
  const faults = [];
  collectPageErrors(page, faults);
  const settle = () =>
    page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
  const pad = async (index) => {
    for (const pressed of [true, false]) {
      await page.evaluate(
        ({ index, pressed }) => {
          window.__cupPad.buttons[index] = { pressed, value: Number(pressed) };
        },
        { index, pressed },
      );
      await settle();
    }
  };
  const state = () => page.evaluate(() => window.__VN_FRONTEND.getState());
  const cupsTab = page.locator('.menu-top-tabs [data-action="cup-hub"]');
  const assertCups = async () => {
    assert.equal(await cupsTab.getAttribute('aria-pressed'), 'true');
    assert.equal(
      await page
        .locator(
          '.mode-picker, .cup-cabinet, .saved-cup, [data-action="records"]',
        )
        .count(),
      0,
    );
  };
  const assertQuickRace = async () => {
    await page.locator('.mode-picker [data-action="quick-race"]').waitFor();
    assert.equal(
      await page
        .locator(
          '.cup-cabinet, .saved-cup, .mode-cup-trophy, .mode-picker [data-action="cup-hub"]',
        )
        .count(),
      0,
    );
  };
  const openCup = async () => {
    await cupsTab.click();
    await assertCups();
    if (width < 900) await page.locator('[data-action="circuits"]').click();
  };
  const fits = async () => {
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    assert.equal(
      await page
        .locator('#front-shell, .cup-victory, .cup-menu-panel')
        .evaluateAll((nodes) =>
          nodes.some((node) => node.scrollWidth > node.clientWidth + 1),
        ),
      false,
      'no clipped horizontal content',
    );
    if (width >= 900 && height >= 700)
      assert.equal(
        await page
          .locator('#front-shell')
          .evaluate((node) => node.scrollHeight <= node.clientHeight + 1),
        true,
        'desktop cup menu and reveal fit without scrolling',
      );
  };
  const capture = async (name) => {
    if (process.env.VN_CUP_CAPTURE)
      await page.screenshot({
        path: `${process.env.VN_CUP_CAPTURE}/${name}.png`,
      });
  };
  await page.goto(base + '?intro=0&music=0&tab=race');
  await openCup();
  await page.locator('[data-cup="founders"]').focus();
  await settle();
  await pad(15);
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.cup),
    'frontier',
  );
  await pad(13);
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.cup),
    'high-stakes',
  );
  await fits();
  await capture('high-stakes-menu');
  await pad(13);
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.cup),
    'apex',
  );
  await fits();
  await page.keyboard.press('Home');
  assert.equal(
    await page.locator('[data-cup="founders"]').getAttribute('aria-pressed'),
    'true',
  );
  await page
    .locator('.cup-card img')
    .evaluateAll((nodes) => Promise.all(nodes.map((node) => node.decode())));
  assert.equal(await page.locator('.cup-card.is-earned').count(), 0);
  await fits();
  await capture('unearned-menu');

  // Retained cup sessions have their own return policy. A standalone-race
  // completion check must not hide an active cup or skip its next event.
  const freshValues = new Map();
  const freshCup = createCupStore(() => ({
    getItem: (key) => freshValues.get(key),
    setItem: (key, value) => freshValues.set(key, value),
  }));
  freshCup.start('founders', 'shrike', 'easy');
  await page.evaluate(
    ({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)),
    { key: careerKey(CUP_STORAGE_KEY), saved: freshCup.snapshot().state },
  );
  await page.reload();
  await openCup();
  await page.locator('[data-action="cup-resume"]').focus();
  await settle();
  await pad(0);
  await page.waitForFunction(
    () =>
      window.__VN?.ready && window.__VN_FRONTEND.getState().screen === 'race',
    null,
    { timeout: 120000 },
  );
  await page.evaluate(() => window.__VN.pause());
  assert.equal(await page.locator('#home').textContent(), 'Back to Cups');
  await page.locator('#home').click();
  await assertCups();
  assert.equal(
    await page.locator('.race-actions [data-action="cup-resume"]').isVisible(),
    true,
  );
  const heldTick = await page.evaluate(() => window.__VN.getSnapshot().tick);
  await page.locator('[data-action="cup-resume"]').press('Enter');
  await page.locator('#resume:focus').waitFor();
  assert.equal(
    await page.evaluate(() => window.__VN.getSnapshot().tick),
    heldTick,
  );
  await page.locator('#home').click();
  await page.locator('.menu-top-tabs [data-action="settings"]').click();
  // The compact header abbreviates the visual label to "Resume".
  await page.getByRole('button', { name: /Resume Cup Race/ }).focus();
  await settle();
  await pad(0);
  await page.waitForFunction(
    () => window.__VN_FRONTEND.getState().screen === 'race',
  );
  assert.equal(
    await page.evaluate(() => window.__VN.getSnapshot().mode),
    'paused',
  );
  await page.evaluate((data) => window.__VN.verifyCupResults(data), result(2));
  await page.locator('.cup-result-actions [data-action="cup-next"]').waitFor();
  const nonfinalCup = (await state()).cup.state;
  assert.equal(nonfinalCup.results.length, 1);
  await page.locator('.cup-result-actions [data-action="home"]').click();
  await assertCups();
  assert.equal(
    await page.locator('.race-actions [data-action="cup-next"]').isVisible(),
    true,
  );
  assert.match(
    await page.locator('.race-actions [data-action="cup-next"]').innerText(),
    /Next race/i,
  );
  assert.equal(
    await page.locator('.race-actions [data-action="cup-resume"]').count(),
    0,
  );
  assert.deepEqual((await state()).cup.state, nonfinalCup);

  await page.evaluate(
    ({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)),
    { key: careerKey(CUP_STORAGE_KEY), saved: savedFinal() },
  );
  await page.reload();
  await openCup();
  await page.locator('[data-action="cup-resume"]').focus();
  await settle();
  await pad(0);
  await page.waitForFunction(
    () =>
      window.__VN?.ready && window.__VN_FRONTEND.getState().screen === 'race',
    null,
    { timeout: 120000 },
  );
  await page.evaluate(
    (data) =>
      window.__VN.verifyCupResults({ ...data, final: false, remaining: 20 }),
    result(),
  );
  await page.locator('.cup-waiting').waitFor();
  await page.evaluate((data) => window.__VN.verifyCupResults(data), result());
  await page.locator('.cup-victory').waitFor();
  assert.equal(
    (await state()).cupCollection.cups.founders.points,
    perfectScore,
  );
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.action),
    'cup-standings',
  );
  const reveal = await page.locator('.cup-victory').elementHandle();
  await page.evaluate((data) => window.__VN.verifyCupResults(data), result());
  assert.equal(
    await reveal.evaluate((node) => node.isConnected),
    true,
    'duplicate classification never replays the reveal',
  );
  await page
    .locator('.cup-victory-trophy')
    .evaluate((node) =>
      Promise.all([
        node.decode(),
        ...node.getAnimations().map((animation) => animation.finished),
      ]),
    );
  await fits();
  await capture('champion');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(
    await page
      .locator('.cup-victory-trophy')
      .evaluate((node) => getComputedStyle(node).animationName),
    'none',
  );
  assert.equal(await page.locator('.cup-victory-sparks').isVisible(), false);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => document.body.classList.add('reduced-motion'));
  assert.equal(
    await page
      .locator('.cup-victory-trophy')
      .evaluate((node) => getComputedStyle(node).animationName),
    'none',
  );
  await settle();
  await pad(1);
  assert.equal(
    await page.locator('.cup-victory').count(),
    0,
    'controller B skips to standings',
  );
  assert.equal(await page.locator('.cup-standings tbody tr').count(), 10);
  const earnedCareer = (await state()).career.state;
  await page.locator('[data-action="cup-hub"]').focus();
  await settle();
  await pad(0);
  assert.equal((await state()).cup.state, null);
  assert.equal(
    await page
      .locator('[data-action="resume-session"], [data-action="cup-resume"]')
      .count(),
    0,
  );
  assert.equal(await page.locator('.cup-confirm').count(), 0);
  assert.deepEqual((await state()).career.state, earnedCareer);
  assert.equal(
    (await state()).cupCollection.cups.founders.points,
    perfectScore,
  );
  // A new completed run can defend the trophy without retrying a finished cup.
  await page.evaluate(
    ({ key, saved }) => localStorage.setItem(key, JSON.stringify(saved)),
    { key: careerKey(CUP_STORAGE_KEY), saved: savedFinal() },
  );
  await page.reload();
  await openCup();
  await page.locator('[data-action="cup-resume"]').click();
  await page.waitForFunction(
    () => window.__VN_FRONTEND.getState().screen === 'race',
  );
  await page.evaluate((data) => window.__VN.verifyCupResults(data), result());
  assert.match(
    await page.locator('.cup-victory .kicker').textContent(),
    /CUP WON/,
  );
  assert.equal(Object.keys((await state()).cupCollection.cups).length, 1);
  await settle();
  await pad(0);
  assert.equal(
    await page.locator('.cup-victory').count(),
    0,
    'controller A opens standings immediately',
  );
  await page.locator('[data-action="cup-hub"]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.cup-confirm').count(), 0);
  assert.equal((await state()).cup.state, null);
  if (width < 900) {
    await page.locator('[data-action="circuits"]').focus();
    await page.keyboard.press('Enter');
  }
  assert.equal(
    await page.locator('[data-cup="founders"].is-earned').count(),
    1,
  );
  assert.equal(await page.locator('[data-cup="apex"].is-earned').count(), 0);
  const opacity = (id) =>
    page
      .locator(`[data-cup="${id}"] .cup-card-trophy`)
      .evaluate((node) => getComputedStyle(node).opacity);
  assert.equal(await opacity('founders'), '1');
  assert.equal(await opacity('frontier'), '0.62');
  assert.equal(
    await page
      .locator('[data-cup="frontier"] .cup-card-background')
      .evaluate((node) => getComputedStyle(node).opacity),
    '1',
  );
  await fits();
  await capture('earned-menu');
  await page.reload();
  await assertQuickRace();
  assert.equal(
    (await state()).cupCollection.cups.founders.points,
    perfectScore,
  );
  assert.equal((await state()).cupCelebration, false);

  // Completed saved wins keep their trophy while the active cup is cleared.
  await page.evaluate(
    ({ key, collection, saved }) => {
      localStorage.removeItem(collection);
      localStorage.setItem(key, JSON.stringify(saved));
    },
    {
      key: careerKey(CUP_STORAGE_KEY),
      collection: careerKey(CUP_COLLECTION_KEY),
      saved: savedFinal(1, true),
    },
  );
  await page.reload();
  await assertQuickRace();
  assert.equal(
    (await state()).cupCollection.cups.founders.points,
    perfectScore,
  );
  assert.equal((await state()).cupCelebration, false);
  // A completed P2 championship clears without earning a trophy.
  await page.evaluate(
    ({ key, collection, saved }) => {
      localStorage.removeItem(collection);
      localStorage.setItem(key, JSON.stringify(saved));
    },
    {
      key: careerKey(CUP_STORAGE_KEY),
      collection: careerKey(CUP_COLLECTION_KEY),
      saved: savedFinal(2, true),
    },
  );
  await page.reload();
  await assertQuickRace();
  assert.deepEqual((await state()).cupCollection.cups, {});

  // The playtest starts with a tied Apex run. Campaign and Cups must
  // resolve that same run, without writing to the real slot exercised above.
  const durableSaves = () =>
    page.evaluate(
      (key) =>
        Object.fromEntries(
          Object.entries(localStorage).filter(
            ([name]) => name === key || name.startsWith(key + '.'),
          ),
        ),
      CAREER_SLOTS_KEY,
    );
  const before = await durableSaves();
  assert.ok(before[CAREER_SLOTS_KEY]);
  const focusedAction = () =>
    page.evaluate(() => document.activeElement.dataset.action);
  // An existing run must survive visiting the Apex invitation. Only the
  // player's explicit confirmation frees its slot for Apex.
  await page.goto(base + '?campaign=6&music=0');
  await cupsTab.click();
  await page.locator('[data-action="cup-start"]').evaluate((start) => {
    start.click();
    document.querySelector('[data-action="cancel"]').click();
  });
  const foundersRun = (await state()).cup.state;
  assert.equal(foundersRun.cupId, 'founders');
  await page.locator('[data-action="career"]').click();
  const apex = page.locator('[data-action="saga-apex"]');
  assert.match(await apex.innerText(), /Manage saved cup/i);
  await apex.press('Enter');
  await assertCups();
  if (width < 900) await pad(1);
  await page.locator('[data-action="return-tour"]').press('Enter');
  assert.equal(await focusedAction(), 'saga-apex');
  await pad(0);
  await assertCups();
  if (width < 900) await pad(1);
  await pad(1);
  assert.equal(await focusedAction(), 'saga-apex');
  await apex.press('Enter');
  assert.deepEqual((await state()).cup.state, foundersRun);
  await page.locator('[data-action="cup-abandon"]').press('Enter');
  await page.locator('[data-action="cup-cancel"]').press('Enter');
  assert.deepEqual((await state()).cup.state, foundersRun);
  await page.locator('[data-action="cup-abandon"]').press('Enter');
  await page.locator('[data-action="cup-confirm"]').press('Enter');
  assert.equal((await state()).cup.state, null);
  await page.locator('[data-cup="apex"][aria-pressed="true"]').waitFor();
  await page.goto(base + '?campaign=7&music=0');
  await apex.waitFor();
  const summary = page.locator('.apex-summary');
  assert.match(await summary.innerText(), /Round 5 \/ 5 · Glasswake Comet/i);
  const final = (await state()).cup.state;
  assert.equal(final.cupId, 'apex');
  assert.equal(final.eventIndex, 4);
  const [leader, second] = cupStandings(final);
  assert.equal(leader.points, second.points);
  assert.equal((await state()).careerSlot, null);
  await cupsTab.click();
  const resume = page.locator('[data-action="cup-resume"]');
  await resume.waitFor();
  await assertCups();
  assert.match(
    await page.locator('.cups-setup [data-action="circuits"]').innerText(),
    /Joint P1 · 86 pts/i,
  );
  assert.match(await resume.innerText(), /Start final race/i);
  assert.equal((await state()).intent, 'cup');
  assert.deepEqual((await state()).cup.state, final);
  await page.locator('[data-action="race-tab"]').click();
  await assertQuickRace();
  await cupsTab.click();
  await assertCups();
  assert.deepEqual((await state()).cup.state, final);
  await page.locator('[data-action="career"]').press('Enter');
  await settle();
  assert.equal(await focusedAction(), 'saga-apex');
  // One activation in Campaign must load the saved round directly.
  await pad(0);
  await page.waitForFunction(
    () =>
      window.__VN?.ready && window.__VN_FRONTEND.getState().screen === 'race',
    null,
    { timeout: 120000 },
  );
  const underway = await state();
  assert.equal(underway.loadedId, 'glasswake');
  assert.deepEqual(underway.cup.state, final);
  // A paused round has live progress to lose. Visiting setup is harmless,
  // and cancelling either kind of launch must keep that exact race.
  await page.evaluate(() => window.__VN.pause());
  const tick = () => page.evaluate(() => window.__VN.getSnapshot().tick);
  const paused = await tick();
  await page.locator('#home').click();
  await page.locator('[data-chapter="trials"]').click();
  const heat = page.locator('[data-action="saga-play"]');
  const warning = page.getByRole('alertdialog', {
    name: 'Leave this Apex round?',
  });
  await heat.press('Enter');
  await warning.locator('button[autofocus]:focus').waitFor();
  assert.match(await warning.innerText(), /Glasswake Comet.*grid/i);
  await pad(1);
  await warning.waitFor({ state: 'detached' });
  assert.equal(await focusedAction(), 'saga-play');
  await page.locator('[data-action="race-tab"]').click();
  await assertQuickRace();
  assert.equal(await warning.count(), 0);
  const launch = page.locator('[data-action="launch"]');
  await launch.press('Enter');
  await warning.waitFor();
  await page.keyboard.press('Escape');
  await warning.waitFor({ state: 'detached' });
  assert.equal(await focusedAction(), 'launch');
  assert.equal(await tick(), paused);
  assert.deepEqual((await state()).cup.state, final);

  // Confirming starts Quick Race, leaving all four scored rounds intact.
  await launch.press('Enter');
  await warning.locator('[value="leave"]').click();
  await page.waitForFunction(
    () => {
      const front = window.__VN_FRONTEND.getState();
      return front.screen === 'race' && !front.sessionCup;
    },
    null,
    { timeout: 120000 },
  );
  assert.deepEqual((await state()).cup.state, final);
  await page.evaluate(() => window.__VN.pause());
  await page.locator('#home').click();
  await page.locator('[data-action="career"]').click();
  assert.match(await apex.innerText(), /Start final race/i);
  await page
    .locator('.apex-rounds .gallery-heat:not([aria-current])')
    .first()
    .click();
  assert.equal((await state()).screen, 'career');
  assert.match(
    await summary.innerText(),
    /Round 1 \/ 5 · Helion Flare · P1 · \+25 pts/i,
  );
  assert.match(await apex.innerText(), /Start round 5/i);
  await page.locator('.apex-rounds [aria-current]').click();
  assert.equal((await state()).screen, 'career');
  await page.locator('#apex-detail').click();
  assert.equal((await state()).screen, 'career');
  assert.deepEqual((await state()).cup.state, final);
  await page.locator('[data-apex-round="2"]').press('Enter');
  assert.match(await apex.innerText(), /Start round 5/i);
  await apex.click();
  await page.waitForFunction(
    () => {
      const front = window.__VN_FRONTEND.getState();
      return front.screen === 'race' && front.sessionCup;
    },
    null,
    { timeout: 120000 },
  );
  assert.deepEqual((await state()).cup.state, final);
  await page.evaluate((data) => window.__VN.verifyCupResults(data), {
    ...result(),
    difficulty: final.difficulty,
  });
  const ceremony = page.getByRole('dialog', { name: 'World Champion' });
  await ceremony.waitFor();
  await ceremony.locator('[data-license="S"]').waitFor();
  const awarded = await state();
  const points = leader.points + CUP_POINTS[0];
  assert.equal(awarded.cup.state.runId, final.runId);
  assert.equal(awarded.cup.state.results.length, 5);
  assert.deepEqual(awarded.career.state.cups, ['apex']);
  assert.equal(awarded.cupCollection.cups.apex.points, points);
  assert.equal(awarded.cupCollection.cups.apex.difficulty, final.difficulty);
  assert.equal(licenseMark(awarded.career.state), 'S');
  assert.deepEqual(awarded.career.state.championship, {
    shipId: final.shipId,
    acknowledged: false,
  });
  assert.match(await ceremony.innerText(), /view standings/i);
  assert.equal(await page.locator('.cup-victory').count(), 0);
  await ceremony.locator('[autofocus]:focus').waitFor();
  await settle();
  await pad(15);
  await ceremony.locator('[data-celebrate]:focus').waitFor();
  await pad(0);
  assert.deepEqual((await state()).career.state, awarded.career.state);
  await pad(14);
  await ceremony.locator('[autofocus]:focus').waitFor();
  await pad(0);
  await ceremony.waitFor({ state: 'detached' });
  assert.equal((await state()).career.state.championship.acknowledged, true);
  assert.equal(await page.locator('.cup-standings tbody tr').count(), 10);
  const back = page.locator('[data-action="saga-back"]');
  await back.focus();
  await settle();
  await pad(0);
  await apex.waitFor();
  assert.equal(await focusedAction(), 'saga-apex');
  assert.match(await summary.innerText(), /won/i);
  assert.equal((await state()).cup.state, null);
  await page.locator('[data-action="saga-trophies"]').press('Enter');
  await page.locator('[data-action="saga-ceremony"]').press('Enter');
  await ceremony.waitFor();
  await pad(1);
  await ceremony.waitFor({ state: 'detached' });
  assert.equal(await focusedAction(), 'saga-ceremony');
  await page.locator('[data-action="saga-license"]').press('Enter');
  await page.locator('dialog .pilot-license[data-license="S"]').waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await focusedAction(), 'saga-license');
  const trophies = page.locator('.saga-cups article.won');
  assert.equal(await trophies.count(), 1);
  assert.match(await trophies.innerText(), /Apex Cup/i);
  assert.match(await trophies.innerText(), new RegExp(points + ' pts', 'i'));
  assert.deepEqual(
    (await state()).cupCollection.cups,
    awarded.cupCollection.cups,
  );
  await page.locator('[data-action="saga-collection"]').press('Enter');
  const boost = page.locator('[data-collection-item="boost-3"]');
  await boost.focus();
  await settle();
  await pad(0);
  assert.equal((await state()).intent, 'time-trial');
  await pad(1);
  assert.ok(
    await boost.evaluate((element) => document.activeElement === element),
  );

  // Replaying starts a new run in Campaign. A finished round is shared
  // with Cups, and the next launch advances exactly once.
  await page.locator('[data-action="saga-story"]').press('Enter');
  assert.match(await apex.innerText(), /Replay race/i);
  await page.locator('[data-apex-round="2"]').press('Enter');
  assert.match(await summary.innerText(), /Umbra Fold/i);
  assert.match(await apex.innerText(), /Replay from round 1/i);
  assert.equal((await state()).cup.state, null);
  assert.equal((await state()).screen, 'career');
  await apex.press('Enter');
  await page.waitForFunction(
    () =>
      window.__VN?.ready && window.__VN_FRONTEND.getState().screen === 'race',
    null,
    { timeout: 120000 },
  );
  const defense = await state();
  assert.equal(defense.loadedId, 'helion');
  assert.equal(defense.cup.state.cupId, 'apex');
  assert.notEqual(defense.cup.state.runId, final.runId);
  assert.equal(defense.cup.state.results.length, 0);
  await page.evaluate((data) => window.__VN.verifyCupResults(data), {
    ...result(2),
    difficulty: defense.cup.state.difficulty,
  });
  const returnAction = page.locator('.cup-result-actions [data-action="home"]');
  assert.match(await returnAction.innerText(), /Back to Campaign/i);
  await returnAction.press('Enter');
  await page.locator('[data-action="saga-apex"]:focus').waitFor();
  assert.match(await summary.innerText(), /Round 2 \/ 5 · Worldspire/i);
  const scored = (await state()).cup.state;
  assert.equal(scored.results.length, 1);
  await cupsTab.click();
  await assertCups();
  await page.locator('.race-actions [data-action="cup-next"]').waitFor();
  assert.deepEqual((await state()).cup.state, scored);
  await page.locator('[data-action="career"]').press('Enter');
  await apex.evaluate((start) => {
    start.click();
    document.querySelector('[data-action="cancel"]').click();
  });
  await page.locator('[data-action="saga-apex"]:focus').waitFor();
  const next = await state();
  assert.deepEqual(next.cup.state, {
    ...scored,
    phase: 'racing',
    eventIndex: 1,
  });
  assert.deepEqual(next.cupCollection.cups, awarded.cupCollection.cups);
  assert.deepEqual(await durableSaves(), before);
  assert.deepEqual(faults, []);
  console.log(
    `PASS cup awards ${width}x${height}: active/between-event/completed returns, controller/keyboard, first-place collection, reveal, reduced motion, persistence, direct Apex launch, paused round confirmation and title defense`,
  );
} finally {
  await context.close();
  await browser.close();
}
