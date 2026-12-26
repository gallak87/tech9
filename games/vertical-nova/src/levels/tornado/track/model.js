import { Box3, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { tornadoRoute } from './route.js';

const WIDTH = 48;
const TORNADO_PACE = Object.freeze({
  cruiseScale: 2,
  boostScale: 2,
  aerodynamicDragScale: 0.65,
  overspeedDeceleration: 0.45,
});
const labels = {
  freight: 'Freight S-Bend',
  boxcar: 'Boxcar Hop',
  cut: 'Rail Cut',
  turbine: 'Turbine Switch',
  silo: 'Silo Spiral',
  highline: 'Highline',
  lee: 'Highline Landing',
  esses: 'Crosswind Esses',
  inversion: 'Storm Inversion',
  wall: 'Storm Wall',
  skyfall: 'Skyfall',
  floodway: 'Floodway Landing',
  hairpin: 'Spillway Hairpin',
  spillway: 'Spillway Sling',
  underpass: 'Underpass',
};

// The plan never points vertically. Resolve its explicit bank against the
// horizon so a clockwise 270° roll really ends on the driver's left wall.
function createSampler({ points, length, landmarks: m }) {
  const rightAt = (tangent, roll) =>
    new Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .applyAxisAngle(tangent, roll);
  const last = points.length - 1;
  for (let i = 0; i <= last; i++) {
    const before = points[i ? i - 1 : last - 1];
    const after = points[i === last ? 1 : i + 1];
    points[i].tangent = after.position.clone().sub(before.position).normalize();
  }
  const rights = points.map(({ tangent, roll }) => rightAt(tangent, roll));
  for (let i = 0; i <= last; i++) {
    const prev = i ? i - 1 : last - 1,
      next = i === last ? 1 : i + 1;
    const before = points[prev],
      after = points[next];
    const span =
      after.distance - before.distance + (i === 0 || i === last ? length : 0);
    points[i].rightDerivative = rights[next]
      .clone()
      .sub(rights[prev])
      .divideScalar(span);
  }
  const matrix = new Matrix4();
  function frameAt(d, lateral) {
    let lo = 0,
      hi = last;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (points[mid].distance <= d) lo = mid;
      else hi = mid;
    }
    const a = points[lo],
      b = points[hi];
    const t = (d - a.distance) / (b.distance - a.distance);
    const tangent = a.tangent.clone().lerp(b.tangent, t).normalize();
    const roll = MathUtils.lerp(a.roll, b.roll, t);
    const right = rightAt(tangent, roll);
    const position = a.position.clone().lerp(b.position, t);
    const rate = a.rightDerivative.clone().lerp(b.rightDerivative, t);
    // A lane on a roll follows P(s) + lateral * R(s). The shoulders take
    // different lines through the half rolls, even with identical inputs.
    let longitudinalMetric = 1;
    if (lateral !== undefined) {
      position.addScaledVector(right, lateral);
      rate.addScaledVector(right, -rate.dot(right));
      tangent.addScaledVector(rate, lateral);
      longitudinalMetric = tangent.length();
      tangent.normalize();
    }
    const up = tangent.clone().cross(right).normalize();
    const frame = {
      position,
      tangent,
      right,
      up,
      quaternion: new Quaternion().setFromRotationMatrix(
        matrix.makeBasis(right, up, tangent),
      ),
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      // Since T and R are orthogonal, T' · R = -T · R'.
      curvature: -tangent.dot(rate) / longitudinalMetric,
    };
    if (lateral === undefined) return frame;
    return {
      ...frame,
      longitudinalMetric,
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      bounds: {
        min: -WIDTH / 2,
        max: WIDTH / 2,
        minDerivative: 0,
        maxDerivative: 0,
      },
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
    };
  }
  return {
    sample: (distance) => frameAt(wrap(distance, length)),
    sampleSurface(distance, lateral = 0) {
      const s = wrap(distance, length);
      const twisting =
        (s >= m.turbine && s < m.silo) ||
        (s >= m.inversion && s < m.wall) ||
        (s >= m.spillway && s < m.underpass);
      return twisting ? frameAt(s, lateral) : null;
    },
  };
}

function wrap(distance, length) {
  return distance >= 0 && distance < length
    ? distance
    : MathUtils.euclideanModulo(distance, length);
}

