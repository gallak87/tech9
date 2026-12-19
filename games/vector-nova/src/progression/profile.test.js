import { createCupCollection, CUP_COLLECTION_KEY } from './cup-collection.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createProfileStore,
  sessionBuild,
  sessionRivalSetup,
  shipUnlocked,
  validateProfile,
  freshProfile,
  PROFILE_KEY,
} from './profile.js';
import { ENHANCEMENTS, REWARDS, AVAILABLE_EQUIPMENT } from './catalog.js';
import { Vector3, Quaternion } from 'three';
import { createRace } from '../race/index.js';
import {
  createTimeTrial,
  trialIdentity,
  readTrialBest,
} from '../race/time-trial.js';
import { createCupStore } from '../race/cup.js';
import { createCareerSlots } from './careers.js';
import { createSaveTransfer, SAVE_BACKUP_KEY } from './save-transfer.js';
import { MODE_UNLOCKS } from '../levels/access.js';
import { vehicleHandling, getShip } from '../ships/catalog.js';
const memory = () => {
  const values = new Map();
  return {
    isolated: true,
    get length() {
      return values.size;
    },
    key: (i) => [...values.keys()][i],
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
};
test('pilot helmet persists per career without changing progress or race builds', () => {
  const storage = memory();
  const careers = createCareerSlots({ storage: () => storage });
  careers.create(1);
  careers.create(2);
  const read = (slot) => createProfileStore(() => careers.storageFor(slot));
  const store = read(1);
  assert.equal(store.snapshot().state.pilotStyle, null);
  assert.equal(store.setPilotStyle('carbon'), true);
  assert.equal(read(1).snapshot().state.pilotStyle, 'carbon');
  store.completeEvent('delivery', 3);
  store.recordRace({ id: 'first', won: true });
  const before = store.snapshot().state;
  assert.equal(before.pilotStyle, 'carbon');
  const changes = [];
  store.subscribe((profile) => changes.push(profile.pilotStyle));
  for (const id of ['flux', 'solar', 'blaze', 'carbon']) {
    assert.equal(store.setPilotStyle(id), true);
    assert.equal(store.setPilotStyle(id), false);
    assert.equal(store.setPilotStyle('unknown'), false);
    const restored = read(1).snapshot().state;
    assert.deepEqual(restored, { ...before, pilotStyle: id });
    assert.deepEqual(
      sessionBuild(restored, 'shrike'),
      sessionBuild(before, 'shrike'),
    );
    assert.equal(read(2).snapshot().state.pilotStyle, null);
  }
  assert.deepEqual(changes, ['flux', 'solar', 'blaze', 'carbon']);
});

test('only a completed exhibition grants the starter ship to a new career', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  store.setPilotStyle('blaze');
  const fresh = store.snapshot().state;
  assert.equal(shipUnlocked(fresh, 'shrike'), false);
  assert.equal(shipUnlocked(fresh, 'shrike', true), true);
  assert.equal(shipUnlocked(fresh, 'kestrel'), false);
  assert.equal(store.equip('shrike', 0, null), false);
  store.completeEvent('delivery', 0);
  assert.equal(shipUnlocked(store.snapshot().state, 'shrike'), false);
  store.completeEvent('delivery', 10);
  const restored = createProfileStore(() => storage).snapshot().state;
  assert.equal(shipUnlocked(restored, 'shrike'), true);
  assert.equal(shipUnlocked(restored, 'kestrel'), false);
  assert.equal(restored.pilotStyle, 'blaze');
});

