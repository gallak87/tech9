import {
  IS_DEMO,
  DEMO_ENHANCEMENTS,
  DEMO_EQUIPMENT,
  QUAD_CORE_CUPS,
} from './edition.js';

// Earned ranks are explicit session data. Rival sessions may scale their bonuses.
export const ENHANCEMENTS = Object.freeze([
  { id: 'speed', name: 'Top speed', gains: [0, 0.05, 0.1, 0.2], unit: 'km/h' },
  {
    id: 'acceleration',
    name: 'Acceleration',
    gains: [0, 0.04, 0.08, 0.12],
    unit: 'm/s²',
  },
  {
    id: 'handling',
    name: 'Handling',
    gains: [0, 0.02, 0.04, 0.06],
    unit: '/10',
  },
  { id: 'braking', name: 'Braking', gains: [0, 0.03, 0.06, 0.1], unit: '/10' },
  {
    id: 'boost',
    name: 'Boost duration',
    gains: [0, 0.05, 0.12, 0.2],
    unit: 's',
  },
  { id: 'toughness', name: 'Toughness', gains: [0, 0.05, 0.1, 0.2], unit: '%' },
]);
export const RARITIES = Object.freeze([
  'Stock',
  'Uncommon',
  'Rare',
  'Epic',
  'Exotic',
]);
export const EQUIPMENT = Object.freeze([
  {
    id: 'jump',
    name: 'Jump Drive',
    shortName: 'Jump',
    rarity: 2,
    cooldown: 12,
    duration: 0,
    symbol: 'jump',
    description:
      'Launch above the road. Steer in flight, clear hazards, or rescue a falling line.',
    detail: 'Manual launch · Airborne steering · Recovery grace',
  },
  {
    id: 'injector',
    name: 'Reserve Injector',
    shortName: 'Injector',
    rarity: 1,
    cooldown: 14,
    duration: 0,
    symbol: 'boost',
    description:
      'Inject 45 reserve immediately. Keep the boost burning through the next straight.',
    detail: '+45 boost reserve · Usable in flight',
  },
  {
    id: 'slipstream',
    name: 'Slipstream Drive',
    shortName: 'Slipstream',
    rarity: 2,
    cooldown: 18,
    duration: 4,
    symbol: 'slipstream',
    description:
      'Catch a rival ahead and ride a four-second surge. Close the gap, then choose your pass.',
    detail: 'Requires a rival ahead · 4 s surge',
  },
  {
    id: 'deflector',
    name: 'Deflector',
    rarity: 2,
    cooldown: 16,
    duration: 2.5,
    symbol: 'shield',
    description:
      'Raise a short protective field on demand. Time it to absorb an incoming weapon.',
    detail: '2.5 s shield · One blocked weapon',
  },
  {
    id: 'thrusters',
    name: 'Lateral Thrusters',
    shortName: 'Thrusters',
    rarity: 3,
    cooldown: 8,
    charges: 2,
    duration: 0.22,
    symbol: 'thrusters',
    description:
      'Steer and tap to burst sideways on the road or in flight. Tap without steering to counter a slide.',
    detail: '2 charges · Steer to burst sideways · Neutral counters drift',
  },
  {
    id: 'lance',
    name: 'Lance',
    rarity: 3,
    cooldown: 26,
    duration: 0,
    symbol: 'lance',
    description:
      'Fire a heavy, straight-ahead energy lance. Aim with your ship; a clean hit breaks their pace.',
    detail: 'Heavy aimed shot · Long recharge',
  },
]);
export const STANDARD_EQUIPMENT_SLOTS = 2;
export const MAX_EQUIPMENT_SLOTS = 4;
export const equipmentById = (id) => EQUIPMENT.find((item) => item.id === id);
export function equipmentLabel(id) {
  const item = equipmentById(id);
  return item.shortName ?? item.name;
}
const ranks = ['I', 'II', 'III'];
const pointMilestones = {
  speed: [null, 6, 40],
  acceleration: [8, 30, 60],
  handling: [20, 45, 80],
  braking: [25, 50, 100],
  boost: [8, null, null],
  toughness: [20, 70, 120],
};
const shipRewards = [
  ['bastion', 'Bastion', 'Trial by fire'],
  ['needle', 'Needle', 'Needle contract'],
  ['kestrel', 'Kestrel', 'Kestrel contract'],
];
const gearMilestones = {
  jump: { points: 8, freePlay: true },
  injector: { points: 25, freePlay: true, event: 'Above the canopy' },
  slipstream: { points: 35, freePlay: true, event: 'Catch the pack' },
  deflector: { cup: 'founders', event: 'Into the storm' },
  thrusters: { cup: 'frontier' },
  lance: { cup: 'apex' },
};
export const ALL_REWARDS = Object.freeze([
  ...ENHANCEMENTS.flatMap((stat) =>
    ranks.map((rank, i) => ({
      id: `${stat.id}-${i + 1}`,
      kind: 'enhancement',
      stat: stat.id,
      rank: i + 1,
      rarity: i + 1,
      name: `${stat.name} ${rank}`,
      description: `${Math.round(stat.gains[i + 1] * 100)}% total ${stat.id === 'toughness' ? 'weapon and world-hazard mitigation' : 'improvement'}`,
      requirement:
        stat.id === 'speed' && i === 0
          ? { finishes: 1 }
          : stat.id === 'boost' && i > 0
            ? { trials: i, after: `boost-${i}` }
            : { points: pointMilestones[stat.id][i] },
    })),
  ),
  ...shipRewards.map(([ship, name, event]) => ({
    id: `ship-${ship}`,
    kind: 'ship',
    ship,
    name,
    rarity: 3,
    description: 'New chassis unlocked',
    requirement: { eventId: ship, event },
  })),
  ...EQUIPMENT.map((item) => ({
    ...item,
    id: `equipment-${item.id}`,
    equipment: item.id,
    kind: 'equipment',
    requirement: gearMilestones[item.id],
  })),
  {
    id: 'exotic-slot',
    name: 'Quad Core',
    kind: 'exotic',
    rarity: 4,
    description:
      'Equip four items instead of two on one ship. Refit to another ship anytime.',
    requirement: { cups: QUAD_CORE_CUPS.length },
  },
]);
export const REWARDS = IS_DEMO ? Object.freeze([]) : ALL_REWARDS;
export const AVAILABLE_EQUIPMENT = IS_DEMO
  ? Object.freeze(EQUIPMENT.filter((item) => DEMO_EQUIPMENT.includes(item.id)))
  : EQUIPMENT;
