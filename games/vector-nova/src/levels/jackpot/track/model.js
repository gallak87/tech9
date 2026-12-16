import { Box3, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { jackpotRoute } from './route.js';

const width = 40;
const names = {
  theatre: 'The Grand Marquee',
  roulette: 'Roulette Royale',
  parade: 'Fountain Parade',
  canopy: 'The Penthouse',
  crown: 'Crown Leap',
  neon: 'Neon Mile',
  pavilion: 'The Pavilion',
  slalom: 'Sidewinder',
  barrel: 'Royal Flush',
  casino: 'Double Down',
  horseshoe: 'Lucky Horseshoe',
  vault: 'The Vault',
  chute: 'Jackpot Drop',
  terrace: 'The Terrace',
  gardens: 'Palm Gardens',
  encore: 'Encore',
};

// Each shoulder describes its own helix. Keep the frame orthogonal and
// measure distance along that helix during a full or partial inversion.
function makeFrames({ points, length, landmarks }) {
  const last = points.length - 1;
  const before = (i) => points[i === 0 ? last - 1 : i - 1];
  const after = (i) => points[i === last ? 1 : i + 1];
  const lateralAxis = (t, bank) =>
    new Vector3(t.z, 0, -t.x).normalize().applyAxisAngle(t, bank);
  points.forEach((p, i) => {
    p.tangent = new Vector3()
      .subVectors(after(i).position, before(i).position)
      .normalize();
    p.right = lateralAxis(p.tangent, p.roll);
  });
  points.forEach((p, i) => {
    const ds = after(i).distance - before(i).distance;
    p.change = new Vector3()
      .subVectors(after(i).right, before(i).right)
      .divideScalar(ds > 0 ? ds : ds + length);
  });
  const matrix = new Matrix4();
  const wrap = (d) =>
    d >= 0 && d < length ? d : MathUtils.euclideanModulo(d, length);
  function at(s, lateral) {
    let i = 0,
      j = last;
    while (i + 1 < j) {
      const k = (i + j) >> 1;
      if (points[k].distance > s) j = k;
      else i = k;
    }
    const a = points[i],
      b = points[j],
      t = (s - a.distance) / (b.distance - a.distance);
    const position = a.position.clone().lerp(b.position, t);
    const tangent = a.tangent.clone().lerp(b.tangent, t).normalize();
    const roll = MathUtils.lerp(a.roll, b.roll, t);
    const right = lateralAxis(tangent, roll);
    const change = a.change.clone().lerp(b.change, t);
    let longitudinalMetric = 1;
    if (lateral !== undefined) {
      position.addScaledVector(right, lateral);
      change.addScaledVector(right, -change.dot(right));
      tangent.addScaledVector(change, lateral);
      longitudinalMetric = tangent.length();
      tangent.normalize();
    }
    const up = new Vector3().crossVectors(tangent, right).normalize();
    const frame = {
      position,
      tangent,
      right,
      up,
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
      quaternion: new Quaternion().setFromRotationMatrix(
        matrix.makeBasis(right, up, tangent),
      ),
      curvature: -tangent.dot(change) / longitudinalMetric,
    };
    if (lateral === undefined) return frame;
    return {
      ...frame,
      longitudinalMetric,
      lateralMetric: 1,
      longitudinalShear: 0,
      transverseCurvature: 0,
      bounds: {
        min: -width / 2,
        max: width / 2,
        minDerivative: 0,
        maxDerivative: 0,
      },
      period: 0,
      viewBlend: 0,
      hullInsetScale: 1,
    };
  }
  return {
    wrap,
    sample: (d) => at(wrap(d)),
    sampleSurface(d, lateral = 0) {
      const s = wrap(d);
      if (
        (s >= landmarks.slalom && s < landmarks.casino) ||
        (s >= landmarks.vault && s < landmarks.chute)
      )
        return at(s, lateral);
      return null;
    },
  };
}

export function createJackpotTrack() {
  const route = jackpotRoute();
  const { length, landmarks: m, points } = route;
  const { sample, sampleSurface, wrap } = makeFrames(route);
  const jumps = route.jumps.map((j) => ({
    ...j,
    label: names[j.id],
    hero: true,
    halfWidth: width / 2,
    recovery: j.landingEnd - 50,
    launchAlignment: 130,
    targetSpeed: j.id === 'crown' ? 130 : 147,
  }));
  const isGap = (d) => {
    const s = wrap(d);
    return jumps.some((j) => s > j.takeoff && s < j.landingStart);
  };
  let start = 0;
  const supportedRanges = jumps.map((j) => {
    const range = { start, end: j.takeoff };
    start = j.landingStart;
    return range;
  });
  supportedRanges.push({ start, end: length });
  const keys = Object.keys(m);
  const sections = keys.map((id, i) => {
    const start = m[id],
      end = m[keys[i + 1]] ?? length;
    const showcase = isGap((start + end) / 2) ? start : (start + end) / 2;
    return { id, start, end, name: names[id], showcase };
  });
  const showcases = sections.map(({ id, name, showcase }) => ({
    id,
    name,
    distance: jumps.some((j) => j.id === id) ? showcase - 55 : showcase,
  }));
  const checkpoints = [
    0,
    m.parade + 40,
    m.canopy,
    m.neon,
    m.pavilion + 150,
    m.barrel + 320,
    m.casino + 265,
    m.horseshoe + 140,
    m.vault + 155,
    m.terrace,
    m.gardens + 188,
    m.encore,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { distance, s: distance, index, position, quaternion };
  });
  // Local positive lateral is driver's left. Each trio is playable from
  // the outer lane, with the middle of the bend left completely open.
  const bumpers = [
    [m.roulette + 12, -1, 'spade'],
    [m.roulette + 57, -1, 'heart'],
    [m.roulette + 106, -1, 'diamond'],
    [m.pavilion + 85, -1, 'club'],
    [m.pavilion + 139, -1, 'diamond'],
    [m.pavilion + 198, -1, 'spade'],
    [m.horseshoe + 340, -1, 'heart'],
    [m.horseshoe + 393, -1, 'club'],
    [m.horseshoe + 449, -1, 'diamond'],
    [m.encore + 385, 1, 'spade'],
    [m.encore + 440, 1, 'club'],
    [m.encore + 494, 1, 'heart'],
  ].map(([distance, side, suit], i) => ({
    id: 'drum-' + (i + 1),
    distance,
    lateral: side * [20.2, 19.6, 19][i % 3],
    side,
    radius: 5.4,
    suit,
  }));
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 40, speed: 0 },
    'finish-approach': { distance: length - 166, speed: 128 },
    'wheel-entry': { distance: 175, speed: 93 },
    'bumper-hit': {
      distance: bumpers[0].distance - 18,
      lateral: -15.8,
      speed: 107,
    },
  };
  for (const { id, distance } of showcases)
    scenarios[id + '-showcase'] = { distance, speed: 0 };
  for (const j of jumps) {
    scenarios[j.id + '-approach'] = { distance: j.takeoff - 145, speed: 112 };
    scenarios[j.id + '-launch'] = {
      distance: j.takeoff - 0.5,
      speed: j.targetSpeed,
    };
    scenarios[j.id + '-short'] = { distance: j.takeoff - 0.5, speed: 45 };
    scenarios[j.id + '-landing'] = { distance: j.landingEnd - 115, speed: 115 };
  }
  const bounds = new Box3();
  for (const p of points) bounds.expandByPoint(p.position);
  bounds.expandByScalar(width / 2 + 5);
  return {
    id: 'jackpot-boulevard',
    name: 'Jackpot Boulevard',
    geometryVersion: 'jackpot-v1',
    closed: true,
    length,
    width,
    groundY: 0,
    bounds,
    landmarks: m,
    sections,
    checkpoints,
    showcases,
    scenarios,
    pace: Object.freeze({
      cruiseScale: 1.6,
      boostScale: 1.65,
      aerodynamicDragScale: 0.72,
      overspeedDeceleration: 0.6,
    }),
    roulette: { center: new Vector3(136, 16, 230), radius: 114 },
    bumpers,
    sample,
    sampleSurface,
    aiSurfacePreview: true,
    deviceProjection: 'rendered-surface',
    supportedRanges,
    jumps,
    isGap,
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    review: {
      kind: 'bare-track',
      description:
        'Two rooftop jumps, a full barrel roll, a wall ride and four banks of pinball bumpers.',
    },
  };
}
