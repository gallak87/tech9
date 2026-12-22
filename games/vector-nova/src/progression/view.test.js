import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cupProgressText,
  careerView,
  courseRequirementText,
  courseResultsView,
  performanceView,
} from './view.js';
import { freshProfile } from './profile.js';
import { collectionTarget } from './collection-target.js';
import { CONTRACTS, INVITATIONS, OPENING } from './saga.js';
import { getShip } from '../ships/catalog.js';
import { REWARDS } from './catalog.js';
import { COURSE_IDS, MODE_UNLOCKS } from '../levels/access.js';
import { trackChallenge } from '../frontend/track-challenge.js';

const catalog = COURSE_IDS.map((id, index) => ({
  id,
  name: `Course ${index + 1}`,
}));

const access = (profile) => ({
  cupWins: profile.cups,
  finishedCourses: profile.finishedCourses,
});

test('High Stakes counts toward championship wins separately from Quad Core progress', () => {
  const profile = freshProfile();
  profile.cups = ['high-stakes', 'demo'];
  assert.equal(cupProgressText(profile), '1 / 6');
  const view = careerView(profile, { catalog });
  assert.match(view, /1 \/ 6 cup wins/);
  assert.match(view, /Win Founders, Frontier, Horizon and Apex/);
  profile.claims = REWARDS.map(({ id }) => id);
  profile.cups.push(
    'founders',
    'frontier',
    'horizon',
    'velocity',
    'apex',
    'encore',
  );
  profile.finishedCourses = [...COURSE_IDS];
  assert.equal(cupProgressText(profile), '7 / 7');
});