export function requirementText(requirement) {
  if (requirement.eventId) return `Campaign · ${requirement.event}`;
  if (requirement.event)
    return `Campaign · ${requirement.event} or ${requirementText({ ...requirement, event: null })}`;
  if (requirement.freePlay)
    return `Earn ${requirement.points} progress outside campaign heats`;
  if (requirement.finishes)
    return requirement.finishes === 1
      ? 'Finish your first race'
      : `Complete ${requirement.finishes} races`;
  if (requirement.points)
    return `Earn ${requirement.points} race progress · Every finish counts`;
  if (requirement.trials)
    return `Set clean Time Trial records on ${requirement.trials} different map${requirement.trials === 1 ? '' : 's'}${requirement.after ? ` · Requires Boost duration ${ranks[Number(requirement.after.split('-')[1]) - 1]}` : ''}`;
  if (requirement.cup)
    return `Win ${requirement.cup[0].toUpperCase() + requirement.cup.slice(1)} Cup`;
  return 'Win Founders, Frontier, Horizon and Apex';
}
export function enhancementRanks(profile) {
  if (IS_DEMO) return { ...DEMO_ENHANCEMENTS };
  const claims = new Set(profile?.claims);
  return Object.fromEntries(
    ENHANCEMENTS.map(({ id }) => [
      id,
      [3, 2, 1].find((rank) => claims.has(`${id}-${rank}`)) ?? 0,
    ]),
  );
}
export function enhancementGain(ranks, id) {
  const stat = ENHANCEMENTS.find((entry) => entry.id === id);
  return stat?.gains[ranks?.[id]] ?? 0;
}
export function upgradedHandling(base, ranks, bonusScale = 1) {
  if (!ranks || !Object.values(ranks).some(Boolean) || bonusScale === 0)
    return base;
  const multiplier = (id) => 1 + enhancementGain(ranks, id) * bonusScale;
  return {
    ...base,
    cruiseSpeed: base.cruiseSpeed * multiplier('speed'),
    boostSpeed: base.boostSpeed * multiplier('speed'),
    thrust: base.thrust * multiplier('acceleration'),
    boostThrust: base.boostThrust * multiplier('acceleration'),
    turn: base.turn * multiplier('handling'),
    response: base.response * multiplier('handling'),
    braking: base.braking * multiplier('braking'),
    boostDrain: base.boostDrain / multiplier('boost'),
  };
}
export const toughness = (state) =>
  enhancementGain(state?.enhancements, 'toughness') *
  (state?.enhancementScale ?? 1);
