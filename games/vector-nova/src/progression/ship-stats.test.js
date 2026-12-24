import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage, createCareerSlots } from './careers.js';
import {
  createProfileStore,
  validateProfile,
  freshProfile,
  sessionBuild,
  buildIdentity,
} from './profile.js';
import { createShipRun, shipStats } from './ship-stats.js';
import { createSaveTransfer } from './save-transfer.js';
import { createCupStore } from '../race/cup.js';
import { createRace } from '../race/index.js';
import { FACTORY_APPEARANCE, LIVERIES } from '../ships/appearance.js';
import { earnFleet } from '../../tools/verification-career.mjs';

const run = (store, options = {}) =>
  createShipRun(
    { shipId: 'kestrel', trackId: 'worldspire', ranked: true, ...options },
    store.recordShipStats,
  );
const result = (position, valid = true) => ({
  playerValid: valid,
  standings: [{ id: 'player', position, valid, finished: true }],
});

test('only live travel counts, with one entry and classification across pauses and result reveals', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  let writes = 0;
  store.subscribe(() => writes++);
  const drive = run(store);
  drive.flush(); // cancelled countdown
  assert.equal(writes, 0);
  for (let i = 0; i < 120; i++)
    drive.sample(120, { grounded: true }, null, 1 / 120);
  assert.equal(writes, 0, 'no per-frame writes');
  drive.flush();
  drive.flush();
  assert.equal(writes, 1);
  drive.sample(500, { grounded: false }, null, 0.5);
  drive.sample(800, { grounded: false, recovering: true }, null, 0.5);
  drive.sample(100, { grounded: true }, 43.52, 0.5);
  drive.finish(result(1));
  drive.finish(result(1));
  drive.sample(600, { grounded: false }, 1, 0.5);
  drive.flush();
  const profile = createProfileStore(() => memory).snapshot().state;
  assert.deepEqual(shipStats(profile, 'kestrel'), {
    entries: 1,
    podiums: 1,
    wins: 1,
    airtimeS: 0.5,
    peakKmh: 1800,
    distanceM: 420,
    bests: { worldspire: 43.52 },
  });
  assert.equal(profile.finishes, 0);
  assert.equal(profile.points, 0);
  assert.deepEqual(profile.trialTracks, []);
  assert.equal(shipStats(profile, 'needle').distanceM, 0);
});

test('retries count new entries, aborted attempts and invalid finishes never award places', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  for (const finish of [null, result(1, false), result(2), result(4)]) {
    const drive = run(store, { trackId: 'eliminator-nomad' });
    drive.sample(20, null, 12, 1);
    if (finish) drive.finish(finish);
    drive.flush();
  }
  const stats = shipStats(store.snapshot().state, 'kestrel');
  assert.equal(stats.entries, 4);
  assert.equal(stats.podiums, 1);
  assert.equal(stats.wins, 0);
  assert.equal(stats.distanceM, 80);
  assert.deepEqual(stats.bests, {});
});

test('valid circuit times persist at the line across continuous laps and slower runs', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  const track = {
    id: 'nacre',
    length: 90,
    checkpoints: [0, 30, 60].map((distance) => ({ distance })),
  };
  const race = createRace(track, { continuous: true });
  const drive = run(store, { trackId: track.id, ranked: false });
  let s = 0;
  for (const [seconds, valid, expected] of [
    [3, true, 3],
    [1.5, false, 3],
    [2.25, true, 2.25],
  ]) {
    race.valid = valid;
    for (let i = 0; i < 3; i++, s += 30) {
      race.step(s, s + 30, seconds / 3);
      drive.sample(90 / seconds, null, race.best, seconds / 3);
    }
    const state = createProfileStore(() => memory).snapshot().state;
    assert.equal(shipStats(state, 'kestrel').bests[track.id], expected);
  }
  drive.flush();
  const slower = run(store, { trackId: track.id, ranked: false });
  slower.sample(100, null, 5, 1);
  slower.finish(result(1));
  const stats = shipStats(store.snapshot().state, 'kestrel');
  assert.equal(stats.entries, 0);
  assert.equal(stats.podiums, 0);
  assert.equal(stats.bests[track.id], 2.25);
  assert.equal(stats.distanceM, 370);
});

test('a factory loan records the timed sprint without granting ownership', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  const track = {
    id: 'nightweir',
    closed: false,
    length: 120,
    finishDistance: 90,
    checkpoints: [0, 30, 60, 90].map((distance) => ({ distance })),
  };
  const race = createRace(track);
  const drive = run(store, { shipId: 'needle', trackId: track.id });
  for (let s = 0; s < 90; s += 30) {
    race.step(s, s + 30, 1);
    drive.sample(30, { grounded: true }, race.best, 1);
  }
  drive.finish(result(1));
  const state = createProfileStore(() => memory).snapshot().state;
  assert.equal(shipStats(state, 'needle').bests.nightweir, 3);
  assert.deepEqual(state.claims, []);
  assert.equal(store.setAppearance('needle', FACTORY_APPEARANCE), false);
});

