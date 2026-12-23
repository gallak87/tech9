import test from 'node:test';
import assert from 'node:assert/strict';
import { campaignPreview } from '../progression/campaign-preview.js';
import { createProfileStore } from '../progression/profile.js';
import {
  CONTRACTS,
  INVITATIONS,
  OPENING,
  licenseName,
} from '../progression/saga.js';
import { sagaDebrief, sagaView } from './saga.js';

function career(stage) {
  const memory = campaignPreview(stage);
  const store = createProfileStore(() => memory);
  const profile = () => store.snapshot().state;
  const finish = (event, place = 4) => {
    const before = profile();
    store.completeEvent(event.id, place);
    return sagaDebrief(event, before, profile(), place);
  };
  return { store, profile, finish };
}

test('Cindercoil promotes Independent pilots to World Tour and awards the first podium once', () => {
  const { profile, finish } = career(3);
  const trial = OPENING.at(-1);
  const { content } = sagaView({
    profile: profile(),
    awards: {},
    catalog: [{ id: trial.track, name: 'Cindercoil' }],
    shipId: 'shrike',
    hasShip: true,
    difficulty: 'easy',
    binding: (key) => key,
  });
  assert.match(content, /Independent +\/ +Cindercoil/);
  assert.doesNotMatch(content, /World Tour/);
  assert.match(content, /First podium · \+2 race points/);
  const result = finish(trial, 3);
  assert.match(result, /saga-promotion" data-license-tier="tour"/);
  assert.match(result, /First podium · \+2 race points/);
  assert.doesNotMatch(finish(trial, 1), /First podium|saga-promotion/);
});

test('invitations and contracts announce the next unlock without reissuing the Tour badge', () => {
  const { store, profile, finish } = career(4);
  const results = INVITATIONS.map((branch) => {
    store.acceptInvitation(branch.id);
    finish(branch.events[0]);
    return finish(branch.events[1]);
  });
  assert.match(results[1], /Factory contracts are open/);
  assert.doesNotMatch(results[2], /contracts are open/);
  assert.doesNotMatch(results.join(''), /saga-promotion/);
  assert.equal(licenseName(profile()), 'World Tour');
  assert.doesNotMatch(finish(CONTRACTS[1]), /Apex Cup|saga-promotion/);
  const last = finish(CONTRACTS[0]);
  assert.match(last, /Apex Cup/);
  assert.doesNotMatch(last, /saga-promotion/);
  assert.equal(licenseName(profile()), 'World Tour');
  assert.doesNotMatch(finish(CONTRACTS[0], 1), /Apex Cup|saga-promotion/);
});

test('an earlier Apex win promotes the pilot immediately on the last contract', () => {
  const { store, finish } = career(5);
  store.recordCup('apex', 'shrike');
  finish(CONTRACTS[0]);
  const result = finish(CONTRACTS[1]);
  assert.match(result, /saga-promotion" data-license-tier="champion"/);
  assert.doesNotMatch(result, /Enter the Apex Cup/);
});
