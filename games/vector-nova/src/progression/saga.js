import { ENHANCEMENTS, REWARDS } from './catalog.js';
import { DEMO_CUP_TRACKS, IS_DEMO } from './edition.js';
import { RACE_OPPONENTS } from '../race/roster.js';

// Stable event IDs are save data. The shared championship owns its own schedule.
const exhibition = {
  id: 'delivery',
  name: 'Factory exhibition',
  track: 'orbital',
  ship: 'kestrel',
  grid: 10,
  tutorial: true,
  pickupPreset: 'training',
  kit: ['jump', 'slipstream'],
};
export const SAGA = IS_DEMO
  ? [
      {
        ...exhibition,
        chapter: 'Test drive',
        story:
          'Run one lap of Asterion Orbital in a fully upgraded factory Kestrel. Practise jumping and slipstreaming before you take your own ship into the cup.',
        prize: 'Learn the controls',
        result:
          'Test flight complete. Your own Kestrel is ready for the Demo Cup.',
      },
      {
        id: 'demo-cup',
        chapter: 'Championship',
        name: 'Demo Cup',
        cup: 'demo',
        story:
          'Race across the causeways of Nacre Tempest and the rooftops of Jackpot Boulevard. The pilot with the most points takes the trophy.',
        objective: 'Finish both races',
        prize: 'Win on points for the trophy',
      },
    ]
  : [
      {
        ...exhibition,
        chapter: 'Prologue',
        story:
          'Asterion Dockyard needs a stand-in. Take the factory Kestrel through the pack for one lap. The ship goes back at the flag.',
        prize: 'Reserve entry · Shrike',
        result:
          'Kestrel returned. You have a reserve entry at Costa Aurea and a stock Shrike of your own.',
      },
      {
        id: 'debut',
        chapter: 'Reserve',
        name: 'The tenth seat',
        track: 'costa',
        ship: 'shrike',
        grid: 6,
        pickupPreset: 'noncombat',
        reward: 'speed-1',
        story:
          'Nine pilots hold season contracts. The last entry is open. Start your qualifying run between the harbour bridges of Costa Aurea.',
        result:
          'First heat logged. A faster Shrike is ready for the climb at Vesper.',
      },
      {
        id: 'canopy',
        chapter: 'Reserve',
        name: 'Above the canopy',
        track: 'vesper-forest',
        ship: 'shrike',
        grid: 8,
        reward: 'equipment-injector',
        story:
          'Carry speed over the canopy jumps. The yard is offering a reserve upgrade for the long straights ahead.',
        result:
          'The Reserve Injector is ready. Spend some boost first, then refill on the move.',
      },
      {
        id: 'pursuit',
        chapter: 'Reserve',
        name: 'Catch the pack',
        track: 'jackpot',
        ship: 'shrike',
        grid: 10,
        top: 7,
        reward: 'equipment-slipstream',
        suggest: ['injector'],
        story:
          'Last on the grid. Gain three places by the flag. The cyan bumpers give you a kick over the rooftops and refill your reserve.',
        result:
          'Slipstream Drive unlocked. Slot in behind another ship to get a four-second surge.',
      },
      {
        id: 'storm',
        chapter: 'Reserve',
        name: 'Into the storm',
        track: 'nacre',
        ship: 'shrike',
        grid: 8,
        reward: 'equipment-deflector',
        suggest: ['slipstream', 'injector'],
        story:
          'Combat systems are live across the causeways. Use the green gates to absorb a hit and save boost for the two ocean jumps.',
        result:
          'Deflector cleared for use. Time it to block an incoming weapon at Glasswake.',
      },
      {
        id: 'qualify',
        chapter: 'Reserve',
        name: 'Last call',
        track: 'glasswake',
        ship: 'shrike',
        grid: 7,
        top: 5,
        reward: 'acceleration-1',
        suggest: ['slipstream', 'deflector'],
        story:
          'The final qualifier runs across the ice. Brake early on the pale sections. A top-five finish secures a permanent place on the grid.',
        result: 'Independent license issued. Entry 10 is yours for the season.',
      },
      {
        id: 'license',
        chapter: 'Independent',
        name: 'First colours',
        cup: 'founders',
        reward: 'handling-1',
        story:
          'Your first championship starts at the back of the grid. A strong finish moves you forward for the next start. Score in every round to reach the Tour.',
        objective: 'Score in every round',
        result:
          'World Tour entry confirmed. A factory evaluation is waiting at Cindercoil.',
      },
      {
        id: 'bastion',
        chapter: 'World Tour',
        name: 'Trial by fire',
        track: 'cindercoil',
        ship: 'bastion',
        grid: 8,
        top: 5,
        reward: 'ship-bastion',
        kit: ['deflector', 'injector'],
        story:
          'Test a factory Bastion through the furnace at Cindercoil. The yard has fitted reinforced armour and a Deflector for the run.',
        result:
          'Evaluation passed. Bastion is in your fleet. Continue the tour in Championships.',
      },
    ];
