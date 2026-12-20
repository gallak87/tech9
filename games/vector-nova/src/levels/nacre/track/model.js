import { Box3 } from 'three';
import { NACRE_ENCOUNTERS } from '../encounters.js';
import {
  CALDERA_DECK,
  CALDERA_LIP,
  LAP,
  STORM_DECK,
  STORM_LIP,
  nacreRoute,
} from './route.js';

const WIDTH = 48;
const sectors = [
  ['grid', 'Breaker Sound', 0, 330],
  ['breaker', 'The Gathering', 1000, 1510],
  ['storm', 'Storm Leap', 1850, NACRE_ENCOUNTERS.breach],
  ['breach', 'The Divided Sea', 2940, 3210],
  ['trench', 'Fan Gardens', 3800, 4290],
  ['encounter', 'The Encounter', 4860, NACRE_ENCOUNTERS.return],
  ['ascent', 'Whitewater Ascent', 5400, 5920],
  ['abyss', 'Caldera Flight', 6460, 6580],
  ['return', 'Undertow', 7580, 8070],
];

export function createLevel3Track() {
  const { sample, sampleSurface, wrap, supported, surfaceCrossings } =
    nacreRoute(WIDTH);
  const sections = sectors.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    end: sectors[i + 1]?.[2] ?? LAP,
    showcase,
    representative: true,
    banked: !['storm', 'encounter', 'abyss'].includes(id),
    tunnel: false,
  }));
  const jumps = [
    {
      id: 'storm-leap',
      name: 'Storm Leap',
      takeoff: STORM_LIP,
      landingStart: STORM_DECK,
      landingEnd: 2900,
      recovery: 2790,
      targetSpeed: 178,
      launchAlignment: 245,
    },
    {
      id: 'abyss-crossing',
      name: 'Caldera Flight',
      takeoff: CALDERA_LIP,
      landingStart: CALDERA_DECK,
      landingEnd: 7540,
      recovery: 7430,
      targetSpeed: 186,
      launchAlignment: 205,
    },
  ].map((jump) => {
    const lip = sample(jump.takeoff).position;
    const receiver = sample(jump.landingStart).position;
    return {
      ...jump,
      // Horizontal opening. Station differences include the vertical drop.
      gap: Math.hypot(receiver.x - lip.x, receiver.z - lip.z),
      landingLength: jump.landingEnd - jump.landingStart,
      takeoffY: lip.y,
      landingY: receiver.y,
      pitch: 0,
      halfWidth: WIDTH / 2,
      recoveryDelay: 1.5,
    };
  });
  const at = (distance, speed = 0, lateral = 0, heading = 0) => ({
    distance,
    lateral,
    speed,
    heading,
  });
  const scenarios = {
    staging: at(0),
    inspection: at(32),
    bank: at(3210),
    'bank-rest': at(3290),
    'hardest-turn': at(8371),
    'slope-rest': at(5980),
    'surface-entry': at(surfaceCrossings[0] - 35),
    'surface-entry-fast': at(surfaceCrossings[0] - 60, 179.2),
    'surface-exit': at(surfaceCrossings[1] - 35),
    'fast-corner': at(8371, 164),
    impact: at(85, 135, 20, 0.13),
    'causeway-choice': at(385, 154),
    'breach-approach': at(1040, 179.2),
    'return-swim': at(4640, 179.2),
    'finish-approach': at(8300, 164),
  };
  for (const { id, showcase } of sections)
    scenarios[id + '-showcase'] = at(showcase);
  jumps.forEach((jump, i) => {
    const key = 'jump' + (i + 1) + '-';
    const lip = jump.takeoff - 0.8;
    scenarios[key + 'approach'] = at(jump.takeoff - jump.launchAlignment);
    scenarios[key + 'run-up'] = at(jump.takeoff - jump.launchAlignment, 174.4);
    scenarios[key + 'success'] = at(lip, 179.2);
    scenarios[key + 'cruise70'] = at(lip, 125.44);
    scenarios[key + 'boost70'] = at(lip, 175.84);
    scenarios[key + 'short'] = at(lip, 75);
    scenarios[key + 'lateral'] = at(lip, 179.2, 0, 0.27);
    scenarios[key + 'boost'] = at(lip, 251.2);
    scenarios[key + 'long'] = at(lip, 251.2);
    scenarios[key + 'landing'] = at(jump.landingStart + 175, 174.4);
  });
  const checkpoints = [
    0,
    470,
    1040,
    1810,
    STORM_DECK,
    2950,
    3800,
    4640,
    5400,
    6150,
    CALDERA_DECK,
    7620,
    8240,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { index, distance, s: distance, position, quaternion };
  });
  const bounds = new Box3();
  for (let d = 0; d < LAP; d += 4) bounds.expandByPoint(sample(d).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  return {
    id: 'nacre-tempest-1-shape',
    name: 'Nacre Tempest',
    pace: Object.freeze({
      cruiseScale: 1.6,
      boostScale: 1.6,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    }),
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 34, medium: 52 },
    geometryVersion: 'nacre-divided-sea-v1',
    length: LAP,
    width: WIDTH,
    closed: true,
    waterY: 0,
    groundY: -253,
    sample,
    sampleSurface,
    deviceProjection: 'rendered-surface',
    deviceLiftAxis: (s) => sample(s).up,
    jumps,
    sections,
    checkpoints,
    scenarios,
    bounds,
    surfaceCrossings,
    isGap: (s) => !supported(wrap(s)),
    supportedRuns: [
      [0, STORM_LIP],
      [STORM_DECK, CALDERA_LIP],
      [CALDERA_DECK, LAP],
    ],
    surfaceCoverage: (s) => (supported(wrap(s)) ? 1 : 0),
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      waterY: 0,
      description: '8.60 km · Two ocean jumps · 76° bank through the waterline',
    },
  };
}
