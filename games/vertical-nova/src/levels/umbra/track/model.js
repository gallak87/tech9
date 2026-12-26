import { Box3, Vector3 } from 'three';
import { umbraRoute } from './route.js';

const width = 48;
const districts = [
  ['broken-meridian', 'Broken Meridian', 0, 320],
  ['lensward-arc', 'Lensward', 1530, 1760],
  ['parallax-stacks', 'Parallax Stacks', 2655, 3060],
  ['inversion-vault', 'The Bearing', 4310, 4460],
  ['dark-meridian', 'Dark Meridian', 6100, 6420],
  ['tidal-knots', 'The Far Image', 7420, 7780],
  ['event-fold', 'Event Fold', 9130, 9410],
  ['quiet-meridian', 'Three Towers', 10700, 11400],
];
const pace = {
  cruiseScale: 1.8,
  boostScale: 1.8,
  aerodynamicDragScale: 0.7,
  overspeedDeceleration: 0.64,
};
const cruise = 112 * pace.cruiseScale,
  boost = 157 * pace.boostScale;
const start = (distance, speed = 0, lateral = 0, heading = 0) => ({
  distance,
  speed,
  lateral,
  heading,
});
export function createUmbraTrack() {
  const { length, jumps, sample, sampleSurface, at } = umbraRoute(width);
  const sections = districts.map(([id, name, key, view], i) => ({
    id,
    name,
    start: at(key),
    end: districts[i + 1] ? at(districts[i + 1][2]) : length,
    showcase: at(view),
    representative: true,
    banked: true,
  }));
  const inversion = {
    start: at(4310),
    holdStart: at(4900),
    holdEnd: at(5560),
    end: at(6100),
  };
  const fold = { start: at(9130), overGrid: at(9211), end: at(9820) };
  const tidalZones = [
    ['first-tide', 'First tide', 230, 750, 24],
    ['lens-tide', 'Lensward tide', 1240, 2430, 26],
    ['stacks-tide', 'Stack tide', 2840, 3430, 29],
    ['bearing-tide', 'Tidal reversal', 4240, 5480, 42],
    ['meridian-tide', 'Dark tide', 6430, 7140, 32],
    ['knot-tide', 'The Far Image', 7470, 8780, 24],
    ['return-tide', 'Return tide', 11860, 12480, 39],
  ].map(([id, label, from, to, strength]) => ({
    id,
    label,
    start: at(from),
    end: at(to),
    strength,
    ramp: 140,
  }));
  const checkpoints = [
    0, 1040, 2195, 3510, 4310, 5010, 6100, 6880, 7420, 8430, 9330, 10300, 11150,
    11800,
  ].map((key, index) => {
    const distance = at(key),
      { position, quaternion } = sample(distance);
    return { distance, s: distance, index, position, quaternion };
  });
  const scenarios = {
    staging: start(0),
    inspection: start(28),
    bank: start(at(3780)),
    'bank-rest': start(at(3760)),
    'slope-rest': start(at(5210)),
    impact: start(at(100), 140, 18, 0.15),
    'inverted-hold': start(at(5160)),
    'fold-descent': start(at(9300), cruise),
    'bearing-exposed': start(at(4190), cruise, -9),
    'bearing-sheltered': start(at(4190), cruise, 13),
    'finish-approach': start(at(11650), cruise),
    'hardest-turn': start(at(9540)),
    'fast-corner': start(at(9540), boost),
  };
  for (const section of sections)
    scenarios[section.id + '-showcase'] = start(section.showcase);
  for (const [i, jump] of jumps.entries()) {
    const key = 'jump' + (i + 1) + '-';
    scenarios[key + 'approach'] = start(jump.takeoff - 235, cruise);
    for (const [name, speed, lateral, heading] of [
      ['success', cruise],
      ['cruise', cruise],
      ['boost', boost],
      ['short', 65],
      ['imperfect', cruise, 4, 0.009],
      ['lateral', cruise, 10, 0.13],
    ])
      scenarios[key + name] = start(
        jump.takeoff - 0.8,
        speed,
        lateral,
        heading,
      );
  }
  const bounds = new Box3();
  for (let s = 0; s < length; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(width / 2 + 3);
  const isGap = (s) => {
    const d = ((s % length) + length) % length;
    return jumps.some((j) => d > j.takeoff + 1e-8 && d < j.landingStart - 1e-8);
  };
  const solidRuns = [
    [0, jumps[0].takeoff],
    [jumps[0].landingStart, jumps[1].takeoff],
    [jumps[1].landingStart, length],
  ];
  return {
    id: 'umbra-fold-v1',
    name: 'Umbra Fold',
    geometryVersion: 'umbra-bearing-v3',
    length,
    width,
    closed: true,
    groundY: -800,
    sample,
    sampleSurface,
    sections,
    scenarios,
    checkpoints,
    jumps,
    tidalZones,
    bounds,
    isGap,
    solidRuns,
    supportedRuns: solidRuns,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    deviceProjection: 'rendered-surface',
    accretionCenter: new Vector3(1207, 460, -730),
    inversion,
    fold,
    pace,
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 42, medium: 64 },
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      phase: 'production-review',
      summary:
        '12.55 km · 48 m · tidal reversal · two curved leaps · three-tower return',
    },
  };
}