export function nextEvent(profile, savedCup) {
  if (!IS_DEMO) return SAGA[profile.saga.length] ?? null;
  // The exhibition is optional. The cup always ends the demo campaign.
  if (savedCup && savedCup.results.length < DEMO_CUP_TRACKS.length)
    return SAGA[1];
  if (profile.saga.includes('demo-cup')) return null;
  return profile.saga.includes('delivery') ? SAGA[1] : SAGA[0];
}
export const eventAvailable = (event, profile) =>
  SAGA.includes(event) &&
  (IS_DEMO || profile.saga.includes(event.id) || event === nextEvent(profile));
export const eventObjective = (event) =>
  event.objective ??
  (event.top ? `Finish in the top ${event.top}` : 'Finish in any position');
export const medal = (place) =>
  place === 1 ? 'Gold' : place === 2 ? 'Silver' : place === 3 ? 'Bronze' : '';
export const licenseMark = (profile) =>
  IS_DEMO
    ? 'D'
    : profile.saga.includes('qualify')
      ? '10'
      : profile.saga.length
        ? 'R'
        : 'EX';
export const licenseName = (profile) =>
  IS_DEMO
    ? 'Demo pilot'
    : profile.saga.length === SAGA.length
      ? 'Tour pilot'
      : profile.saga.includes('license')
        ? 'World Tour'
        : profile.saga.includes('qualify')
          ? 'Independent'
          : profile.saga.length
            ? 'Reserve pilot'
            : 'Factory pilot';
export function eventGrid(event) {
  const order = RACE_OPPONENTS.map((r) => r.id);
  order.splice(event.grid - 1, 0, 'player');
  return order;
}
// An alternate unlock from free play or a previous save never wastes a stage.
export function eventReward(event, profile) {
  if (!event.reward || profile.saga.includes(event.id)) return null;
  const available = REWARDS.filter((r) => !profile.claims.includes(r.id));
  return (
    available.find((r) => r.id === event.reward) ??
    available
      .filter((r) => r.kind === 'enhancement' && !r.requirement.trials)
      .sort((a, b) => a.rank - b.rank)[0] ??
    null
  );
}
export function eventBuild(event, build) {
  if (event.tutorial)
    return {
      version: 1,
      enhancements: Object.fromEntries(
        ENHANCEMENTS.map(({ id, gains }) => [id, gains.length - 1]),
      ),
      equipment: [...event.kit],
    };
  if (event.id === 'bastion')
    return {
      ...build,
      enhancements: { ...build.enhancements, toughness: 3 },
      equipment: [...event.kit],
    };
  // Fill only free slots, for this race. The permanent garage stays untouched.
  const equipment = [...build.equipment];
  for (const item of event.suggest ?? []) {
    const slot = equipment.indexOf(null);
    if (slot >= 0 && !equipment.includes(item)) equipment[slot] = item;
  }
  return { ...build, equipment };
}
export function eventPassed(event, data) {
  const player = data.standings?.find((row) => row.id === 'player');
  return !!(
    player?.finished &&
    Number.isInteger(player.position) &&
    player.position >= 1 &&
    player.position <= (event.top ?? 10)
  );
}