test('paint, saved looks and stats stay with one career and round-trip in a save backup', () => {
  const memory = createMemoryStorage();
  const careers = createCareerSlots({ storage: () => memory });
  careers.create(1);
  careers.create(2);
  const storage = () => careers.storageFor(1);
  const store = createProfileStore(storage);
  const transfer = createSaveTransfer({
    profileStore: store,
    cupStore: createCupStore(storage),
    storage,
  });
  const paint = {
    ...FACTORY_APPEARANCE,
    livery: 'custom',
    number: 0,
    panel: '#dd6600',
    wake: '#112233',
    gloves: '#445566',
    jacket: '#667788',
  };
  assert.equal(store.setAppearance('needle', paint), false);
  assert.equal(store.setTuning('needle', { power: 1 }), false);
  assert.equal(store.saveLook('needle', 0), false);
  earnFleet(store);
  assert.equal(store.setTuning('needle', { air: -3, grip: 1 }), true);
  assert.equal(store.setAppearance('needle', paint), true);
  assert.equal(store.saveLook('needle', 1), true);
  paint.number = 99;
  const alpine = LIVERIES.find((livery) => livery.id === 'alpine');
  assert.equal(store.setAppearance('bastion', alpine.appearance), true);
  assert.equal(store.saveLook('bastion', 1), true);
  const drive = run(store, { shipId: 'needle' });
  drive.sample(100, null, 49, 0.25);
  drive.finish(result(3));
  const before = store.snapshot().state;
  const backup = transfer.export();
  assert.ok(store.setTuning('needle', {}));
  assert.equal(store.setAppearance('needle', null), true);
  assert.equal(store.saveLook('needle', 1), true);
  assert.equal(store.snapshot().state.appearances.needle, undefined);
  transfer.replace(transfer.parse(backup));
  assert.deepEqual(store.snapshot().state, before);
  assert.deepEqual(before.tuning, { needle: { grip: 1, air: -3 } });
  assert.equal(before.appearances.needle.number, 0);
  assert.deepEqual(before.savedLooks.needle, [
    null,
    { ...paint, number: 0 },
    null,
  ]);
  assert.deepEqual(before.savedLooks.bastion[1], alpine.appearance);
  assert.deepEqual(before.shipStats.needle.bests, { worldspire: 49 });
  const other = createProfileStore(() => careers.storageFor(2));
  assert.deepEqual(other.snapshot().state, freshProfile());
});

test('tuning is per hull, bounded, and frozen at launch with stock and loan builds exempt', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  earnFleet(store);
  const saved = () => createProfileStore(() => memory).snapshot().state;
  const old = saved();
  delete old.tuning;
  assert.deepEqual(validateProfile(old).tuning, {});
  assert.ok(store.setTuning('needle', { air: -1, power: 3, boost: 0 }));
  assert.ok(store.setTuning('kestrel', { airbrake: 2 }));
  const profile = saved();
  const build = sessionBuild(profile, 'needle');
  assert.deepEqual(build.tuning, { power: 3, air: -1 });
  assert.deepEqual(Object.keys(build.tuning), ['power', 'air']);
  assert.deepEqual(
    buildIdentity({ tuning: build.tuning }).tuning,
    build.tuning,
  );
  assert.equal(buildIdentity({ tuning: { boost: 0 } }), null);
  assert.equal(
    buildIdentity(sessionBuild(profile, 'needle', { stock: true })),
    null,
  );
  assert.equal(
    sessionBuild(profile, 'needle', { event: { ship: 'needle' } }).tuning,
    undefined,
  );
  assert.equal(
    sessionBuild(profile, 'needle', { event: { tutorial: true, kit: [] } })
      .tuning,
    undefined,
  );
  assert.deepEqual(
    sessionBuild(profile, 'needle', { event: { id: 'tour' } }).tuning,
    build.tuning,
  );
  for (const values of [
    { boost: -4 },
    { air: 0.5 },
    { grip: '2' },
    { speed: 1 },
    [],
    null,
  ]) {
    assert.equal(store.setTuning('needle', values), false);
    assert.equal(
      validateProfile({ ...profile, tuning: { needle: values } }),
      null,
    );
  }
  profile.tuning.needle.air = 1;
  assert.equal(build.tuning.air, -1);
  assert.ok(store.setTuning('needle', {}));
  assert.deepEqual(saved().tuning, { kestrel: { airbrake: 2 } });
  assert.deepEqual(
    sessionBuild(saved(), 'needle'),
    sessionBuild(old, 'needle'),
  );
});

