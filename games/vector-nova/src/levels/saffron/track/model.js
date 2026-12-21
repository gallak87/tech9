import { Box3 } from 'three';
import { grazerTrigger } from '../grazer.js';
import { LAP, NECK, ATLAS, SPINE, SACRUM, saffronRoute } from './route.js';

const WIDTH = 52;
const sectors = [
  ['anchorage', 'Survey Reach', 0, 340],
  ['ribshadow', 'The Excavation', 1580, 2090],
  ['marrow', 'Open Maw', 2670, 3060],
  ['vertebrae', 'Broken Neck', 3580, 3770],
  ['second-spine', 'The Spine', 4760, 5000],
  ['saddle', 'Dust Bowl', 6300, 6490],
  ['vista', 'Leviathan Vista', 6700, 7330],
  ['windward', 'Windward Climb', 7970, 8530],
  ['sandfall', 'Sandfall', 8950, 9590],
  ['return', 'The Last Rib', 10490, 10780],
];

export function createSaffronTrack() {
  const { sample, sampleSurface, wrap, supported } = saffronRoute(WIDTH);
  const sections = sectors.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    showcase,
    end: sectors[i + 1]?.[2] ?? LAP,
    representative: true,
    banked: id !== 'vertebrae',
    tunnel: id === 'marrow',
  }));
  const jumps = [
    {
      id: 'first-vertebra',
      name: 'Broken Neck',
      takeoff: NECK,
      landingStart: ATLAS,
      landingEnd: 4620,
      recovery: 4500,
      targetSpeed: 196,
      launchAlignment: 216,
    },
    {
      id: 'second-vertebra',
      name: 'Spine Skip',
      takeoff: SPINE,
      landingStart: SACRUM,
      landingEnd: 6160,
      recovery: 6100,
      targetSpeed: 190,
      launchAlignment: 254,
    },
  ].map((jump) => {
    const a = sample(jump.takeoff).position,
      b = sample(jump.landingStart).position;
    return {
      ...jump,
      halfWidth: WIDTH / 2,
      pitch: 0,
      takeoffY: a.y,
      landingY: b.y,
      gap: Math.hypot(b.x - a.x, b.z - a.z),
      landingLength: jump.landingEnd - jump.landingStart,
      recoveryDelay: 1.5,
    };
  });
  const landmarks = {
    station: 0,
    vistaStart: 6700,
    vistaEnd: 8950,
    skullStart: 2700,
    skullCenter: 3120,
    skullEnd: 3650,
    firstSpine: NECK,
    secondSpine: SPINE,
    sandfall: 9550,
  };
  const at = (distance, speed = 0, lateral = 0, heading = 0) => ({
    distance,
    speed,
    lateral,
    heading,
  });
  const ridge = grazerTrigger({ landmarks });
  const scenarios = {
    staging: at(0),
    inspection: at(35),
    'bank-rest': at(3110),
    'slope-rest': at(2870),
    'hardest-turn': at(10450),
    'fast-corner': at(10450, 196),
    'ridge-ascent': at(1410, 196),
    'windward-climb': at(7750, 196),
    'sandfall-dive': at(8840, 196),
    impact: at(85, 169, 21, 0.14),
    // This short launch bounces twice on the slope before timed recovery.
    'jump2-tumble': at(SPINE - 0.8, 12),
    'jump-playtest': at(5320),
    'skull-descent': at(2450, 186),
    'skull-interior': at(3120),
    'sand-glass': at(700, 155, -9),
    'sand-deep': at(700, 155, 9),
    'drift-approach': at(385, 180),
    'sheltered-cuts': at(10420, 185),
    'vista-approach': at(ridge - 180, 196),
    'burrower-ridge': at(ridge + 157),
    'burrower-breach': at(ridge + 764),
    'burrower-dive': at(ridge + 1137),
    sandfalls: at(9500),
  };
  for (const section of sections)
    scenarios[section.id + '-showcase'] = at(section.showcase);
  jumps.forEach(({ takeoff, landingStart, launchAlignment }, i) => {
    const key = 'jump' + (i + 1) + '-';
    scenarios[key + 'approach'] = at(takeoff - launchAlignment, 177);
    scenarios[key + 'success'] = at(takeoff - 0.8, 196);
    scenarios[key + 'cruise70'] = at(takeoff - 0.8, 137.2);
    scenarios[key + 'boost70'] = at(takeoff - 0.8, 175.84);
    scenarios[key + 'long'] = at(takeoff - 0.8, 251.2);
    scenarios[key + 'short'] = at(takeoff - 0.8, 52);
    scenarios[key + 'lateral'] = at(takeoff - 0.8, 188, 0, 0.24);
    scenarios[key + 'landing'] = at(landingStart + 180, 196);
    for (const side of [-1, 1])
      scenarios[key + 'edge-' + (side < 0 ? 'right' : 'left')] = at(
        takeoff - 0.8,
        251.2,
        side * 22,
      );
  });
  const checkpoints = [
    0,
    1080,
    2270,
    3080,
    ATLAS,
    5020,
    SACRUM,
    6950,
    8400,
    9440,
    10500,
    11200,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { index, distance, s: distance, position, quaternion };
  });
  const bounds = new Box3();
  for (let s = 0; s < LAP; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  return {
    id: 'saffron-leviathan',
    name: 'Saffron Leviathan',
    pace: Object.freeze({
      cruiseScale: 1.75,
      boostScale: 1.6,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    }),
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 34, medium: 52 },
    geometryVersion: 'saffron-excavation-v2',
    // Both edges are fully swept. Partial generated walls expose snag points.
    boundaryIntervals: [],
    deviceProjection: 'rendered-surface',
    length: LAP,
    width: WIDTH,
    groundY: -485,
    closed: true,
    sample,
    sampleSurface,
    jumps,
    sections,
    checkpoints,
    scenarios,
    bounds,
    landmarks,
    isGap: (s) => !supported(wrap(s)),
    surfaceCoverage: (s) => +supported(wrap(s)),
    supportedRuns: [
      [0, NECK],
      [ATLAS, SPINE],
      [SACRUM, LAP],
    ],
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'Dive through the jaw, jump the broken spine and climb inverted above the dune sea.',
    },
  };
}
