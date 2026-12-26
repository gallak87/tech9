import { Box3 } from 'three';
import { createHelionZones } from '../thermal.js';
import { LAP, WIDTH, VAULTS, helionRoute } from './route.js';

const districts = [
  ['dawnshield', 'Cold Face', 0, 220],
  ['radiator', 'Radiator Vault', 1420, 1580],
  ['copper', 'Copper Teeth', 2320, 2740],
  ['rim', 'The Rim', 3720, 4210],
  ['solar', 'Solar Face', 5060, 5600],
  ['heliopause', 'Shutter Roots', 6600, 7200],
  ['prominence', 'Prominence Vault', 8360, 8470],
  ['coronal', 'Coronal Shelf', 9420, 9750],
  ['afterglow', 'Afterglow Return', 10570, 11100],
];
const at = (distance, speed = 0, lateral = 0) => ({
  distance,
  speed,
  lateral,
  heading: 0,
});

export function createHelionTrack({ shape = false } = {}) {
  const { sample, sampleSurface, wrap } = helionRoute();
  const pace = {
    cruiseScale: 1.8,
    boostScale: 1.7,
    aerodynamicDragScale: 0.7,
    overspeedDeceleration: 0.64,
  };
  const cruise = 112 * pace.cruiseScale,
    boost = 157 * pace.boostScale;
  const jumps = VAULTS.map(
    ([name, takeoff, landingStart, landingEnd, recovery]) => {
      const a = sample(takeoff).position,
        b = sample(landingStart).position;
      return {
        id: name + '-vault',
        takeoff,
        landingStart,
        landingEnd,
        recovery,
        optional: true,
        gap: Math.hypot(a.x - b.x, a.z - b.z),
        drop: a.y - b.y,
        takeoffY: a.y,
        landingY: b.y,
        landingLength: landingEnd - landingStart,
        halfWidth: WIDTH / 2,
        branchThreshold: 2.4,
        gapLateralStart: 0,
        recoveryDelay: 1.35,
        targetSpeed: cruise,
        launchAlignment: 200,
      };
    },
  );
  const thermalZones = createHelionZones();
  const sections = districts.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    showcase,
    end: districts[i + 1]?.[2] ?? LAP,
    banked: !['radiator', 'prominence'].includes(id),
    representative: true,
    tunnel: false,
  }));
  const scenarios = {
    staging: at(0),
    inspection: at(30),
    bank: at(7210),
    'bank-rest': at(7210),
    'slope-rest': at(7730),
    'wall-entry': at(6600),
    'wall-exit': at(7820),
    'hardest-turn': at(9810),
    'fast-corner': at(9810, cruise),
    impact: { ...at(85, 140, 24), heading: 0.12 },
    'rim-dive': at(3650, cruise),
    'solar-chase': at(5070, cruise, 4),
    'hot-refuge': at(5320, cruise, -16),
    'return-pass': at(10380, cruise),
  };
  for (const { id, showcase } of sections)
    scenarios[id + '-showcase'] = at(showcase);
  for (const [i, j] of jumps.entries()) {
    const key = 'jump' + (i + 1) + '-';
    scenarios[key + 'approach'] = at(j.takeoff - 200, cruise, 13);
    scenarios[key + 'detour'] = at(j.takeoff - 155, cruise, -15);
    for (const [name, speed] of Object.entries({
      success: cruise,
      cruise70: 0.7 * cruise,
      boost70: 0.7 * boost,
      short: 65,
      long: boost,
    }))
      scenarios[key + name] = at(j.takeoff - 0.8, speed, 13);
  }
  for (const z of thermalZones)
    scenarios[z.id + '-approach'] = at(z.start - 210, cruise);
  const checkpoints = [
    0,
    900,
    jumps[0].landingStart,
    2970,
    3770,
    4720,
    5460,
    6550,
    7460,
    8230,
    jumps[1].landingStart,
    9890,
    10910,
    11500,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { distance, index, s: distance, position, quaternion };
  });
  const bounds = new Box3();
  for (let s = 0; s < LAP; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  const gapAt = (s) =>
    jumps.find((j) => wrap(s) > j.takeoff && wrap(s) < j.landingStart);
  return {
    id: 'helion-flare-v2',
    name: 'Helion Flare',
    geometryVersion: 'helion-sunshield-v2',
    // Continuous authored curbs and vault dividers supply the only rails.
    ...(shape ? {} : { boundaryIntervals: [] }),
    deviceProjection: 'rendered-surface',
    width: WIDTH,
    length: LAP,
    groundY: -860,
    sample,
    sampleSurface,
    pace,
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 46, medium: 68 },
    sections,
    scenarios,
    checkpoints,
    bounds,
    jumps,
    thermalZones,
    gapAt,
    isGap: (s, lateral = 8) => lateral > 0 && !!gapAt(s),
    surfaceCoverage: (s, lateral = 0) => (lateral > 0 && gapAt(s) ? 0 : 1),
    wallRide: {
      start: 6650,
      holdStart: 7130,
      holdEnd: 7350,
      end: 7960,
      bankDegrees: -103,
    },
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
      type: id === 'heliopause' ? 'wallride' : 'district',
    })),
    supportFootprints: [],
    structuralZones: [],
    review: {
      kind: 'bare-track',
      phase: 'production',
      featureEntry: 3720,
      summary:
        'Round the sunshield headfirst, follow the eclipse and climb through the shutters.',
    },
  };
}
