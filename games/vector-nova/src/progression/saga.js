import { ENHANCEMENTS } from './catalog.js';
import { IS_DEMO } from './edition.js';

// Stable story beats. The championship schedule belongs to race/cup.js.
export const SAGA = [
  {
    id: 'delivery',
    chapter: 'Prologue',
    name: 'Special delivery',
    track: 'orbital',
    ship: 'kestrel',
    solo: true,
    story:
      'You fly acceptance tests at Asterion Dockyard. A factory Kestrel is due on the next transport. Take it through the rings before handover.',
    objective: 'Complete the solo lap',
    prize: 'Reserve entry · Shrike',
    result:
      'Kestrel delivered. A reserve entry has opened on the grid. The yard can spare one stock Shrike.',
  },
  {
    id: 'debut',
    chapter: 'Reserve',
    name: 'The tenth seat',
    track: 'orbital',
    ship: 'shrike',
    reward: 'speed-1',
    story:
      'Nine pilots have season contracts. You have three heats to secure the last seat. Start on the same dockyard circuit you just flew.',
    result:
      'First heat logged. Your next start is under the lantern trees of Vesper.',
  },
  {
    id: 'canopy',
    chapter: 'Reserve',
    name: 'Above the canopy',
    track: 'vesper-forest',
    ship: 'shrike',
    reward: 'acceleration-1',
    story:
      'The Shrike is faster now. Carry speed over the two canopy jumps and save a little boost for the climb home.',
    result: 'Two heats down. The last reserve race takes you to the Riviera.',
  },
  {
    id: 'coast',
    chapter: 'Reserve',
    name: 'Last call',
    track: 'costa',
    ship: 'shrike',
    reward: 'equipment-jump',
    story:
      'The harbour bridges are lifting. Cross the line at Costa Aurea to secure entry 10 and collect your first flight kit.',
    result:
      'Entry 10 confirmed. Your final flight check takes place over open water.',
  },
  {
    id: 'flight',
    chapter: 'Independent',
    name: 'Flight check',
    track: 'nacre',
    ship: 'shrike',
    solo: true,
    reward: 'boost-1',
    story:
      'Two gaps above a storm ocean. A Jump Drive is fitted in slot one for this test. Use it before the drop if you need extra lift.',
    objective: 'Complete the solo lap',
    result:
      'Flight check complete. Your first championship entry is confirmed.',
  },
  {
    id: 'license',
    chapter: 'Independent',
    name: 'First colours',
    cup: 'founders',
    reward: 'handling-1',
    story:
      'Your name is on the official grid. Start at the back and earn a better grid position for the next round. Every finish counts.',
    objective: 'Score in every round',
    result:
      'Your first championship is on the books. A manufacturer has offered a test in the Bastion.',
  },
  {
    id: 'bastion',
    chapter: 'World Tour',
    name: 'Trial by fire',
    track: 'cindercoil',
    ship: 'bastion',
    reward: 'ship-bastion',
    top: 5,
    story:
      'A factory Bastion is waiting at Cindercoil. Its reinforced chassis and Deflector are yours for one lap. Bring it home in the top five to keep the ship.',
    objective: 'Finish in the top five',
    result:
      'Factory evaluation passed. Bastion is yours to race. The rest of the tour is open in Championships.',
  },
];
export const nextEvent = (profile) =>
  IS_DEMO ? null : (SAGA[profile.saga?.length ?? 0] ?? null);

export function eventBuild(event, build) {
  if (event.id === 'delivery')
    return {
      version: 1,
      enhancements: Object.fromEntries(
        ENHANCEMENTS.map(({ id, gains }) => [id, gains.length - 1]),
      ),
      equipment: ['injector', 'jump'],
    };
  if (event.id === 'flight') return { ...build, equipment: ['jump', null] };
  if (event.id === 'bastion')
    return {
      ...build,
      enhancements: { ...build.enhancements, toughness: 3 },
      equipment: ['deflector', null],
    };
  return build;
}

export function eventPassed(event, data) {
  if (!data?.playerValid) return false;
  if (event.solo) return true;
  const row = data.standings?.find((r) => r.id === 'player');
  return !!(
    row?.valid &&
    row.finished &&
    row.position >= 1 &&
    row.position <= (event.top ?? 10)
  );
}