test('wins award each milestone once, starter and ordered cup unlocks persist', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  store.completeEvent('delivery', 10);
  assert.equal(shipUnlocked(store.snapshot().state, 'shrike'), true);
  assert.equal(shipUnlocked(store.snapshot().state, 'kestrel'), false);
  assert.deepEqual(store.recordRace({ id: 'loss', won: false }), []);
  assert.deepEqual(
    store.recordRace({ id: 'one', won: true }).map((r) => r.id),
    ['speed-1'],
  );
  assert.deepEqual(store.recordRace({ id: 'one', won: true }), []);
  assert.deepEqual(
    store.recordRace({ id: 'two', won: true }).map((r) => r.id),
    ['speed-2', 'acceleration-1', 'boost-1', 'equipment-jump'],
  );
  for (const [cup, ship] of [
    ['founders', 'bastion'],
    ['frontier', 'needle'],
    ['horizon', 'kestrel'],
  ]) {
    store.recordCup(cup);
    assert.ok(shipUnlocked(store.snapshot().state, ship));
  }
  assert.deepEqual(
    createProfileStore(() => storage).snapshot().state,
    store.snapshot().state,
  );
});
test('full collection requires distinct valid Time Trial maps and Quad Core expands one loadout', () => {
  const store = createProfileStore(() => memory());
  store.completeEvent('delivery', 10);
  for (let i = 0; i < 24; i++) store.recordRace({ id: `${i}`, won: true });
  for (const cup of ['founders', 'frontier', 'horizon', 'apex'])
    store.recordCup(cup);
  assert.equal(store.snapshot().state.claims.length, REWARDS.length - 2);
  assert.deepEqual(store.recordTrial('halcyon', false), []);
  store.recordTrial('halcyon', true);
  store.recordTrial('halcyon', true);
  assert.equal(store.snapshot().state.claims.length, REWARDS.length - 1);
  store.recordTrial('orbital', true);
  assert.equal(store.snapshot().state.claims.length, REWARDS.length);
  assert.ok(store.chooseExotic('kestrel'));
  assert.deepEqual(sessionRivalSetup(store.snapshot().state, 'kestrel'), {
    equipmentPool: AVAILABLE_EQUIPMENT.map((item) => item.id),
    slots: 4,
  });
  assert.equal(sessionRivalSetup(store.snapshot().state, 'shrike').slots, 2);
  assert.equal(store.chooseExotic('kestrel'), false);
  store.equip('kestrel', 1, 'jump');
  assert.deepEqual(sessionBuild(store.snapshot().state, 'kestrel').equipment, [
    null,
    'jump',
    null,
    null,
  ]);
  assert.deepEqual(
    sessionBuild(store.snapshot().state, 'kestrel', { stock: true }),
    { version: 1, enhancements: {}, equipment: [] },
  );
  assert.ok(validateProfile(store.snapshot().state));
});

test('rival setup uses every unlocked eligible item independently of the equipped player loadout', () => {
  const profile = freshProfile();
  assert.deepEqual(sessionRivalSetup(profile, 'shrike'), {
    equipmentPool: [],
    slots: 2,
  });
  profile.claims.push(
    'equipment-slipstream',
    'equipment-jump',
    'equipment-unknown',
  );
  profile.loadouts.shrike[0] = 'jump';
  const before = structuredClone(profile);
  const setup = sessionRivalSetup(profile, 'shrike');
  assert.deepEqual(setup, { equipmentPool: ['jump', 'slipstream'], slots: 2 });
  setup.equipmentPool.pop();
  assert.deepEqual(
    profile,
    before,
    'race setup must not mutate the career or equipped items',
  );
  assert.deepEqual(sessionBuild(profile, 'shrike').equipment, ['jump', null]);
  assert.deepEqual(sessionBuild(profile, 'shrike', { stock: true }), {
    version: 1,
    enhancements: {},
    equipment: [],
  });
});

