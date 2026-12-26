import { makeCylinderRoute } from './cylinder.js';
import * as THREE from 'three';
import {
  createOrielChallenges,
  ORIEL_CHALLENGE_ID,
  orielRoadBounds,
} from '../hazards.js';

export const ORIEL_HABITAT = Object.freeze({
  radius: 1000,
  center: Object.freeze([0, 1000, 0]),
  length: 4800,
  zMin: -2400,
  zMax: 2400,
});
export const ORIEL_WIDTH = 40;
const wrap = (value, period) => ((value % period) + period) % period;
const center = new THREE.Vector3(...ORIEL_HABITAT.center);

// The cylinder's inhabitants stand toward its axis. The race follows that
// orientation all the way around, rather than rolling a flat road in space.
export function orielInward(position) {
  return new THREE.Vector3(-position.x, center.y - position.y, 0).normalize();
}

export function createOrielTrack() {
  const { sample, length, jumps, at, coil } = makeCylinderRoute();
  const [terrace, sunline] = jumps;
  const sectionDefinitions = [
    [
      'lakeside',
      'Lakeside Promenade',
      0,
      at('garden'),
      'Thread the planted islands above the canal.',
    ],
    [
      'terraces',
      'Terrace Ascent',
      at('terraces'),
      terrace.takeoff - 165,
      'Turn over the terraces and launch along the inhabited wall.',
    ],
    [
      'wall-gardens',
      'Hanging Gardens',
      terrace.recovery,
      coil.s,
      'Take the climbing corkscrew over the contour gardens.',
    ],
    [
      'ceiling',
      'Inverted Borough',
      at('ceiling') - 235,
      at('borough'),
      'Dive along the ceiling and cut inside the solar collector.',
    ],
    [
      'sunline',
      'Sunline Bow',
      at('sunline') - 275,
      sunline.takeoff - 367,
      'Climb away from the shell, then launch beside the sun.',
    ],
    [
      'orchards',
      'Orchard Descent',
      sunline.recovery,
      at('orchards'),
      'Dive to the planted banks and alternate sides through the towers.',
    ],
    [
      'waterside',
      'Waterside Return',
      at('waterside') - 90,
      at('market'),
      'Follow the low market arcade back to the grid.',
    ],
  ];
  const sections = sectionDefinitions.map(
    ([id, name, start, showcase, description], i) => ({
      id,
      name,
      start,
      end: sectionDefinitions[i + 1]?.[2] ?? length,
      showcase,
      description,
      representative: true,
      banked: true,
      tunnel: false,
    }),
  );
  const windings = [
    { id: 'promenade-weave', start: 240, end: at('terraces') + 917 },
    {
      id: 'orchard-weave',
      start: at('orchards') + 50,
      end: at('waterside') - 45,
    },
  ];
  const pace = { cruiseScale: 1.7, boostScale: 1.6 };
  const cruise = 112 * pace.cruiseScale;
  const parked = (distance) => ({ distance, lateral: 0, speed: 0, heading: 0 });
  const scenarios = {
    staging: parked(0),
    inspection: parked(30),
    bank: parked(at('terraces')),
    'bank-rest': parked(at('terraces')),
    'slope-rest': parked(at('sunline')),
    inverted: parked(at('borough')),
    'corkscrew-entry': parked(coil.start),
    'corkscrew-quarter': parked((coil.start + coil.s) / 2),
    'corkscrew-inverted': parked(coil.s),
    'corkscrew-exit': parked(coil.end),
    'promenade-weave': parked(windings[0].start - 60),
    'orchard-weave': parked(windings[1].start - 60),
    'fast-corner': { ...parked(at('ceiling')), speed: cruise },
    impact: { ...parked(90), lateral: 17, speed: 80, heading: 0.12 },
  };
  for (const section of sections)
    scenarios[`${section.id}-showcase`] = parked(section.showcase);
  for (const [i, jump] of jumps.entries()) {
    scenarios[`jump${i + 1}-approach`] = parked(jump.takeoff - 280);
    for (const [name, speed, heading] of [
      ['success', cruise, 0],
      ['cruise70', cruise * 0.7, 0],
      ['boost70', 157 * pace.boostScale * 0.7, 0],
      ['short', 45, 0],
      ['lateral', cruise, 0.27],
      ['long', 157 * pace.boostScale, 0],
    ])
      scenarios[`jump${i + 1}-${name}`] = {
        ...parked(jump.takeoff - 0.7),
        speed,
        heading,
      };
  }
  const checkpoints = [
    0,
    ...sections
      .slice(1)
      .map((s) => s.start)
      .filter((s) => !jumps.some((j) => s > j.takeoff && s <= j.recovery)),
    ...jumps.map((j) => j.landingStart),
  ]
    .sort((a, b) => a - b)
    .map((distance, index) => ({
      index,
      distance,
      s: distance,
      position: sample(distance).position,
      quaternion: sample(distance).quaternion,
    }));
  const bounds = new THREE.Box3();
  for (let s = 0; s < length; s += 5) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(ORIEL_WIDTH / 2 + 4);
  const isGap = (s) =>
    jumps.some(
      (jump) =>
        wrap(s, length) > jump.takeoff && wrap(s, length) < jump.landingStart,
    );
  const supportedRanges = [];
  let start = 0;
  for (const jump of jumps) {
    supportedRanges.push({ start, end: jump.takeoff });
    start = jump.landingStart;
  }
  supportedRanges.push({ start, end: length });
  const landmark = (s) => {
    return { s, position: sample(s).position.toArray() };
  };
  const track = {
    id: 'oriel-inward-world-v1',
    name: 'Oriel',
    pace: Object.freeze(pace),
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 34, medium: 52 },
    geometryVersion: 'oriel-canals-v4',
    challengeVersion: ORIEL_CHALLENGE_ID,
    deviceProjection: 'rendered-surface',
    deviceLiftAxis: (s) => sample(s).up,
    aiLaneSpeedLimit: 23,
    length,
    width: ORIEL_WIDTH,
    habitat: ORIEL_HABITAT,
    groundY: -30,
    sample,
    sections,
    scenarios,
    checkpoints,
    jumps,
    bounds,
    isGap,
    supportedRanges,
    civicExclusions: [
      { id: 'garden-corkscrew', start: coil.start - 146, end: coil.end + 100 },
    ],
    windings,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    landmarks: {
      promenade: landmark(at('garden')),
      terraces: landmark(at('terraces')),
      wallGardens: landmark(coil.start),
      corkscrew: { ...landmark(coil.s), ...coil },
      ceiling: landmark(at('borough')),
      hub: landmark(at('sunline')),
      orchards: landmark(at('orchards')),
      return: landmark(at('market')),
    },
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'oriel-production',
      summary:
        'Inhabited cylindrical world · winding promenade and orchard S-bends · full garden corkscrew · ceiling inversion · two real transfers',
    },
  };
  track.challenges = createOrielChallenges(track);
  // The rendered dividers and outer parapets already provide collision here.
  // End generated walls inside the 12 m of extra parapet at each end so no
  // segment cuts across a taper or fans out from a narrow launch lip.
  track.boundaryIntervals = [];
  let from = 0;
  for (const { start, end } of track.challenges) {
    if (from < start - 6)
      track.boundaryIntervals.push({ start: from, end: start - 6 });
    from = Math.max(from, end + 6);
  }
  track.boundaryIntervals.push({ start: from, end: length });
  track.sampleSurface = (distance, lateral) => {
    const bounds = orielRoadBounds(track, distance);
    if (!bounds) return null;
    const frame = sample(distance);
    return {
      ...frame,
      position: frame.position.clone().addScaledVector(frame.right, lateral),
      longitudinalMetric: Math.max(0.5, 1 - frame.curvature * lateral),
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      // Narrowing the lane does not change the chase camera's lateral aim.
      viewBlend: 0,
      bounds,
    };
  };
  for (const challenge of track.challenges.filter((c) => c.side > 0))
    scenarios[`${challenge.id}-approach`] = parked(challenge.start - 90);
  for (const state of Object.values(scenarios)) {
    if (state.speed !== 0) continue;
    const lane = orielRoadBounds(track, state.distance);
    if (lane) state.lateral = (lane.min + lane.max) / 2;
  }
  return track;
}
