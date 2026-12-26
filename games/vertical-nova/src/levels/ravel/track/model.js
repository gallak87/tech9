import * as T from 'three';

export const RAVEL_PACE = Object.freeze({
  cruiseScale: 1.7,
  boostScale: 1.6,
  aerodynamicDragScale: 0.55,
  overspeedDeceleration: 0.4,
});
const TARGET_LENGTH = 14400;
const SOURCE_STEP = 0.5;
const ROAD_HALF_WIDTH = 50;
export const smooth = (value) => {
  const t = T.MathUtils.clamp(value, 0, 1);
  return t * t * t * (10 + t * (-15 + 6 * t));
};
const v = (x, y, z) => new T.Vector3(x, y, z);

// Angles in degrees at physical metre stations. Integrate the tangent,
// including the missing cloth. Sundiver's bearing, the braid's bearing
// and the final climb angle solve the three components of lap closure.
const compass = [
  [0, 0],
  [100, 0],
  [620, -23],
  [920, -14],
  [1130, -14],
  [1430, 20],
  [2160, 20],
  [2530, -18],
  [3330, 5],
  [3710, 54],
  [4130, 37],
  [4720, 96.27972872263629],
  [6560, 96.27972872263629],
  [7000, 158],
  [7420, 175.94206872275993],
  [8150, 187.94206872275993],
  [10480, 187.94206872275993],
  [10990, 249],
  [11190, 229],
  [11430, 265],
  [12200, 265],
  [12760, 342],
  [13320, 284],
  [14280, 360],
  [14400, 360],
];
const grades = [
  [0, 0],
  [100, 0],
  [520, -12],
  [860, -3],
  [1130, -3],
  [1420, 4],
  [1540, 4],
  [1625, -34],
  [1710, 4],
  [2140, 4],
  [2480, 66],
  [3460, 66],
  [3780, 6],
  [4060, -64],
  [4250, -64],
  [4590, -8],
  [4850, -8],
  [5160, -68],
  [5470, -8],
  [6580, -8],
  [7020, 48],
  [7350, -14],
  [8090, -1],
  [10480, -1],
  [10900, 44],
  [11400, -6],
  [11560, -6],
  [11650, -42],
  [11740, -6],
  [12200, -6],
  [12600, 28.687230182232003],
  [12900, 28.687230182232003],
  [13450, -52],
  [13800, -52],
  [14340, 0],
  [14400, 0],
];
const banks = [
  [0, 0],
  [105, 0],
  [326, 12],
  [565, 0],
  [1140, 0],
  [1310, -28],
  [1460, 0],
  [2100, 0],
  [2380, 51],
  [2630, 0],
  [3320, 0],
  [3500, -26],
  [3820, -8],
  [4170, 18],
  [4520, -35],
  [4710, 0],
  [6570, 0],
  [6860, -27],
  [7280, 0],
  [8170, 0],
  [10480, 0],
  [10900, -25],
  [11190, 16],
  [11400, 0],
  [12200, 0],
  [12670, -91],
  [13270, 49],
  [13800, -28],
  [14330, 0],
  [14400, 0],
];
function angle(keys, s) {
  let i = 1;
  while (keys[i][0] < s) i++;
  const [a, x] = keys[i - 1],
    [b, y] = keys[i];
  const t = (s - a) / (b - a),
    r = 0.23;
  const eased =
    t < r
      ? (t * t) / (2 * r)
      : t > 1 - r
        ? 1 - r - (1 - t) ** 2 / (2 * r)
        : t - r / 2;
  return T.MathUtils.degToRad(T.MathUtils.lerp(x, y, eased / (1 - r)));
}

