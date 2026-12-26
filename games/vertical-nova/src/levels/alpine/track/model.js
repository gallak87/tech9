import { Box3, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';

const width = 42;
const finishDistance = 18300;
const length = finishDistance + 650;
// Keep the turn, roll and grade keys in the route designer's horizontal
// coordinates. Each straight flight corridor replaces the stretch from
// its lip to the next district. Only the expanded route feeds the metre arc.
const corridors = [
  {
    id: 'cornice',
    label: 'Cornice Leap',
    h: 2140,
    exit: 2885,
    gap: 450,
    drop: 300,
    run: 1080,
  },
  {
    id: 'lauber',
    label: 'Lauber Ski Jump',
    h: 6830,
    exit: 7900,
    gap: 750,
    drop: 550,
    run: 1340,
  },
  {
    id: 'viaduct',
    label: 'Viaduct Flight',
    h: 12100,
    exit: 13000,
    gap: 550,
    drop: 400,
    run: 1210,
  },
];
function expand(key) {
  let h = key;
  for (const { h: lip, exit, gap, run } of corridors) {
    const extra = gap + run - (exit - lip);
    h += extra * MathUtils.clamp((key - lip) / (exit - lip), 0, 1);
  }
  return h;
}
const flights = corridors.map((j) => ({ ...j, h: expand(j.h) }));

// Bearings at horizontal metre stations, clockwise from the valley axis.
// Ease into constant-radius turns over the first and last quarter of each arc.
const turns = [
  [0, 8],
  [105, 8],
  [450, 63],
  [1110, -83],
  [1520, -32],
  [1790, -54],
  [2030, -22],
  [2885, -22],
  [3490, 102],
  [4140, -66],
  [4480, -13],
  [4770, -42],
  [5550, 47],
  [6110, -83],
  [6690, 0],
  [7900, 0],
  [8370, 95],
  [9100, -92],
  [9500, -45],
  [9740, -58],
  [10360, 69],
  [10980, -28],
  [11350, 31],
  [11680, -18],
  [11970, 24],
  [13000, 24],
  [13530, -89],
  [14190, 74],
  [14510, 9],
  [14670, 0],
  [15850, 0],
].map(([key, angle]) => [expand(key), angle]);
const rolls = [
  { id: 'serac', start: 4610, end: 5370, turns: 1 },
  { id: 'funnel', start: 10250, end: 11050, turns: -1 },
].map(({ id, start, end, turns }) => ({
  id,
  start: expand(start),
  end: expand(end),
  turns,
}));
const districts = [
  ['summit', 'Summit Station', 0],
  ['knife', 'Knife Edge', 510],
  ['cornice', 'Cornice Leap', 1780],
  ['slalom', 'Giant Slalom', 2885],
  ['fir', 'Chalet Traverse', 3720],
  ['serac', 'Sérac Roll', 4610],
  ['chute', 'Black Run', 5380],
  ['lauber', 'Lauber Ski Jump', 6400],
  ['belfry', 'Belfry Bank', 7900],
  ['switch', 'Switchback', 8380],
  ['gallery', 'Snow Gallery', 9290],
  ['funnel', 'Funnel Roll', 10250],
  ['schuss', 'Schuss', 11080],
  ['viaduct', 'Viaduct Flight', 11800],
  ['meadow', 'Lower Bowl', 13000],
  ['arena', 'Winter Arena', 14000],
];

const { clamp, lerp, smoothstep, degToRad } = MathUtils;
function bearing(h) {
  let i = 1;
  while (i < turns.length - 1 && turns[i][0] < h) i++;
  const [start, a] = turns[i - 1],
    [end, b] = turns[i];
  const t = clamp((h - start) / (end - start), 0, 1);
  const k =
    t < 0.25 ? 2 * t * t : t > 0.75 ? 0.75 - 2 * (1 - t) ** 2 : t - 0.125;
  return degToRad(lerp(a, b, k / 0.75));
}
function descent(h) {
  // The source grade is only used outside the straight corridors.
  let key = h;
  for (const j of flights)
    if (h >= j.h + j.gap + j.run) key = j.exit + h - (j.h + j.gap + j.run);

  // Descending bowls alternate with short, slightly uphill relief at the crests.
  let slope =
    0.166 +
    0.094 * Math.sin(key / 197) -
    0.119 * Math.cos(key / 373) +
    0.18 * smoothstep(key, 5350, 5570) * (1 - smoothstep(key, 5820, 6100));
  // Crest toward the church so the red outside rail is visible from the air.
  slope = lerp(
    slope,
    -0.065,
    smoothstep(key, 7800, 7900) * (1 - smoothstep(key, 8250, 8480)),
  );
  slope +=
    0.112 * smoothstep(key, 8340, 8500) * (1 - smoothstep(key, 9380, 9600));
  slope *= smoothstep(key, 0, 150) * (1 - smoothstep(key, 14350, 14700));
  for (const { h: start, gap, run, drop } of flights) {
    const x = h - start;
    if (x < -220 || x > gap + run + 165) continue;
    if (x < 0) return lerp(slope, 0.065, smoothstep(x, -220, -40));
    if (x >= gap)
      return lerp(0.055, slope, smoothstep(x, gap + run, gap + run + 165));
    // Hermite across unsupported air, matching both real deck tangents.
    const t = x / gap;
    return 0.065 - 0.01 * t + 6 * t * (1 - t) * (drop / gap - 0.06);
  }
  return slope;
}

export function createAlpineTrack() {
  const arc = [0],
    points = [new Vector3()];
  for (let h = 0; arc[h] < length; h++) {
    const a = bearing(h + 0.5);
    const step = new Vector3(Math.sin(a), -descent(h + 0.5), -Math.cos(a));
    points.push(points[h].clone().add(step));
    arc.push(arc[h] + step.length());
  }
  const bounds = new Box3();
  const rise = 160 - points.at(-1).y;
  for (const p of points) {
    p.y += rise;
    bounds.expandByPoint(p);
  }
  bounds.expandByScalar(width / 2 + 6);
  const horizontal = (s) => {
    let i = 0,
      j = arc.length - 1;
    while (j > i + 1) {
      const m = (i + j) >> 1;
      if (arc[m] <= s) i = m;
      else j = m;
    }
    return i + (s - arc[i]) / (arc[j] - arc[i]);
  };
  const tangentAt = (h) => {
    const a = bearing(h);
    return new Vector3(Math.sin(a), -descent(h), -Math.cos(a)).normalize();
  };
  function sample(s) {
    const h = horizontal(clamp(s, 0, length)),
      i = Math.floor(h);
    const position = points[i].clone().lerp(points[i + 1], h - i);
    const tangent = tangentAt(h);
    if (s < 0) position.addScaledVector(tangent, Math.max(s, -110));
    const bend = bearing(h + 66) - bearing(h - 66);
    let roll = clamp(bend * 1.37, -1.06, 1.06);
    for (const r of rolls)
      roll += r.turns * 2 * Math.PI * smoothstep(h, r.start, r.end);
    const right = new Vector3(tangent.z, 0, -tangent.x)
      .normalize()
      .applyAxisAngle(tangent, roll);
    const up = tangent.clone().cross(right);
    const quaternion = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(right, up, tangent),
    );
    const curvature =
      tangentAt(h + 0.5)
        .sub(tangentAt(h - 0.5))
        .dot(right) * Math.hypot(tangent.x, tangent.z);
    return {
      position,
      tangent,
      right,
      up,
      quaternion,
      curvature,
      roll,
      bank: Math.atan2(Math.sin(roll), Math.cos(roll)),
    };
  }
  const jumps = flights.map(({ id, label, h, gap, run }) => ({
    id,
    label,
    hero: id === 'lauber',
    takeoff: arc[h],
    approach: arc[h] - 205,
    landingStart: arc[h + gap],
    landingEnd: arc[h + gap + run],
    recovery: arc[h + gap + run] - 60,
    halfWidth: width / 2,
    targetSpeed: 172,
    launchAlignment: 165,
  }));
  const isGap = (s) => jumps.some((j) => s > j.takeoff && s < j.landingStart);
  const sections = districts.map(([id, name, h], i) => ({
    id,
    name,
    start: arc[expand(h)],
    end: districts[i + 1] ? arc[expand(districts[i + 1][2])] : length,
    showcase: arc[expand(h) + 105],
    representative: true,
  }));
  const scenarios = {
    staging: { distance: 0, speed: 0 },
    inspection: { distance: 34, speed: 0 },
    'finish-approach': { distance: finishDistance - 225, speed: 148 },
  };
  for (const j of jumps) {
    scenarios[j.id + '-approach'] = { distance: j.takeoff - 120, speed: 167 };
    scenarios[j.id + '-launch'] = {
      distance: j.takeoff - 0.5,
      speed: j.targetSpeed,
    };
    scenarios[j.id + '-short'] = { distance: j.takeoff - 0.5, speed: 48 };
    scenarios[j.id + '-landing'] = { distance: j.landingStart + 5, speed: 150 };
  }
  const showcases = sections.map(({ id, name, showcase: distance }) => {
    scenarios[id + '-showcase'] = { distance, speed: 0 };
    return { id, name, distance };
  });
  const checkpoints = [
    0,
    ...jumps.map((j) => j.landingStart),
    finishDistance,
  ].map((distance, index) => {
    const { position, quaternion } = sample(distance);
    return { index, distance, s: distance, position, quaternion };
  });
  const inversions = rolls.map((r) => ({
    ...r,
    start: arc[r.start],
    end: arc[r.end],
  }));
  return {
    id: 'alpine-rush',
    name: 'Alpine Rush',
    geometryVersion: 'alpine-v2',
    deviceProjection: 'rendered-surface',
    closed: false,
    width,
    length,
    finishDistance,
    groundY: 0,
    galleryStart: arc[expand(9290)] + 27,
    churchStation: jumps[1].landingEnd - 70,
    bounds,
    sample,
    sections,
    scenarios,
    showcases,
    checkpoints,
    jumps,
    isGap,
    inversion: inversions[0],
    inversions,
    supportedRanges: [0, ...jumps.map((j) => j.landingStart)].map(
      (start, i) => ({ start, end: jumps[i]?.takeoff ?? length }),
    ),
    surfaceCoverage: (s) => (isGap(s) ? 0 : 1),
    pace: Object.freeze({
      cruiseScale: 1.55,
      boostScale: 1.45,
      aerodynamicDragScale: 0.63,
      overspeedDeceleration: 0.64,
    }),
    review: {
      kind: 'bare-track',
      description:
        'Dive through two rolls and glide over three ravines from the summit to the winter arena.',
    },
  };
}