function crosswinds({ length, landmarks }) {
  // Positive acceleration in the track basis pushes toward the driver's left.
  const gusts = [
    { id: 'freight', start: 316, end: 609, peak: -14 },
    {
      id: 'ridge',
      start: landmarks.esses + 125,
      end: landmarks.esses + 452,
      peak: 21,
    },
    {
      id: 'gantry',
      start: landmarks.inversion - 398,
      end: landmarks.inversion - 62,
      peak: -29,
    },
  ].map((gust) => ({ ...gust, warning: gust.start - 115 }));
  function windAt(distance, time = 0) {
    const d = wrap(distance, length);
    for (const { start, end, peak } of gusts) {
      if (d <= start || d >= end) continue;
      const envelope = MathUtils.smoothstep(
        Math.min(d - start, end - d),
        0,
        100,
      );
      const pulse = 0.88 + 0.12 * Math.sin(1.8 * time - 0.016 * (d - start));
      return peak * envelope * pulse;
    }
    return 0;
  }
  return { gusts, windAt };
}

export function createTornadoTrack() {
  const route = tornadoRoute();
  const { length, landmarks } = route;
  const { sample, sampleSurface } = createSampler(route);
  const { gusts, windAt } = crosswinds(route);
  const jumps = route.jumps.map((jump) => ({
    ...jump,
    label: labels[jump.id],
    hero: jump.id !== 'boxcar',
    recovery: jump.landingEnd - 45,
    halfWidth: WIDTH / 2,
    launchAlignment: 120,
    targetSpeed: jump.id === 'boxcar' ? 125 : 145,
  }));
  const isGap = (distance) => {
    const d = wrap(distance, length);
    return jumps.some((jump) => d > jump.takeoff && d < jump.landingStart);
  };
  const stations = Object.entries(landmarks);
  const sections = stations.map(([id, start], i) => {
    const end = stations[i + 1]?.[1] ?? length;
    return {
      id,
      name: labels[id],
      start,
      end,
      showcase: jumps.some((jump) => jump.id === id)
        ? start
        : (start + end) / 2,
    };
  });
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 25, speed: 0 },
    'finish-approach': { distance: length - 170, speed: 110 },
  };
  for (const section of sections)
    scenarios[section.id + '-showcase'] = {
      distance: section.showcase,
      speed: 0,
    };
  for (const gust of gusts)
    scenarios[gust.id + '-gust'] = { distance: gust.warning, speed: 112 };
  for (const jump of jumps) {
    scenarios[jump.id + '-approach'] = {
      distance: jump.takeoff - 140,
      speed: 112,
    };
    scenarios[jump.id + '-launch'] = {
      distance: jump.takeoff - 0.5,
      speed: jump.targetSpeed,
    };
    scenarios[jump.id + '-short'] = { distance: jump.takeoff - 0.5, speed: 45 };
    scenarios[jump.id + '-landing'] = {
      distance: jump.landingEnd - 110,
      speed: 112,
    };
  }
  const checkpoints = [
    0,
    landmarks.cut,
    landmarks.turbine + 120,
    landmarks.silo,
    landmarks.lee,
    landmarks.esses + 120,
    landmarks.inversion,
    landmarks.wall,
    landmarks.floodway,
    landmarks.hairpin + 120,
    landmarks.spillway,
    landmarks.underpass,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { index, distance, s: distance, position, quaternion };
  });
  const bounds = new Box3();
  for (const { position } of route.points) bounds.expandByPoint(position);
  bounds.expandByScalar(WIDTH / 2 + 4);
  let start = 0;
  const supportedRanges = jumps.map((jump) => {
    const range = { start, end: jump.takeoff };
    start = jump.landingStart;
    return range;
  });
  supportedRanges.push({ start, end: length });
  return {
    id: 'tornado-alley',
    name: 'Tornado Alley',
    geometryVersion: 'tornado-alley-v3',
    pace: TORNADO_PACE,
    closed: true,
    width: WIDTH,
    length,
    groundY: 0,
    sample,
    sampleSurface,
    aiSurfacePreview: true,
    // The short ridge switch requires crossing two lanes between funnels.
    aiLaneSpeedLimit: 22,
    bounds,
    landmarks,
    jumps,
    sections,
    checkpoints,
    scenarios,
    gusts,
    windAt,
    isGap,
    supportedRanges,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    deviceProjection: 'rendered-surface',
    showcases: sections.map(({ id, name, showcase }) => ({
      id,
      name,
      distance: showcase,
    })),
    review: {
      kind: 'bare-track',
      description:
        'Three jumps, a tightening silo spiral, a 180° inversion and a 270° roll onto the floodway wall.',
    },
  };
}