test('career presents one 37-item unlock collection with all gear and course items', () => {
  const profile = freshProfile();
  const view = careerView(profile, { catalog });
  assert.match(view, /<strong>0<small> \/ 37 unlocks/);
  assert.equal(
    (view.match(/aria-label="Career unlock collection"/g) ?? []).length,
    1,
  );
  assert.match(view, /Rewards <small>0 \/ 28 collected/);
  assert.match(view, /Courses <small>0 \/ 9 unlocked/);
  assert.equal((view.match(/class="career-course-card /g) ?? []).length, 9);
  assert.equal((view.match(/class="reward-milestone /g) ?? []).length, 28);
  assert.match(view, /Win Founders Cup to unlock Freestyle/);
  assert.match(
    view,
    /aria-label="Career unlocks"[^>]*aria-valuemax="37"[^>]*aria-valuenow="0"/,
  );
  assert.equal((view.match(/class="career-progress-notch/g) ?? []).length, 37);
  assert.equal((view.match(/role="progressbar"/g) ?? []).length, 1);
});

test('collection links use native buttons and leave owned gear out of the tab order', () => {
  const profile = freshProfile();
  profile.saga.push('delivery');
  profile.claims.push('speed-1');
  const view = careerView(profile, { catalog });
  const links = [
    ...view.matchAll(/<button [^>]*data-collection-item="([^"]+)"[^>]*>/g),
  ];
  assert.equal(links.length, 36);
  assert.equal(new Set(links.map(([, id]) => id)).size, links.length);
  assert.doesNotMatch(view, /data-collection-item="speed-1"/);
  assert.doesNotMatch(view, /New chassis unlocked/);
  assert.match(
    view,
    /data-collection-item="equipment-stabilizer"[^>]*Open Frontier Cup/,
  );
  assert.match(view, /data-collection-item="boost-3"[^>]*Open Time Trial/);
  assert.match(view, /data-collection-item="speed-3"[^>]*Open Quick Race/);
  assert.equal(collectionTarget(profile, 'speed-1'), null);
  assert.equal(collectionTarget(profile, 'unknown'), null);
});

test('collection follows the exhibition, current heat, tour gate and exact ship contract', () => {
  const profile = freshProfile();
  const target = (id) => collectionTarget(profile, id);
  for (const id of [
    'equipment-lance',
    'ship-needle',
    'boost-2',
    'zephyr-skywell',
  ])
    assert.deepEqual(target(id), { mode: 'campaign', event: OPENING[0] });
  profile.saga.push('delivery', 'debut');
  assert.equal(target('equipment-injector').event.id, 'canopy');
  assert.equal(target('ship-bastion').event.id, 'canopy');
  profile.saga = OPENING.map(({ id }) => id);
  profile.invitations = [];
  assert.deepEqual(target('ship-kestrel'), { mode: 'campaign', event: null });
  for (const branch of INVITATIONS.slice(0, 2)) {
    profile.invitations.push(branch.id);
    profile.saga.push(...branch.events.map(({ id }) => id));
  }
  for (const event of CONTRACTS)
    assert.deepEqual(target(event.reward), { mode: 'campaign', event });
});

test('point goals, banked trial records and missing Quad Core cups select reachable events', () => {
  const profile = freshProfile();
  profile.saga.push('delivery');
  const target = (id) => collectionTarget(profile, id);
  assert.deepEqual(target('equipment-jump'), { mode: 'race' });
  assert.deepEqual(target('equipment-lance'), { mode: 'cup', cupId: 'apex' });
  profile.cups.push('high-stakes', 'velocity', 'founders', 'apex');
  assert.deepEqual(target('exotic-slot'), { mode: 'cup', cupId: 'frontier' });
  profile.cups.push('frontier');
  assert.deepEqual(target('exotic-slot'), { mode: 'cup', cupId: 'horizon' });
  profile.trialTracks.push('orbital');
  assert.deepEqual(target('boost-2'), { mode: 'race' });
  assert.deepEqual(target('boost-3'), { mode: 'time-trial' });
  profile.trialTracks.push('costa');
  assert.deepEqual(target('boost-3'), { mode: 'race' });
});

test('specialist links lead to their cup, each playable prerequisite, then the selected course', () => {
  const profile = freshProfile();
  profile.saga.push('delivery');
  for (const { mode, cupId, levelIds } of MODE_UNLOCKS) {
    for (const id of levelIds)
      assert.deepEqual(collectionTarget(profile, id), { mode: 'cup', cupId });
    profile.cups.push(cupId);
    for (const levelId of levelIds) {
      assert.deepEqual(collectionTarget(profile, levelIds.at(-1)), {
        mode,
        levelId,
      });
      profile.finishedCourses.push(levelId);
      assert.deepEqual(collectionTarget(profile, levelId), { mode, levelId });
    }
  }
});

test('the static bar fills continuously from the left when gear and courses unlock out of order', () => {
  const profile = freshProfile();
  profile.claims = ['speed-1'];
  profile.cups = ['horizon'];
  profile.finishedCourses = ['interceptor'];
  const view = careerView(profile, { catalog, developer: true });
  assert.match(view, /<strong>3<small> \/ 37 unlocks/);
  assert.match(
    view,
    /career-course-card is-completed" data-course="interceptor"/,
  );
  assert.match(
    view,
    /career-course-card is-available" data-course="interceptor-helion"/,
  );
  assert.match(
    view,
    /career-course-card is-locked" data-course="interceptor-nightweir"/,
  );
  assert.match(view, /Win Course 8 to unlock this course/);
  assert.match(view, /Courses <small>2 \/ 9 unlocked/);
  assert.match(view, /aria-valuenow="3"/);
  assert.equal(
    (view.match(/class="career-progress-notch is-earned"/g) ?? []).length,
    3,
  );
  assert.deepEqual(
    [...view.matchAll(/class="career-progress-notch( is-earned)?"/g)].map(
      (match) => !!match[1],
    ),
    [...Array(3).fill(true), ...Array(34).fill(false)],
    'every collected unlock fills the next notch, without holes for unearned catalog items',
  );
});

test('all 37 unlocks are visible without inventing stored course reward claims', () => {
  const profile = freshProfile();
  profile.claims = REWARDS.map(({ id }) => id);
  profile.cups = MODE_UNLOCKS.map(({ cupId }) => cupId);
  profile.finishedCourses = MODE_UNLOCKS.flatMap(({ levelIds }) =>
    levelIds.slice(0, 2),
  );
  const view = careerView(profile, { catalog });
  assert.match(view, /<strong>37<small> \/ 37 unlocks/);
  assert.match(view, /Rewards <small>28 \/ 28 collected/);
  assert.match(view, /Courses <small>9 \/ 9 unlocked/);
  assert.match(view, /aria-valuemax="37"[^>]*aria-valuenow="37"/);
  assert.equal(
    (view.match(/class="career-progress-notch is-earned"/g) ?? []).length,
    37,
  );
  assert.equal(
    (view.match(/class="reward-milestone /g) ?? []).length +
      (view.match(/class="career-course-card /g) ?? []).length,
    37,
  );
  assert.equal(profile.claims.length, 28);
  assert.equal(
    (view.match(/class="career-course-card is-completed"/g) ?? []).length,
    6,
  );
  assert.equal(
    (view.match(/class="career-course-card is-available"/g) ?? []).length,
    3,
  );
});

test('course requirements name the immediate prerequisite and authored challenge tiers', () => {
  const profile = freshProfile();
  profile.cups = ['founders', 'horizon'];
  assert.equal(
    courseRequirementText('freestyle-ravel', access(profile), catalog),
    'Complete Course 2 to unlock this course.',
  );
  profile.finishedCourses = ['zephyr-skywell'];
  assert.equal(
    courseRequirementText('freestyle-ravel', access(profile), catalog),
    'Complete Course 2 to unlock this course.',
  );
  assert.equal(
    courseRequirementText('zephyr-skywell', access(profile), catalog),
    '',
  );
  for (const mode of MODE_UNLOCKS) {
    const expected = ['Easy', 'Medium', 'Hard'];
    assert.deepEqual(mode.levelIds.map(trackChallenge), expected);
  }
});

test('results name the newly opened course and distinguish completing the mode', () => {
  const before = freshProfile();
  before.cups = ['founders'];
  const after = structuredClone(before);
  after.finishedCourses = ['zephyr-skywell'];
  const opened = courseResultsView(before, after, catalog);
  assert.match(opened, /Course complete/);
  assert.match(opened, /Course 1 completed/);
  assert.match(opened, /Course 2<\/strong> unlocked/);
  assert.equal(courseResultsView(after, after, catalog), '');
  const middle = structuredClone(after);
  middle.finishedCourses.push('freestyle-oriel');
  const complete = structuredClone(middle);
  complete.finishedCourses.push('freestyle-ravel');
  assert.match(
    courseResultsView(middle, complete, catalog),
    /All three courses in this mode are complete/,
  );
});

test('Garage compares stock ratings against the fully upgraded fleet', () => {
  const profile = freshProfile();
  profile.claims = ['speed-1', 'acceleration-1'];
  const view = performanceView(getShip('kestrel'), profile, { stock: true });
  assert.match(view, /<span>Speed<\/span><b>7\.4 <small>\/10/);
  assert.match(view, /<span>Acceleration<\/span><b>7\.2 <small>\/10/);
  assert.match(view, /<span>Handling<\/span><b>8\.7 <small>\/10/);
  assert.match(view, /<span>Braking<\/span><b>8\.4 <small>\/10/);
  assert.doesNotMatch(view, /stat-notch|Top speed|km\/h|m\/s²/);
});

test('Garage awards 10 to the best upgraded chassis for each rated stat', () => {
  const profile = freshProfile();
  for (const [id, leader] of [
    ['speed', 'needle'],
    ['acceleration', 'shrike'],
    ['handling', 'shrike'],
    ['braking', 'shrike'],
  ]) {
    profile.claims = [id + '-3'];
    const view = performanceView(getShip(leader), profile);
    const row = view.split('data-stat="' + id + '"')[1].split('data-stat=')[0];
    assert.match(row, /aria-valuemax="10" aria-valuenow="10\.0"/);
    const [, base, delta] = row.match(
      /<b>([\d.]+)<em> \+([\d.]+)<\/em> <small>\/10/,
    );
    assert.equal(Number(base) + Number(delta), 10);
    const widths = [...row.matchAll(/style="width:([\d.]+)%"/g)];
    assert.equal(widths.length, 4, 'stock and three upgrade segments');
    const filled = widths.reduce((sum, match) => sum + Number(match[1]), 0);
    assert.ok(Math.abs(filled - 100) < 1e-8);
  }
});

test('Garage shows the earned difference between rounded endpoints and keeps seconds and percent', () => {
  const profile = freshProfile();
  profile.claims = ['speed-1', 'speed-2', 'boost-3', 'toughness-2'];
  const view = performanceView(getShip('kestrel'), profile);
  assert.match(view, /aria-valuetext="Speed 8\.1 \/10, 10% fleet improvement"/);
  assert.match(view, /<span>Speed<\/span><b>7\.4<em> \+0\.7<\/em> <small>\/10/);
  assert.match(
    view,
    /<span>Boost duration<\/span><b>4\.8<em> \+0\.9<\/em> <small>s/,
  );
  assert.match(view, /<span>Toughness<\/span><b>0<em> \+10<\/em> <small>%/);
});
