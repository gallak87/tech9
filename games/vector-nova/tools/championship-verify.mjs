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
    'vector-nova.settings',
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
  await title.locator('[data-license="01"]').waitFor();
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
  await item('equipment-stabilizer').press('Enter');
  assert.equal((await state(page)).selectedCup, 'frontier');
  await press('return-collection');
  await item('boost-3').press('Enter');
  assert.equal((await state(page)).intent, 'time-trial');
  await escape();
  await item('freestyle-ravel').press('Enter');
  assert.equal((await state(page)).selectedCup, 'founders');
  await escape();
  await item('equipment-jump').press('Enter');
  assert.equal((await state(page)).intent, 'race');

  await page.goto(new URL('?campaign=6&music=0', url).href);
  await page.locator('[data-action="saga-apex"]').click();
  const heading = page.locator('.cup-hero .cup-title');
  await page.locator('[data-cup="apex"][aria-pressed="true"]').waitFor();
  assert.equal(await heading.textContent(), 'Apex Cup');
  await page.locator('[data-cup="frontier"]').hover();
  assert.equal(await heading.textContent(), 'Frontier Cup');
  await page.mouse.move(0, 0);
  assert.equal(await heading.textContent(), 'Apex Cup');
  assert.equal((await state(page)).selectedCup, 'apex');

  await preview(7);
  const saved = (await state(page)).cup.state;
  await item('equipment-stabilizer').press('Enter');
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
  await item('equipment-stabilizer').press('Enter');
  await press('cup-abandon');
  await press('cup-confirm');
  assert.equal((await state(page)).cup.state, null);
  assert.equal((await state(page)).selectedCup, 'frontier');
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
  console.log(
    'PASS World Champion, collection completion, Encore and Collection shortcuts',
  );
} finally {
  await browser.close();
}