test('Quad Core requires the original four cups, excluding High Stakes, Encore and demo', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  store.completeEvent('delivery', 10);
  assert.equal(store.chooseExotic('shrike'), false);
  assert.equal(store.removeExotic(), false);
  for (const cup of [
    'encore',
    'demo',
    'founders',
    'frontier',
    'horizon',
    'high-stakes',
  ])
    store.recordCup(cup);
  assert.ok(
    createProfileStore(() => storage)
      .snapshot()
      .state.cups.includes('high-stakes'),
  );
  assert.ok(!store.snapshot().state.claims.includes('exotic-slot'));
  assert.equal(store.chooseExotic('kestrel'), false);
  assert.ok(store.recordCup('apex').some(({ id }) => id === 'exotic-slot'));
  assert.ok(store.chooseExotic('kestrel'));
  assert.equal(store.snapshot().state.points, 0);
  assert.deepEqual(store.snapshot().state.trialTracks, []);

  const locked = freshProfile();
  locked.claims.push('exotic-slot');
  storage.setItem(PROFILE_KEY, JSON.stringify(locked));
  const imported = createProfileStore(() => storage);
  assert.equal(imported.chooseExotic('kestrel'), false);
  assert.equal(imported.chooseExotic('unknown'), false);
  assert.equal(imported.removeExotic(), false);
  assert.deepEqual(imported.snapshot().state, locked);
});

