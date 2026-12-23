// Seed the opening races with the real save store. Only the Vite response
// gains a finish-line probe. Menus, race entry, results and saves run normally.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import {
  createCareerSlots,
  createMemoryStorage,
} from '../src/progression/careers.js';
import { setupDeveloperRace } from '../src/progression/developer-runtime.js';
import { PROFILE_KEY, sessionBuild } from '../src/progression/profile.js';
import {
  CONTRACTS,
  INVITATIONS,
  SAGA,
  eventBuild,
  invitationFor,
} from '../src/progression/saga.js';
import { routeRuntimeProbe } from './runtime-probe.mjs';
import {
  collectPageErrors,
  launchVerificationBrowser,
} from './verification-browser.mjs';
import {
  careerKey,
  createVerificationProfile,
} from './verification-career.mjs';

if (!process.env.VN_URL)
  throw new Error('Set VN_URL to a running Vite dev server.');
const url = new URL('?intro=0&music=0', process.env.VN_URL);
const responsive = process.argv.includes('--responsive');

function seed() {
  const storage = createMemoryStorage();
  const slots = createCareerSlots({ storage: () => storage, now: () => 1 });
  slots.create(1);
  const profile = createVerificationProfile(slots.storageFor(1));
  function complete(id) {
    profile.completeEvent(id, 4);
    profile.recordRace({ id, position: 4, campaignHeat: true });
  }
  for (const id of ['debut', 'canopy', 'pursuit', 'storm']) complete(id);
  assert.ok(profile.equip('shrike', 0, 'injector'));
  if (responsive) {
    complete('qualify');
    complete('bastion');
    profile.acceptInvitation('flight');
    profile.acceptInvitation('precision');
    for (const id of ['shatterline', 'alpine', 'zephyr', 'momiji'])
      complete(id);
  }
  storage.setItem(
    'vector-nova.settings',
    JSON.stringify({ quality: 'low', volume: 0, reducedMotion: true }),
  );
  const localStorage = Array.from({ length: storage.length }, (_, i) => {
    const name = storage.key(i);
    return { name, value: storage.getItem(name) };
  });
  return { cookies: [], origins: [{ origin: url.origin, localStorage }] };
}

const profile = (page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    careerKey(PROFILE_KEY),
  );
const garage = (page) =>
  page.evaluate(
    ({ shipKey, circuitKey }) => {
      const { shipId, selected } = window.__VN_FRONTEND.getState();
      return {
        shipId,
        selected,
        savedShip: localStorage.getItem(shipKey),
        savedCircuit: localStorage.getItem(circuitKey),
      };
    },
    {
      shipKey: careerKey('vector-nova.ship'),
      circuitKey: careerKey('vector-nova.circuit'),
    },
  );
const action = (page, id) => page.locator(`[data-action="saga-${id}"]`);
const chapter = (page, id) => page.locator(`[data-chapter="${id}"]`);
const beat = (page, id) =>
  page.locator(`[data-beat="${SAGA.findIndex((event) => event.id === id)}"]`);
const invitation = (page, id) => page.locator(`[data-invitation="${id}"]`);
const beatFocus = (page, id) =>
  beat(page, id).and(page.locator(':focus')).waitFor();
const selectedDifficulty = (page, level, focused = false) =>
  page.locator(
    `.saga-difficulty [data-difficulty="${level}"][aria-pressed="true"]${focused ? ':focus' : ''}`,
  );

async function shot(page, name) {
  if (!process.env.VN_EVIDENCE) return;
  await page
    .locator('img:visible')
    .evaluateAll((images) =>
      Promise.all(images.map((image) => image.decode())),
    );
  await page.screenshot({
    path: resolve(process.env.VN_EVIDENCE, name + '.png'),
  });
}

async function pad(page, index) {
  for (const pressed of [true, false])
    await page.evaluate(
      ({ index, pressed }) => {
        window.testPad.buttons[index] = { pressed, value: Number(pressed) };
        return new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        );
      },
      { index, pressed },
    );
}

