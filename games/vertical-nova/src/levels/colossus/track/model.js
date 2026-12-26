import { rockfallScenarios } from '../rockfall.js';
import { worksRoute } from './route.js';
import * as T from 'three';
export const COLOSSUS_PACE = Object.freeze({
  cruiseScale: 1.8,
  boostScale: 1.8,
  aerodynamicDragScale: 0.7,
  overspeedDeceleration: 0.64,
});
const districts = [
  ['intake', 'The Intake', 0],
  ['screw', 'Screw Feed', 375],
  ['feed', 'Roller Race', 1400],
  ['die', 'Stamping Pit', 2050],
  ['dive', 'The Downstroke', 2845],
  ['press', 'Three Shoes', 3490],
  ['crossfeed', 'Crossfeed', 4420],
  ['auger', 'Reverse Auger', 5520],
  ['gantry', 'The Great Lift', 6390],
  ['return', 'Bucket Run', 7100],
  ['rise', 'Powerhouse Ascent', 7645],
  ['counterweight', 'Quarry Face', 8120],
  ['cooling', 'Ejector Bank', 8520],
  ['crown', 'Crown Drive', 8810],
  ['headstock', 'Bucket Wheel', 9100],
];
export function createColossusTrack() {
  const width = 72;
  const {
    length,
    sample,
    sampleSurface,
    surfacePoint,
    distanceAt,
    jumps,
    rolls,
  } = worksRoute(width);
  const profileAt = () => ({ halfWidth: width / 2, depth: 0 });
  const sections = districts.map(([id, name, key], i) => ({
    id,
    name,
    start: distanceAt(key),
    end: i + 1 < districts.length ? distanceAt(districts[i + 1][2]) : length,
    showcase: distanceAt(key + 90),
    representative: true,
  }));
  const presses = [3600, 3910, 4220].map((distance, i) => ({
    id: 'press-' + (i + 1),
    distance,
    lateral: i % 2 ? 12 : -12,
    width: 45,
    depth: 28,
    height: 10,
    phaseOffset: 0.8 + i * 1.43,
  }));
  const belts = [
    [1710, 1850, 1],
    [4870, 5020, -1],
    [8270, 8440, -1],
    [9340, 9490, -1],
  ].map(([start, end, side], i) => ({
    id: 'crossfeed-' + (i + 1),
    start,
    end,
    side,
  }));
  const ejectors = [5250, 8690].map((distance, i) => ({
    id: 'ejector-' + (i + 1),
    distance,
    side: i ? -1 : 1,
    width: 12,
    height: 18,
    depth: 30,
    phaseOffset: i * 3.4,
    openingStart: distance - 48,
    openingEnd: distance + 72,
  }));
  const scenarios = {
    ...rockfallScenarios(length),
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 25, speed: 0 },
    'ejector-approach': {
      distance: ejectors[0].distance - 220,
      speed: 100,
      time: 0.5,
    },
    'ejector-showcase': {
      distance: ejectors[0].distance - 90,
      speed: 0,
      time: 3.05,
    },
    'ejector-two-approach': {
      distance: ejectors[1].distance - 240,
      speed: 100,
      time: 6,
    },
    'press-impact': {
      distance: presses[0].distance - 42,
      lateral: presses[0].lateral,
      speed: 105,
      time: 1.45 - presses[0].phaseOffset,
    },
    'ejector-impact': {
      distance: ejectors[0].distance - 55,
      lateral: 0,
      speed: 105,
      time: 0.84,
    },

    'press-approach': { distance: 3380, speed: 190, time: 0 },
    'crossfeed-approach': { distance: 1330, speed: 180 },
    'screw-approach': { distance: 320, speed: 185 },
    'auger-approach': { distance: 5450, speed: 185 },
    'dive-approach': { distance: 2790, speed: 205 },
    'rise-approach': { distance: 7520, speed: 205 },
    'cooling-approach': { distance: 8460, speed: 175 },
    'headstock-approach': { distance: 9000, speed: 175 },
    'finish-approach': { distance: length - 250, speed: 195 },
  };
  for (const j of jumps) {
    scenarios[j.id + '-approach'] = {
      distance: j.takeoff - 210,
      speed: 193,
      lateral: 0,
      heading: 0,
    };
    scenarios[j.id + '-launch'] = {
      distance: j.takeoff - 0.8,
      speed: j.targetSpeed,
      lateral: 0,
      heading: 0,
    };
  }
  for (const section of sections)
    scenarios[section.id + '-showcase'] = {
      distance: section.showcase,
      speed: 0,
    };
  const checkpoints = [
    0,
    1100,
    jumps[0].landingStart,
    3500,
    4490,
    5480,
    jumps[1].landingStart,
    8080,
    8940,
    9620,
  ].map((distance, index) => ({
    distance,
    s: distance,
    index,
    position: sample(distance).position,
    quaternion: sample(distance).quaternion,
  }));
  const bounds = new T.Box3();
  for (let s = 0; s <= length; s += 8) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(60);
  const wrap = (s) => T.MathUtils.euclideanModulo(s, length);
  const isGap = (s) =>
    jumps.some((j) => wrap(s) > j.takeoff && wrap(s) < j.landingStart);
  const runs = [];
  let start = 0;
  for (const jump of jumps) {
    runs.push({ start, end: jump.takeoff });
    start = jump.landingStart;
  }
  runs.push({ start, end: length });
  return {
    id: 'colossus-circuit',
    name: 'Colossus Works',
    geometryVersion: 'colossus-flat-circuit-v10-bucket-wheel',
    closed: true,
    width,
    length,
    groundY: 0,
    pace: COLOSSUS_PACE,
    sample,
    sampleSurface,
    surfacePoint,
    profileAt,
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 34, medium: 52 },
    jumps,
    sections,
    scenarios,
    checkpoints,
    bounds,
    isGap,
    runs,
    presses,
    belts,
    ejectors,
    deviceProjection: 'rendered-surface',
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    // Physical rim geometry is authored with the sheet; no invisible upright fences.
    boundaryIntervals: [],
    rolls,
    showcases: sections.map((s) => ({
      id: s.id,
      name: s.name,
      distance: s.showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'A compact factory circuit: reversing screws, two flights and a second lap through the falling rock of a live excavator.',
    },
  };
}