test('Quad Core transfers and removes atomically while preserving progress and base loadouts', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  store.completeEvent('delivery', 10);
  for (let i = 0; i < 24; i++) store.recordRace({ id: `quad-${i}`, won: true });
  for (const cup of ['founders', 'frontier', 'horizon', 'apex'])
    store.recordCup(cup);
  for (const track of ['halcyon', 'orbital']) store.recordTrial(track, true);
  for (const mode of MODE_UNLOCKS)
    for (const id of mode.levelIds.slice(0, 2)) store.recordCourseFinish(id);
  assert.ok(store.queueCompletion('kestrel'));
  assert.ok(store.acknowledgeCompletion());
  assert.ok(store.chooseExotic('kestrel'));
  for (const [slot, id] of [
    'jump',
    'injector',
    'stabilizer',
    'lance',
  ].entries())
    assert.ok(store.equip('kestrel', slot, id));
  assert.ok(store.equip('shrike', 0, 'deflector'));
  assert.ok(store.equip('shrike', 1, 'slipstream'));
  assert.ok(store.equip('bastion', 0, 'injector'));
  const before = store.snapshot().state;
  const updates = [];
  store.subscribe((state) => {
    assert.ok(validateProfile(state), 'every published update is a valid save');
    updates.push(state);
  });
  assert.equal(store.chooseExotic('kestrel'), false);
  assert.equal(store.chooseExotic('unknown'), false);
  assert.deepEqual(store.snapshot().state, before);
  assert.equal(updates.length, 0);

  assert.ok(store.chooseExotic('shrike'));
  assert.equal(updates.length, 1, 'transfer publishes one atomic update');
  const transferred = store.snapshot().state;
  assert.equal(transferred.exoticShip, 'shrike');
  assert.deepEqual(transferred.loadouts.kestrel, [
    'jump',
    'injector',
    null,
    null,
  ]);
  assert.deepEqual(transferred.loadouts.shrike, before.loadouts.shrike);
  assert.deepEqual(
    {
      ...transferred,
      exoticShip: before.exoticShip,
      loadouts: before.loadouts,
    },
    before,
  );
  assert.equal(sessionBuild(transferred, 'kestrel').equipment.length, 2);
  assert.equal(sessionBuild(transferred, 'shrike').equipment.length, 4);
  assert.deepEqual(
    createProfileStore(() => storage).snapshot().state,
    transferred,
  );
  const stale = structuredClone(transferred);
  stale.loadouts.kestrel[2] = 'stabilizer';
  assert.equal(
    validateProfile(stale),
    null,
    'old holder cannot retain extra items',
  );

  assert.ok(store.equip('shrike', 2, 'jump'));
  assert.ok(store.equip('shrike', 3, 'lance'));
  const beforeRemoval = store.snapshot().state;
  updates.length = 0;
  assert.ok(store.removeExotic());
  assert.equal(updates.length, 1, 'removal publishes one atomic update');
  const removed = store.snapshot().state;
  assert.equal(removed.exoticShip, null);
  assert.deepEqual(removed.loadouts.shrike, [
    'deflector',
    'slipstream',
    null,
    null,
  ]);
  assert.deepEqual(removed.loadouts.kestrel, transferred.loadouts.kestrel);
  assert.deepEqual(
    {
      ...removed,
      exoticShip: beforeRemoval.exoticShip,
      loadouts: beforeRemoval.loadouts,
    },
    beforeRemoval,
  );
  assert.equal(sessionBuild(removed, 'shrike').equipment.length, 2);
  assert.equal(store.equip('shrike', 2, 'lance'), false);
  assert.equal(store.removeExotic(), false);
  assert.equal(updates.length, 1, 'already removed is a no-op');
  assert.deepEqual(createProfileStore(() => storage).snapshot().state, removed);

  const transfer = createSaveTransfer({
    profileStore: store,
    cupStore: createCupStore(() => storage),
    storage: () => storage,
  });
  assert.deepEqual(transfer.parse(transfer.export()).profile, removed);
  assert.ok(store.chooseExotic('bastion'));
  const reapplied = store.snapshot().state;
  assert.equal(reapplied.exoticShip, 'bastion');
  assert.deepEqual(reapplied.loadouts, removed.loadouts);
  assert.deepEqual(reapplied.completion, before.completion);
  assert.deepEqual(
    createProfileStore(() => storage).snapshot().state,
    reapplied,
  );
});
test('player upgrades never mutate fleet handling or rival defaults', () => {
  const stock = getShip('shrike').handling,
    saved = structuredClone(stock);
  const upgraded = vehicleHandling({
    shipId: 'shrike',
    enhancements: Object.fromEntries(ENHANCEMENTS.map((s) => [s.id, 3])),
  });
  assert.equal(upgraded.cruiseSpeed, stock.cruiseSpeed * 1.2);
  assert.equal(upgraded.boostDrain, stock.boostDrain / 1.2);
  assert.deepEqual(vehicleHandling({ shipId: 'shrike' }), saved);
  assert.deepEqual(stock, saved);
});
test('save transfer validates, backs up and rolls back a failed write', () => {
  const storage = memory(),
    profileStore = createProfileStore(() => storage),
    cupStore = createCupStore(() => storage);
  const transfer = createSaveTransfer({
    profileStore,
    cupStore,
    storage: () => storage,
  });
  profileStore.recordRace({ id: 'one', won: true });
  profileStore.setPilotStyle('solar');
  cupStore.start('founders', 'shrike', 'easy');
  const first = transfer.export();
  profileStore.recordRace({ id: 'two', won: true });
  profileStore.setPilotStyle('flux');
  const previous = transfer.export();
  transfer.replace(transfer.parse(first));
  assert.equal(profileStore.snapshot().state.wins, 1);
  assert.equal(profileStore.snapshot().state.pilotStyle, 'solar');
  const invalid = JSON.parse(first);
  for (const id of [undefined, 'unknown', ['flux']]) {
    invalid.profile.pilotStyle = id;
    assert.equal(validateProfile(invalid.profile), null);
    assert.throws(() => transfer.parse(JSON.stringify(invalid)), /career/);
  }
  const backup = JSON.parse(storage.getItem(SAVE_BACKUP_KEY)),
    expected = JSON.parse(previous);
  delete backup.savedAt;
  delete expected.savedAt;
  assert.deepEqual(backup, expected);
  assert.equal(backup.profile.pilotStyle, 'flux');
  assert.equal(cupStore.snapshot().state.cupId, 'founders');
  assert.throws(() => transfer.parse('{bad'));
  const damaged = JSON.parse(first);
  damaged.profile.loadouts.shrike = ['fake', null];
  assert.throws(() => transfer.parse(JSON.stringify(damaged)));
  const before = storage.getItem(PROFILE_KEY),
    set = storage.setItem;
  let fail = true;
  storage.setItem = (key, value) => {
    if (key === SAVE_BACKUP_KEY && fail) {
      fail = false;
      throw Error('quota');
    }
    return set(key, value);
  };
  assert.throws(
    () => transfer.replace(transfer.parse(previous)),
    /could not be saved/,
  );
  assert.equal(storage.getItem(PROFILE_KEY), before);
  assert.equal(profileStore.snapshot().state.wins, 1);
});

