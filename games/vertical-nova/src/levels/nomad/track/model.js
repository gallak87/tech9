import * as T from 'three';
import { createReferenceFrames } from '../../../track/frames.js';
import { createNomadGroundProfile } from '../ground-profile.js';
import { NOMAD_RECOVERY_RULES } from '../recovery.js';
import { easeNomadApproach, NOMAD_LAUNCHES } from './approaches.js';

export const NOMAD_PACE = Object.freeze({
  cruiseScale: 1.78,
  boostScale: 1.55,
  aerodynamicDragScale: 0.8,
  overspeedDeceleration: 0.75,
});

const AUTHORED_WORLD_SCALE = 0.75;
const HULL_LENGTH = 760;
const ROAD_HALF_WIDTH = 25;
const SOURCE_STEP = 0.5;
const SALT_GRADE = 0.18;
const SHELF_INDEX = [0, 0, 1, 2, 2, 2, 3, 3, 3, 3, 4];
const SHELF_X = [0, 430, 860, 1290, 1780];
const SHELF_HEIGHT = [0, -150, -240, -460, -680];
// Axle pitch varies with each ship's cargo. The wheel diameters stay round.
const HULL_Z = [2.3, 2.8, 4.1, 5, 2.3, 3.7, 5.7, 3.5, 2.3, 2.8, 4.7];
const GAP_Z = [185, 875, 760, 215, 210, 1110, 153, 195, 205, 1180];
const TARGET_SPEEDS = [185, 200, 202, 194, 190, 205, 188, 196, 198, 212];
const BIG_AIR = {
  1: { landing: 1190, halfWidth: 58, aim: 185 },
  2: { landing: 1080, halfWidth: 60, aim: 185 },
  5: { landing: 1430, halfWidth: 60, aim: 205 },
  9: { landing: 1540, halfWidth: 60, aim: 205 },
};
const clamp = T.MathUtils.clamp;
const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * t * (10 + t * (-15 + 6 * t));
};
const v = (x, y, z) => new T.Vector3(x, y, z);

const CARRIERS = [
  ['tailforge', 'Tailforge / Loading Wake', 'cargo', 0],
  ['shoulder-ascent', 'Shoulder Ascent', 'climb', 32],
  ['high-balcony', 'High Balcony', 'roof', -14],
  ['portside-dive', 'Portside Dive', 'descent', 24],
  ['freight-cathedral', 'Freight Cathedral', 'cargo', -26],
  ['overtaking-wall', 'Overtaking Wall', 'overtake', -18],
  ['passing-deck', 'Passing Deck', 'roof', 242],
  ['lower-hold', 'Lower Hold', 'descent', 272],
  ['crane-alley', 'Crane Alley', 'cargo', 226],
  ['saltwind', 'Saltwind Galleries', 'cargo', 264],
  ['terminus', 'Nomad Terminus', 'roof', 490],
];