test('saved looks survive a factory reset, restore independently and never touch equipment', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  store.completeEvent('delivery', 1);
  const original = store.snapshot().state;
  for (const index of [-1, 0.5, 3, '1']) {
    assert.equal(store.saveLook('shrike', index), false);
    assert.equal(store.loadLook('shrike', index), false);
  }
  assert.equal(store.loadLook('shrike', 0), false);
  assert.deepEqual(store.snapshot().state, original);
  const paint = {
    ...FACTORY_APPEARANCE,
    livery: 'custom',
    panel: '#d412ab',
    jacket: '#123456',
  };
  assert.equal(store.saveLook('shrike', 0), true);
  assert.equal(store.setAppearance('shrike', paint), true);
  assert.equal(store.saveLook('shrike', 2), true);
  assert.equal(store.setAppearance('shrike', null), true);
  const reopened = createProfileStore(() => memory);
  assert.equal(reopened.loadLook('shrike', 1), false);
  assert.equal(reopened.loadLook('shrike', 2), true);
  assert.deepEqual(reopened.snapshot().state.appearances.shrike, paint);
  assert.equal(reopened.loadLook('shrike', 0), true);
  assert.deepEqual(reopened.snapshot().state, {
    ...original,
    savedLooks: { shrike: [FACTORY_APPEARANCE, null, paint] },
  });
  assert.equal(reopened.saveLook('shrike', 2), true);
  assert.deepEqual(
    reopened.snapshot().state.savedLooks.shrike[2],
    FACTORY_APPEARANCE,
  );
});

test('pre-slot paint preserves its secondary wake and factory suit on migration', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  store.completeEvent('delivery', 1);
  const old = store.snapshot().state;
  delete old.savedLooks;
  for (const look of [
    LIVERIES.find(({ id }) => id === 'ember').appearance,
    {
      ...FACTORY_APPEARANCE,
      livery: 'custom',
      secondary: '#013245',
      wake: '#013245',
    },
  ]) {
    const legacy = { ...look };
    delete legacy.panel;
    delete legacy.wake;
    delete legacy.gloves;
    delete legacy.jacket;
    old.appearances.shrike = legacy;
    assert.deepEqual(validateProfile(old).appearances.shrike, look);
    legacy.wake = look.wake;
    assert.equal(validateProfile(old), null);
  }
});

test('old paint and saved slots keep existing colors and use factory panels', () => {
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  store.completeEvent('delivery', 1);
  const profile = store.snapshot().state;
  const preset = LIVERIES.find(({ id }) => id === 'tidal').appearance;
  const custom = {
    ...FACTORY_APPEARANCE,
    livery: 'custom',
    primary: '#aaaaaa',
    secondary: '#bbbbbb',
    wake: '#cccccc',
    gloves: '#dddddd',
    jacket: '#eeeeee',
  };
  profile.appearances.shrike = custom;
  profile.savedLooks.shrike = [preset, null, custom];
  const old = structuredClone(profile);
  delete old.appearances.shrike.panel;
  delete old.savedLooks.shrike[0].panel;
  delete old.savedLooks.shrike[2].panel;
  assert.deepEqual(validateProfile(old), profile);
  assert.equal(Object.hasOwn(old.savedLooks.shrike[0], 'panel'), false);
  old.savedLooks.shrike[0].panel = 'invalid';
  assert.equal(validateProfile(old), null);
  old.savedLooks.shrike[0] = null;
  delete old.savedLooks.shrike[2].wake;
  delete old.savedLooks.shrike[2].gloves;
  delete old.savedLooks.shrike[2].jacket;
  assert.equal(validateProfile(old), null);
});

test('pre-garage careers stay readable and imports reject broken history or unearned paint', () => {
  const old = freshProfile();
  delete old.appearances;
  delete old.savedLooks;
  delete old.shipStats;
  assert.deepEqual(validateProfile(old), freshProfile());
  const blank = shipStats(old, 'shrike');
  for (const data of [
    { shipStats: null },
    { shipStats: { unknown: blank } },
    { shipStats: { shrike: { ...blank, airtimeS: -1 } } },
    { shipStats: { shrike: { ...blank, podiums: 1 } } },
    { shipStats: { shrike: { ...blank, peakKmh: Infinity } } },
    { shipStats: { shrike: { ...blank, bests: { fake: 123 } } } },
    { shipStats: { shrike: { ...blank, bests: { orbital: 0 } } } },
    { appearances: { shrike: FACTORY_APPEARANCE } },
    { savedLooks: { shrike: [null, FACTORY_APPEARANCE, null] } },
  ])
    assert.equal(validateProfile({ ...old, ...data }), null);
  const memory = createMemoryStorage();
  const store = createProfileStore(() => memory);
  store.completeEvent('delivery', 1);
  const locked = LIVERIES.find((livery) => livery.id === 'pulse').appearance;
  assert.equal(store.setAppearance('shrike', locked), false);
  for (const savedLooks of [
    null,
    { unknown: [null, null, null] },
    { shrike: [locked, null, null] },
    { shrike: [null, null] },
    { shrike: Array(3) },
    { shrike: [null, null, { ...FACTORY_APPEARANCE, gloves: '#123456' }] },
  ])
    assert.equal(
      validateProfile({ ...store.snapshot().state, savedLooks }),
      null,
    );
  assert.equal(
    validateProfile({
      ...store.snapshot().state,
      appearances: { shrike: locked },
    }),
    null,
  );
});
