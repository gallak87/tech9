// Browser playtests follow the normal earning rules in an empty, transient store.
import { createMemoryStorage } from './careers.js';
import { createProfileStore } from './profile.js';
import { createCupCollection } from './cup-collection.js';
import { settleRaceResult } from './result-coordinator.js';
import {
  CONTRACTS,
  INVITATIONS,
  OPENING,
  REQUIRED_INVITATIONS,
} from './saga.js';
import { createCupStore, cupDefinition } from '../race/cup.js';
import { RACE_OPPONENTS } from '../race/roster.js';
import { saveShipSelection } from '../ships/catalog.js';
import { SPECIAL_MODES } from '../levels/access.js';

export function campaignPreview(stage) {
  const memory = createMemoryStorage();
  const storage = () => memory;
  const profileStore = createProfileStore(storage);
  profileStore.setPilotStyle('carbon');
  const finish = (event, position = 4) => {
    profileStore.completeEvent(event.id, position);
    if (!event.tutorial)
      profileStore.recordRace({ id: event.id, position, campaignHeat: true });
  };
  if (stage === 1) return memory;
  finish(OPENING[0]);
  if (stage === 2) return memory;
  for (const event of OPENING.slice(1, -1)) finish(event);
  if (stage >= 4) finish(OPENING.at(-1));
  if (stage >= 5) {
    for (const branch of INVITATIONS.slice(0, REQUIRED_INVITATIONS)) {
      profileStore.acceptInvitation(branch.id);
      for (const event of branch.events) finish(event, 2);
    }
  }
  if (stage >= 6) for (const event of CONTRACTS) finish(event);
  const ship = stage >= 6 ? 'kestrel' : stage >= 4 ? 'bastion' : 'shrike';
  saveShipSelection(ship, memory);
  profileStore.equip(ship, 0, 'slipstream');
  profileStore.equip(ship, 1, 'deflector');
  if (stage < 7) return memory;

  // Alternate wins so the lead is tied heading into Glasswake.
  const cupStore = createCupStore(storage);
  const cupCollection = createCupCollection(storage);
  cupStore.start('apex', ship, 'medium');
  const rounds = cupDefinition('apex').tracks.length;
  for (let i = 0; i < rounds; i++) {
    if (i === rounds - 1 && stage === 7) break;
    const ids = RACE_OPPONENTS.map(({ id }) => id);
    ids.splice(stage === 10 ? 1 : i % 2, 0, 'player');
    const standings = ids.map((id, index) => ({
      id,
      position: index + 1,
      finished: true,
      totalTime: 120 + index,
    }));
    settleRaceResult(
      { profileStore, cupStore, cupCollection },
      { mode: 'cup', final: true, standings, shipId: ship },
      { sessionIntent: 'cup', sessionCup: true },
    );
    if (i < rounds - 1) cupStore.next();
  }
  if (stage >= 8) cupStore.abandon();
  if (stage >= 9) profileStore.acknowledgeChampionship();
  if (stage === 11) {
    const bests = { freestyle: 24000, eliminator: 1, interceptor: 94.5 };
    for (const { mode, levelIds } of SPECIAL_MODES)
      for (const id of levelIds) profileStore.recordSpecial(id, bests[mode]);
  }
  return memory;
}