test('denied browser storage still allows exporting in-memory career progress', () => {
  const storage = () => {
    throw new Error('Storage denied');
  };
  const profileStore = createProfileStore(storage),
    cupStore = createCupStore(storage);
  profileStore.recordRace({ id: 'offline', won: true });
  const transfer = createSaveTransfer({ profileStore, cupStore, storage });
  assert.equal(JSON.parse(transfer.export()).profile.wins, 1);
  assert.equal(transfer.exportBackup(), null);
});

test('full save transfer carries a playable Time Trial ghost to fresh storage', () => {
  const source = memory(),
    destination = memory();
  const track = {
    id: 'save-transfer',
    length: 90,
    checkpoints: [0, 30, 60].map((distance) => ({ distance })),
  };
  const identity = trialIdentity({
    track,
    ship: { id: 'shrike', version: 1 },
    version: 1,
    runtime: { id: 'test', version: 1, rulesId: 'test' },
  });
  const race = createRace(track, { continuous: true });
  const trial = createTimeTrial({ identity, race, store: source });
  const pose = (distance) => ({
    position: new Vector3(distance, 0, 0),
    quaternion: new Quaternion(),
  });
  trial.capture(pose(0));
  for (let distance = 0; race.lap === 1; distance++) {
    race.step(distance, distance + 1, 0.01);
    trial.capture(pose(distance + 1), 0.01);
  }
  const transfer = (storage) =>
    createSaveTransfer({
      profileStore: createProfileStore(() => storage),
      cupStore: createCupStore(() => storage),
      storage: () => storage,
    });
  const file = transfer(source).export(),
    target = transfer(destination);
  target.replace(target.parse(file));
  const restored = readTrialBest(identity, destination),
    original = readTrialBest(identity, source);
  assert.ok(restored.samples.length > 2);
  assert.deepEqual(restored, original);
  const damaged = JSON.parse(file);
  damaged.trials[0].data.ghost = { invalid: true };
  assert.throws(() => target.parse(JSON.stringify(damaged)), /ghost/);
  assert.deepEqual(readTrialBest(identity, destination), original);
});

test('early Time Trial milestones wait for the preceding boost tier and are not lost', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  assert.deepEqual(store.recordTrial('halcyon', true), []);
  assert.deepEqual(store.recordTrial('orbital', true), []);
  assert.equal(
    sessionBuild(store.snapshot().state, 'shrike').enhancements.boost,
    0,
  );
  const restored = createProfileStore(() => storage);
  for (let i = 1; i <= 3; i++)
    restored.recordRace({ id: `win-${i}`, won: true });
  assert.deepEqual(
    restored.snapshot().state.claims.filter((id) => id.startsWith('boost-')),
    ['boost-1', 'boost-2', 'boost-3'],
  );
  assert.equal(
    sessionBuild(restored.snapshot().state, 'shrike').enhancements.boost,
    3,
  );
});