async function instrument(context) {
  await context.addInitScript(() => {
    window.testPad = {
      id: 'Xbox verification',
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [window.testPad],
    });
  });
  await routeRuntimeProbe(
    context,
    `
      tourBuild() { return structuredClone(playerBuild); },
      finishTourHeat(place) {
        cancelCountdown();
        // Observe the cues sent to the muted audio engine at the real crossing.
        window.finishCues = [];
        const play = audio.event;
        audio.event = function (event) {
          if (['lap', 'final-lap', 'player-race-complete'].includes(event.type))
            window.finishCues.push(event.type);
          if (event.type === 'player-race-complete') audio.event = play;
          return play.call(this, event);
        };
        (${setupDeveloperRace})(
          { track, state, race, runtime, racers, timeTrial, singleLap },
          { finish: true, place },
        );
        prev = { ...state };
        accumulator = 0;
        mode = 'racing';
        rig.reset();
        ui.setMode(mode);
      },`,
  );
}

async function heat(page, id, place, retry = false) {
  const event = SAGA.find((event) => event.id === id);
  const before = await profile(page);
  const setup = await garage(page);
  if (retry) await page.locator('[data-action="retry-race"]').click();
  else await action(page, 'play').press('Enter');
  await page.waitForFunction(
    (track) => {
      const state = window.__VN_FRONTEND.getState();
      return (
        state.screen === 'race' &&
        state.loadedId === track &&
        window.__VN?.getSnapshot().sessionActive
      );
    },
    event.track,
    { timeout: 90000 },
  );
  const { ship, build } = await page.evaluate(() => ({
    ship: window.__VN.getSnapshot().ship.id,
    build: window.__VN.tourBuild(),
  }));
  assert.equal(ship, event.ship ?? setup.shipId);
  if (
    !retry &&
    ['qualify', 'bastion', 'alpine', 'kestrel', 'needle'].includes(id)
  ) {
    await page.waitForFunction(
      () => window.__VN.getSnapshot().mode === 'racing',
    );
    await page.keyboard.press('Escape');
    const snapshot = () =>
      page.evaluate(() => {
        const { mode, tick, vehicle, ship, competition } =
          window.__VN.getSnapshot();
        return {
          mode,
          tick,
          distance: vehicle.distance,
          time: vehicle.time,
          ship: ship.id,
          difficulty: competition.difficulty,
        };
      });
    const held = await snapshot();
    assert.equal(held.mode, 'paused');
    const home = page.locator('#home');
    assert.equal(await home.textContent(), 'Back to Campaign');
    await home.press('Enter');
    if (id === 'kestrel') {
      // A paused contract takes priority over the first unsigned one.
      await focusedBrief(page, id);
      await pad(page, 1);
      await beatFocus(page, id);
      await pad(page, 0);
      await focusedBrief(page, id);
    }
    assert.match(await action(page, 'play').innerText(), /resume event/i);
    await action(page, 'play').press('Enter');
    await page.locator('#resume:focus').waitFor();
    assert.deepEqual(await snapshot(), held);
    await page.keyboard.press('Enter');
    await page.waitForFunction(
      (tick) => window.__VN.getSnapshot().tick > tick,
      held.tick,
    );
  }
  if (id === 'qualify')
    assert.equal(
      await page.evaluate(
        () => window.__VN.getSnapshot().competition.difficulty,
      ),
      'medium',
    );
  if (event.kit) {
    assert.ok(
      !(await profile(page)).claims.includes(event.reward),
      'ship still on loan',
    );
    assert.deepEqual(build.equipment, event.kit);
  } else {
    assert.deepEqual(
      build.equipment,
      eventBuild(event, sessionBuild(before, ship)).equipment,
    );
  }
  await page.evaluate(
    (position) => window.__VN.finishTourHeat(position),
    place,
  );
  await action(page, 'back').waitFor();
  assert.deepEqual(
    await page.evaluate(() => window.finishCues),
    ['player-race-complete'],
    `${id} should play only the finish cue on its single lap`,
  );
  const after = await profile(page);
  const passed = place <= (event.top ?? 10);
  assert.equal(after.eventBests[id], passed ? place : undefined, id);
  assert.deepEqual(
    after.saga,
    passed && !before.saga.includes(id) ? [...before.saga, id] : before.saga,
  );
  assert.deepEqual(after.cups, []);
  assert.deepEqual(after.loadouts, before.loadouts);
  assert.deepEqual(await garage(page), setup);
  if (event.kit) assert.equal(after.claims.includes(event.reward), passed);
  if (passed) await action(page, 'back').press('Enter');
  console.log('PASS', id, 'P' + place);
}

