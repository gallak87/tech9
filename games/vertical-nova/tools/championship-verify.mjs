// Exercise persisted awards through the real browser UI, without a race probe.
import assert from 'node:assert/strict';
import { COURSE_IDS } from '../src/levels/access.js';
import {
  createCareerSlots,
  createMemoryStorage,
} from '../src/progression/careers.js';
import { careerUnlockProgress } from '../src/progression/completion.js';
import { settleRaceResult } from '../src/progression/result-coordinator.js';
import { CONTRACTS, pendingChampionship } from '../src/progression/saga.js';
import { saveShipSelection } from '../src/ships/catalog.js';
import {
  collectPageErrors,
  launchVerificationBrowser,
} from './verification-browser.mjs';
import {
  createVerificationProfile,
  earnFleet,
  seedTrophies,
} from './verification-career.mjs';

assert.ok(process.env.VN_URL, 'Set VN_URL to a running full-game server.');
const url = new URL('?intro=0&music=0', process.env.VN_URL);
const state = (page) => page.evaluate(() => window.__VN_FRONTEND.getState());

function seed() {
  const storage = createMemoryStorage();
  const slots = createCareerSlots({ storage: () => storage, now: () => 1 });
  slots.create(1);
  const career = slots.storageFor(1);
  const profileStore = createVerificationProfile(career);
  const profile = () => profileStore.snapshot().state;

  // Win early in Shrike, switch to Needle, then finish the collection
  // and qualify for the title together in the factory Kestrel.
  profileStore.recordCup('apex', 'shrike');
  earnFleet(profileStore, 'needle');
  saveShipSelection('needle', career);
  for (let i = 0; i < 24; i++)
    profileStore.recordRace({ id: `championship-${i}`, position: 1 });
  for (const id of ['founders', 'frontier', 'horizon'])
    profileStore.recordCup(id);
  for (const id of COURSE_IDS) profileStore.recordCourseFinish(id);
  for (const id of ['nacre', 'orbital']) profileStore.recordTrial(id, true);
  seedTrophies(career, profile());
  assert.equal(careerUnlockProgress(profile()).collected, 36);
  assert.equal(pendingChampionship(profile()), null);

  const sagaEvent = CONTRACTS.find(({ ship }) => ship === 'kestrel');
  settleRaceResult(
    { profileStore },
    {
      mode: 'race',
      shipId: sagaEvent.ship,
      standings: [{ id: 'player', position: 5, finished: true }],
    },
    {
      sessionIntent: 'race',
      courseId: sagaEvent.track,
      attemptId: sagaEvent.id,
      sagaEvent,
    },
  );
  assert.equal(careerUnlockProgress(profile()).collected, 37);
  storage.setItem(
    'vertical-nova.settings',
    JSON.stringify({ quality: 'low', volume: 0, reducedMotion: false }),
  );
  const localStorage = Array.from({ length: storage.length }, (_, i) => {
    const name = storage.key(i);
    return { name, value: storage.getItem(name) };
  });
  return { cookies: [], origins: [{ origin: url.origin, localStorage }] };
}

