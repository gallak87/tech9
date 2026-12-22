import test from 'node:test';
import assert from 'node:assert/strict';
import { campaignPreview } from './campaign-preview.js';
import { createProfileStore } from './profile.js';
import {
  apexOpen,
  contractsOpen,
  tourOpen,
  licenseMark,
  licenseTier,
  pendingChampionship,
  worldChampion,
} from './saga.js';
import { createCupStore, cupStandings } from '../race/cup.js';
import { createCupCollection } from './cup-collection.js';

test('campaign shortcuts use distinct valid temporary careers with real unlocks and Apex standings', () => {
  const tiers = [
    'factory',
    'reserve',
    'independent',
    'tour',
    'tour',
    'tour',
    'tour',
    'champion',
    'champion',
  ];
  for (const [index, count] of [0, 1, 6, 7, 11, 13, 13, 13, 13].entries()) {
    const stage = index + 1;
    const memory = campaignPreview(stage);
    const storage = () => memory;
    const { state, notice } = createProfileStore(storage).snapshot();
    assert.equal(notice, '');
    assert.equal(state.saga.length, count);
    assert.equal(licenseTier(state), tiers[index]);
    if (stage >= 3 && stage <= 7) assert.equal(licenseMark(state), '10');
    assert.equal(tourOpen(state), stage >= 4);
    assert.equal(contractsOpen(state), stage >= 5);
    assert.equal(apexOpen(state), stage >= 6);
    assert.equal(state.claims.includes('ship-kestrel'), stage >= 6);
    assert.equal(state.cups.includes('apex'), stage >= 8);
    assert.equal(worldChampion(state), stage >= 8);
    assert.deepEqual(
      pendingChampionship(state),
      stage === 8 ? { shipId: 'kestrel', acknowledged: false } : null,
    );
    const cup = createCupStore(storage).snapshot().state;
    if (stage === 7) {
      assert.equal(cup.eventIndex, 4);
      assert.equal(cupStandings(cup)[0].points, cupStandings(cup)[1].points);
    } else assert.equal(cup, null);
    const { cups } = createCupCollection(storage).snapshot();
    assert.equal(!!cups.apex, stage >= 8);
    if (stage >= 8) {
      assert.equal(licenseMark(state), '01');
      assert.equal(state.championship.acknowledged, stage === 9);
    }
    memory.setItem('test', 'changed');
    assert.equal(campaignPreview(stage).getItem('test'), null);
  }
});
