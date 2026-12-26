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
export const OPENING = IS_DEMO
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
        chapter: 'Cups',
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
          'A new Kestrel just arrived at Asterion Dockyard. The factory crew wants you to take it out for a one-lap systems check. Finish the lap and they’ll give you a Shrike of your own.',
        prize: 'Reserve entry · Shrike',
        result:
          'The Kestrel passed its systems check. Your Shrike is ready for your first race at Costa Aurea.',
      },
      {
        id: 'debut',
        chapter: 'Reserve',
        name: 'First Heat',
        track: 'costa',
        grid: 6,
        pickupPreset: 'noncombat',
        reward: 'speed-1',
        story:
          'There’s one place left on the grid this season. Start your qualifying run between the harbour bridges of Costa Aurea.',
        result:
          'First heat logged. A faster Shrike is ready for the climb at Vesper.',
      },
      {
        id: 'canopy',
        chapter: 'Reserve',
        name: 'Above the canopy',
        track: 'vesper-forest',
        grid: 8,
        reward: 'equipment-injector',
        story:
          'Follow the clear resin up the trunk and carry speed across the crown lake. The yard is offering a reserve upgrade for the long straights ahead.',
        result:
          'The Reserve Injector is ready. Spend some boost first, then refill on the move.',
      },
      {
        id: 'pursuit',
        chapter: 'Reserve',
        name: 'Catch the pack',
        track: 'jackpot',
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
        grid: 7,
        top: 5,
        reward: 'acceleration-1',
        suggest: ['slipstream', 'deflector'],
        story:
          'Surf the comet’s blue jets to boost without using reserve. Line up both leaps early. A top-five finish secures a permanent place on the grid.',
        result:
          'You’ve earned your independent license and a place on the grid for the season.',
      },
      {
        id: 'bastion',
        chapter: 'Independent',
        name: 'Trial by fire',
        track: 'cindercoil',
        ship: 'bastion',
        grid: 8,
        top: 5,
        reward: 'ship-bastion',
        kit: ['deflector', 'jump'],
        story:
          'The factory crew wants you to test the Bastion at Cindercoil. Use the Jump Drive to clear the lava spills. Finish in the top five and the ship is yours.',
        result:
          'Bastion is yours. Three World Tour invitations have arrived. Complete any two to qualify for factory contracts.',
      },
    ];
export const INVITATIONS = IS_DEMO
  ? []
  : [
      {
        id: 'flight',
        name: 'Flight',
        events: [
          {
            id: 'shatterline',
            chapter: 'Flight',
            name: 'Shatterline',
            track: 'shatterline',
            sprint: true,
            grid: 7,
            story:
              'Race down the ruins of a planetary launch array. Line up early for the three long flights and save boost for the broken decks.',
            result:
              'Launch array cleared. Head to Summit Station for the ski jumps of Alpine Rush.',
          },
          {
            id: 'alpine',
            chapter: 'Flight',
            name: 'Alpine Rush',
            track: 'alpine',
            sprint: true,
            grid: 8,
            story:
              'Drop from Summit Station to the Winter Arena. Hold the airbrake over each ski jump and release on green to boost on landing.',
          },
        ],
      },
      {
        id: 'precision',
        name: 'Precision',
        events: [
          {
            id: 'zephyr',
            chapter: 'Precision',
            name: 'Zephyr Basilica',
            track: 'zephyr',
            grid: 7,
            story:
              'Climb the nave wall and turn left upside down. At the second leap, aim between the bronze vanes or take the dry arch on the left. Cruise clears both gaps.',
            result:
              'The cathedral gates are behind you. Three temple bells mark the turns at Momiji Pass.',
          },
          {
            id: 'momiji',
            chapter: 'Precision',
            name: 'Momiji Pass',
            track: 'momiji',
            grid: 8,
            story:
              'Take the temple bells at speed. Hold the airbrake in gold to hook a bell and release at the mint markers to sling out of the turn.',
          },
        ],
      },
      {
        id: 'pursuit',
        name: 'Pursuit',
        events: [
          {
            id: 'narrows',
            chapter: 'Pursuit',
            name: 'Neon Narrows',
            track: 'narrows',
            grid: 10,
            story:
              'Hunt down the pack on the twin expressways. Tap the airbrake on a magnetic panel to switch decks and catch the gold wake of the Kowloon Express.',
            result: 'Next stop, the freight line through Tornado Alley.',
          },
          {
            id: 'tornado',
            chapter: 'Pursuit',
            name: 'Tornado Alley',
            track: 'tornado',
            grid: 10,
            story:
              'Follow the freight line into the storm. Read the windsocks, steer into the gusts and straighten up before the amber launch marks.',
          },
        ],
      },
    ];
export const CONTRACTS = IS_DEMO
  ? []
  : [
      {
        id: 'needle',
        chapter: 'Factory contracts',
        name: 'Needle contract',
        track: 'nightweir',
        sprint: true,
        ship: 'needle',
        grid: 8,
        top: 5,
        reward: 'ship-needle',
        kit: ['slipstream', 'injector'],
        story:
          'Nightweir is coming back online. Take the factory Needle from the reservoir to the harbour, using the long spillway runs to slipstream past the pack.',
        result: 'Contract signed. Needle is in your fleet.',
      },
      {
        id: 'kestrel',
        chapter: 'Factory contracts',
        name: 'Kestrel contract',
        track: 'saffron',
        ship: 'kestrel',
        grid: 8,
        top: 5,
        reward: 'ship-kestrel',
        kit: ['jump', 'deflector'],
        story:
          'The crew at Asterion wants you back in the Kestrel. Follow the tracks your rivals cut through the sand before the wind fills them in.',
        result: 'Contract signed. This time you keep the Kestrel.',
      },
    ];
