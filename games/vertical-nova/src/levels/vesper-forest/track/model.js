import { spill } from '../spill-phase.js';
import { MathUtils, Box3 } from 'three';
import { LAP, vesperRoute } from './route.js';
import { createSapZones } from '../surface.js';
import { createVesperSurfaceSampler } from './surface.js';

export const VESPER_REVISION = 'vesper-crown-lake-2';
const WIDTH = 44;
const sectors = [
  ['saplight', 'Saplight River', 0, 370],
  ['gate', 'Heartwood Gate', 1200, 1370],
  ['hanging', 'The Hanging Forest', 1470, 2065],
  ['crown', 'Lantern Crown', 3550, 4040],
  ['spill', 'Crown Corkscrew', 5020, 5475],
  ['rootfall', 'Rootfall', 6000, 6330],
  ['silverwater', 'Silverwater Return', 7070, 7210],
];

export function createVesperTrack() {
  const sample = vesperRoute();
  const sections = sectors.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    end: sectors[i + 1]?.[2] ?? LAP,
    showcase,
    representative: true,
  }));
  const checkpoints = [
    0, 840, 1850, 2720, 3550, 3960, 4447, 5180, 6000, 7070, 7940,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { index, s: distance, distance, position, quaternion };
  });
  const jump = {
    id: 'crown-leap',
    name: 'Lantern Crown',
    takeoff: 4200,
    landingStart: 4447,
    landingEnd: 5020,
    recovery: 4870,
    halfWidth: WIDTH / 2,
    targetSpeed: 175,
    launchAlignment: 200,
  };
  const isGap = (distance) => {
    const s = MathUtils.euclideanModulo(distance, LAP);
    return s > jump.takeoff && s < jump.landingStart;
  };
  const at = (distance, speed = 0, lateral = 0, heading = 0) => ({
    distance,
    speed,
    lateral,
    heading,
  });
  const scenarios = {
    staging: at(0),
    inspection: at(35),
    impact: at(180, 125, -19, -0.1),
    'trunk-entry': at(970, 160),
    'spiral-climb': at(1360, 166),
    'inverted-dip': at(1980, 170),
    'crown-screw': at(4900, 176),
    'sap-compare': at(3065, 165, -4),
    'resin-compare': at(3065, 165, 10),
    'inside-line': at(2830, 155, -13.5),
    'outside-line': at(2830, 155, 10),
    'crown-runup': at(3970, 168),
    'crown-fast': at(4170, 243.2),
    'crown-imperfect': at(4180, 143, -5, 0.035),
    'jump1-approach': at(4000, 174.4),
    'jump1-success': at(4199.5, 174.4),
    'jump1-boost': at(4199.5, 243.2),
    'jump1-short': at(4199.5, 85),
    'jump1-lateral': at(4199.5, 183, 0, 0.19),
    'jump1-long': at(4199.5, 335),
    'jump1-landing': at(4600, 170),
    'spill-approach': at(5490, 170),
    'root-descent': at(5960, 184),
    'river-runup': at(7070, 180),
    'bank-rest': at(5265),
    'slope-rest': at(6500),
    'finish-approach': at(8190, 178),
  };
  for (const { id, showcase } of sections)
    scenarios[id + '-showcase'] = at(showcase);
  const bounds = new Box3();
  for (let s = 0; s < LAP; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  return {
    id: 'vesper-forest-1',
    name: 'Vesper Forest',
    length: LAP,
    width: WIDTH,
    closed: true,
    groundY: -130,
    pace: {
      cruiseScale: 1.6,
      boostScale: 1.6,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    },
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 31, medium: 42 },
    sample,
    sampleSurface: createVesperSurfaceSampler(sample, {
      start: 0,
      end: LAP,
      length: LAP,
      halfWidth: WIDTH / 2,
    }),
    revision: VESPER_REVISION,
    geometryVersion: VESPER_REVISION,
    bounds,
    sections,
    checkpoints,
    scenarios,
    jumps: [jump],
    inversions: [
      { id: 'hanging-forest', start: 1470, end: 2710 },
      { id: 'crown-screw', start: 5020, end: 5930 },
    ],
    verticals: [
      { id: 'hollow-ascent', name: 'Hollow ascent', start: 1200, end: 4000 },
      { id: 'rootfall-dive', name: 'Rootfall dive', start: 5950, end: 7050 },
    ],
    sapZones: createSapZones(),
    isGap,
    supportedRuns: [
      [0, jump.takeoff],
      [jump.landingStart, LAP],
    ],
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    deviceProjection: 'rendered-surface',
    deviceLiftAxis: (s) => sample(s).up,
    review: {
      kind: 'bare-track',
      summary: '8.40 km · Hanging Forest · Crown Corkscrew · Rootfall',
      featureEntry: 1200,
    },
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    landmarks: {
      hollow: {
        center: [-55, 0, 1220],
        radius: 370,
        entry: 1250,
        exit: 3900,
        spiralStart: 1500,
        spiralEnd: 3550,
      },
      station: { s: 0 },
      spill: { s: 6000, pool: spill.pool },
    },
  };
}