// Local carrier coordinates, in metres before the longitudinal fit.
// [port, height, axle station, roll in degrees]. Lateral doors at ±220,
// freight floor at 54, roof at 130. The last two points guide the blend
// into the planar departure (approaches.js).
const decks = [
  // Tailforge. Cross the first bay high, then thread the opposite rack.
  [
    [0, 54, -300, 0],
    [0, 54, -246, 0],
    [-24, 72, -161, -22],
    [14, 63, -54, 10],
    [18, 67, 31, 11],
    [-18, 63, 130, -12],
    [-12, 70, 206, -7],
    [10, 60, 274, 0],
    [13, 69, 380, 0],
  ],
  // Forward lift. Turn through the loading door, then stand beside the tyres.
  [
    [0, 54, -380, 0],
    [0, 54, -305, 0],
    [19, 66, -270, 8],
    [80, 80, -220, 19],
    [154, 121, -156, 63],
    [121, 246, -73, 110],
    [4, 290, 15, 56],
    [-8, 186, 103, -16],
    [78, 190, 196, -27],
    [156, 218, 280, 0],
    [194, 229, 380, 0],
  ],
  // Balcony. The fast catch uses the stern half. A lob around the intakes
  // opens the view of the next convoy tier under the dropping outer rail.
  [
    [0, 142, -380, 0],
    [0, 142, -165, 0],
    [0, 142, 5, 0],
    [-46, 207, 87, -34],
    [-21, 317, 153, -60],
    [84, 273, 226, 9],
    [156, 205, 278, 0],
    [182, 214, 380, 0],
  ],
  // Portside dives below its own wheel arch, behind the armoured belt.
  [
    [0, 142, -380, 0],
    [0, 142, -202, 0],
    [0, 142, -80, 0],
    [58, 222, -18, 43],
    [31, 305, 42, 31],
    [-104, 247, 91, -44],
    [-172, 173, 140, -102],
    [-151, 92, 183, -54],
    [-80, 76, 220, -20],
    [-16, 65, 262, 0],
    [-10, 68, 300, 0],
    [-18, 73, 380, 0],
  ],
  // Suspended freight. The three loads force alternating high and low entries.
  [
    [0, 54, -380, 0],
    [0, 54, -270, 0],
    [-20, 63, -172, -10],
    [19, 69, -60, 14],
    [-21, 61, 44, -8],
    [11, 68, 150, 12],
    [19, 68, 217, 10],
    [3, 61, 278, 0],
    [0, 72, 380, 0],
  ],
  // The Passing Window. Aim across the gap from an external switchback.
  [
    [0, 54, -380, 0],
    [0, 54, -306, 0],
    [18, 66, -270, 7],
    [80, 84, -220, 20],
    [150, 162, -164, 49],
    [218, 330, -94, 83],
    [119, 338, -8, -14],
    [205, 228, 77, -50],
    [300, 230, 157, 0],
    [338, 288, 268, 0],
  ],
  // Turn over the gantry. Continuous unwrapped bank avoids reversing the
  // rotation at the crest. The receiving crown stays on the level stern.
  [
    [0, 142, -380, 0],
    [0, 142, -183, 0],
    [0, 144, -96, 0],
    [0, 157, -28, 0],
    [43, 218, 42, 39],
    [4, 360, 112, 118],
    [-108, 318, 163, 187],
    [-82, 204, 224, 288],
    [12, 165, 278, 360],
    [20, 149, 316, 360],
    [14, 161, 380, 360],
  ],
  // Lower Hold. Reverse the roll into the starboard door.
  [
    [0, 142, -380, 0],
    [0, 142, -264, 0],
    [44, 196, -157, 48],
    [-52, 262, -67, -16],
    [-144, 241, 19, -103],
    [-144, 132, 96, -136],
    [-139, 93, 171, -54],
    [-80, 73, 220, -15],
    [-11, 63, 272, 0],
    [-9, 68, 330, 0],
    [-17, 73, 380, 0],
  ],
  // Winch hall. Stay low at the shaft and bank towards the white shutters.
  [
    [0, 54, -380, 0],
    [0, 54, -247, 0],
    [18, 72, -130, 21],
    [0, 62, -38, 2],
    [-18, 57, 57, -3],
    [17, 55, 154, 1],
    [14, 60, 220, 3],
    [0, 66, 300, 0],
    [12, 74, 380, 0],
  ],
  // Run past Saltwind's recesses before climbing through the last opening.
  [
    [0, 54, -380, 0],
    [0, 54, -261, 0],
    [-22, 69, -143, -17],
    [22, 76, -30, 22],
    [-19, 67, 78, -14],
    [6, 72, 155, 6],
    [85, 81, 218, 23],
    [191, 191, 278, 55],
    [331, 276, 366, 13],
    [414, 300, 448, 0],
    [462, 335, 549, 0],
  ],
  // Dispatch. Crest the dispatch tower, break right and brake on the roof.
  [
    [0, 142, -380, 0],
    [0, 142, -165, 0],
    [0, 149, -30, 0],
    [0, 153, 49, 0],
    [-58, 216, 118, -48],
    [21, 244, 179, 15],
    [37, 162, 230, 19],
    [0, 146, 274, 0],
    [0, 146, 380, 0],
  ],
];
function authoredKeys(index) {
  return decks[index].map(([x, y, z, roll]) => [
    x,
    y,
    z,
    T.MathUtils.degToRad(roll),
  ]);
}