export const SAGA = [
  ...OPENING,
  ...INVITATIONS.flatMap((branch) => branch.events),
  ...CONTRACTS,
];
export const invitationFor = (event) =>
  INVITATIONS.find((branch) => branch.events.includes(event));
export const tourOpen = (profile) =>
  !IS_DEMO && profile.saga.includes('bastion');
export const invitationComplete = (branch, profile) =>
  branch.events.every((event) => profile.saga.includes(event.id));
export const qualifiedCount = (profile) =>
  INVITATIONS.filter((branch) => invitationComplete(branch, profile)).length;
export const REQUIRED_INVITATIONS = 2;
export const contractsOpen = (profile) =>
  qualifiedCount(profile) >= REQUIRED_INVITATIONS;
export const apexOpen = (profile) =>
  !IS_DEMO && CONTRACTS.every((event) => profile.saga.includes(event.id));
export const worldChampion = (profile) =>
  apexOpen(profile) && profile.cups.includes('apex');
export const pendingChampionship = (profile) =>
  worldChampion(profile) && profile.championship?.acknowledged === false
    ? profile.championship
    : null;
export const nextInvitationEvent = (branch, profile) =>
  branch.events.find((event) => !profile.saga.includes(event.id));

// The opening has one next race. Beyond Cindercoil the pilot picks a branch.
export function nextEvent(profile, savedCup) {
  if (!IS_DEMO)
    return OPENING.find((event) => !profile.saga.includes(event.id)) ?? null;
  // The exhibition is optional. The cup always ends the demo campaign.
  if (savedCup && savedCup.results.length < DEMO_CUP_TRACKS.length)
    return SAGA[1];
  if (profile.saga.includes('demo-cup')) return null;
  return profile.saga.includes('delivery') ? SAGA[1] : SAGA[0];
}
export function eventAvailable(event, profile) {
  if (!SAGA.includes(event)) return false;
  if (IS_DEMO || profile.saga.includes(event.id)) return true;
  if (!tourOpen(profile)) return event === nextEvent(profile);
  if (CONTRACTS.includes(event)) return contractsOpen(profile);
  const branch = invitationFor(event);
  return !!(
    branch &&
    profile.invitations.includes(branch.id) &&
    event === nextInvitationEvent(branch, profile)
  );
}
export const heatLength = (event) => (event.sprint ? '1 descent' : '1 lap');
export const eventObjective = (event) =>
  event.objective ??
  (event.top ? `Finish in the top ${event.top}` : 'Finish in any position');
export const medal = (place) =>
  place === 1 ? 'Gold' : place === 2 ? 'Silver' : place === 3 ? 'Bronze' : '';
export function licenseTier(profile) {
  if (IS_DEMO) return 'demo';
  if (worldChampion(profile)) return 'champion';
  if (tourOpen(profile)) return 'tour';
  if (profile.saga.includes('qualify')) return 'independent';
  return profile.saga.length ? 'reserve' : 'factory';
}
// Grades follow the pilot's license tier, independently of race position.
const licenseMarks = {
  demo: 'D',
  factory: 'D',
  reserve: 'C',
  independent: 'B',
  tour: 'A',
  champion: 'S',
};
export const licenseMark = (profile) => licenseMarks[licenseTier(profile)];
export function licenseName(profile) {
  if (IS_DEMO) return 'Demo pilot';
  if (worldChampion(profile)) return 'World Champion';
  if (tourOpen(profile)) return 'World Tour';
  if (profile.saga.includes('qualify')) return 'Independent';
  return profile.saga.length ? 'Reserve pilot' : 'Factory pilot';
}
export function eventGrid(event) {
  const order = RACE_OPPONENTS.map((r) => r.id);
  order.splice(event.grid - 1, 0, 'player');
  return order;
}
// An alternate unlock from free play or a previous save never wastes a stage.
export function eventReward(event, profile) {
  if (profile.saga.includes(event.id)) return null;
  // Only the first completed invitation guarantees Handling I.
  const branch = invitationFor(event);
  if (branch && event === branch.events.at(-1) && qualifiedCount(profile) === 0)
    return (
      REWARDS.find(
        (r) => r.id === 'handling-1' && !profile.claims.includes(r.id),
      ) ?? null
    );
  if (!event.reward) return null;
  const available = REWARDS.filter((r) => !profile.claims.includes(r.id));
  return (
    available.find((r) => r.id === event.reward) ??
    available
      .filter((r) => r.kind === 'enhancement' && !r.requirement.trials)
      .sort((a, b) => a.rank - b.rank)[0] ??
    null
  );
}
export function eventBuild(event, build, profile) {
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
  if (event.kit) return { ...build, equipment: [...event.kit] };
  // A replay keeps the latest playable trial's suggestions, even after the
  // factory Bastion takes over. Fitted gear always keeps its original slot.
  const trial =
    profile?.saga.includes(event.id) && OPENING.includes(event)
      ? OPENING.findLast(
          (step) => step.suggest && eventAvailable(step, profile),
        )
      : event;
  const equipment = [...build.equipment];
  for (const item of trial?.suggest ?? []) {
    const slot = equipment.indexOf(null);
    if (slot >= 0 && !equipment.includes(item)) equipment[slot] = item;
  }
  return { ...build, equipment };
}
export const meetsObjective = (event, position) =>
  Number.isInteger(position) && position >= 1 && position <= (event.top ?? 10);

export function eventPassed(event, data) {
  const player = data.standings?.find((row) => row.id === 'player');
  return !!player?.finished && meetsObjective(event, player.position);
}
