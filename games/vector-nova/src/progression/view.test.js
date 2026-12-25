import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cupProgressText,
  careerView,
  courseResultsView,
  performanceRows,
  performanceView,
} from './view.js';
import { freshProfile } from './profile.js';
import { collectionTarget } from './collection-target.js';
import { CONTRACTS, INVITATIONS, OPENING } from './saga.js';
import { getShip, SHIPS } from '../ships/catalog.js';
import { TUNING_KEYS, TUNING_LIMIT } from '../ships/tuning.js';
import { REWARDS } from './catalog.js';
import { COURSE_IDS, SPECIAL_MODES } from '../levels/access.js';
import { trackChallenge } from '../frontend/track-challenge.js';

const catalog = COURSE_IDS.map((id, index) => ({
  id,
  name: `Course ${index + 1}`,
}));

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
  assert.match(view, /Courses <small>0 \/ 9 collected/);
  assert.equal((view.match(/class="career-course-card /g) ?? []).length, 9);
  assert.equal((view.match(/class="reward-milestone /g) ?? []).length, 28);
  assert.match(view, /Play in Quick Race or Campaign Specials/);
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

test('specialist links open the exact selected course from the first Quick Race', () => {
  const profile = freshProfile();
  profile.saga.push('delivery');
  for (const { mode, levelIds } of SPECIAL_MODES) {
    for (const levelId of [...levelIds].reverse()) {
      assert.deepEqual(collectionTarget(profile, levelId), { mode, levelId });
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
  profile.legacyCourseCredits = ['freestyle-ravel'];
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
    /career-course-card is-available" data-course="interceptor-nightweir"/,
  );
  assert.match(view, /Legacy credit/);
  assert.match(view, /1 completed · 1 legacy/);
  assert.match(view, /Courses <small>2 \/ 9 collected/);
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
  profile.finishedCourses = [...COURSE_IDS];
  const view = careerView(profile, { catalog });
  assert.match(view, /<strong>37<small> \/ 37 unlocks/);
  assert.match(view, /Rewards <small>28 \/ 28 collected/);
  assert.match(view, /Courses <small>9 \/ 9 collected/);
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
    9,
  );
});

test('all modes have authored challenge tiers', () => {
  for (const mode of SPECIAL_MODES) {
    const expected = ['Easy', 'Medium', 'Hard'];
    assert.deepEqual(mode.levelIds.map(trackChallenge), expected);
  }
});

test('only Specials results advance a sequence, even for previously collected courses', () => {
  const before = freshProfile();
  before.cups = ['founders'];
  const after = structuredClone(before);
  after.finishedCourses = ['zephyr-skywell'];
  const opened = courseResultsView(before, after, catalog);
  assert.match(opened, /Course complete/);
  assert.match(opened, /Course 1 completed/);
  assert.doesNotMatch(opened, /unlocked/);
  assert.match(opened, /Freestyle · 1 \/ 3 complete/);
  const special = structuredClone(after);
  special.specials = ['zephyr-skywell'];
  assert.match(
    courseResultsView(after, special, catalog, 'zephyr-skywell'),
    /Next up · Course 2/,
  );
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

test('Garage shows final values with changes relative to the earned fleet', () => {
  const profile = freshProfile();
  profile.claims = ['speed-3', 'acceleration-3', 'boost-3', 'toughness-2'];
  const ship = getShip('kestrel');
  const tuning = { power: 2, grip: 1, boost: 3, airbrake: -1, air: 2 };
  const rows = performanceRows(ship, profile, { tuning });
  assert.deepEqual(
    rows.map(({ name, axis, total, unit, delta }) => [
      name,
      axis,
      total,
      unit,
      delta,
    ]),
    [
      ['Speed', 'power', '9.1', '/10', '↑ 0.2'],
      ['Acceleration', 'power', '7.8', '/10', '↓ 0.3'],
      ['Handling', 'grip', '8.9', '/10', '↑ 0.2'],
      ['Magnetic grip', 'grip', '0.97', '×', '↓ 0.03'],
      ['Boost duration', 'boost', '6.2', 's', '↑ 0.5'],
      ['Boost intensity', 'boost', '15.6', 'm/s²', '↓ 3.4'],
      ['Airbrake', 'airbrake', '0.95', '×', '↓ 0.05'],
      ['Air steering', 'air', '1.12', '×', '↑ 0.12'],
      ['Braking', undefined, '8.4', '/10', ''],
      ['Toughness', undefined, '10', '%', ''],
    ],
  );
  const view = performanceView(ship, profile, { garage: true, tuning });
  assert.equal(view.match(/role="meter"/g).length, 10);
  assert.equal(view.match(/data-axis=/g).length, 8);
  assert.equal(view.match(/stat-tuning gain/g).length, 4);
  assert.equal(view.match(/stat-tuning loss/g).length, 4);
  assert.equal(view.match(/stat-tuning inactive/g).length, 2);
  assert.equal(view.match(/stat-notch/g).length, 11);
  assert.equal(view.match(/stat-bonus/g).length, 1);
  assert.match(
    view,
    /aria-valuetext="Speed 9\.1 \/10, 20% fleet improvement, tuning \+0\.2"/,
  );
  assert.match(
    view,
    /aria-valuetext="Boost intensity 15\.6 m\/s², 12% fleet improvement, tuning −3\.4"/,
  );
  assert.match(
    view,
    /class="stat-total">9\.1<\/span> <small>\/10<\/small> <span class="tune-value">↑ 0\.2/,
  );
  assert.doesNotMatch(view, /<em>/);
});

test('Garage keeps all ten meters neutral under stock Time Trial rules', () => {
  const profile = freshProfile();
  profile.claims = REWARDS.map(({ id }) => id);
  const ship = getShip('needle');
  const view = performanceView(ship, profile, {
    garage: true,
    stock: true,
    tuning: { power: 3, boost: 3, grip: 1, airbrake: -1, air: -1 },
  });
  assert.equal(view, performanceView(ship, freshProfile(), { garage: true }));
  assert.equal(
    view.match(/stat-tuning inactive" style="[^"]*width:0%"/g).length,
    10,
  );
  assert.doesNotMatch(view, /stat-notch|stat-bonus|↑|↓/);
});

test('Garage reserves constant space for both tuning extremes and every step in between', () => {
  const profile = freshProfile();
  profile.claims = REWARDS.map(({ id }) => id);
  for (const ship of SHIPS) {
    const fleet = performanceRows(ship, profile);
    for (const axis of TUNING_KEYS) {
      for (let step = -TUNING_LIMIT; step <= TUNING_LIMIT; step++) {
        const tuning = { [axis]: step };
        const rows = performanceRows(ship, profile, { tuning });
        rows.forEach((row, i) => {
          const neutral = fleet[i];
          assert.equal(row.max, neutral.max);
          assert.equal(row.baseWidth, neutral.baseWidth);
          assert.ok(Number(row.total) <= row.max);
          const left = parseFloat(row.left);
          const width = parseFloat(row.width);
          assert.ok(left >= 0 && left + width <= 100 + 1e-8);
          if (row.axis !== axis || !step) {
            assert.equal(row.delta, '');
            assert.equal(width, 0);
            assert.equal(row.total, neutral.total);
          } else {
            assert.ok(row.delta && width > 0);
            const anchor = row.direction === 'gain' ? left : left + width;
            assert.ok(Math.abs(anchor - parseFloat(neutral.left)) < 1e-8);
          }
        });
      }
    }
  }
  const leader = performanceView(getShip('needle'), profile, {
    garage: true,
    tuning: { power: 3 },
  });
  assert.match(leader, /aria-valuemax="10\.3" aria-valuenow="10\.3"/);
});

test('Garage preserves a small speed adjustment that rounds away at one decimal', () => {
  const profile = freshProfile();
  profile.claims = ['speed-2'];
  const rows = performanceRows(getShip('kestrel'), profile, {
    tuning: { power: -1 },
  });
  assert.equal(rows[0].total, '8.07');
  assert.equal(rows[0].delta, '↓ 0.08');
});

test('Inspector compares stock ratings against the fully upgraded fleet', () => {
  const profile = freshProfile();
  profile.claims = ['speed-1', 'acceleration-1'];
  const view = performanceView(getShip('kestrel'), profile, { stock: true });
  assert.match(view, /<span>Speed<\/span><b>7\.4 <small>\/10/);
  assert.match(view, /<span>Acceleration<\/span><b>7\.2 <small>\/10/);
  assert.match(view, /<span>Handling<\/span><b>8\.7 <small>\/10/);
  assert.match(view, /<span>Braking<\/span><b>8\.4 <small>\/10/);
  assert.equal(view.match(/role="meter"/g).length, 6);
  assert.doesNotMatch(view, /stat-tuning|stat-notch|Top speed|km\/h|m\/s²/);
});

test('Inspector awards 10 to the best upgraded chassis for each rated stat', () => {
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

test('Inspector shows the earned difference between rounded endpoints and keeps seconds and percent', () => {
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