async function chapters(page, active, unlocked = active) {
  await chapter(page, active).waitFor();
  const order = ['trials', 'tour', 'apex'];
  const expected = order.slice(0, order.indexOf(unlocked) + 1);
  assert.deepEqual(
    await page
      .locator('[data-chapter]')
      .evaluateAll((buttons) =>
        buttons.map((button) => [
          button.dataset.chapter,
          button.getAttribute('aria-expanded'),
        ]),
      ),
    expected.map((id) => [id, String(id === active)]),
    'only unlocked chapters appear, with one panel open',
  );
  if (active !== 'tour')
    assert.equal(await page.locator('[data-invitation]').count(), 0);
  assert.equal(await action(page, 'apex').count(), Number(active === 'apex'));
}

async function hub(page, qualified, signed = 0) {
  await chapters(page, 'tour', signed === 2 ? 'apex' : 'tour');
  const tour = page.locator('#gallery-tour');
  assert.equal(await tour.locator('[data-invitation]').count(), 3);
  assert.equal(
    await tour
      .locator(
        'details, [aria-expanded], [data-invitation]:is(button, [role="button"], [tabindex])',
      )
      .count(),
    0,
    'World Tour has no nested disclosures',
  );
  assert.equal(await action(page, 'tour').count(), 0);
  for (const branch of INVITATIONS) {
    const group = invitation(page, branch.id);
    assert.deepEqual(
      await group
        .locator('button[data-beat][aria-pressed]:enabled:visible')
        .evaluateAll((buttons) =>
          buttons.map((button) => Number(button.dataset.beat)),
        ),
      branch.events.map((event) => SAGA.indexOf(event)),
      branch.name,
    );
  }
  for (const { id } of CONTRACTS) {
    const tile = beat(page, id);
    if (qualified >= 2)
      assert.ok(
        await tile
          .and(page.locator('button[aria-pressed]:enabled'))
          .isVisible(),
      );
    else assert.equal(await tile.count(), 0, 'contracts stay hidden');
  }
  const maps = tour.locator('.tour-rounds button.gallery-heat[data-beat]');
  const count = qualified >= 2 ? 8 : 6;
  assert.equal(await page.locator('[data-beat]').count(), count);
  assert.equal(await maps.locator('img.gallery-still').count(), count);
  assert.equal(await page.locator('.saga-brief').count(), 1);
  assert.ok(
    await tour.locator('.tour-rounds + .saga-brief').isVisible(),
    'one shared brief immediately follows the map strip',
  );
  assert.equal(
    await maps.and(page.locator('[aria-pressed="true"]')).count(),
    1,
  );
  assert.equal(await page.locator('.saga-brief .saga-cta button').count(), 1);
}

async function tourBrief(page, id, cta = 'play') {
  const event = SAGA.find((step) => step.id === id);
  assert.equal(
    await page.evaluate(() => window.__VN_FRONTEND.getState().screen),
    'career',
    'selecting a race or accepting an invitation must never launch it',
  );
  assert.equal(
    await page
      .locator('[data-beat][aria-pressed="true"]')
      .getAttribute('data-beat'),
    String(SAGA.indexOf(event)),
    id,
  );
  assert.equal(await page.locator('.saga-brief h2').textContent(), event.name);
  const button = page.locator('.saga-brief .saga-cta button');
  assert.equal(await button.getAttribute('data-action'), 'saga-' + cta);
}

