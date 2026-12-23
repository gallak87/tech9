import test from 'node:test';
import assert from 'node:assert/strict';
import { earnFleet, seedTrophies } from '../../tools/verification-career.mjs';
import {
  COURSE_IDS,
  SPECIAL_MODES,
  courseCollection,
} from '../levels/access.js';
import { createCupStore, cupDefinition } from '../race/cup.js';
import { RACE_OPPONENTS } from '../race/roster.js';
import { campaignPreview } from './campaign-preview.js';
import { createCareerSlots, createMemoryStorage } from './careers.js';
import { createCupCollection } from './cup-collection.js';
import { careerUnlockProgress, isCareerComplete } from './completion.js';
import { createProfileStore, PROFILE_KEY, validateProfile } from './profile.js';
import { settleRaceResult } from './result-coordinator.js';
import { createSaveTransfer, SAVE_BACKUP_KEY } from './save-transfer.js';
import { worldChampion } from './saga.js';
import {
  specialsOpen,
  specialAvailable,
  specialist,
  tripleCrown,
} from './specials.js';

function session(memory = createMemoryStorage()) {
  const storage = () => memory;
  const profileStore = createProfileStore(storage);
  const stores = {
    profileStore,
    cupCollection: createCupCollection(storage),
    cupStore: createCupStore(storage),
  };
  const read = () => profileStore.snapshot().state;
  const transfer = createSaveTransfer({ ...stores, storage });
  return { ...stores, read, transfer };
}

function fly(stores, id, value, extra = {}, context = {}) {
  const { mode } = SPECIAL_MODES.find(({ levelIds }) => levelIds.includes(id));
  const result = { mode, playerValid: true, shipId: 'kestrel' };
  if (mode === 'freestyle')
    Object.assign(result, {
      medal: 'Complete',
      score: value,
      landed: 0,
      legs: Array.from({ length: 5 }, (_, i) => ({
        id: `transfer-${i + 1}`,
        landed: false,
      })),
    });
  else if (mode === 'eliminator')
    Object.assign(result, {
      won: value === 1,
      standings: [
        { id: 'player', finished: true, valid: true, position: value },
      ],
    });
  else Object.assign(result, { won: true, elapsed: value });
  return settleRaceResult(
    stores,
    { ...result, ...extra },
    {
      sessionIntent: mode,
      courseId: id,
      specialId: id,
      attemptId: `special-${id}-${value}`,
      ...context,
    },
  ).rewards;
}

test('an early losing Apex run opens Specials once both contracts are signed', () => {
  const storage = createMemoryStorage();
  const s = session(storage);
  s.profileStore.completeEvent('delivery', 10);
  s.cupStore.start('apex', 'shrike', 'easy');
  const standings = [...RACE_OPPONENTS.map(({ id }) => id), 'player'].map(
    (id, index) => ({
      id,
      finished: true,
      position: index + 1,
      totalTime: 60 + index,
    }),
  );
  for (const track of cupDefinition('apex').tracks) {
    assert.equal(s.read().apexFinished, false);
    settleRaceResult(
      s,
      { mode: 'cup', standings, final: true, shipId: 'shrike' },
      {
        sessionIntent: 'cup',
        sessionCup: true,
        courseId: track,
      },
    );
    s.cupStore.next();
  }
  s.cupStore.abandon();
  const restored = session(storage);
  assert.equal(restored.read().apexFinished, true);
  assert.equal(specialsOpen(restored.read()), false);
  assert.equal(restored.profileStore.recordSpecial(COURSE_IDS[0], 3450), false);
  earnFleet(restored.profileStore);
  assert.equal(specialsOpen(restored.read()), true);
  assert.equal(worldChampion(restored.read()), false);
  assert.deepEqual(restored.read().cups, []);
  assert.equal(restored.read().championship, null);
  assert.equal(
    specialsOpen(validateProfile(oldProfile(restored.read()))),
    true,
  );
});

