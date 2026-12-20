import { Box3, MathUtils } from 'three';
import { LAP, orbitalRoute } from './route.js';

const WIDTH = 52;
export const orbitalPlanet = { radius: 12000, center: [0, -12830, 2720] };
const sectors = [
  ['launch', 'Departure berth', 0, 90],
  ['cradle', 'Vacant cradle', 225, 655],
  ['overlook', 'Ocean overlook', 940, 1160],
  ['dive', 'Horizon dive', 1300, 1550],
  ['catch', 'Low catch', 1820, 2070],
  ['climb', 'Induction climb', 2460, 2810],
  ['transfer', 'Gantry leap', 3200, 3330],
  ['orbital', 'Outer anchorage', 3600, 4580],
  ['wallride', 'Limb wall ride', 4840, 5280],
  ['crown', 'Apogee', 5700, 5890],
  ['keel', 'Keel run', 6120, 6240],
  ['approach', 'Blue approach', 6516, 7510],
  ['return', 'Docking turn', 7740, 8410],
];
export function createLevel2Track() {
  const sample = orbitalRoute();
  const sections = sectors.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    end: sectors[i + 1]?.[2] ?? LAP,
    showcase,
    representative: true,
  }));
  const jumps = [
    ['gantry-leap', 'Gantry leap', 3400, 3600, 4000],
    ['keel-run', 'Keel run', 6300, 6516, 6920],
  ].map(([id, label, takeoff, landingStart, landingEnd]) => ({
    id,
    label,
    takeoff,
    landingStart,
    landingEnd,
    recovery: landingEnd - 140,
    halfWidth: WIDTH / 2,
    targetSpeed: 202,
    launchAlignment: 175,
  }));
  const tows = [
    { id: 'climb', start: 2490, end: 3150, lateral: -11 },
    { id: 'limb', start: 4870, end: 5620, lateral: 11 },
  ];
  const isGap = (distance) => {
    const s = MathUtils.euclideanModulo(distance, LAP);
    return jumps.some((j) => s > j.takeoff && s < j.landingStart);
  };
  const checkpoints = [0, 940, 1820, 2460, 3600, 4880, 5700, 6516, 7880].map(
    (distance, index) => {
      const { position, quaternion } = sample(distance);
      return { index, distance, s: distance, position, quaternion };
    },
  );
  const parked = (distance) => ({ distance, lateral: 0, speed: 0, heading: 0 });
  const scenarios = {
    staging: parked(0),
    inspection: parked(32),
    bank: parked(5280),
    'bank-rest': parked(5280),
    'slope-rest': parked(2730),
    'fast-corner': { ...parked(7760), speed: 205 },
    impact: { ...parked(85), lateral: 23, speed: 145, heading: 0.12 },
    'horizon-dive': { ...parked(1110), speed: 202 },
    'finish-approach': { ...parked(8510), speed: 202, time: 42 },
  };
  for (const { id, showcase } of sections)
    scenarios[id + '-showcase'] = parked(showcase);
  for (const [i, { start, lateral }] of tows.entries())
    scenarios['tow' + (i + 1) + '-approach'] = {
      ...parked(start - 180),
      lateral,
      speed: 186,
    };
  for (const [i, jump] of jumps.entries()) {
    const key = 'jump' + (i + 1) + '-';
    scenarios[key + 'approach'] = {
      ...parked(jump.takeoff - jump.launchAlignment),
      speed: 180,
    };
    scenarios[key + 'straight-setup'] = parked(
      jump.takeoff - jump.launchAlignment,
    );
    scenarios[key + 'landing'] = {
      ...parked(jump.landingStart + 160),
      speed: 202,
    };
    for (const [name, speed, heading = 0] of [
      ['success', 201.6],
      ['boost', 282.6],
      ['short', 84],
      ['lateral', 205, 0.19],
      ['long', 339],
    ])
      scenarios[key + name] = { ...parked(jump.takeoff - 0.5), speed, heading };
  }
  const bounds = new Box3();
  for (let s = 0; s < LAP; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  return {
    id: 'asterion-orbital-1-blockout',
    geometryVersion: 'orbital-launch-day-v2',
    name: 'Asterion Orbital',
    closed: true,
    length: LAP,
    width: WIDTH,
    groundY: -1500,
    sample,
    aiScaleWithPace: true,
    // Give new pilots room in the bends while keeping full launch speeds.
    aiCornerLoad: { easy: 34, medium: 52 },
    pace: {
      cruiseScale: 1.8,
      boostScale: 1.8,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    },
    jumps,
    tows,
    isGap,
    surfaceCoverage: (distance) => (isGap(distance) ? 0 : 1),
    supportedRuns: [
      [0, jumps[0].takeoff],
      [jumps[0].landingStart, jumps[1].takeoff],
      [jumps[1].landingStart, LAP],
    ],
    sections,
    scenarios,
    checkpoints,
    bounds,
    deviceProjection: 'rendered-surface',
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      summary: '8.88 km · Horizon dive · twin orbital flights · 98° wall ride',
      planet: orbitalPlanet,
      featureEntry: 225,
    },
  };
}