export function createRavelTrack() {
  const length = TARGET_LENGTH;
  const wrap = (s) => T.MathUtils.euclideanModulo(s, length);
  const tangentAt = (distance) => {
    const s = wrap(distance),
      h = angle(compass, s),
      g = angle(grades, s);
    return v(Math.sin(h) * Math.cos(g), Math.sin(g), Math.cos(h) * Math.cos(g));
  };
  const positions = [v(0, 800, 0)];
  for (let i = 0; i < length / SOURCE_STEP; i++) {
    positions.push(
      positions[i]
        .clone()
        .addScaledVector(tangentAt((i + 0.5) * SOURCE_STEP), SOURCE_STEP),
    );
  }
  const positionAt = (distance) => {
    const f = wrap(distance) / SOURCE_STEP,
      i = Math.floor(f);
    return positions[i].clone().lerp(positions[i + 1], f - i);
  };
  const mandatoryJumps = [
    ['shuttle-crossing', 'Shuttle Crossing', 1540, 1710, 2130, 182, 120],
    ['sundiver', 'Sundiver Transfer', 4850, 5470, 6550, 191, 165],
    ['return-cut', 'Return Cut', 11560, 11740, 12190, 180, 120],
  ].map(
    ([
      id,
      label,
      takeoff,
      landingStart,
      landingEnd,
      targetSpeed,
      launchAlignment,
    ]) => ({
      id,
      label,
      takeoff,
      landingStart,
      landingEnd,
      targetSpeed,
      launchAlignment,
      hero: id === 'sundiver',
      recovery: landingEnd - 45,
      halfWidth: ROAD_HALF_WIDTH,
    }),
  );
  const braidStart = 7420;
  const braid = {
    start: braidStart,
    end: braidStart + 2800,
    splitEnd: braidStart + 750,
    mergeStart: braidStart + 2300,
    receivingEnd: braidStart + 3050,
  };
  const crest = {
    id: 'crest-skip',
    label: 'Crest Skip',
    optional: true,
    lane: 'crest',
    lateralMin: 3,
    lateralMax: ROAD_HALF_WIDTH,
    takeoff: 950,
    landingStart: 1015,
    landingEnd: 1230,
    recovery: 1160,
    halfWidth: ROAD_HALF_WIDTH,
    targetSpeed: 145,
    launchAlignment: 90,
  };
  const outer = {
    id: 'outer-transfer',
    label: 'Outer Sail Transfer',
    optional: true,
    branch: 'outer',
    lane: 'outer',
    lateralMin: 60,
    lateralMax: 140,
    takeoff: braid.end - 200,
    landingStart: braid.end,
    landingEnd: braid.receivingEnd,
    recovery: braid.receivingEnd - 40,
    halfWidth: ROAD_HALF_WIDTH,
    targetSpeed: 160,
    launchAlignment: 130,
  };
  const jumps = [crest, outer, ...mandatoryJumps].sort(
    (a, b) => a.takeoff - b.takeoff,
  );
  const rolls = [
    ['first-screw', 'Keel Over', 3510, 4670, 1],
    ['reverse-screw', 'Reef Knot', 6560, 7360, -1],
    ['return-screw', 'Shuttle Rise', 10490, 11270, 1],
    ['crown-screw', 'Spindle Dive', 13280, 14330, -1],
  ].map(([id, name, start, end, turns]) => ({ id, name, start, end, turns }));
  const rollAt = (d) =>
    angle(banks, d) +
    rolls.reduce(
      (a, r) =>
        a + r.turns * Math.PI * 2 * smooth((d - r.start) / (r.end - r.start)),
      0,
    );
  function sampleBase(distance) {
    const d = wrap(distance),
      tangent = tangentAt(d),
      roll = rollAt(d);
    // Pitch stays inside ±70°. Reference each frame to the same stellar horizon.
    const right = v(0, 1, 0).cross(tangent).normalize();
    right.applyAxisAngle(tangent, roll);
    const up = tangent.clone().cross(right).normalize();
    return {
      position: positionAt(d),
      tangent,
      right,
      up,
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      curvature: tangentAt(d + 1)
        .sub(tangentAt(d - 1))
        .multiplyScalar(0.5)
        .dot(right),
      quaternion: new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(right, up, tangent),
      ),
    };
  }
  const jumpById = (id) => mandatoryJumps.find((jump) => jump.id === id);
  const definitions = [
    ['berth', 'Sail Berth', 0],
    ['first-wave', 'First Wave', 600],
    ['shuttle', 'Shuttle Crossing', jumpById('shuttle-crossing').takeoff - 140],
    ['upper-cut', 'Shear Turn', 2130],
    ['anchor', 'Anchor Wall Ascent', 2520],
    ['first-screw', 'First Tension Corkscrew', rolls[0].start - 80],
    ['anchor-dive', 'Anchor Sail Plunge', 3770],
    ['sundiver', 'Sundiver Transfer', jumpById('sundiver').takeoff - 180],
    ['reverse-screw', 'Reverse Shuttle Corkscrew', rolls[1].start - 60],
    ['braid', 'The Braided Sails', braid.start],
    ['merge', 'Outer Sail Transfer', outer.takeoff - 100],
    ['return-screw', 'Return Sail Corkscrew', rolls[2].start - 60],
    ['return-cut', 'Return Cut', jumpById('return-cut').takeoff - 130],
    ['crown-wall', 'Reel Wall', 12200],
    ['crown', 'Crown Reverse Corkscrew', rolls[3].start - 60],
  ].sort((a, b) => a[2] - b[2]);
  const sections = definitions.map(([id, name, start], i) => ({
    id,
    name,
    start,
    end: definitions[i + 1]?.[2] ?? length,
    showcase: Math.min((definitions[i + 1]?.[2] ?? length) - 10, start + 100),
    representative: true,
  }));
  const checkpoints = [0, ...jumps.map((entry) => entry.landingStart)]
    .sort((a, b) => a - b)
    .map((distance, index) => ({
      index,
      distance,
      s: distance,
      position: sampleBase(distance).position,
      quaternion: sampleBase(distance).quaternion,
    }));
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 25, speed: 0 },
    'wave-approach': { distance: 650, speed: 125, lateral: 10, time: 0 },
    'wave-safe-seam': { distance: 650, speed: 125, lateral: -13, time: 0 },
    'crest-skip-approach': { distance: 760, speed: 125, lateral: 12, time: 0 },
    'braid-approach': { distance: braid.start - 200, speed: 135 },
    'braid-inner': { distance: braid.splitEnd + 50, speed: 135, lateral: -100 },
    'braid-middle': { distance: braid.splitEnd + 50, speed: 135, lateral: 0 },
    'braid-outer': { distance: braid.splitEnd + 50, speed: 135, lateral: 100 },
    'outer-transfer-approach': {
      distance: outer.takeoff - 200,
      speed: 150,
      lateral: 100,
    },
    'finish-approach': { distance: length - 200, speed: 140 },
  };
  for (const entry of jumps) {
    const lateral =
      entry.lane === 'crest' ? 12 : entry.lane === 'outer' ? 100 : 0;
    scenarios[entry.id + '-approach'] ??= {
      distance: entry.takeoff - 180,
      speed: 125,
      lateral,
    };
    scenarios[entry.id + '-launch'] = {
      distance: entry.takeoff - 0.1,
      speed: entry.targetSpeed,
      lateral,
    };
  }
  for (const roll of rolls)
    scenarios[roll.id + '-approach'] = {
      distance: roll.start - 70,
      speed: 130,
    };
  for (const section of sections)
    scenarios[section.id + '-showcase'] = {
      distance: section.showcase,
      speed: 0,
    };
  const isGap = (distance) =>
    mandatoryJumps.some(
      (entry) =>
        wrap(distance) > entry.takeoff && wrap(distance) < entry.landingStart,
    );
  const runs = [];
  let runStart = 0;
  for (const entry of mandatoryJumps) {
    runs.push({ start: runStart, end: entry.takeoff });
    runStart = entry.landingStart;
  }
  runs.push({ start: runStart, end: length });
  const bounds = new T.Box3();
  for (let distance = 0; distance <= length; distance += 8)
    bounds.expandByPoint(sampleBase(distance).position);
  bounds.expandByScalar(110);
  return {
    id: 'ravel-circuit',
    name: 'Ravel',
    geometryVersion: 'ravel-keel-over-v3',
    closed: true,
    length,
    width: 320,
    mainWidth: 100,
    roadHalfWidth: ROAD_HALF_WIDTH,
    groundY: bounds.min.y - 400,
    pace: RAVEL_PACE,
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 30, medium: 48 },
    sample: sampleBase,
    sampleBase,
    positionAt,
    tangentAt,
    jumps,
    mandatoryJumps,
    rolls,
    inversions: rolls,
    braid,
    crest: {
      start: 650,
      takeoff: crest.takeoff,
      end: crest.landingStart,
      receivingEnd: crest.landingEnd,
    },
    sections,
    checkpoints,
    scenarios,
    bounds,
    runs,
    isGap,
    surfaceCoverage: (distance) => (isGap(distance) ? 0 : 1),
    boundaryIntervals: [],
    deviceProjection: 'rendered-surface',
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'A 14.4 km broad sail circuit: four corkscrews, three mandatory flights, a giant Sundiver transfer, three braided ribbons and optional wave/outer cuts.',
    },
  };
}