async function awards(page) {
  const title = page.getByRole('dialog', { name: 'World Champion' });
  const film = page.locator('.completion-cinematic');
  const check = async (championship, completion) => {
    const current = await state(page);
    assert.equal(current.shipId, 'needle');
    assert.deepEqual(current.career.state.championship, {
      shipId: 'shrike',
      acknowledged: championship,
    });
    assert.deepEqual(current.career.state.completion, {
      shipId: 'kestrel',
      acknowledged: completion,
    });
    assert.equal(current.cup.state, null);
  };

  await page.goto(url.href);
  await title.locator('[data-license="S"]').waitFor();
  for (const owner of ['.pilot-license', '.champion-badge']) {
    const badge = title.locator(owner + ' .license-badge');
    await badge.evaluate((image) => image.decode());
    assert.match(await badge.getAttribute('src'), /\/badges\/champion\.webp$/);
  }
  assert.equal(await title.locator('.pilot-license strong').innerText(), 'S');
  assert.equal(
    await title
      .locator('.pilot-license [data-specialist][data-earned="false"]')
      .count(),
    3,
    'a full course collection earns no Campaign specialist badges',
  );
  assert.doesNotMatch(await title.innerText(), /#10|#01/);
  await title
    .locator('.champion-ship [data-ship="shrike"][data-state="ready"]')
    .waitFor();
  assert.match(await title.locator('button:focus').innerText(), /Encore/i);
  assert.equal(await film.count(), 0);
  await check(false, false);

  await page.keyboard.press('Enter');
  await film.locator('[data-completion-skip]:focus').waitFor();
  assert.equal(await title.count(), 0);
  await check(true, false);
  await page.keyboard.press('Escape');
  await film.locator('[data-completion-close]:focus').waitFor();
  assert.match(
    await film.locator('.completion-card h1').innerText(),
    /Encore/i,
  );
  assert.equal(await film.locator('.completion-error').isVisible(), false);
  await check(true, false);

  await page.keyboard.press('Enter');
  await page
    .locator('[data-cup="encore"][aria-pressed="true"]:focus')
    .waitFor();
  await page.locator('[data-action="cup-start"]').waitFor();
  assert.equal(await film.count(), 0);
  await check(true, true);

  await page.reload();
  await page.locator('[data-action="saga-apex"]').waitFor();
  await page
    .locator('[data-chapter="specials"][aria-expanded="false"]')
    .waitFor();
  assert.equal(
    await page.locator('.champion-dialog, .completion-cinematic').count(),
    0,
  );
  await check(true, true);
}

async function collectionShortcuts(page) {
  const press = (action) =>
    page.locator(`[data-action="${action}"]`).press('Enter');
  const item = (id) => page.locator(`[data-collection-item="${id}"]`);
  const escape = () => page.keyboard.press('Escape');
  const preview = async (stage) => {
    await page.goto(new URL(`?campaign=${stage}&music=0`, url).href);
    await press('saga-collection');
  };
  await press('saga-collection');
  await item('interceptor-helion').press('Enter');
  assert.equal((await state(page)).selected, 'interceptor-helion');
  await escape();
  assert.equal(
    await page
      .locator('[data-collection-item]:focus')
      .getAttribute('data-collection-item'),
    'interceptor-helion',
  );

  await preview(5);
  await item('ship-kestrel').press('Enter');
  assert.match(
    await page.locator('.saga-brief').innerText(),
    /Saffron Leviathan/i,
  );
  await escape();
  await item('equipment-thrusters').press('Enter');
  assert.equal((await state(page)).selectedCup, 'frontier');
  await press('return-collection');
  await item('boost-3').press('Enter');
  assert.equal((await state(page)).intent, 'time-trial');
  await escape();
  await item('freestyle-ravel').press('Enter');
  const freestyle = await state(page);
  assert.equal(freestyle.intent, 'freestyle');
  assert.equal(freestyle.selected, 'freestyle-ravel');
  await escape();
  await item('equipment-jump').press('Enter');
  assert.equal((await state(page)).intent, 'race');

  // Short desktop windows use the compact cup banner.
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(new URL('?campaign=6&music=0', url).href);
  await press('cup-hub');
  await page.locator('[data-cup="apex"]').press('Enter');
  const heading = page.locator('.cup-hero .cup-title');
  await page.locator('[data-cup="apex"][aria-pressed="true"]').waitFor();
  assert.equal(await heading.textContent(), 'Apex Cup');
  const cupLayout = () =>
    page.evaluate(() => {
      const rect = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      return {
        heroHeight: rect('.cup-hero').height,
        pickerTop: rect('.cup-picker').top,
      };
    });
  await page.evaluate(() => document.fonts.ready);
  const apexLayout = await cupLayout();
  for (const name of ['Frontier', 'Velocity']) {
    await page.locator(`[data-cup="${name.toLowerCase()}"]`).hover();
    assert.equal(await heading.textContent(), `${name} Cup`);
    assert.deepEqual(await cupLayout(), apexLayout, `${name} Cup layout`);
  }
  await page.mouse.move(0, 0);
  assert.equal(await heading.textContent(), 'Apex Cup');
  assert.deepEqual(await cupLayout(), apexLayout);
  assert.equal((await state(page)).selectedCup, 'apex');
  await page.setViewportSize(viewport);

  await preview(7);
  const saved = (await state(page)).cup.state;
  await item('equipment-thrusters').press('Enter');
  assert.match(
    await page.locator('.cup-blocked').innerText(),
    /Apex Cup.*Frontier Cup/,
  );
  assert.match(
    await page.locator('.race-actions button:focus').innerText(),
    /Start final race/i,
  );
  await press('cup-abandon');
  await escape();
  await escape();
  assert.deepEqual((await state(page)).cup.state, saved);
  await item('equipment-thrusters').press('Enter');
  await press('cup-abandon');
  await press('cup-confirm');
  assert.equal((await state(page)).cup.state, null);
  assert.equal((await state(page)).selectedCup, 'frontier');
}

async function ceremonyPreview(browser) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  await page.routeWebSocket('**/*', () => {});
  const errors = collectPageErrors(page, [], console.error);
  // Observe the live Web Audio graph while Chrome's host output stays muted.
  await page.addInitScript(() => {
    const contexts = [],
      cues = [];
    window.__ceremony = { contexts, cues };
    window.AudioContext = class extends AudioContext {
      constructor(...args) {
        super(...args);
        contexts.push(this);
      }
      createBufferSource() {
        const source = super.createBufferSource();
        const start = source.start.bind(source);
        source.start = (...args) => {
          start(...args);
          const { buffer } = source;
          cues.push(
            Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
              buffer
                .getChannelData(channel)
                .some((sample) => Math.abs(sample) > 0.001),
            ),
          );
        };
        return source;
      }
    };
  });
  const title = page.locator('.champion-dialog[open]');
  const replay = title.locator('[data-celebrate]');
  await page.goto(new URL('?campaign=8&music=0', url).href);
  await title.locator('[autofocus]:focus').waitFor();
  assert.equal(await title.getAttribute('data-motion'), 'on');
  await title
    .locator('canvas.champion-confetti')
    .waitFor({ state: 'attached' });
  // A fresh browser can either autoplay or require a real user gesture.
  await page.waitForFunction(
    () =>
      window.__ceremony.cues.length ||
      /play with sound/i.test(
        document.querySelector('[data-celebrate]')?.textContent,
      ),
  );
  if (/play with sound/i.test(await replay.innerText())) await replay.click();
  await replay.filter({ hasText: /Replay/i }).waitFor();
  await page.waitForFunction(() => window.__ceremony.cues.length === 1);
  await replay.press('Enter');
  await page.waitForFunction(() => window.__ceremony.cues.length >= 2);
  assert.deepEqual(await page.evaluate(() => window.__ceremony.cues), [
    [true, true],
    [true, true],
  ]);
  assert.equal(
    (await state(page)).career.state.championship.acknowledged,
    false,
  );
  await page.keyboard.press('Escape');
  await title.waitFor({ state: 'detached' });
  await page.waitForFunction(() =>
    window.__ceremony.contexts.every((ctx) => ctx.state === 'closed'),
  );

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() =>
    localStorage.setItem(
      'vertical-nova.settings',
      JSON.stringify({ volume: 0 }),
    ),
  );
  await page.reload();
  await title.locator('[autofocus]:focus').waitFor();
  assert.equal(await replay.isVisible(), false);
  assert.equal(await title.getAttribute('data-motion'), 'off');
  assert.equal(await title.locator('canvas.champion-confetti').count(), 0);
  assert.equal(await page.evaluate(() => window.__ceremony.contexts.length), 0);
  await page.close();
  assert.deepEqual(errors, []);
}

const browser = await launchVerificationBrowser();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    storageState: seed(),
    reducedMotion: 'no-preference',
  });
  await page.routeWebSocket('**/*', () => {});
  const errors = collectPageErrors(page, [], console.error);
  await awards(page);
  await collectionShortcuts(page);
  assert.deepEqual(errors, []);
  await page.close();
  await ceremonyPreview(browser);
  console.log(
    'PASS World Champion, Encore, Collection shortcuts, ceremony audio, replay and reduced motion',
  );
} finally {
  await browser.close();
}
