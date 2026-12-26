import { Box3 } from 'three';
import { CINDERCOIL_RULES } from '../mechanics.js';
import { calderaRoute, LAP, LIP, RECEIVER } from './route.js';

const WIDTH = CINDERCOIL_RULES.halfDeck * 2;
const sectors = [
  ['ashgate', 'Ashgate', 0, 190],
  ['ember', 'First Breath', 635, 770],
  ['teeth', 'The Drawdown', 1250, 1840],
  ['curtain', 'Curtain Reach', 2850, 3240],
  ['coil', 'Furnace Coil', 3950, 4470],
  ['vent', 'Rupture', 5300, 5420],
  ['crown', 'Blackglass Crown', 6310, 6940],
  ['return', 'Last Breath', 7250, 7480],
];

export function createCindercoilTrack() {
  const { sample, sampleSurface, wrap } = calderaRoute(WIDTH);
  const sections = sectors.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    end: sectors[i + 1]?.[2] ?? LAP,
    showcase,
    representative: true,
  }));
  const jump = {
    id: 'vent-launch',
    name: 'Rupture',
    takeoff: LIP,
    landingStart: RECEIVER,
    landingEnd: 6180,
    recovery: 6210,
    halfWidth: WIDTH / 2,
    targetSpeed: 197,
    launchAlignment: 220,
    recoveryDelay: 1.5,
  };
  const isGap = (distance) => {
    const s = wrap(distance);
    return s > LIP && s < RECEIVER;
  };
  const at = (distance, speed = 0, lateral = 0, heading = 0) => ({
    distance,
    lateral,
    speed,
    heading,
  });
  const scenarios = {
    staging: at(0),
    inspection: at(28),
    'bank-rest': at(2160),
    'slope-rest': at(4580),
    'fast-corner': at(1530, 159),
    impact: at(95, 155, 18, 0.12),
    'vent-approach': at(5310, 159),
    'vent-landing': at(6030, 159),
    'coil-inverted': at(4625),
    'jump1-approach': at(5330, 159),
    'jump1-success': at(LIP - 0.5, 159),
    'jump1-boost': at(LIP - 0.5, 226.5),
    'jump1-short': at(LIP - 0.5, 72),
    'jump1-lateral': at(LIP - 0.5, 159, 0, 0.21),
    'jump1-long': at(LIP - 0.5, 335),
    'jump1-landing': at(5960, 159),
    'finish-approach': at(8280, 159),
  };
  for (const section of sections)
    scenarios[`${section.id}-showcase`] = at(section.showcase);
  const checkpoints = [
    0,
    635,
    1250,
    2100,
    2850,
    3650,
    3950,
    4625,
    5300,
    RECEIVER,
    6310,
    7250,
    7920,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { index, s: distance, distance, position, quaternion };
  });
  const bounds = new Box3();
  for (let s = 0; s < LAP; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  // Positive lateral is driver's left. Both surges cover the short line.
  const surgeZones = [
    { id: 'ember-surge', start: 885, end: 1025, side: -1, phaseOffset: 8 },
    {
      id: 'curtain-spill',
      kind: 'spill',
      halfWidth: 8.8,
      start: 3375,
      end: 3525,
      side: -1,
      phaseOffset: 0,
    },
    // The third cycle warns at 36.4 s, as a fast Bastion crests the rim.
    { id: 'return-surge', start: 7670, end: 7810, side: 1, phaseOffset: 2.6 },
  ];
  return {
    id: 'cindercoil-drawdown-3',
    geometryVersion: 'cindercoil-drawdown-v3',
    name: 'Cindercoil',
    length: LAP,
    width: WIDTH,
    closed: true,
    groundY: -430,
    sample,
    sampleSurface,
    deviceProjection: 'rendered-surface',
    deviceLiftAxis: (s) => sample(s).up,
    aiScaleWithPace: true,
    // Cross the fast diagonal at the neck rather than tracking its edge.
    aiLaneSpeedLimit: 14,
    aiCornerLoad: { easy: 58, medium: 80 },
    pace: {
      cruiseScale: 1.5,
      boostScale: 1.5,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    },
    sections,
    scenarios,
    checkpoints,
    bounds,
    jumps: [jump],
    isGap,
    supportedRuns: [
      [0, LIP],
      [RECEIVER, LAP],
    ],
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    surgeZones,
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    featureZones: sections.map(({ id, start, end, showcase }) => ({
      id,
      start,
      end,
      peak: showcase,
      type: id,
    })),
    structuralZones: [{ id: 'coil', start: 3950, end: 5300 }],
    inversions: [{ id: 'coil', start: 3950, end: 5300 }],
    supportFootprints: [],
    landmarks: {
      basin: { center: [-125, -390, 1396], radius: 292, lakeY: -390 },
      coil: {
        center: [-811, -180, 111],
        radius: 461,
        towerRadius: 125,
        baseY: -430,
        topY: 92,
        start: 3950,
        end: 5300,
      },
      rupture: { position: [-260, -390, 135], direction: [0, 0, 1] },
      launch: {
        takeoff: sample(LIP).position.toArray(),
        landing: sample(RECEIVER).position.toArray(),
      },
    },
    review: {
      kind: 'bare-track',
      phase: 'production',
      summary: '8.50 km · Caldera drawdown · 360° Furnace Coil · Vent flight',
      featureEntry: 1250,
    },
  };
}
