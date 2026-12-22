import test from 'node:test';
import assert from 'node:assert/strict';
import {
  freshProfile,
  createProfileStore,
  validateProfile,
  PROFILE_KEY,
} from './profile.js';
import { rewardGoals, rewardBadgesView, raceProgressView } from './goals.js';
import { REWARDS, requirementText } from './catalog.js';
import { remainingModeUnlocks } from './completion.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k), setItem: (k, v) => m.set(k, v) };
};
test('High Stakes never promises the final Quad Core win', () => {
  const profile = freshProfile();
  profile.cups = ['founders', 'frontier', 'horizon'];
  const offers = (cupId) =>
    rewardGoals(profile, { mode: 'cup', cupId }).some(
      ({ id }) => id === 'exotic-slot',
    );
  assert.equal(offers('high-stakes'), false);
  assert.equal(offers('apex'), true);
});

test('all ten finishes earn progress even with a flagged lap, unfinished races earn nothing', () => {
  for (const [index, points] of [5, 4, 3, 2, 2, 1, 1, 1, 1, 1].entries()) {
    const storage = memory(),
      store = createProfileStore(() => storage);
    const result = { id: 'race', position: index + 1, valid: false };
    assert.deepEqual(store.recordRace({ ...result, finished: false }), []);
    assert.deepEqual(
      store.recordRace(result).map((r) => r.id),
      ['speed-1'],
    );
    assert.equal(store.snapshot().state.points, points);
    assert.equal(store.snapshot().state.finishes, 1);
    assert.equal(store.snapshot().state.wins, Number(index === 0));
    assert.deepEqual(store.recordRace(result), []);
    assert.deepEqual(
      createProfileStore(() => storage).snapshot().state,
      store.snapshot().state,
    );
  }
});
test('four fourth-place finishes unlock first equipment, with speed as the first two milestones', () => {
  const storage = memory(),
    store = createProfileStore(() => storage),
    awards = [];
  for (let i = 0; i < 4; i++)
    awards.push(
      store.recordRace({ id: `race-${i}`, position: 4 }).map((r) => r.id),
    );
  assert.deepEqual(awards[0], ['speed-1']);
  assert.deepEqual(awards[1], []);
  assert.deepEqual(awards[2], ['speed-2']);
  assert.ok(awards[3].includes('equipment-jump'));
  assert.equal(store.snapshot().state.points, 8);
  assert.equal(store.snapshot().state.wins, 0);
  assert.ok(
    !store.snapshot().state.claims.some((id) => id.startsWith('ship-')),
  );
});
test('improving a retried cup event only awards the point difference and one win', () => {
  const storage = memory(),
    store = createProfileStore(() => storage);
  store.recordRace({ id: 'cup:event', position: 4 });
  store.recordRace({ id: 'cup:event', position: 2 });
  assert.equal(store.snapshot().state.points, 4);
  store.recordRace({ id: 'cup:event', position: 1 });
  assert.equal(store.snapshot().state.points, 5);
  assert.equal(store.snapshot().state.finishes, 1);
  assert.equal(store.snapshot().state.wins, 1);
  const restored = createProfileStore(() => storage);
  assert.deepEqual(restored.recordRace({ id: 'cup:event', position: 1 }), []);
  assert.deepEqual(restored.recordRace({ id: 'cup:event', position: 7 }), []);
});
test('unsupported careers are rejected without rewriting their stored data', () => {
  const old = freshProfile();
  old.version = 2;
  old.wins = 3;
  old.raceClaims = ['first', 'second', 'third'];
  old.claims = ['speed-1', 'speed-2', 'equipment-jump'];
  old.loadouts.shrike = ['jump', null, null, null];
  delete old.points;
  delete old.finishes;
  delete old.raceScores;
  assert.equal(validateProfile(old), null);
  const storage = memory(),
    raw = JSON.stringify(old);
  storage.setItem(PROFILE_KEY, raw);
  const store = createProfileStore(() => storage);
  assert.deepEqual(store.snapshot().state, freshProfile());
  assert.match(store.snapshot().notice, /could not be read/);
  assert.equal(storage.getItem(PROFILE_KEY), raw);
  const current = freshProfile();
  assert.ok(validateProfile(current));
  assert.equal(validateProfile({ ...current, points: -1 }), null);
  assert.equal(
    validateProfile({ ...current, raceClaims: ['missing-score'] }),
    null,
  );
});
test('mode goals hide undiscovered identities and omit practice and completed collections', () => {
  const fresh = freshProfile();
  assert.deepEqual(
    rewardGoals(fresh).map((g) => g.id),
    ['speed-1', 'speed-2'],
  );
  assert.equal(rewardGoals(fresh, { mode: 'practice' }).length, 0);
  const cup = rewardGoals(fresh, { mode: 'cup', cupId: 'founders' });
  assert.equal(cup[0].title, 'New equipment');
  assert.equal(cup[0].icon, 'equipment-deflector');
  assert.equal(
    rewardGoals(fresh, { mode: 'cup', cupId: 'frontier' })[0].icon,
    'equipment-stabilizer',
  );
  assert.deepEqual(
    rewardGoals(fresh, { mode: 'cup', cupId: 'horizon' }),
    rewardGoals(fresh),
  );
  const markup = rewardBadgesView(cup, fresh);
  assert.ok(!/Bastion|Deflector/.test(markup));
  fresh.claims = REWARDS.map((r) => r.id);
  assert.deepEqual(rewardGoals(fresh), []);
  assert.deepEqual(
    rewardGoals(fresh, { mode: 'time-trial', trackId: 'nacre' }),
    [],
  );
});
test('campaign ship goals never count as remaining Quick Race unlocks', () => {
  const profile = freshProfile();
  const ships = REWARDS.filter((reward) => reward.kind === 'ship');
  const before = remainingModeUnlocks(profile);
  for (const ship of ships) {
    assert.equal(
      requirementText(ship.requirement),
      `Campaign · ${ship.requirement.event}`,
    );
    profile.claims.push(ship.id);
  }
  assert.deepEqual(remainingModeUnlocks(profile), before);
});
test('Time Trial goals respect distinct maps and the first boost prerequisite', () => {
  const profile = freshProfile();
  assert.match(
    rewardGoals(profile, { mode: 'time-trial', trackId: 'nacre' })[0].detail,
    /Race upgrade required/,
  );
  profile.claims = ['boost-1', 'boost-2'];
  profile.trialTracks = ['nacre'];
  assert.match(
    rewardGoals(profile, { mode: 'time-trial', trackId: 'nacre' })[0].detail,
    /Try another map/,
  );
  assert.equal(
    rewardGoals(profile, { mode: 'time-trial', trackId: 'orbital' })[0].detail,
    'Set a clean record here',
  );
});
test('result progress shows the earned delta and does not double-count a reopened result', () => {
  const storage = memory(),
    store = createProfileStore(() => storage),
    before = store.snapshot().state;
  store.recordRace({ id: 'race', position: 4 });
  const after = store.snapshot().state,
    result = {
      standings: [{ id: 'player', position: 4, valid: true, finished: true }],
    };
  const view = raceProgressView(before, after, { mode: 'race' }, result);
  assert.match(view, /\+2 race progress/);
  assert.match(view, /0 → 2\/6 progress/);
  assert.match(view, /Fleet upgrade unlocked/);
  assert.match(view, /role="progressbar"[^>]*aria-valuenow="2"/);
  const reopened = raceProgressView(after, after, { mode: 'race' }, result);
  assert.match(reopened, /<h3>Progress saved<\/h3>/);
  assert.match(reopened, /2\/6 progress/);
  assert.doesNotMatch(reopened, /0 → 2/);
  const invalid = raceProgressView(
    after,
    after,
    { mode: 'race' },
    {
      standings: [{ id: 'player', valid: false, finished: false }],
    },
  );
  assert.match(invalid, /<h3>No progress · A valid finish is required<\/h3>/);
  const trial = raceProgressView(
    before,
    { ...before, trialTracks: ['nacre'] },
    { mode: 'time-trial', trackId: 'nacre' },
    { playerValid: true },
  );
  assert.match(trial, /<h3>New Time Trial map recorded<\/h3>/);
  for (const markup of [view, reopened, invalid, trial])
    assert.doesNotMatch(
      markup,
      /<p>/,
      'results retain only the heading and progress cards',
    );
  assert.deepEqual(store.snapshot().state, after);
});