function bankAt(keys, fraction) {
  const at = clamp(fraction, 0, 1) * (keys.length - 1);
  const index = Math.min(keys.length - 2, Math.floor(at));
  return T.MathUtils.lerp(
    keys[index][3],
    keys[index + 1][3],
    smooth(at - index),
  );
}

/** Pure rest geometry. The motion adapter translates each named carrier. */
export function createNomadTrack() {
  let forward = 600;
  let previousEnd = 0;
  const carriers = CARRIERS.map(([id, name, mode, x], index) => {
    const hullZ = HULL_Z[index];
    if (index) forward += previousEnd + 380 * hullZ + GAP_Z[index - 1];
    previousEnd = decks[index].at(-1)[2] * hullZ;
    return {
      id: `nomad-${id}`,
      name,
      mode,
      portalRole:
        id === 'saltwind'
          ? 'gallery'
          : { cargo: 'freight', climb: 'lift', overtake: 'express' }[mode],
      index,
      shelfIndex: SHELF_INDEX[index],
      origin: v(
        x + SHELF_X[SHELF_INDEX[index]],
        700 - forward * SALT_GRADE + SHELF_HEIGHT[SHELF_INDEX[index]],
        forward,
      ),
      scale: v(1, 1, hullZ),
      ...(index >= 9 ? { supportRoad: true } : {}),
      quaternion: new T.Quaternion().setFromAxisAngle(
        v(1, 0, 0),
        Math.atan(SALT_GRADE),
      ),
      sourceLength: HULL_LENGTH,
      sourceFloor: 54,
      sourceRoof: 130,
      sourceLaneRoof: 142,
    };
  });
  const pieces = [];
  for (const carrier of carriers) {
    const keys = authoredKeys(carrier.index);
    const sourceCurve = new T.CatmullRomCurve3(
      keys.map(([x, y, z]) =>
        carrier.origin
          .clone()
          .add(
            v(x, y, z * carrier.scale.z).applyQuaternion(carrier.quaternion),
          ),
      ),
      false,
      'centripetal',
    );
    const { curve, bankAt: sampleBank } = easeNomadApproach(
      sourceCurve,
      AUTHORED_WORLD_SCALE,
      NOMAD_LAUNCHES[carrier.index],
      (fraction) => bankAt(keys, fraction),
    );
    carrier.curve = curve;
    if (pieces.length) {
      const previous = pieces.at(-1);
      const from = previous.curve.getPoint(1),
        to = curve.getPoint(0),
        span = from.distanceTo(to);
      const gap = new T.CubicBezierCurve3(
        from,
        from.clone().addScaledVector(previous.curve.getTangent(1), span / 3),
        to.clone().addScaledVector(curve.getTangent(0), -span / 3),
        to,
      );
      pieces.push({
        kind: 'gap',
        curve: gap,
        from: previous.carrier,
        to: carrier,
      });
    }
    pieces.push({ kind: 'road', curve, carrier, sampleBank });
  }

  // Retain exact piece boundaries while refining the shape to sub-metre chords.
  const positions = [],
    bankValues = [],
    arcs = [];
  let total = 0;
  for (const piece of pieces) {
    piece.startIndex = Math.max(0, positions.length - 1);
    piece.rawStart = total;
    const estimate = piece.curve.getLength();
    const count = Math.max(4, Math.ceil(estimate / SOURCE_STEP));
    for (let index = positions.length ? 1 : 0; index <= count; index++) {
      const fraction = index / count;
      const point = piece.curve.getPoint(fraction);
      if (positions.length) total += point.distanceTo(positions.at(-1));
      positions.push(point);
      arcs.push(total);
      bankValues.push(piece.kind === 'road' ? piece.sampleBank(fraction) : 0);
    }
    piece.endIndex = positions.length - 1;
    piece.rawEnd = total;
  }
  // Keep carrier/terrain dimensions stable while authoring local driving lines.
  // The playable distance is the real arc length, not a fixed progress scale.
  const scale = AUTHORED_WORLD_SCALE;
  const LENGTH = total * scale;
  const FINISH = LENGTH - 600;
  for (const point of positions) point.multiplyScalar(scale);
  const distances = Float64Array.from(arcs, (distance) => distance * scale);
  for (const carrier of carriers) {
    carrier.origin.multiplyScalar(scale);
    carrier.scale.multiplyScalar(scale);
    carrier.lengthScaleZ = carrier.scale.z;
    carrier.groundY = carrier.origin.y;
    carrier.length = HULL_LENGTH * carrier.scale.z;
    carrier.width = 180 * carrier.scale.x;
    carrier.tireWidth = 220 * carrier.scale.x;
    delete carrier.curve;
  }
  const atIndex = (index) => distances[index];
  const roadRuns = pieces
    .filter((piece) => piece.kind === 'road')
    .map((piece) => {
      const start = atIndex(piece.startIndex),
        end = piece === pieces.at(-1) ? LENGTH : atIndex(piece.endIndex),
        carrier = piece.carrier;
      Object.assign(carrier, { start, end, roadStart: start, roadEnd: end });
      return {
        id: `${carrier.id}-road`,
        carrierId: carrier.id,
        mode: carrier.mode,
        start,
        end,
        min: -ROAD_HALF_WIDTH,
        max: ROAD_HALF_WIDTH,
      };
    });
  // The grid occupies the retained stern floor behind the official start.
  roadRuns[0].start = -80;
  const gaps = pieces.filter((piece) => piece.kind === 'gap');
  const jumps = gaps.map((piece, index) => {
    const takeoff = atIndex(piece.startIndex),
      landingStart = atIndex(piece.endIndex),
      receiver = roadRuns[index + 1];
    const hero = piece.from.mode === 'overtake';
    const air = BIG_AIR[index];
    return {
      id: hero ? 'nomad-overtake-transfer' : `nomad-transfer-${index + 1}`,
      label: hero ? 'The Passing Window' : `${piece.to.name} Transfer`,
      takeoff,
      landingStart,
      landingEnd: Math.min(
        receiver.end - 140,
        index === gaps.length - 1 ? FINISH - 160 : Infinity,
        landingStart + (air?.landing ?? 450),
      ),
      recovery: Math.min(
        receiver.end - 120,
        index === gaps.length - 1 ? FINISH - 100 : Infinity,
        landingStart + (air ? NOMAD_RECOVERY_RULES.receiverOffset : 485),
      ),
      halfWidth: air?.halfWidth ?? 40,
      targetSpeed: TARGET_SPEEDS[index],
      departureCarrierId: piece.from.id,
      receivingCarrierId: piece.to.id,
      hero,
      launchAlignment: air ? 185 : 135,
      bigAir: Boolean(air),
      broadReceiver: Boolean(air),
      launchStraight: { ...NOMAD_LAUNCHES[index] },
      interceptApproach: air?.aim ?? 135,
    };
  });
  const isGap = (distance) =>
    jumps.some(
      (jump) => distance > jump.takeoff && distance < jump.landingStart,
    );
  const carrierAt = (distance) => {
    const s = clamp(distance, 0, LENGTH);
    const gap = jumps.find((jump) => s > jump.takeoff && s < jump.landingStart);
    if (gap)
      return carriers.find((carrier) => carrier.id === gap.departureCarrierId);
    return (
      carriers.find((carrier) => s <= carrier.end + 1e-6) ?? carriers.at(-1)
    );
  };
  const runAt = (distance) =>
    roadRuns.find(
      (run) => distance >= run.start - 1e-6 && distance <= run.end + 1e-6,
    ) ?? null;
  const halfWidthAt = (distance) => {
    const run = runAt(distance);
    if (!run || run === roadRuns[0]) return ROAD_HALF_WIDTH;
    const approach = distance - Math.max(0, run.start);
    const incoming = jumps.find(
      (jump) => jump.receivingCarrierId === run.carrierId,
    );
    const broad = incoming?.broadReceiver
      ? incoming.landingEnd - run.start - 90
      : 165;
    const extra = incoming?.broadReceiver
      ? incoming.halfWidth - ROAD_HALF_WIDTH
      : 15;
    return ROAD_HALF_WIDTH + extra * (1 - smooth((approach - broad) / 120));
  };
  for (const run of roadRuns) {
    run.min = (distance) => -halfWidthAt(distance);
    run.max = (distance) => halfWidthAt(distance);
  }
  const tangentValues = positions.map((point, index) => {
    const before = positions[Math.max(0, index - 1)],
      after = positions[Math.min(positions.length - 1, index + 1)];
    return after.clone().sub(before).normalize();
  });
  const references = createReferenceFrames(
    tangentValues,
    SOURCE_STEP * scale,
    false,
  );
  const quaternions = references.map((quaternion, index) =>
    quaternion
      .clone()
      .multiply(
        new T.Quaternion().setFromAxisAngle(v(0, 0, 1), bankValues[index]),
      ),
  );
  function locate(distance) {
    const s = clamp(distance, 0, LENGTH);
    let lo = 0,
      hi = distances.length - 1;
    while (lo + 1 < hi) {
      const middle = (lo + hi) >> 1;
      if (distances[middle] <= s) lo = middle;
      else hi = middle;
    }
    const span = distances[hi] - distances[lo];
    return { lo, hi, fraction: span ? (s - distances[lo]) / span : 0 };
  }
  function positionAt(distance) {
    if (distance < 0)
      return positions[0].clone().addScaledVector(tangentValues[0], distance);
    const { lo, hi, fraction } = locate(distance);
    return positions[lo].clone().lerp(positions[hi], fraction);
  }
  function sample(distance) {
    const { lo, hi, fraction } = locate(distance);
    const quaternion = quaternions[lo].clone().slerp(quaternions[hi], fraction);
    const right = v(1, 0, 0).applyQuaternion(quaternion),
      up = v(0, 1, 0).applyQuaternion(quaternion),
      tangent = v(0, 0, 1).applyQuaternion(quaternion);
    const a = tangentValues[lo],
      b = tangentValues[hi];
    const span = distances[hi] - distances[lo];
    const curvature = span > 1e-8 ? b.clone().sub(a).dot(right) / span : 0;
    const bank = T.MathUtils.lerp(bankValues[lo], bankValues[hi], fraction);
    return {
      position: positionAt(distance),
      right,
      up,
      tangent,
      quaternion,
      curvature,
      bank,
      roll: bank,
    };
  }
  const pointAt = (distance, lateral = 0) => {
    const frame = sample(distance);
    return frame.position.addScaledVector(frame.right, lateral);
  };
  function sampleSurface(distance, lateral = 0) {
    const at = Math.min(distance, LENGTH),
      frame = sample(at),
      low = at - 0.25,
      high = Math.min(LENGTH, at + 0.25);
    const position = frame.position
      .clone()
      .addScaledVector(frame.right, lateral);
    const along = pointAt(high, lateral)
      .sub(pointAt(low, lateral))
      .multiplyScalar(1 / (high - low));
    const shear = along.dot(frame.right);
    const tangent = along.clone().addScaledVector(frame.right, -shear);
    const metric = tangent.length();
    tangent.normalize();
    const up = tangent.clone().cross(frame.right).normalize();
    const width = halfWidthAt(at),
      derivative = (halfWidthAt(high) - halfWidthAt(low)) / (high - low);
    return {
      ...frame,
      position,
      tangent,
      up,
      quaternion: new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(frame.right, up, tangent),
      ),
      longitudinalMetric: metric,
      lateralMetric: 1,
      longitudinalShear: shear,
      transverseCurvature: 0,
      bounds: {
        min: -width,
        max: width,
        minDerivative: -derivative,
        maxDerivative: derivative,
      },
      period: 0,
      viewBlend: 0,
      kind: 'nomad-carrier-deck',
      carrierId: carrierAt(distance).id,
    };
  }
  const sections = carriers.map((carrier, index) => ({
    id: carrier.id,
    name: carrier.name,
    start: index ? carrier.start : 0,
    end: index === carriers.length - 1 ? LENGTH : carriers[index + 1].start,
    ...(['climb', 'descent', 'overtake'].includes(carrier.mode)
      ? { showcase: (carrier.start + carrier.end) / 2 }
      : {}),
  }));
  const checkpoints = [
    0,
    ...jumps.map((jump) => jump.landingStart),
    FINISH,
  ].map((distance, index) => ({ distance, s: distance, index }));
  const scenarios = {
    staging: { distance: 0, lateral: 0, speed: 0, time: 0 },
    'cargo-entry': {
      distance: carriers[4].start + 30,
      lateral: 0,
      speed: 199,
      time: 0,
    },
    'hull-ascent': {
      distance: carriers[1].start + 200,
      lateral: 0,
      speed: 199,
      time: 0,
    },
    'hull-descent': {
      distance: carriers[3].start + 200,
      lateral: 0,
      speed: 199,
      time: 0,
    },
    'overtake-approach': {
      distance: jumps.find((jump) => jump.hero).takeoff - 220,
      lateral: 0,
      speed: 199,
      time: 0,
    },
    'terminus-approach': {
      distance: FINISH - 300,
      lateral: 0,
      speed: 199,
      time: 0,
    },
  };
  for (const jump of jumps)
    scenarios[`${jump.id}-approach`] = {
      distance: jump.takeoff - 140,
      lateral: 0,
      speed: jump.targetSpeed,
      time: (jump.takeoff - 140) / jump.targetSpeed,
    };
  const bounds = new T.Box3().setFromPoints(positions);
  bounds.expandByScalar(70);
  // Authored world-space shelf edges remain fixed when a local driving line changes.
  // Full tire, road and camera clearance is verified against these real edges.
  const shelfBounds = [
    [-600, 162.17517882501187],
    [197.5, 426.5],
    [506.27068903606244, 941.05],
    [1022.5, 1485.5],
    [1588, 1817],
  ];
  const benches = SHELF_HEIGHT.map((height, index) => ({
    id: `nomad-salt-shelf-${index + 1}`,
    minX: shelfBounds[index][0],
    maxX: shelfBounds[index][1],
    heightOffset: height * scale,
    carrierIds: carriers
      .filter((carrier) => carrier.shelfIndex === index)
      .map((carrier) => carrier.id),
  }));
  const profile = createNomadGroundProfile({
    height: 700 * scale,
    grade: SALT_GRADE,
    benches,
  });
  return {
    id: 'nomad-procession',
    name: 'Nomad Procession',
    version: 8,
    geometryVersion: 'nomad-five-shelves-v8',
    closed: false,
    length: LENGTH,
    finishDistance: FINISH,
    width: ROAD_HALF_WIDTH * 2,
    mainWidth: ROAD_HALF_WIDTH * 2,
    roadHalfWidth: ROAD_HALF_WIDTH,
    pace: NOMAD_PACE,
    carriers,
    roadRuns,
    jumps,
    mandatoryJumps: jumps,
    sections,
    checkpoints,
    scenarios,
    bounds,
    restScale: scale,
    saltPlane: { height: 700 * scale, grade: SALT_GRADE },
    ...profile,
    sample,
    sampleBase: sample,
    sampleSurface,
    sampleBranchSurface: sampleSurface,
    pointAt,
    positionAt,
    tangentAt: (distance) => sample(distance).tangent,
    carrierAt,
    runAt,
    halfWidthAt,
    isGap,
    surfaceCoverage: (distance, lateral = 0) =>
      !isGap(distance) &&
      distance >= -80 &&
      distance <= LENGTH &&
      Math.abs(lateral) <= halfWidthAt(distance) + 1e-7
        ? 1
        : 0,
    boundaryIntervals: [],
    aiScaleWithPace: true,
    aiCornerLoad: { easy: 28, medium: 48 },
    aiSurfacePreview: true,
    aiLaneSpeedLimit: 24,
  };
}