test('Quick Race can clear all nine in reverse without giving Campaign medals or PBs', () => {
  const s = session(campaignPreview(10));
  for (const id of COURSE_IDS.toReversed())
    fly(s, id, 1, {}, { specialId: null });
  const profile = s.read();
  assert.equal(careerUnlockProgress(profile).courseCount, 9);
  assert.deepEqual(profile.specials, []);
  assert.deepEqual(profile.specialBests, {});
  assert.equal(tripleCrown(profile), false);
  assert.equal(s.profileStore.setPilotStyle('crown'), false);
  for (const { levelIds } of SPECIAL_MODES) {
    assert.equal(specialAvailable(profile, levelIds[0]), true);
    assert.equal(specialAvailable(profile, levelIds[1]), false);
    assert.equal(specialAvailable(profile, levelIds[2]), false);
    fly(s, levelIds[1], 1);
    assert.deepEqual(s.read().specials, []);
  }
  fly(s, COURSE_IDS[0], 0);
  assert.deepEqual(s.read().specials, [COURSE_IDS[0]]);
  assert.equal(careerUnlockProgress(s.read()).courseCount, 9);
});

test('Campaign bests retain scores, losing places and winning times only for valid runs', () => {
  const memory = campaignPreview(10);
  const s = session(memory);
  const [free, elim, boss] = SPECIAL_MODES.map(({ levelIds }) => levelIds[0]);
  for (const id of [free, elim, boss]) {
    fly(s, id, 1, { playerValid: false });
    fly(s, id, 1, {}, { specialId: 'other' });
    fly(s, id, 1, {}, { sessionIntent: 'practice' });
  }
  fly(s, free, 100, { legs: [] });
  fly(s, boss, 120, { won: false });
  fly(s, elim, 1, { won: false });
  assert.deepEqual(s.read().specials, []);
  assert.deepEqual(s.read().specialBests, {});
  assert.deepEqual(s.read().finishedCourses, []);
  for (const place of [7, 3, 5]) fly(s, elim, place);
  assert.deepEqual(s.read().specialBests, { [elim]: 3 });
  assert.deepEqual(session(memory).read(), s.read());
  assert.deepEqual(s.read().specials, []);
  assert.deepEqual(s.read().finishedCourses, []);
  for (const score of [0, 450, 200]) fly(s, free, score);
  for (const seconds of [87, 67.12, 74]) fly(s, boss, seconds);
  fly(s, elim, 1);
  fly(s, elim, 2);
  assert.deepEqual(s.read().specialBests, {
    [free]: 450,
    [boss]: 67.12,
    [elim]: 1,
  });
  assert.deepEqual(s.read().specials, [free, boss, elim]);
  assert.deepEqual(s.read().finishedCourses, [free, boss, elim]);
  assert.deepEqual(session(memory).read(), s.read());
});

test('discipline badges and Triple Crown helmet appear once and survive save transfers independently of the title', () => {
  const s = session(campaignPreview(10));
  for (const [index, { mode, levelIds }] of SPECIAL_MODES.entries()) {
    assert.equal(s.profileStore.setPilotStyle('crown'), false);
    for (const id of levelIds) {
      const earned = fly(s, id, 1).filter(({ kind }) =>
        ['badge', 'helmet'].includes(kind),
      );
      const final = id === levelIds.at(-1);
      const crown = final && index === 2;
      assert.deepEqual(
        earned.map((reward) => reward.id),
        [
          ...(final ? [`specialist-${mode}`] : []),
          ...(crown ? ['helmet-crown'] : []),
        ],
      );
      assert.ok(earned.every((reward) => reward.iconURL));
      assert.equal(specialist(s.read(), mode), final);
      assert.equal(tripleCrown(s.read()), crown);
      assert.deepEqual(fly(s, id, 1), []);
    }
  }
  assert.equal(worldChampion(s.read()), false);
  assert.equal(s.profileStore.setPilotStyle('crown'), true);
  assert.equal(careerUnlockProgress(s.read()).total, 37);
  assert.equal(isCareerComplete(s.read()), false);
  const restored = session();
  restored.transfer.replace(restored.transfer.parse(s.transfer.export()));
  assert.deepEqual(restored.read(), s.read());
  assert.equal(restored.read().pilotStyle, 'crown');
  assert.equal(tripleCrown(restored.read()), true);
});

