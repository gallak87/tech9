import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONUS_LEVEL_IDS,
  COURSE_IDS,
  SPECIAL_MODES,
  courseAvailable,
  courseEarned,
  courseCollection,
  filterAvailableLevels,
  levelAvailable,
  specialistModeForCourse,
  lockedLevelMessage,
  modeAvailable,
  specialistMode,
  previewSelectable,
} from './access.js';

test('bonus tracks unlock together only for complete careers or developer sessions', () => {
  const catalog = [{ id: 'orbital' }, ...BONUS_LEVEL_IDS.map((id) => ({ id }))];
  assert.deepEqual(filterAvailableLevels(catalog), [catalog[0]]);
  assert.deepEqual(filterAvailableLevels(catalog, { complete: true }), catalog);
  assert.deepEqual(
    filterAvailableLevels(catalog, { developer: true }),
    catalog,
  );
  for (const id of BONUS_LEVEL_IDS) assert.equal(levelAvailable(id), false);
  for (const id of BONUS_LEVEL_IDS)
    assert.equal(
      levelAvailable(id, { cupWins: ['founders', 'frontier', 'horizon'] }),
      false,
    );
  assert.equal(levelAvailable('shatterline'), true);
});

test('all nine specialist courses are launchable in Quick Race independently of Campaign and Cups', () => {
  assert.equal(COURSE_IDS.length, 9);
  assert.equal(new Set(COURSE_IDS).size, 9);
  const catalog = COURSE_IDS.map((id) => ({ id }));
  for (const access of [
    {},
    { complete: true },
    { cupWins: ['founders'], finishedCourses: ['zephyr-skywell'] },
    { developer: true },
  ]) {
    assert.deepEqual(filterAvailableLevels(catalog, access), catalog);
    for (const entry of SPECIAL_MODES) {
      assert.equal(modeAvailable(entry.mode, access), true);
      assert.equal(specialistMode(entry.mode), entry);
      assert.deepEqual(Object.keys(entry).sort(), [
        'label',
        'levelIds',
        'mode',
      ]);
      for (const id of entry.levelIds) {
        assert.equal(specialistModeForCourse(id), entry);
        assert.equal(courseAvailable(id, access), true);
        assert.equal(previewSelectable(id, access), true);
        assert.equal(lockedLevelMessage(id, access), '');
      }
    }
  }
  for (const mode of ['race', 'cup', 'practice', 'time-trial'])
    assert.equal(modeAvailable(mode), true);
  assert.equal(specialistMode('race'), null);
  assert.equal(specialistModeForCourse('orbital'), null);
  assert.equal(courseAvailable('oriel'), false);
  assert.equal(previewSelectable('oriel'), false);
  assert.equal(previewSelectable('oriel', { complete: true }), true);
  assert.match(lockedLevelMessage('oriel'), /37 career unlocks/);
});

test('availability, a real clear and preserved old credit remain distinct', () => {
  const fresh = courseCollection({ cups: ['founders'] });
  assert.equal(fresh.total, 9);
  assert.equal(fresh.collected, 0);
  assert.equal(fresh.completed, 0);
  assert.ok(fresh.courses.every((course) => course.available));
  const profile = {
    finishedCourses: ['freestyle-ravel'],
    legacyCourseCredits: ['zephyr-skywell'],
  };
  const progress = courseCollection(profile);
  assert.equal(progress.completed, 1);
  assert.equal(progress.collected, 2);
  assert.equal(progress.courses[0].completed, false);
  assert.equal(progress.courses[0].collected, true);
  assert.equal(progress.courses[2].completed, true);
  assert.equal(courseEarned('freestyle-oriel', profile), false);
  assert.equal(courseEarned('oriel', profile), false);
});

test('legacy route aliases launch the same freely available courses', () => {
  for (const [alias, id] of [
    ['interceptor-orbital', 'interceptor-helion'],
    ['launchworks', 'zephyr-skywell'],
  ]) {
    assert.equal(levelAvailable(alias), true);
    assert.equal(specialistModeForCourse(alias), specialistModeForCourse(id));
    assert.equal(previewSelectable(alias), true);
    assert.equal(courseEarned(alias, { finishedCourses: [id] }), true);
  }
});