async function focusedBrief(page, id, cta = 'play') {
  await tourBrief(page, id, cta);
  await page.locator('.saga-cta button:focus').waitFor();
}

async function defaultBeat(page, id, cta = 'play') {
  await beat(page, id).and(page.locator('[data-tour-focus]:focus')).waitFor();
  await tourBrief(page, id, cta);
}

async function license(page, tier, grade) {
  const badge = action(page, 'license');
  await badge.locator(`.license-badge[src$="/badges/${tier}.webp"]`).waitFor();
  assert.doesNotMatch(await badge.innerText(), /#10|#01/);
  await badge.press('Enter');
  const card = page.locator('dialog .pilot-license');
  assert.equal(await card.getAttribute('data-license'), grade);
  assert.equal(await card.locator('strong').innerText(), grade);
  await page.keyboard.press('Escape');
  await page.locator('[data-action="saga-license"]:focus').waitFor();
}

async function accept(page, id) {
  const branch = invitationFor(SAGA.find((event) => event.id === id));
  const before = await profile(page);
  await beat(page, id).click();
  await focusedBrief(page, id, 'accept');
  assert.deepEqual((await profile(page)).invitations, before.invitations);
  await page.keyboard.press('Enter');
  await focusedBrief(page, id);
  assert.deepEqual((await profile(page)).invitations, [
    ...before.invitations,
    branch.id,
  ]);
}

async function campaign(page) {
  await action(page, 'play').waitFor();
  await chapters(page, 'trials');
  assert.match(await chapter(page, 'trials').innerText(), /pilot trials/i);
  assert.match(await action(page, 'story').innerText(), /road to apex/i);
  await license(page, 'reserve', 'C');
  assert.match(await action(page, 'ship').innerText(), /garage/i);
  await selectedDifficulty(page, 'easy').press('ArrowRight');
  await selectedDifficulty(page, 'medium', true).waitFor();
  await heat(page, 'qualify', 5);
  await chapters(page, 'trials');
  await license(page, 'independent', 'B');
  await heat(page, 'bastion', 5);
  await hub(page, 0);
  await defaultBeat(page, 'shatterline', 'accept');
  await license(page, 'tour', 'A');
  await selectedDifficulty(page, 'medium').focus();
  await pad(page, 14);
  await selectedDifficulty(page, 'easy', true).waitFor();
  await shot(page, 'world-tour');
  await chapter(page, 'trials').press('Enter');
  await chapters(page, 'trials', 'tour');
  assert.equal(await page.locator('[data-beat]').count(), 7);
  await beat(page, 'delivery').click();
  await action(page, 'play').waitFor();
  await chapter(page, 'tour').press('Enter');
  await hub(page, 0);

  // A locked second race can be previewed even before accepting its series.
  await beat(page, 'alpine').press('Enter');
  await focusedBrief(page, 'alpine', 'current');
  await page.keyboard.press('Enter');
  await focusedBrief(page, 'shatterline', 'accept');
  assert.equal(await action(page, 'play').count(), 0);
  await page.keyboard.press('Escape');
  await beatFocus(page, 'shatterline');
  await page.keyboard.press('ArrowRight');
  await beatFocus(page, 'alpine');
  await page.keyboard.press('ArrowRight');
  await beatFocus(page, 'zephyr');
  await tourBrief(page, 'shatterline', 'accept');
  await page.keyboard.press('Enter');
  await focusedBrief(page, 'zephyr', 'accept');
  await hub(page, 0);
  await shot(page, 'invitation');
  await pad(page, 1);
  await beatFocus(page, 'zephyr');
  await pad(page, 14);
  await beatFocus(page, 'alpine');
  await pad(page, 14);
  await beatFocus(page, 'shatterline');
  await tourBrief(page, 'zephyr', 'accept');
  assert.deepEqual((await profile(page)).invitations, []);
  await pad(page, 0);
  await focusedBrief(page, 'shatterline', 'accept');
  await pad(page, 0);
  await focusedBrief(page, 'shatterline');
  assert.deepEqual((await profile(page)).invitations, ['flight']);
  await page.keyboard.press('Escape');
  await beatFocus(page, 'shatterline');
  await page.keyboard.press('Tab');
  await beatFocus(page, 'alpine');
  await page.keyboard.press('Enter');
  await focusedBrief(page, 'alpine', 'current');
  await chapter(page, 'trials').press('Enter');
  await chapters(page, 'trials', 'tour');
  await chapter(page, 'tour').press('Enter');
  await tourBrief(page, 'alpine', 'current');
  await action(page, 'current').press('Enter');
  await focusedBrief(page, 'shatterline');

  await action(page, 'ship').press('Enter');
  await page.locator('.garage-fleet').waitFor();
  await page
    .locator('.menu-top-tabs')
    .getByRole('button', { name: 'Campaign', exact: true })
    .press('Enter');
  await page.locator('[data-action="saga-ship"]:focus').waitFor();
  assert.match(
    await page.locator('.saga-brief h2').innerText(),
    /shatterline/i,
  );
  await heat(page, 'shatterline', 2);
  await hub(page, 0);
  await tourBrief(page, 'alpine');
  await accept(page, 'zephyr');
  await heat(page, 'zephyr', 1);
  await hub(page, 0);
  await tourBrief(page, 'momiji');
  const partial = await profile(page);
  await page.reload();
  await hub(page, 0);
  await defaultBeat(page, 'alpine');
  assert.deepEqual(await profile(page), partial);
  await action(page, 'ship').click();
  await page.locator('.garage-fleet [data-ship="bastion"]').click();
  await page.locator('[data-equip="deflector"]').click();
  await page.keyboard.press('Escape');
  await hub(page, 0);
  const setup = await garage(page);
  assert.equal(setup.shipId, 'bastion');
  assert.equal(setup.savedShip, setup.shipId);
  assert.equal(setup.savedCircuit, setup.selected);
  assert.equal((await profile(page)).loadouts.bastion[0], 'deflector');
  await chapter(page, 'trials').click();
  await beat(page, 'debut').click();
  assert.match(await page.locator('.saga-brief h2').innerText(), /first heat/i);
  assert.match(await page.locator('.saga-loadout').innerText(), /bastion/i);
  await heat(page, 'debut', 2);
  await hub(page, 0);
  assert.deepEqual((await profile(page)).invitations, partial.invitations);
  await beat(page, 'alpine').click();
  await focusedBrief(page, 'alpine');
  await heat(page, 'alpine', 2);
  await hub(page, 1);
  assert.match(await invitation(page, 'flight').innerText(), /silver/i);
  await beat(page, 'momiji').click();
  await focusedBrief(page, 'momiji');
  await heat(page, 'momiji', 1);
  await hub(page, 2);
  await defaultBeat(page, 'needle');
  assert.match(await invitation(page, 'precision').innerText(), /gold/i);
  await shot(page, 'contracts-open');

  // Collection opens the requested contract, even when another is first.
  await action(page, 'collection').press('Enter');
  const kestrel = page.locator('[data-collection-item="ship-kestrel"]');
  await kestrel.press('Enter');
  await hub(page, 2);
  await focusedBrief(page, 'kestrel');
  await page.keyboard.press('Escape');
  await kestrel.and(page.locator(':focus')).waitFor();
  await action(page, 'story').press('Enter');
  await defaultBeat(page, 'needle');

  await pad(page, 0);
  await focusedBrief(page, 'needle');
  await pad(page, 1);
  await beatFocus(page, 'needle');
  await page.keyboard.press('ArrowRight');
  await beatFocus(page, 'kestrel');
  await page.keyboard.press('Enter');
  await focusedBrief(page, 'kestrel');
  await hub(page, 2);
  assert.match(
    await page.locator('.saga-brief').innerText(),
    /Saffron Leviathan/i,
  );
  await shot(page, 'kestrel');
  await heat(page, 'kestrel', 6);
  await heat(page, 'kestrel', 5, true);
  await hub(page, 2, 1);
  await defaultBeat(page, 'needle');
  await page.keyboard.press('Enter');
  await focusedBrief(page, 'needle');
  await heat(page, 'needle', 4);
  await chapters(page, 'apex');
  await page.locator('[data-action="saga-apex"]:focus').waitFor();
  assert.match(await page.locator('.apex-summary').innerText(), /5 races/i);

  await chapter(page, 'tour').press('Enter');
  await hub(page, 2, 2);
  await beat(page, 'needle').press('Enter');
  await focusedBrief(page, 'needle');
  assert.match(await action(page, 'play').innerText(), /replay/i);
  await page.keyboard.press('Escape');
  await beatFocus(page, 'needle');
  await beat(page, 'alpine').press('Enter');
  await focusedBrief(page, 'alpine');
  assert.match(await action(page, 'play').innerText(), /replay/i);
  await accept(page, 'narrows');
  await heat(page, 'narrows', 3);
  await tourBrief(page, 'tornado');
  await heat(page, 'tornado', 3);
  await chapters(page, 'apex');
  const complete = await profile(page);
  // Garage selection adds a Quick Race deep link. Reopen at the career URL.
  await page.goto(url.href);
  await chapters(page, 'apex');
  await chapter(page, 'tour').press('Enter');
  await hub(page, 3, 2);
  assert.deepEqual(await profile(page), complete);
  assert.deepEqual(await garage(page), setup);
  assert.match(await action(page, 'ship').innerText(), /bastion/i);
  assert.match(await invitation(page, 'pursuit').innerText(), /bronze/i);
  await shot(page, 'world-tour-complete');
  await chapter(page, 'apex').press('Enter');
  await chapters(page, 'apex');
  await selectedDifficulty(page, 'easy').press('ArrowRight');
  await selectedDifficulty(page, 'medium', true).waitFor();
  await action(page, 'apex').focus();
  await pad(page, 0);
  await page.waitForFunction(
    () =>
      window.__VN?.ready && window.__VN_FRONTEND.getState().screen === 'race',
    null,
    { timeout: 90000 },
  );
  const front = () => page.evaluate(() => window.__VN_FRONTEND.getState());
  const current = await front();
  assert.equal(current.loadedId, 'helion');
  assert.equal(current.sessionCup, true);
  const run = current.cup.state;
  assert.equal(run.cupId, 'apex');
  assert.equal(run.eventIndex, 0);
  assert.equal(run.shipId, setup.shipId);
  assert.equal(run.difficulty, 'medium');
  await page.evaluate(() => window.__VN.pause());
  const tick = () => page.evaluate(() => window.__VN.getSnapshot().tick);
  const paused = await tick();
  const home = page.locator('#home');
  assert.equal(await home.textContent(), 'Back to Campaign');
  await home.press('Enter');
  await page.locator('[data-action="saga-apex"]:focus').waitFor();
  assert.match(await action(page, 'apex').innerText(), /Resume race/i);

  // Visiting Cups shows the very same run and leaves the paused race intact.
  await page.locator('.menu-top-tabs [data-action="cup-hub"]').press('Enter');
  await page.locator('.race-actions [data-action="cup-resume"]').waitFor();
  assert.deepEqual((await front()).cup.state, run);
  assert.deepEqual(await page.locator('.cup-route strong').allTextContents(), [
    'Helion Flare',
    'Worldspire',
    'Umbra Fold',
    'Colossus Works',
    'Glasswake Comet',
  ]);
  await page
    .locator('.menu-top-tabs [data-action="cup-hub"][aria-pressed="true"]')
    .waitFor();
  assert.equal(
    await page.locator('.mode-picker, .cup-cabinet, .saved-cup').count(),
    0,
  );
  await page.locator('.menu-top-tabs [data-action="career"]').press('Enter');
  await page.locator('[data-action="saga-apex"]:focus').waitFor();
  await pad(page, 0);
  await page.locator('#resume:focus').waitFor();
  assert.equal(await tick(), paused);
  assert.deepEqual((await front()).cup.state, run);
  assert.deepEqual(await profile(page), complete);
}

async function touch(page, width) {
  async function checkWidth() {
    const selected = page.locator('.tour-rounds [aria-pressed="true"]');
    if (await selected.count()) {
      const map = await selected.boundingBox();
      const brief = await page.locator('.saga-tour .saga-brief').boundingBox();
      const gap = brief.y - (map.y + map.height);
      assert.ok(gap >= 0 && gap <= 15, 'brief sits immediately below its map');
    }
    const clipped = await page
      .locator(
        '[data-chapter], [data-invitation], [data-beat], .saga-difficulty button, .saga-cta button',
      )
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => {
            const bounds = button.getBoundingClientRect();
            if (bounds.left < 0 || bounds.right > innerWidth) return true;
            // Oversized ship and track art can bleed past the card. Text cannot.
            const text = document.createTreeWalker(
              button,
              NodeFilter.SHOW_TEXT,
            );
            const range = document.createRange();
            while (text.nextNode()) {
              if (!text.currentNode.data.trim()) continue;
              range.selectNodeContents(text.currentNode);
              for (const line of range.getClientRects())
                if (
                  line.left < bounds.left - 1 ||
                  line.right > bounds.right + 1
                )
                  return true;
            }
            return false;
          })
          .map((button) => button.innerText),
      );
    assert.deepEqual(clipped, [], 'clipped Campaign controls');
  }
  await hub(page, 2);
  await checkWidth();
  await chapter(page, 'trials').tap();
  await chapters(page, 'trials', 'tour');
  await beat(page, 'debut').tap();
  await checkWidth();
  await chapter(page, 'tour').tap();
  await page.locator('.saga-difficulty [data-difficulty="medium"]').tap();
  await selectedDifficulty(page, 'medium').waitFor();
  await shot(page, 'hub-' + width);
  await beat(page, 'narrows').tap();
  await focusedBrief(page, 'narrows', 'accept');
  await hub(page, 2);
  await checkWidth();
  await shot(page, 'preview-' + width);
  await action(page, 'accept').tap();
  await focusedBrief(page, 'narrows');
  await beat(page, 'tornado').tap();
  await focusedBrief(page, 'tornado', 'current');
  await checkWidth();
  await action(page, 'current').tap();
  await focusedBrief(page, 'narrows');
  await beat(page, 'needle').tap();
  await focusedBrief(page, 'needle');
  await hub(page, 2);
  await checkWidth();
  await shot(page, 'needle-' + width);
  await beat(page, 'kestrel').tap();
  await focusedBrief(page, 'kestrel');
  assert.match(
    await page.locator('.saga-brief').innerText(),
    /Saffron Leviathan/i,
  );
  await checkWidth();
  await shot(page, 'kestrel-' + width);
  await beat(page, 'narrows').tap();
  await focusedBrief(page, 'narrows');
  await hub(page, 2);
  assert.ok((await profile(page)).invitations.includes('pursuit'));
}

const browser = await launchVerificationBrowser();
try {
  const sizes = responsive
    ? [
        [390, 844],
        [844, 390],
      ]
    : [[1440, 900]];
  for (const [width, height] of sizes) {
    const context = await browser.newContext({
      viewport: { width, height },
      hasTouch: responsive,
      storageState: seed(),
    });
    await context.routeWebSocket('**/*', () => {});
    if (!responsive) await instrument(context);
    const page = await context.newPage();
    page.setDefaultTimeout(25000);
    const errors = collectPageErrors(page, [], (error) => console.error(error));
    await page.goto(url.href);
    if (responsive) await touch(page, width);
    else await campaign(page);
    assert.deepEqual(errors, []);
    console.log('PASS World Tour', width, height);
    await context.close();
  }
} finally {
  await browser.close();
}
