import test from 'node:test';
import assert from 'node:assert/strict';
import { freshProfile } from '../progression/profile.js';
import { CONTRACTS, INVITATIONS, OPENING } from '../progression/saga.js';
import {
  campaignProgress,
  entryProgressView,
  worldTourProgress,
} from './entry-progress.js';

const ids = (events) => events.map(({ id }) => id);
const apex = (scored) => ({
  cupId: 'apex',
  results: Array(scored),
  eventIndex: Math.min(scored, 4),
});

test('career cards follow the next chapter and license, independently of collection and cup wins', () => {
  const profile = freshProfile();
  assert.deepEqual(campaignProgress(profile), {
    chapter: 'Pilot Trials',
    completed: 0,
    total: 18,
  });
  assert.match(entryProgressView(profile), /Factory pilot/);
  assert.match(entryProgressView(profile), /badges\/factory\.webp/);
  profile.saga.push('delivery');
  profile.cups.push('frontier');
  profile.claims.push('speed-1');
  assert.deepEqual(campaignProgress(profile), {
    chapter: 'Pilot Trials',
    completed: 1,
    total: 18,
  });
  assert.match(entryProgressView(profile), /Reserve pilot/);
  assert.match(entryProgressView(profile), /badges\/reserve\.webp/);
  profile.saga = ids(OPENING).slice(0, -1);
  assert.equal(campaignProgress(profile).chapter, 'Pilot Trials');
  assert.match(entryProgressView(profile), /Independent/);
  assert.doesNotMatch(entryProgressView(profile), /#10/);
  assert.match(entryProgressView(profile), /badges\/independent\.webp/);
  profile.saga.push(OPENING.at(-1).id);
  assert.equal(campaignProgress(profile).chapter, 'World Tour');
  assert.equal(entryProgressView(profile).match(/World Tour/g).length, 1);
  assert.match(entryProgressView(profile), /badges\/tour\.webp/);
});

test('only the two furthest invitations count, and only a qualified Apex win fills the meter', () => {
  const profile = freshProfile();
  profile.saga = ids(OPENING);
  const branches = INVITATIONS.map(({ events }) => ids(events));
  profile.saga.push(...branches.map(([first]) => first));
  assert.deepEqual(worldTourProgress(profile), { completed: 2, total: 6 });
  assert.equal(campaignProgress(profile).completed, 9);
  const earlyWin = { ...profile, cups: ['apex'] };
  assert.equal(campaignProgress(earlyWin).completed, 9);
  assert.doesNotMatch(entryProgressView(earlyWin), /World Champion|#01/);
  assert.match(entryProgressView(earlyWin), /data-license-tier="tour"/);
  assert.match(entryProgressView(earlyWin), /badges\/tour\.webp/);
  profile.saga.push(branches[2][1], branches[1][1]);
  assert.deepEqual(campaignProgress(profile, apex(2)), {
    chapter: 'World Tour',
    completed: 11,
    total: 18,
  });
  profile.saga.push(branches[0][1]);
  assert.deepEqual(worldTourProgress(profile), { completed: 4, total: 6 });
  assert.equal(campaignProgress(profile).completed, 11);
  profile.saga.push(...ids(CONTRACTS));
  assert.deepEqual(worldTourProgress(profile), { completed: 6, total: 6 });
  assert.match(entryProgressView(profile), /Apex Cup.*World Tour/s);
  assert.equal(
    campaignProgress(profile, { cupId: 'frontier', results: [{}] }).completed,
    13,
  );
  assert.deepEqual(campaignProgress(profile, apex(2)), {
    chapter: 'Apex Cup',
    completed: 15,
    total: 18,
  });
  assert.equal(campaignProgress(profile, apex(5)).completed, 17);
  profile.cups.push('apex');
  assert.deepEqual(campaignProgress(profile), {
    chapter: 'World Champion',
    completed: 18,
    total: 18,
  });
  assert.equal(campaignProgress(profile, apex(1)).completed, 18);
  assert.equal(entryProgressView(profile).match(/World Champion/g).length, 1);
  assert.doesNotMatch(entryProgressView(profile), /#01/);
  assert.match(entryProgressView(profile), /badges\/champion\.webp/);
  assert.doesNotMatch(entryProgressView(profile), /Unlocks/);
});
