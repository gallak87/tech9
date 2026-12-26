import { Box3, MathUtils } from 'three';
import { glasswakeRoute } from './route.js';

const WIDTH = 52;
const sectors = [
  ['grid', 'Sunward Ridge', 0, 80],
  ['rift', 'Rift Dive', 570, 605],
  ['scar', 'Solar Scar', 1230, 1540],
  ['crown', 'Ice Crown', 2300, 3130],
  ['terminator', 'Terminator', 3820, 4260],
  ['breakaway', 'Breakaway', 5470, 5790],
  ['tail', 'Ion Tail', 6640, 7400],
];

export function createGlasswakeTrack() {
  const { length, jumps, sample, sampleSurface, station } =
    glasswakeRoute(WIDTH);
  const sections = sectors.map(([id, name, key, view], i) => ({
    id,
    name,
    start: station(key),
    end: station(sectors[i + 1]?.[2] ?? 8800),
    showcase: station(view),
    representative: true,
  }));
  const currents = [
    ['ridge', 220, 510, 1],
    ['crown', 3240, 3630, 1],
    ['tail', 7660, 8000, -1],
  ].map(([id, a, b, side]) => ({
    id,
    start: station(a),
    end: station(b),
    side,
    min: (WIDTH / 2) * (side > 0 ? 0.55 : -1),
    max: (WIDTH / 2) * (side > 0 ? 1 : -0.55),
  }));
  const isGap = (distance) => {
    const s =
      distance >= 0 && distance < length
        ? distance
        : MathUtils.euclideanModulo(distance, length);
    return jumps.some((j) => s > j.takeoff && s < j.landingStart);
  };
  const supportedRuns = [
    [0, jumps[0].takeoff],
    [jumps[0].landingStart, jumps[1].takeoff],
    [jumps[1].landingStart, length],
  ];
  const checkpoints = [0, 600, 1230, 2300, 3660, 4620, 5480, 6640, 7960].map(
    (key, index) => {
      const distance = station(key);
      const { position, quaternion } = sample(distance);
      return { distance, index, s: distance, position, quaternion };
    },
  );
  const bounds = new Box3();
  for (let s = 0; s < length; s += 2) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 5);
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 35, speed: 0 },
    'finish-approach': { distance: length - 175, speed: 196 },
    'inverted-dive': { distance: station(4250), speed: 196 },
    'upright-dive': { distance: station(550), speed: 196 },
    underpass: { distance: station(7220), speed: 196 },
  };
  for (const { id, showcase } of sections)
    scenarios[id + '-showcase'] = { distance: showcase, speed: 0 };
  for (const { id, start, side } of currents)
    scenarios[id + '-surf'] = {
      distance: start - 50,
      speed: 180,
      lateral: side * 18,
    };
  for (const [i, jump] of jumps.entries()) {
    const key = 'jump' + (i + 1);
    scenarios[key + '-approach'] = { distance: jump.takeoff - 170, speed: 180 };
    scenarios[key + '-success'] = {
      distance: jump.takeoff - 0.5,
      speed: jump.targetSpeed,
    };
    scenarios[key + '-boost'] = { distance: jump.takeoff - 0.5, speed: 283 };
    scenarios[key + '-short'] = { distance: jump.takeoff - 0.5, speed: 50 };
    scenarios[key + '-landing'] = {
      distance: jump.landingStart + 150,
      speed: 196,
    };
  }
  return {
    id: 'glasswake-comet',
    name: 'Glasswake Comet',
    geometryVersion: 'glasswake-nucleus-v1',
    closed: true,
    length,
    width: WIDTH,
    groundY: -210,
    bounds,
    sample,
    sampleSurface,
    isGap,
    supportedRuns,
    sections,
    jumps,
    currents,
    scenarios,
    checkpoints,
    deviceProjection: 'rendered-surface',
    pace: Object.freeze({
      cruiseScale: 1.8,
      boostScale: 1.8,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    }),
    landmarks: {
      dive: station(600),
      rollIn: station(3820),
      inverted: station(4220),
      plunge: station(4320),
      pullout: station(4970),
      rollOut: station(5070),
      upright: station(5470),
      underpass: station(7400),
    },
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'Twin leaps over the nucleus, an inverted dive and three currents on the outer banks.',
    },
  };
}
