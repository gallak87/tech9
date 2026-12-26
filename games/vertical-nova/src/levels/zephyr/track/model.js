import { Box3 } from 'three';
import { roofRoute, WIDTH, LAP, ROSE, CHOIR } from './route.js';

const districts = [
  ['narthex', 'Lake Roof', 0, 95],
  ['sailcourt', 'Reservoir Steps', 570, 1110],
  ['falls', 'Broken Rose', 1500, 1900],
  ['choir', 'Lantern Nave', ROSE.deck, 3220],
  ['cistern', 'Behind the Falls', 3580, 3980],
  ['cloudspire', 'The Petals', 4650, 5550],
  ['spill', 'Bronze Sluices', 6550, 6960],
  ['chapel', 'Detached Choir', CHOIR.deck, 7920],
  ['halo', 'Broken Halo', 8350, 8750],
  ['bronzewake', 'Bronzewake Return', 9280, 9740],
];

export function createZephyrTrack() {
  const { sample, sampleSurface, supported, wrap } = roofRoute();
  const sections = districts.map(([id, name, start, showcase], i) => ({
    id,
    name,
    start,
    showcase,
    end: districts[i + 1]?.[2] ?? LAP,
    representative: true,
    banked: !['falls', 'chapel'].includes(id),
    tunnel: id === 'choir',
  }));
  const jumps = [
    ['falls-between', 'Broken Rose', ROSE, 205],
    ['chapel-crossing', 'Detached Choir', CHOIR, 260],
  ].map(([id, name, { lip, deck, end }, launchAlignment]) => {
    const a = sample(lip).position,
      b = sample(deck).position;
    return {
      id,
      name,
      takeoff: lip,
      landingStart: deck,
      landingEnd: end,
      landingLength: end - deck,
      recovery: end - 112,
      halfWidth: WIDTH / 2,
      gap: Math.hypot(b.x - a.x, b.z - a.z),
      takeoffY: a.y,
      landingY: b.y,
      pitch: 0,
      recoveryDelay: 1.5,
      targetSpeed: 190,
      launchAlignment,
    };
  });
  const landmark = (s) => ({ s, position: sample(s).position.toArray() });
  const landmarks = {
    mooring: landmark(30),
    sailcourt: landmark(1110),
    fallingTower: landmark(2110),
    fallsCurtain: landmark(2330),
    roseWindow: landmark(2330),
    fallsLanding: landmark(ROSE.deck),
    nave: landmark(3220),
    cloudspire: {
      s: 5550,
      start: 4650,
      end: 6550,
      position: [-2635, 30, -95],
    },
    chapelCurtain: landmark(7440),
    chapelLanding: landmark(CHOIR.deck),
    halo: landmark(8525),
    return: landmark(9590),
  };
  const at = (distance, speed = 0, lateral = 0, heading = 0) => ({
    distance,
    speed,
    lateral,
    heading,
  });
  const scenarios = {
    staging: at(0),
    inspection: at(30),
    bank: at(1220),
    'bank-rest': at(3220),
    'slope-rest': at(5640),
    'hardest-turn': at(1430),
    'fast-corner': at(1430, 191),
    impact: at(60, 140, 23, 0.16),
    'rose-window': at(1870, 190),
    'nave-wall': at(2860, 175),
    'mirror-basin': at(3350, 190),
    'petal-climb': at(4460, 190),
    'halo-dive': at(8160, 190),
    'falling-tower': at(1400, 178),
    'finish-approach': { ...at(10480, 190), time: 55 },
  };
  for (const { id, showcase } of sections)
    scenarios[id + '-showcase'] = at(showcase);
  jumps.forEach((j, i) => {
    const prefix = 'jump' + (i + 1) + '-';
    scenarios[prefix + 'approach'] = at(j.takeoff - j.launchAlignment);
    scenarios[prefix + 'run-up'] = at(j.takeoff - j.launchAlignment, 184);
    for (const [name, speed, heading] of [
      ['success', 190.4],
      ['cruise70', 133.28],
      ['boost70', 186.83],
      ['short', 62],
      ['lateral', 190, 0.27],
      ['long', 267],
      ['boost', 266.9],
    ])
      scenarios[prefix + name] = at(j.takeoff - 0.8, speed, 0, heading);
  });
  const checkpoints = sections.map(({ start: distance }, index) => {
    const { position, quaternion } = sample(distance);
    return { index, distance, s: distance, position, quaternion };
  });
  const bounds = new Box3();
  for (let s = 0; s < LAP; s += 4) bounds.expandByPoint(sample(s).position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  return {
    id: 'zephyr-basilica-v1',
    name: 'Zephyr Basilica',
    geometryVersion: 'zephyr-lake-roof-v2',
    width: WIDTH,
    length: LAP,
    closed: true,
    groundY: -660,
    sample,
    sampleSurface,
    sections,
    scenarios,
    checkpoints,
    jumps,
    bounds,
    landmarks,
    pace: {
      cruiseScale: 1.7,
      boostScale: 1.7,
      aerodynamicDragScale: 0.7,
      overspeedDeceleration: 0.6,
    },
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 44, medium: 64 },
    deviceProjection: 'rendered-surface',
    isGap: (s) => !supported(wrap(s)),
    surfaceCoverage: (s) => (supported(wrap(s)) ? 1 : 0),
    curtains: [
      { id: 'falls-curtain', s: landmarks.fallsCurtain.s, offset: 130 },
      { id: 'chapel-curtain', s: landmarks.chapelCurtain.s, offset: 190 },
    ],
    interiors: [
      { start: ROSE.deck, end: 3570 },
      { start: CHOIR.deck + 110, end: 8120 },
    ],
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      summary:
        '10.8 km · Broken Rose · inverted basin · three Petals · traveling spillway',
    },
  };
}
