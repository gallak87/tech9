import { createDeviceLayout } from '../../pickups/layout.js';
import { interceptorBoss } from '../../events/interceptor-bosses.js';

const dispatchShieldIds = {
  'dispatch-attack-3': 'crown-shield',
  'dispatch-attack-12': 'cooling-shield',
  'dispatch-core-slam-3': 'dispatch-shield',
};

const clears = (device, exclusions) =>
  exclusions.every(
    ({ start, end }) =>
      device.distance + device.length / 2 < start ||
      device.distance - device.length / 2 > end,
  );

function pairShields(track, attacks, support) {
  const bank = Math.min(13, track.width / 2 - 5);
  const exclusions = (track.jumps ?? []).map(({ takeoff, recovery }) => ({
    start: takeoff,
    end: recovery + 10,
  }));
  if (track.wallRide)
    exclusions.push({ start: track.wallRide.start, end: track.wallRide.end });

  const unused = new Set(support);
  const shields = [];
  for (const attack of attacks) {
    // Side shields keep the quarry's centre line and the core slam open.
    const side = attack.lateral > 0 ? -1 : 1;
    const existing = [...unused].find(
      (shield) =>
        shield.lateral * side - shield.width / 2 >= 6 &&
        attack.distance - shield.distance >= 20 &&
        attack.distance - shield.distance <= 150,
    );
    if (existing) {
      unused.delete(existing);
      continue;
    }
    const retainedId = dispatchShieldIds[attack.id];
    const shield = {
      id: retainedId ?? `${attack.id}-aegis`,
      type: 'aegis',
      lateral: side * bank,
      width: 7,
      length: 9,
      label: retainedId?.replaceAll('-', ' ') ?? 'Approach shielding',
    };
    const approach = [65, 50, 35, 20, 100, 140]
      .map((lead) => ({ ...shield, distance: attack.distance - lead }))
      .find(
        (candidate) =>
          clears(candidate, exclusions) &&
          [...support, ...shields].every(
            (placed) =>
              Math.abs(placed.lateral - candidate.lateral) >=
                (placed.width + candidate.width) / 2 ||
              Math.abs(placed.distance - candidate.distance) >
                (placed.length + candidate.length) / 2,
          ),
      );
    if (!approach) throw new Error(`No shield approach for ${attack.id}`);
    shields.push(approach);
  }
  return shields;
}

// Offensive gates supply attacks independently of the career loadout. At the
// courier's cruise speed, the next attack is around three seconds of driving.
export function createInterceptorDevices(track, options) {
  const support =
    options?.supportDevices?.filter((device) => device.type === 'aegis') ?? [];
  const width = Math.min(18, track.width - 8);
  const lateral = Math.min(8, (track.width - width) / 2 - 1);
  const count = options
    ? Math.max(1, Math.ceil((track.length - 360) / 250))
    : 16;
  const attacks = Array.from({ length: count }, (_, index) => ({
    id: `${options?.prefix ?? 'dispatch'}-attack-${index + 1}`,
    type: index % 4 === 3 ? 'repulsor' : 'arc',
    distance: 180 + index * 250,
    lateral: index % 2 === 0 ? -lateral : lateral,
    width,
    length: 11,
    label: index % 4 === 3 ? 'Close-range pulse' : 'Forward burst',
  })).filter((attack) => clears(attack, options?.attackExclusions ?? []));
  if (!options) {
    const boss = interceptorBoss('goliath'),
      attack = boss.attack;
    // Cross the narrow centre gate after the core opens, then let the ordinary
    // half-second pulse charge finish while the moving stern is still exposed.
    const offset =
      (boss.cruiseKph / 3.6) *
        (attack.telegraph + attack.turn * 2 + attack.hold + 0.8) -
      32;
    attacks.push(
      ...attack.markers.map((marker, index) => ({
        id: `dispatch-core-slam-${index + 1}`,
        type: 'repulsor',
        distance: Math.min(
          marker * track.length + offset,
          track.length - 32 - (boss.cruiseKph / 3.6) * (0.5 + 0.45),
        ),
        lateral: 0,
        width: 6,
        length: 11,
        label: 'Core slam',
      })),
    );
  }
  // Keep authored attack order on Dispatch. Sibling courses use distance order
  // for the shared driver's pickup look-ahead. Pursuits omit induction strips;
  // closing the gap uses the pilot's manual boost and issued Reserve Injector.
  const plan = [
    ...support,
    ...pairShields(track, attacks, support),
    ...attacks,
  ];
  return createDeviceLayout(
    track,
    options ? plan.toSorted((a, b) => a.distance - b.distance) : plan,
  );
}