test('Freestyle progress supports full results with missed catches and explains incomplete or recovered runs', () => {
  const store = createProfileStore(memory);
  const before = store.snapshot().state;
  store.recordRace({ id: 'freestyle', position: 3 });
  const after = store.snapshot().state;
  const result = {
    mode: 'freestyle',
    medal: 'Bronze',
    playerValid: true,
    landed: 2,
    legs: Array.from({ length: 5 }, (_, index) => ({
      id: `transfer-${index + 1}`,
      landed: index < 2,
    })),
  };
  const context = { mode: 'freestyle', trackId: 'zephyr-skywell' };
  const earned = raceProgressView(before, after, context, result);
  assert.match(earned, /<h3>\+3 race progress<\/h3>/);
  assert.match(earned, /0 → 3\/6 progress/);
  const reopened = raceProgressView(after, after, context, result);
  assert.match(reopened, /<h3>Progress saved<\/h3>/);
  assert.doesNotMatch(reopened, /No progress|valid finish is required/);
  const incomplete = {
    ...result,
    legs: result.legs.slice(0, 4),
  };
  for (const invalid of [incomplete, { ...result, playerValid: false }]) {
    assert.match(
      raceProgressView(after, after, context, invalid),
      /<h3>Complete the full course without manual recovery to earn career progress\.<\/h3>/,
    );
  }
  assert.equal(
    raceProgressView(before, after, { mode: 'practice' }, result),
    '',
  );
});
