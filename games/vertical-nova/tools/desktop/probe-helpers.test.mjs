import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activeCareerKey,
  registryKey,
  starterCareerSave,
  unlockedCareerSave,
} from './probe-helpers.mjs';
import {
  createCareerSlots,
  createMemoryStorage,
} from '../../src/progression/careers.js';
import {
  createProfileStore,
  shipUnlocked,
} from '../../src/progression/profile.js';
import { createCupStore } from '../../src/race/cup.js';
import {
  careerUnlockProgress,
  isCareerComplete,
} from '../../src/progression/completion.js';
import { createSaveTransfer } from '../../src/progression/save-transfer.js';

test('desktop probe keys follow the active real career and reject missing selections', () => {
  const storage = createMemoryStorage();
  const careers = createCareerSlots({ storage: () => storage });
  for (const id of [1, 2, 3]) {
    careers.create(id);
    const registry = JSON.parse(storage.getItem(registryKey('full')));
    const key = activeCareerKey(registry, 'vertical-nova.ship', 'full');
    const demo = activeCareerKey(registry, 'vertical-nova.ship', 'demo');
    assert.equal(
      demo,
      `vertical-nova.demo.careers.v1.slot.${id}.vertical-nova.ship`,
    );
    storage.setItem(demo, 'kestrel');
    storage.setItem(key, `ship-${id}`);
    assert.equal(storage.getItem(demo), 'kestrel');
    assert.equal(
      careers.storageFor(id).getItem('vertical-nova.ship'),
      `ship-${id}`,
    );
  }
  for (const registry of [
    null,
    { version: 1, active: null, slots: [] },
    { version: 1, active: 1, slots: [] },
  ])
    assert.throws(
      () => activeCareerKey(registry, 'vertical-nova.ship', 'full'),
      /selected career/,
    );
  assert.equal(storage.getItem('vertical-nova.ship'), null);
});

test('desktop Quick Race seed has only the pilot and exhibition completed', () => {
  const storage = createMemoryStorage();
  const profileStore = createProfileStore(() => storage);
  const transfer = createSaveTransfer({
    profileStore,
    cupStore: createCupStore(() => storage),
    storage: () => storage,
  });
  transfer.replace(transfer.parse(starterCareerSave()));
  const { state } = profileStore.snapshot();
  assert.equal(state.pilotStyle, 'carbon');
  assert.deepEqual(state.saga, ['delivery']);
  assert.equal(shipUnlocked(state, 'shrike'), true);
  assert.deepEqual(state.claims, []);
  assert.equal(state.points, 0);
});

test('desktop full-fleet fixture imports as a complete current career with earned hulls', () => {
  const storage = createMemoryStorage();
  const profileStore = createProfileStore(() => storage);
  const cupStore = createCupStore(() => storage);
  const transfer = createSaveTransfer({
    profileStore,
    cupStore,
    storage: () => storage,
  });
  const save = transfer.parse(unlockedCareerSave());
  transfer.replace(save);
  for (const id of ['shrike', 'bastion', 'needle', 'kestrel'])
    assert.equal(shipUnlocked(profileStore.snapshot().state, id), true, id);
  assert.deepEqual(Object.keys(save.trophies.cups), [
    'founders',
    'frontier',
    'horizon',
  ]);
  assert.equal(careerUnlockProgress(save.profile).courseCount, 0);
  assert.deepEqual(save.profile.specials, []);
  assert.equal(save.cup, null);
  assert.deepEqual(save.trials, []);
});

test('full desktop content validation uses a normally earned 37-unlock career without a pending film', () => {
  const storage = createMemoryStorage();
  const profileStore = createProfileStore(() => storage);
  const transfer = createSaveTransfer({
    profileStore,
    cupStore: createCupStore(() => storage),
    storage: () => storage,
  });
  const save = transfer.parse(unlockedCareerSave({ complete: true }));
  transfer.replace(save);
  assert.equal(isCareerComplete(profileStore.snapshot().state), true);
  assert.equal(
    careerUnlockProgress(profileStore.snapshot().state).collected,
    37,
  );
  assert.equal(profileStore.snapshot().state.finishedCourses.length, 9);
  assert.deepEqual(profileStore.snapshot().state.specials, []);
  assert.equal(profileStore.snapshot().state.completion, null);
  assert.deepEqual(profileStore.snapshot().state.cups, [
    'founders',
    'frontier',
    'horizon',
    'apex',
  ]);
});