test('only current careers are accepted and equipment stays limited to two/four items', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  store.completeEvent('delivery', 10);
  for (let i = 0; i < 24; i++)
    store.recordRace({ id: `equipment-${i}`, won: true });
  for (const cup of ['founders', 'frontier', 'horizon', 'apex'])
    store.recordCup(cup);
  store.chooseExotic('kestrel');
  for (const version of [1, 2]) {
    const old = store.snapshot().state;
    old.version = version;
    assert.equal(validateProfile(old), null);
  }
  const partialFleet = store.snapshot().state;
  partialFleet.loadouts = { kestrel: partialFleet.loadouts.kestrel };
  assert.equal(validateProfile(partialFleet), null);
  assert.ok(store.equip('shrike', 1, 'injector'));
  assert.equal(store.equip('shrike', 2, 'stabilizer'), false);
  assert.ok(store.equip('kestrel', 2, 'stabilizer'));
  assert.ok(store.equip('kestrel', 3, 'jump'));
  assert.equal(store.equip('kestrel', 4, 'injector'), false);
  assert.ok(store.equip('kestrel', 0, 'lance'));
  assert.ok(store.equip('kestrel', 3, 'lance'));
  assert.equal(
    store.snapshot().state.loadouts.kestrel[0],
    null,
    'moving an item never duplicates it',
  );
  assert.deepEqual(
    createProfileStore(() => storage).snapshot().state,
    store.snapshot().state,
  );
  const invalid = store.snapshot().state;
  invalid.loadouts.shrike[2] = 'stabilizer';
  assert.equal(validateProfile(invalid), null);
  const transfer = createSaveTransfer({
    profileStore: store,
    cupStore: createCupStore(() => storage),
    storage: () => storage,
  });
  assert.deepEqual(
    transfer.parse(transfer.export()).profile.loadouts,
    store.snapshot().state.loadouts,
  );
  for (const key of ['cup', 'trophies', 'trials']) {
    const incomplete = JSON.parse(transfer.export());
    delete incomplete[key];
    assert.throws(
      () => transfer.parse(JSON.stringify(incomplete)),
      /incomplete/,
    );
  }
});

test('save transfer carries trophies and rolls trophy writes back', () => {
  const source = memory(),
    destination = memory();
  const trophy = { earnedAt: 12345, difficulty: 'hard', points: 75 };
  source.setItem(
    CUP_COLLECTION_KEY,
    JSON.stringify({ version: 1, cups: { founders: trophy } }),
  );
  const make = (storage) => {
    const cupCollection = createCupCollection(() => storage);
    return {
      cupCollection,
      transfer: createSaveTransfer({
        profileStore: createProfileStore(() => storage),
        cupStore: createCupStore(() => storage),
        cupCollection,
        storage: () => storage,
      }),
    };
  };
  const original = make(source),
    target = make(destination);
  const file = original.transfer.export();
  target.transfer.replace(target.transfer.parse(file));
  assert.deepEqual(target.cupCollection.snapshot().cups, { founders: trophy });
  const damaged = JSON.parse(file);
  damaged.trophies.version = 99;
  assert.throws(() => target.transfer.parse(JSON.stringify(damaged)), /trophy/);
  const previous = destination.getItem(CUP_COLLECTION_KEY),
    set = destination.setItem;
  let fail = true;
  destination.setItem = (key, value) => {
    if (key === SAVE_BACKUP_KEY && fail) {
      fail = false;
      throw Error('quota');
    }
    set(key, value);
  };
  const empty = JSON.parse(file);
  empty.trophies.cups = {};
  assert.throws(
    () => target.transfer.replace(target.transfer.parse(JSON.stringify(empty))),
    /could not be saved/,
  );
  assert.equal(destination.getItem(CUP_COLLECTION_KEY), previous);
  assert.deepEqual(target.cupCollection.snapshot().cups, { founders: trophy });
});

test('a legacy reserve save retains the first three results and gains its earned heat kit', () => {
  const old = freshProfile();
  delete old.eventBests;
  delete old.heatPoints;
  old.saga = ['delivery', 'debut', 'canopy'];
  old.claims = ['equipment-jump'];
  const profile = validateProfile(old);
  assert.deepEqual(profile.saga, old.saga);
  assert.deepEqual(profile.eventBests, {});
  assert.ok(profile.claims.includes('equipment-injector'));
  assert.ok(profile.claims.includes('equipment-jump'));
  assert.ok(!profile.claims.includes('equipment-slipstream'));
  assert.deepEqual(validateProfile(profile), profile);
  old.saga.push('coast', 'flight');
  const migrated = validateProfile(old);
  assert.equal(migrated.saga.at(-1), 'qualify');
  assert.ok(migrated.claims.includes('equipment-deflector'));
});