test('invalid save data cannot bypass Apex, skip a course or equip an unearned helmet', () => {
  const s = session(campaignPreview(10));
  const [starter, second] = COURSE_IDS;
  fly(s, starter, 0);
  fly(s, second, 1500);
  const profile = s.read();
  for (const invalid of [
    { apexFinished: false },
    { specials: [second, starter] },
    { specials: [starter, starter] },
    { specialBests: {} },
    { specialBests: { [starter]: 0, [second]: -1 } },
    { specialBests: { ...profile.specialBests, unknown: 1 } },
    { finishedCourses: [starter] },
    { legacyCourseCredits: ['interceptor'] },
    { pilotStyle: 'crown' },
  ])
    assert.equal(validateProfile({ ...profile, ...invalid }), null);
});

function oldProfile(profile) {
  const old = structuredClone(profile);
  for (const key of [
    'apexFinished',
    'specials',
    'specialBests',
    'legacyCourseCredits',
  ])
    delete old[key];
  return old;
}

test('v5 slots, imports and backups retain prior course credit and Encore, without fictional clears', () => {
  const memory = createMemoryStorage();
  const careers = createCareerSlots({ storage: () => memory });
  careers.create(1);
  const slot = careers.storageFor(1);
  const { profileStore, read } = session(slot);
  earnFleet(profileStore);
  for (let i = 0; i < 24; i++)
    profileStore.recordRace({ id: `race-${i}`, position: 1 });
  for (const cup of ['founders', 'frontier', 'horizon', 'apex', 'encore'])
    profileStore.recordCup(cup);
  for (const id of ['nacre', 'orbital']) profileStore.recordTrial(id, true);
  for (const { levelIds } of SPECIAL_MODES)
    for (const id of levelIds.slice(0, 2)) profileStore.recordCourseFinish(id);
  const old = oldProfile(read());
  old.completion = { acknowledged: true, shipId: 'shrike' };
  slot.setItem(PROFILE_KEY, JSON.stringify(old));
  seedTrophies(slot, old);
  const migrated = session(slot);
  const profile = migrated.read();
  assert.equal(isCareerComplete(profile), true);
  assert.equal(careerUnlockProgress(profile).collected, 37);
  assert.equal(courseCollection(profile).completed, 6);
  assert.equal(profile.completion.acknowledged, true);
  assert.ok(profile.cups.includes('encore'));
  assert.deepEqual(profile.specials, []);
  assert.deepEqual(profile.specialBests, {});
  assert.equal(tripleCrown(profile), false);
  const oldFile = JSON.stringify({
    ...JSON.parse(migrated.transfer.export()),
    profile: old,
  });
  slot.setItem(SAVE_BACKUP_KEY, oldFile);
  const oldBackup = migrated.transfer.exportBackup();
  assert.deepEqual(migrated.transfer.parse(oldBackup).profile, profile);
  const target = session();
  target.transfer.replace(target.transfer.parse(oldFile));
  assert.deepEqual(target.read(), profile);
  target.transfer.replace(target.transfer.parse(session().transfer.export()));
  target.transfer.replace(
    target.transfer.parse(target.transfer.exportBackup()),
  );
  assert.deepEqual(target.read(), profile);
  const lastCourse = profile.legacyCourseCredits[0];
  assert.equal(target.profileStore.recordCourseFinish(lastCourse), true);
  assert.equal(target.read().legacyCourseCredits.includes(lastCourse), false);
  assert.equal(isCareerComplete(target.read()), true);
  assert.deepEqual(target.read().specials, []);
  assert.deepEqual(validateProfile(target.read()), target.read());
});

test('old partial credit is retained once and cannot advance with new cup wins', () => {
  const s = session();
  s.profileStore.recordCup('founders');
  const profile = validateProfile(oldProfile(s.read()));
  assert.deepEqual(profile.legacyCourseCredits, [COURSE_IDS[0]]);
  assert.equal(careerUnlockProgress(profile).courseCount, 1);
  const memory = createMemoryStorage();
  memory.setItem(PROFILE_KEY, JSON.stringify(profile));
  const restored = session(memory);
  restored.profileStore.recordCup('frontier');
  restored.profileStore.recordCourseFinish(COURSE_IDS[0]);
  assert.equal(careerUnlockProgress(restored.read()).courseCount, 1);
  assert.deepEqual(session(memory).read().legacyCourseCredits, []);
});
