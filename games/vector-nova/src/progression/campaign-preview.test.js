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
import { specialsOpen, tripleCrown } from './specials.js';

test('campaign shortcuts use distinct valid temporary careers with real unlocks and Apex standings', () => {
  const stages = [
    [0, 'factory', 'D'],
    [1, 'reserve', 'C'],
    [6, 'independent', 'B'],
    [7, 'tour', 'A'],
    [11, 'tour', 'A'],
    [13, 'tour', 'A'],
    [13, 'tour', 'A'],
    [13, 'champion', 'S'],
    [13, 'champion', 'S'],
    [13, 'tour', 'A'],
    [13, 'champion', 'S'],
  ];
  for (const [index, [count, tier, grade]] of stages.entries()) {
    const stage = index + 1;
    const memory = campaignPreview(stage);
    const storage = () => memory;
    const { state, notice } = createProfileStore(storage).snapshot();
    assert.equal(notice, '');
    assert.equal(state.saga.length, count);
    assert.equal(licenseTier(state), tier);
    assert.equal(licenseMark(state), grade);
    assert.equal(tourOpen(state), stage >= 4);
    assert.equal(contractsOpen(state), stage >= 5);
    assert.equal(apexOpen(state), stage >= 6);
    assert.equal(state.claims.includes('ship-kestrel'), stage >= 6);
    const champion = stage >= 8 && stage !== 10;
    assert.equal(state.cups.includes('apex'), champion);
    assert.equal(worldChampion(state), champion);
    assert.equal(specialsOpen(state), stage >= 8);
    assert.equal(tripleCrown(state), stage === 11);
    assert.equal(state.specials.length, stage === 11 ? 9 : 0);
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
    assert.equal(!!cups.apex, champion);
    if (champion) assert.equal(state.championship.acknowledged, stage >= 9);
    memory.setItem('test', 'changed');
    assert.equal(campaignPreview(stage).getItem('test'), null);
  }
});
